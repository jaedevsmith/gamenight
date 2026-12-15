'use strict';
// Concentration (Memory), 1 to 6. All 52 cards face down. On your turn turn over two. Same rank and
// color (both red queens, both black 4s): keep them and go again. Otherwise they turn back over and play
// passes on. Most pairs when the table is empty wins.
const L = require('../lib');
const pair = (a, b) => a.r === b.r && ((a.s === 'H' || a.s === 'D') === (b.s === 'H' || b.s === 'D'));
function create(players) {
  if (players.length < 1 || players.length > 6) throw new Error('Concentration is for 1 to 6 players.');
  return { type: 'concentration', players: [...players], cards: L.shuffle(L.deck()), taken: Array(52).fill(null), up: [], seen: [], pairs: Object.fromEntries(players.map((p) => [p, 0])), turn: L.rand(players.length), turns: 0, last: null, moveNo: 0, status: 'active', winners: [], log: [] };
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  const i = a.index;
  if (a.type !== 'flip' || !(i >= 0 && i < 52) || s.taken[i] !== null || s.up.includes(i)) throw new Error('Turn over a face-down card.');
  s.moveNo++; s.up.push(i); s.seen.push({ i, card: s.cards[i] }); if (s.seen.length > 200) s.seen.shift();
  if (s.up.length < 2) return;
  const [x, y] = s.up; const hit = pair(s.cards[x], s.cards[y]);
  s.last = { player: p, shown: [{ i: x, card: s.cards[x] }, { i: y, card: s.cards[y] }], hit };
  s.up = []; s.turns++;
  if (hit) { s.taken[x] = p; s.taken[y] = p; s.pairs[p]++; s.log.push(`${p} found a pair of ${L.RANK_NAME[s.cards[x].r] || s.cards[x].r}s.`); if (s.taken.every((t) => t !== null)) { const best = Math.max(...Object.values(s.pairs)); s.status = 'finished'; s.winners = s.players.filter((q) => s.pairs[q] === best); s.log.push(s.players.length > 1 ? `${s.winners.join(' and ')} ${s.winners.length > 1 ? 'tie' : 'wins'} with ${best} pairs.` : `Cleared in ${s.turns} turns.`); } return; }
  s.turn = (s.turn + 1) % s.players.length;
}
function view(s) { return { type: s.type, players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), taken: s.taken, up: s.up.map((i) => ({ i, card: s.cards[i] })), seen: s.seen, pairs: s.pairs, turns: s.turns, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; }
module.exports = { name: 'Concentration', minPlayers: 1, maxPlayers: 6, create, move, view, summary: (s) => `Pairs: ${s.players.map((p) => `${p} ${s.pairs[p]}`).join(', ')}`, turnMessage: () => 'Your turn in Concentration.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: { ...s.pairs }, lowWins: false }), pair };
