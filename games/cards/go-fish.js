'use strict';
// Go Fish, 2 to 6. Seven cards each (five with four or more). Ask someone for a rank you hold. If they
// have any, they hand them all over and you go again; if not, "go fish": draw one, and if it's the rank
// you asked for, go again. Four of a rank is a book, laid down at once. Run out of cards and you draw one
// (if you can). When all 13 books are down, most books wins.
const L = require('../lib');
function create(players) {
  if (players.length < 2 || players.length > 6) throw new Error('Go Fish is for 2 to 6 players.');
  const deck = L.shuffle(L.deck()); const n = players.length <= 3 ? 7 : 5;
  const s = { type: 'go-fish', players: [...players], hands: {}, books: Object.fromEntries(players.map((p) => [p, []])), pile: deck, turn: L.rand(players.length), asks: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  for (const p of players) { s.hands[p] = deck.splice(0, n); books(s, p); }
  refillAll(s); return s;
}
function books(s, p) { for (let r = 2; r <= 14; r++) { const got = s.hands[p].filter((c) => c.r === r); if (got.length === 4) { s.hands[p] = s.hands[p].filter((c) => c.r !== r); s.books[p].push(r); s.log.push(`${p} made a book of ${L.RANK_NAME[r] || r}s.`); } } }
function refillAll(s) { for (const p of s.players) if (!s.hands[p].length && s.pile.length) { s.hands[p].push(s.pile.pop()); books(s, p); } }
const done = (s) => s.players.reduce((a, p) => a + s.books[p].length, 0) === 13;
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function finish(s) { const best = Math.max(...s.players.map((p) => s.books[p].length)); s.status = 'finished'; s.winners = s.players.filter((p) => s.books[p].length === best); s.log.push(`All the books are down. ${s.winners.join(' and ')} ${s.winners.length > 1 ? 'tie' : 'wins'} with ${best}.`); }
function next(s) { refillAll(s); if (done(s)) return finish(s); let k = 0; do { s.turn = (s.turn + 1) % s.players.length; k++; } while (!s.hands[s.players[s.turn]].length && k <= s.players.length); if (!s.hands[s.players[s.turn]].length) finish(s); }
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  if (a.type !== 'ask') throw new Error('Ask someone for a rank.');
  const from = a.from; const r = a.rank;
  if (from === p || !s.players.includes(from)) throw new Error('Ask someone else.');
  if (!s.hands[from].length) throw new Error(`${from} has no cards.`);
  if (!s.hands[p].some((c) => c.r === r)) throw new Error('You can only ask for a rank you hold.');
  s.asks.push({ by: p, rank: r }); if (s.asks.length > 40) s.asks.shift();
  const got = s.hands[from].filter((c) => c.r === r); s.moveNo++;
  const rn = (L.RANK_NAME[r] || r) + 's';
  if (got.length) {
    s.hands[from] = s.hands[from].filter((c) => c.r !== r); s.hands[p].push(...got);
    s.last = { player: p, from, rank: r, got: got.length }; s.log.push(`${p} asked ${from} for ${rn} and got ${got.length}.`);
    books(s, p); refillAll(s); if (done(s)) return finish(s);
    if (!s.hands[p].length) next(s); return;
  }
  const c = s.pile.pop();
  s.last = { player: p, from, rank: r, got: 0, fished: !!c, lucky: c && c.r === r };
  s.log.push(`${p} asked ${from} for ${rn}: go fish!${c && c.r === r ? ' Lucky draw.' : ''}`);
  if (c) { s.hands[p].push(c); s.drawnId = c.id; books(s, p); }
  if (done(s)) return finish(s);
  if (c && c.r === r && s.hands[p].length) return;
  next(s);
}
function view(s, p) {
  return { type: s.type, players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), books: s.books, pileCount: s.pile.length, asks: s.asks.slice(-12), drawnId: s.drawnId, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Go Fish', minPlayers: 2, maxPlayers: 6, create, move, view, summary: (s) => `Books: ${s.players.map((p) => `${p} ${s.books[p].length}`).join(', ')}`, turnMessage: (s) => (s.last && s.last.from ? `${s.last.player} asked ${s.last.from} for ${L.RANK_NAME[s.last.rank] || s.last.rank}s. ` : '') + 'Your turn in Go Fish.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.books[p].length])), lowWins: false }) };
