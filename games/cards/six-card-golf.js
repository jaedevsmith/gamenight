'use strict';
// Six-Card Golf, 2 to 6. Each player has six cards face down in two rows of three and turns two of them
// up. On your turn take the stock or the top discard and swap it for one of your six (the old one is
// discarded), or (stock only) throw it away and turn one of yours up. When someone has all six face up,
// everyone else gets one more turn. Score: aces 1, 2s minus 2, jacks and queens 10, kings 0, the rest
// face value; a matching pair in a column scores 0. Nine holes; low total wins.
const L = require('../lib');
const HOLES = ['3 holes', '9 holes'];
const pts = (c) => (c.r === 14 ? 1 : c.r === 2 ? -2 : c.r === 13 ? 0 : c.r > 10 ? 10 : c.r);
function handScore(cards) { let t = 0; for (let col = 0; col < 3; col++) { const a = cards[col]; const b = cards[col + 3]; if (a.r === b.r) continue; t += pts(a) + pts(b); } return t; }
function deal(s) {
  const d = L.shuffle(L.deck()); s.stock = d; s.grid = {}; s.up = {};
  for (const p of s.players) { s.grid[p] = d.splice(0, 6); s.up[p] = [false, false, false, false, false, false]; }
  s.discard = [d.pop()]; s.holeTurns = 0; s.phase = 'flip2'; s.flips = Object.fromEntries(s.players.map((p) => [p, 0])); s.closer = null; s.left = null; s.holding = null;
  s.turn = s.hole % s.players.length;
}
function create(players, opts = {}) {
  if (players.length < 2 || players.length > 6) throw new Error('Six-Card Golf is for 2 to 6 players.');
  const h = HOLES.includes((opts.rules || {}).holes) ? opts.rules.holes : HOLES[1];
  const s = { type: 'six-card-golf', players: [...players], rules: { holes: h }, holes: Number(h[0]), hole: 0, scores: Object.fromEntries(players.map((p) => [p, 0])), history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function waitingOn(s) { if (s.status !== 'active') return []; if (s.phase === 'flip2') return s.players.filter((p) => s.flips[p] < 2); return [s.players[s.turn]]; }
function endHole(s) {
  const res = {};
  for (const p of s.players) { const sc = handScore(s.grid[p]); s.scores[p] += sc; res[p] = { points: sc, total: s.scores[p] }; s.up[p] = s.up[p].map(() => true); }
  s.history.push({ hole: s.hole, grids: s.grid, results: res });
  s.log.push(`Hole ${s.hole + 1}: ${s.players.map((p) => `${p} ${res[p].points}`).join(', ')}.`);
  s.hole++;
  if (s.hole >= s.holes) { const lo = Math.min(...s.players.map((p) => s.scores[p])); s.status = 'finished'; s.winners = s.players.filter((p) => s.scores[p] === lo); s.log.push(`${s.winners.join(' and ')} ${s.winners.length > 1 ? 'tie' : 'wins'} with ${lo}.`); return; }
  deal(s);
}
function afterTurn(s, p) {
  s.moveNo++;
  // A hole can't go on forever: after 20 turns each, it ends where it stands.
  if (++s.holeTurns >= 20 * s.players.length) { s.log.push('That hole ran long: everyone turns their cards up.'); return endHole(s); }
  if (!s.closer && s.up[p].every(Boolean)) { s.closer = p; s.left = s.players.length - 1; s.log.push(`${p} has turned up all six. Last turn for everyone else.`); }
  else if (s.closer) s.left--;
  if (s.closer && s.left <= 0) return endHole(s);
  s.turn = (s.turn + 1) % s.players.length;
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (!waitingOn(s).includes(p)) throw new Error("It isn't your turn.");
  const i = a.index;
  if (s.phase === 'flip2') {
    if (a.type !== 'flip' || !(i >= 0 && i < 6) || s.up[p][i]) throw new Error('Turn up one of your face-down cards.');
    s.up[p][i] = true; s.flips[p]++;
    if (s.players.every((q) => s.flips[q] >= 2)) s.phase = 'draw';
    return;
  }
  if (s.phase === 'draw') {
    if (a.type === 'stock') { if (!s.stock.length) { const t = s.discard.pop(); s.stock = L.shuffle(s.discard); s.discard = [t]; } s.holding = s.stock.pop(); s.fromStock = true; s.phase = 'place'; return; }
    if (a.type === 'discard') { s.holding = s.discard.pop(); s.fromStock = false; s.phase = 'place'; return; }
    throw new Error('Take from the stock or the discard pile.');
  }
  if (a.type === 'swap') {
    if (!(i >= 0 && i < 6)) throw new Error('Pick one of your six cards.');
    const old = s.grid[p][i]; s.grid[p][i] = s.holding; s.up[p][i] = true; s.discard.push(old);
    s.last = { player: p, swapped: i, card: s.holding, threw: old }; s.log.push(`${p} swapped in ${L.describe(s.holding)}.`);
  } else if (a.type === 'toss') {
    if (!s.fromStock) throw new Error('A card from the discard pile has to go into your grid.');
    if (!(i >= 0 && i < 6) || s.up[p][i]) throw new Error('Turn up one of your face-down cards.');
    s.discard.push(s.holding); s.up[p][i] = true; s.last = { player: p, tossed: s.holding, flipped: i }; s.log.push(`${p} threw ${L.describe(s.holding)} away.`);
  } else throw new Error('Swap the card in, or throw it away and turn one up.');
  s.holding = null; s.phase = 'draw'; afterTurn(s, p);
}
function view(s, p) {
  const grids = Object.fromEntries(s.players.map((q) => [q, s.grid[q].map((c, i) => (s.up[q][i] ? c : null))]));
  const shown = (q) => { let t = 0; for (let col = 0; col < 3; col++) { const a = grids[q][col]; const b = grids[q][col + 3]; if (a && b && a.r === b.r) continue; if (a) t += pts(a); if (b) t += pts(b); } return t; };
  return { type: s.type, players: s.players, rules: s.rules, hole: s.hole, holes: s.holes, phase: s.phase, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), grids, showing: Object.fromEntries(s.players.map((q) => [q, shown(q)])), top: s.discard[s.discard.length - 1] || null, stockCount: s.stock.length, holding: s.players[s.turn] === p ? s.holding : null, fromStock: s.fromStock, closer: s.closer, scores: s.scores, history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Six-Card Golf', minPlayers: 2, maxPlayers: 6, options: [{ id: 'holes', label: 'Length', choices: HOLES, default: HOLES[1] }], create, move, view, summary: (s) => `Hole ${Math.min(s.hole + 1, s.holes)} of ${s.holes}. ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`, turnMessage: () => 'Your turn in Six-Card Golf.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: { ...s.scores }, lowWins: true }), pts, handScore };
