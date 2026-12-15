'use strict';
// Thirty-One (Scat), 2 to 7. Three cards each; your score is your best suit total (aces 11, faces 10).
// On your turn take the stock or the top discard, then throw one away. Or, at the start of your turn,
// knock: everyone else gets one more turn, then the lowest hand loses a life (a knocker who ends up
// lowest loses two). Hitting exactly 31 ends
// the round at once and everyone else loses a life. Three lives each; last one standing wins.
const L = require('../lib');
const cv = (c) => (c.r === 14 ? 11 : Math.min(c.r, 10));
const score = (h) => Math.max(...['S', 'H', 'C', 'D'].map((s) => h.filter((c) => c.s === s).reduce((a, c) => a + cv(c), 0)));
function deal(s) {
  const d = L.shuffle(L.deck()); s.stock = d; s.hands = {};
  for (const p of alive(s)) s.hands[p] = d.splice(0, 3);
  s.discard = [d.pop()]; s.knocker = null; s.phase = 'draw'; s.left = null; s.took = null;
  s.turn = s.players.indexOf(alive(s)[s.roundNo % alive(s).length]);
}
const alive = (s) => s.players.filter((p) => s.lives[p] > 0);
function create(players) {
  if (players.length < 2 || players.length > 7) throw new Error('Thirty-One is for 2 to 7 players.');
  const s = { type: 'thirty-one', players: [...players], lives: Object.fromEntries(players.map((p) => [p, 3])), roundNo: 0, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function nextAlive(s) { do { s.turn = (s.turn + 1) % s.players.length; } while (s.lives[s.players[s.turn]] <= 0); }
function endRound(s, thirtyOne) {
  const ps = alive(s); const sc = Object.fromEntries(ps.map((p) => [p, score(s.hands[p])]));
  let losers;
  if (thirtyOne) losers = ps.filter((p) => p !== thirtyOne);
  else { const lo = Math.min(...ps.map((p) => sc[p])); losers = ps.filter((p) => sc[p] === lo); if (s.knocker && losers.includes(s.knocker) && losers.length === 1) { /* knocker loses alone */ } }
  // A knocker who ends up lowest loses two lives.
  for (const p of losers) s.lives[p] -= p === s.knocker && !thirtyOne ? 2 : 1;
  for (const p of losers) if (s.lives[p] < 0) s.lives[p] = 0;
  s.history.push({ round: s.roundNo, scores: sc, hands: Object.fromEntries(ps.map((p) => [p, s.hands[p]])), losers, thirtyOne, knocker: s.knocker, results: Object.fromEntries(ps.map((p) => [p, { points: sc[p], total: s.lives[p] }])) });
  s.log.push(thirtyOne ? `${thirtyOne} hit 31! Everyone else loses a life.` : `${losers.join(' and ')} had the lowest hand (${Math.min(...ps.map((p) => sc[p]))}) and ${losers.length > 1 ? 'lose' : 'loses'} a life.`);
  const left = alive(s);
  if (left.length <= 1) { s.status = 'finished'; s.winners = left.length ? left : losers; s.log.push(`${s.winners.join(' and ')} ${s.winners.length > 1 ? 'are' : 'is'} the last one standing.`); return; }
  s.roundNo++; deal(s);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  const hand = s.hands[p]; s.moveNo++;
  if (s.phase === 'draw') {
    if (a.type === 'knock') {
      if (s.knocker) throw new Error('Someone already knocked.');
      s.knocker = p; s.left = alive(s).length - 1; s.log.push(`${p} knocked! One more turn each.`); s.last = { player: p, knocked: true };
      nextAlive(s); return;
    }
    if (a.type === 'stock') { if (!s.stock.length) { const t = s.discard.pop(); s.stock = L.shuffle(s.discard); s.discard = [t]; } const c = s.stock.pop(); hand.push(c); s.took = null; s.drawn = c.id; }
    else if (a.type === 'discard') { const c = s.discard.pop(); hand.push(c); s.took = c; s.drawn = c.id; }
    else throw new Error('Take a card, or knock.');
    s.phase = 'toss'; return;
  }
  if (a.type !== 'toss') throw new Error('Throw a card away.');
  const c = hand.find((x) => x.id === a.cardId);
  if (!c) throw new Error('Pick a card to throw away.');
  if (s.took && c.id === s.took.id) throw new Error("You can't throw back the card you just picked up.");
  s.hands[p] = hand.filter((x) => x !== c); s.discard.push(c); s.phase = 'draw'; s.drawn = null;
  s.last = { player: p, tossed: c, took: s.took }; s.log.push(`${p} ${s.took ? 'took the discard' : 'drew'} and threw ${L.describe(c)}.`);
  if (score(s.hands[p]) === 31) return endRound(s, p);
  if (s.knocker) { s.left--; if (s.left <= 0) return endRound(s, null); }
  nextAlive(s);
  if (s.knocker && s.players[s.turn] === s.knocker) endRound(s, null);
}
function view(s, p) { return { type: s.type, players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, hand: (s.hands[p] || []), myScore: s.hands[p] ? score(s.hands[p]) : 0, top: s.discard[s.discard.length - 1] || null, stockCount: s.stock.length, knocker: s.knocker, lives: s.lives, drawn: s.players[s.turn] === p ? s.drawn : null, history: s.history, roundNo: s.roundNo, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; }
module.exports = { name: 'Thirty-One', minPlayers: 2, maxPlayers: 7, create, move, view, summary: (s) => `Lives: ${s.players.map((p) => `${p} ${s.lives[p]}`).join(', ')}`, turnMessage: () => 'Your turn in Thirty-One.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: { ...s.lives }, lowWins: false }), score };
