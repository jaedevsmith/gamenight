'use strict';
// Cheat (also called BS), 2 to 8. Deal the whole deck. Players take turns laying one to four cards face
// down and saying they're the next rank in order (aces, then 2s, 3s ... kings, then aces again). You can
// lie. The next player can call "Cheat!" before playing: if the cards weren't all that rank, the liar
// picks up the whole pile; if they were, the caller does. First to get rid of every card (and survive
// the call) wins.
const L = require('../lib');
const ORDER = [14, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const rn = (r) => (L.RANK_NAME[r] || String(r)).replace(/^./, (x) => x.toUpperCase());
function create(players) {
  if (players.length < 2 || players.length > 8) throw new Error('Cheat is for 2 to 8 players.');
  const d = L.shuffle(L.deck()); const s = { type: 'cheat', players: [...players], hands: Object.fromEntries(players.map((p) => [p, []])), pile: [], step: 0, claim: null, turn: L.rand(players.length), last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  d.forEach((c, i) => s.hands[players[i % players.length]].push(c));
  s.log.push(`${players[s.turn]} starts with aces.`);
  return s;
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
const need = (s) => ORDER[s.step % 13];
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (a.type === 'call') {
    if (!s.claim || s.claim.by === p) throw new Error('Nothing to call.');
    const honest = s.claim.cards.every((c) => c.r === s.claim.rank);
    const loser = honest ? p : s.claim.by;
    s.hands[loser].push(...s.pile);
    s.last = { player: p, called: s.claim.by, honest, shown: s.claim.cards, took: s.pile.length, loser };
    s.log.push(`${p} called Cheat on ${s.claim.by}: ${honest ? 'it was true!' : 'caught!'} ${loser} picks up ${s.pile.length}.`);
    s.pile = []; const by = s.claim.by; s.claim = null;
    if (honest && !s.hands[by].length) { s.status = 'finished'; s.winners = [by]; s.log.push(`${by} wins!`); return; }
    return; // the caller still plays this turn
  }
  if (a.type !== 'play') throw new Error('Play cards, or call Cheat.');
  // An unchallenged last play wins once the next player plays.
  if (s.claim && !s.hands[s.claim.by].length) { s.status = 'finished'; s.winners = [s.claim.by]; s.log.push(`Nobody called it: ${s.claim.by} wins!`); return; }
  const ids = [...new Set(a.cardIds || [])];
  if (ids.length < 1 || ids.length > 4) throw new Error('Play one to four cards.');
  const cards = ids.map((id) => s.hands[p].find((c) => c.id === id));
  if (cards.some((c) => !c)) throw new Error("Those aren't all your cards.");
  s.hands[p] = s.hands[p].filter((c) => !cards.includes(c));
  s.pile.push(...cards);
  s.claim = { by: p, rank: need(s), count: cards.length, cards };
  s.last = { player: p, played: cards.length, rank: need(s) };
  s.log.push(`${p}: "${cards.length} ${rn(need(s))}${cards.length > 1 ? 's' : ''}."`);
  s.step++;
  s.turn = (s.turn + 1) % s.players.length;
}
function view(s, p) { return { type: s.type, players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], need: need(s), claim: s.claim ? { by: s.claim.by, rank: s.claim.rank, count: s.claim.count } : null, pileCount: s.pile.length, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; }
module.exports = { name: 'Cheat', minPlayers: 2, maxPlayers: 8, create, move, view, summary: (s) => `Cards: ${s.players.map((p) => `${p} ${s.hands[p].length}`).join(', ')}`, turnMessage: (s) => (s.claim ? `${s.claim.by} said "${s.claim.count} ${rn(s.claim.rank)}s". ` : '') + 'Your turn in Cheat.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, -s.hands[p].length])), lowWins: false }), handCount: (s, p) => s.hands[p].length, tapNoun: 'card', ORDER };
