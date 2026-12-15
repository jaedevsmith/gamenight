'use strict';
// Old Maid, 2 to 8. One queen is taken out, leaving a lone Old Maid. Deal everything and throw away
// pairs. Take turns drawing a card, unseen, from the player on your left; pair it up if you can.
// Whoever is left holding the Old Maid loses; everyone else wins.
const L = require('../lib');
function pairOff(s, p) { const h = s.hands[p]; const out = []; const by = new Map(); for (const c of h) { if (by.has(c.r)) { out.push(by.get(c.r), c); by.delete(c.r); } else by.set(c.r, c); } s.hands[p] = h.filter((c) => !out.includes(c)); return out.length / 2; }
function create(players) {
  if (players.length < 2 || players.length > 8) throw new Error('Old Maid is for 2 to 8 players.');
  const deck = L.shuffle(L.deck().filter((c) => !(c.r === 12 && c.s === 'C')));
  const s = { type: 'old-maid', players: [...players], hands: Object.fromEntries(players.map((p) => [p, []])), out: [], turn: L.rand(players.length), last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  deck.forEach((c, i) => s.hands[players[i % players.length]].push(c));
  for (const p of players) { pairOff(s, p); L.shuffle(s.hands[p]); }
  settle(s); return s;
}
const live = (s) => s.players.filter((p) => s.hands[p].length);
function settle(s) {
  for (const p of s.players) if (!s.hands[p].length && !s.out.includes(p)) { s.out.push(p); s.log.push(`${p} is out of cards and safe.`); }
  const left = live(s);
  if (left.length <= 1) { s.status = 'finished'; const maid = left[0]; s.winners = s.players.filter((p) => p !== maid); s.loser = maid; s.log.push(`${maid} is stuck with the Old Maid!`); return; }
  while (!s.hands[s.players[s.turn]].length) s.turn = (s.turn + 1) % s.players.length;
}
const source = (s) => { let i = s.turn; do { i = (i + 1) % s.players.length; } while (!s.hands[s.players[i]].length); return s.players[i]; };
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  if (a.type === 'shuffle') { L.shuffle(s.hands[p]); return; }
  if (a.type !== 'take') throw new Error('Pick a card from your neighbor.');
  const from = source(s); const i = a.index;
  if (!Number.isInteger(i) || i < 0 || i >= s.hands[from].length) throw new Error('Pick one of their cards.');
  const [c] = s.hands[from].splice(i, 1); s.hands[p].push(c);
  const pairs = pairOff(s, p);
  s.last = { player: p, from, paired: pairs > 0, cardId: pairs ? null : c.id }; s.moveNo++;
  s.log.push(`${p} took a card from ${from}${pairs ? ' and made a pair' : ''}.`);
  L.shuffle(s.hands[from]);
  s.turn = (s.turn + 1) % s.players.length; settle(s);
}
function view(s, p) { return { type: s.type, players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], from: s.status === 'active' ? source(s) : null, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), out: s.out, loser: s.loser || null, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; }
module.exports = { name: 'Old Maid', minPlayers: 2, maxPlayers: 8, create, move, view, summary: (s) => (s.status === 'finished' ? `${s.loser} got the Old Maid.` : `Cards: ${s.players.map((p) => `${p} ${s.hands[p].length}`).join(', ')}`), turnMessage: () => 'Your pick in Old Maid.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, p === s.loser ? 0 : 1])), lowWins: false }) };
