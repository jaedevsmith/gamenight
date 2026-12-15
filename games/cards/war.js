'use strict';
// War for two. The deck is split. Each round you both flip your top card; the higher takes both.
// A tie is war: each puts three face down and one up, and the higher takes everything. Whoever has
// all the cards wins; after 300 rounds, whoever has more.
const L = require('../lib');
function create(players) {
  if (players.length !== 2) throw new Error('War is for two players.');
  const d = L.shuffle(L.deck());
  return { type: 'war', players: [...players], piles: { [players[0]]: d.slice(0, 26), [players[1]]: d.slice(26) }, flipped: {}, round: 0, last: null, status: 'active', winners: [], log: ['Flip when you\'re ready.'] };
}
const waitingOn = (s) => (s.status === 'active' ? s.players.filter((p) => !s.flipped[p]) : []);
function battle(s) {
  const [a, b] = s.players; const pot = []; const shown = [];
  let wars = 0;
  for (;;) {
    if (!s.piles[a].length || !s.piles[b].length) break;
    const ca = s.piles[a].shift(); const cb = s.piles[b].shift(); pot.push(ca, cb); shown.push([ca, cb]);
    if (ca.r !== cb.r) { const w = ca.r > cb.r ? a : b; s.piles[w].push(...L.shuffle(pot)); s.last = { winner: w, shown, wars, won: pot.length }; break; }
    wars++;
    for (let k = 0; k < 3; k++) { if (s.piles[a].length > 1) pot.push(s.piles[a].shift()); if (s.piles[b].length > 1) pot.push(s.piles[b].shift()); }
  }
  s.round++;
  if (s.last) s.log.push(`${s.last.winner} took ${s.last.won} card${s.last.won > 1 ? 's' : ''}${s.last.wars ? ` after ${s.last.wars > 1 ? `${s.last.wars} wars` : 'a war'}` : ''}.`);
  const out = s.players.find((p) => !s.piles[p].length);
  if (out || s.round >= 300) { const [x, y] = s.players; const w = out ? s.players.find((p) => p !== out) : s.piles[x].length > s.piles[y].length ? x : s.piles[y].length > s.piles[x].length ? y : null; s.status = 'finished'; s.winners = w ? [w] : []; s.log.push(w ? `${w} wins the war!` : 'A draw after 300 rounds.'); }
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (a.type !== 'flip') throw new Error('Flip your card.');
  if (s.flipped[p]) throw new Error('Waiting on the other player to flip.');
  s.flipped[p] = true;
  if (s.players.every((q) => s.flipped[q])) { s.flipped = {}; battle(s); }
}
function view(s) { return { type: s.type, players: s.players, waitingOn: waitingOn(s), turn: waitingOn(s)[0] || null, counts: Object.fromEntries(s.players.map((p) => [p, s.piles[p].length])), flipped: s.flipped, round: s.round, last: s.last, status: s.status, winners: s.winners, log: s.log.slice(-8) }; }
module.exports = { name: 'War', minPlayers: 2, maxPlayers: 2, create, move, view, summary: (s) => s.players.map((p) => `${p} ${s.piles[p].length}`).join(', '), turnMessage: () => 'Flip your card in War.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.piles[p].length])), lowWins: false }) };
