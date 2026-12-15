'use strict';
// Gin Rummy for two. Ten cards each. Draw from the stock or take the top discard, then discard. Melds
// are sets of 3-4 of a rank or runs of 3+ in a suit (ace is low). Unmelded cards are deadwood (aces 1,
// faces 10). With 10 or less deadwood you may knock: the other player lays off what they can on your
// melds and the lower deadwood scores the difference. Knock with none (gin) for 25 more, and no layoffs.
// If the defender ties or beats the knocker, that's an undercut: 25 plus the difference to them.
// If the stock runs down to two cards, the hand is a wash. First to 100.
const L = require('../lib');
const M = require('./gin-rummy-melds');
const TARGETS = ['50', '100'];
function deal(s) {
  const d = L.shuffle(L.deck()); s.stock = d; s.hands = {}; for (const p of s.players) s.hands[p] = d.splice(0, 10);
  s.discard = [d.pop()]; s.phase = 'draw'; s.turn = (s.dealer + 1) % 2; s.drawn = null;
}
function create(players, opts = {}) {
  if (players.length !== 2) throw new Error('Gin Rummy is for two players.');
  const t = TARGETS.includes(String((opts.rules || {}).target)) ? Number(opts.rules.target) : 100;
  const s = { type: 'gin-rummy', players: [...players], rules: { target: t }, scores: Object.fromEntries(players.map((p) => [p, 0])), dealer: L.rand(2), handNo: 0, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function endHand(s, knocker, gin) {
  const def = s.players.find((p) => p !== knocker);
  const k = M.best(s.hands[knocker]); const d = M.best(s.hands[def]);
  const defDead = gin ? d.dead : M.layoff(k.melds, d.deadwood).reduce((a, c) => a + M.dv(c), 0);
  let winner; let pts; let how;
  if (gin) { winner = knocker; pts = 25 + defDead; how = 'gin'; }
  else if (defDead <= k.dead) { winner = def; pts = 25 + (k.dead - defDead); how = 'undercut'; }
  else { winner = knocker; pts = defDead - k.dead; how = 'knock'; }
  s.scores[winner] += pts;
  s.history.push({ hand: s.handNo, knocker, how, winner, kDead: k.dead, dDead: defDead, hands: { [knocker]: k, [def]: d }, results: Object.fromEntries(s.players.map((p) => [p, { points: p === winner ? pts : 0, total: s.scores[p] }])) });
  s.log.push(`${knocker} ${gin ? 'went gin' : `knocked with ${k.dead}`}. ${how === 'undercut' ? `${def} undercut!` : ''} ${winner} scores ${pts}.`);
  next(s, winner);
}
function next(s, winner) {
  if (winner && s.scores[winner] >= s.rules.target) { s.status = 'finished'; s.winners = [winner]; return; }
  s.handNo++; s.dealer = winner ? 1 - s.players.indexOf(winner) : 1 - s.dealer; deal(s);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  const hand = s.hands[p]; s.moveNo++;
  if (s.phase === 'draw') {
    if (a.type === 'stock') { const c = s.stock.pop(); hand.push(c); s.drawn = c.id; s.took = null; }
    else if (a.type === 'discard') { const c = s.discard.pop(); hand.push(c); s.drawn = c.id; s.took = c; }
    else throw new Error('Draw from the stock or the discard pile.');
    s.phase = 'discard'; return;
  }
  const c = hand.find((x) => x.id === a.cardId);
  if (!c) throw new Error('Pick a card to discard.');
  if (s.took && c.id === s.took.id) throw new Error("You can't throw back the card you just took.");
  const rest = hand.filter((x) => x !== c);
  if (a.type === 'knock' || a.type === 'gin') {
    const b = M.best(rest);
    if (b.dead > 10) throw new Error(`You need 10 or less deadwood to knock (you'd have ${b.dead}).`);
    s.hands[p] = rest; s.discard.push(c); return endHand(s, p, b.dead === 0);
  }
  if (a.type !== 'drop') throw new Error('Discard, knock or go gin.');
  s.hands[p] = rest; s.discard.push(c); s.phase = 'draw'; s.drawn = null;
  s.last = { player: p, discarded: c, tookDiscard: !!s.took };
  s.log.push(`${p} ${s.took ? `took the ${L.describe(s.took).replace('the ', '')} and ` : ''}threw the ${L.describe(c).replace('the ', '')}.`);
  if (s.stock.length <= 2) { s.history.push({ hand: s.handNo, how: 'wash', results: Object.fromEntries(s.players.map((q) => [q, { points: 0, total: s.scores[q] }])) }); s.log.push('The stock ran out: no score this hand.'); return next(s, null); }
  s.turn = 1 - s.turn;
}
function view(s, p) {
  const b = M.best(s.hands[p] || []);
  return { type: s.type, players: s.players, rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, hand: s.hands[p] || [], melds: b.melds.map((m) => m.map((c) => c.id)), dead: b.dead, top: s.discard[s.discard.length - 1] || null, stockCount: s.stock.length, drawn: s.players[s.turn] === p ? s.drawn : null, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), scores: s.scores, history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Gin Rummy', minPlayers: 2, maxPlayers: 2, options: [{ id: 'target', label: 'Play to', choices: TARGETS, default: '100' }], create, move, view, summary: (s) => s.players.map((p) => `${p} ${s.scores[p]}`).join(', '), turnMessage: () => 'Your turn in Gin Rummy.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }) };
