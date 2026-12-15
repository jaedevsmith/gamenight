'use strict';
// President, 3 to 7. Deal everything. The leader plays one card, a pair, three or four of a kind; each
// player in turn plays the same number of a higher rank or passes. When everyone passes, the last
// player to play leads again. 2s are high. First out is President, last is Scum. Next round the Scum
// hands over their two best cards and gets the President's two worst. Play 3 rounds (or 5); points:
// President most, Scum none.
const L = require('../lib');
const RANK = (r) => (r === 2 ? 15 : r); // 3 low ... A 14, 2 high
const ROUNDS = ['3 rounds', '5 rounds'];
function deal(s) {
  const d = L.shuffle(L.deck()); s.hands = Object.fromEntries(s.players.map((p) => [p, []])); d.forEach((c, i) => s.hands[s.players[i % s.players.length]].push(c));
  if (s.finish.length === s.players.length) {
    const pres = s.finish[0]; const scum = s.finish[s.finish.length - 1];
    const best = [...s.hands[scum]].sort((a, b) => RANK(b.r) - RANK(a.r)).slice(0, 2);
    const worst = [...s.hands[pres]].sort((a, b) => RANK(a.r) - RANK(b.r)).slice(0, 2);
    s.hands[scum] = s.hands[scum].filter((c) => !best.includes(c)).concat(worst);
    s.hands[pres] = s.hands[pres].filter((c) => !worst.includes(c)).concat(best);
    s.log.push(`${scum} hands ${pres} their two best cards and gets two back.`);
    s.turn = s.players.indexOf(scum);
  } else s.turn = s.players.findIndex((p) => s.hands[p].some((c) => c.r === 3 && c.s === 'C'));
  s.finish = []; s.table = null; s.passed = []; s.lastPlayer = null;
}
function create(players, opts = {}) {
  if (players.length < 3 || players.length > 7) throw new Error('President is for 3 to 7 players.');
  const r = ROUNDS.includes((opts.rules || {}).rounds) ? opts.rules.rounds : ROUNDS[0];
  const s = { type: 'president', players: [...players], rules: { rounds: r }, total: Number(r[0]), roundNo: 0, scores: Object.fromEntries(players.map((p) => [p, 0])), finish: [], titles: {}, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
const live = (s) => s.players.filter((p) => s.hands[p].length);
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function nextTurn(s) { const n = s.players.length; for (let k = 1; k <= n; k++) { const i = (s.turn + k) % n; const p = s.players[i]; if (s.hands[p].length && !s.passed.includes(p)) { s.turn = i; return; } } }
function clearTrick(s) {
  s.table = null; s.passed = [];
  const lead = s.lastPlayer; const n = s.players.length;
  let i = s.players.indexOf(lead);
  if (!s.hands[lead].length) { for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (s.hands[s.players[j]].length) { i = j; break; } } }
  s.turn = i;
}
function endRound(s) {
  const n = s.players.length;
  const pts = (k) => n - 1 - k;
  s.finish.forEach((p, k) => { s.scores[p] += pts(k); });
  s.titles = Object.fromEntries(s.finish.map((p, k) => [p, k === 0 ? 'President' : k === n - 1 ? 'Scum' : k === 1 && n > 3 ? 'Vice President' : k === n - 2 && n > 3 ? 'Vice Scum' : 'Citizen']));
  s.history.push({ round: s.roundNo, order: [...s.finish], results: Object.fromEntries(s.players.map((p) => [p, { points: pts(s.finish.indexOf(p)), total: s.scores[p], title: s.titles[p] }])) });
  s.log.push(`Round ${s.roundNo + 1}: ${s.finish[0]} is President, ${s.finish[n - 1]} is Scum.`);
  s.roundNo++;
  if (s.roundNo >= s.total) { const best = Math.max(...Object.values(s.scores)); s.status = 'finished'; s.winners = s.players.filter((p) => s.scores[p] === best); return; }
  deal(s);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (a.type === 'pass') {
    if (!s.table) throw new Error("You're leading: play something.");
    s.passed.push(p); s.last = { player: p, passed: true };
    const others = live(s).filter((q) => q !== s.lastPlayer && !s.passed.includes(q));
    if (!others.length) { s.log.push(`Everyone passed. ${s.lastPlayer} leads.`); clearTrick(s); return; }
    nextTurn(s); return;
  }
  if (a.type !== 'play') throw new Error('Play or pass.');
  const cards = [...new Set(a.cardIds || [])].map((id) => s.hands[p].find((c) => c.id === id));
  if (!cards.length || cards.some((c) => !c)) throw new Error('Pick cards from your hand.');
  if (cards.length > 4 || cards.some((c) => c.r !== cards[0].r)) throw new Error('Play one card or a set of the same rank.');
  if (s.table && (cards.length !== s.table.count || RANK(cards[0].r) <= RANK(s.table.rank))) throw new Error(`Beat the ${s.table.count > 1 ? `${s.table.count} ` : ''}${L.RANK_NAME[s.table.rank] || s.table.rank}${s.table.count > 1 ? 's' : ''} with ${s.table.count} of a higher rank, or pass.`);
  s.hands[p] = s.hands[p].filter((c) => !cards.includes(c));
  s.table = { count: cards.length, rank: cards[0].r, cards, by: p }; s.lastPlayer = p;
  s.last = { player: p, cards }; s.log.push(`${p} played ${cards.length > 1 ? `${cards.length} ` : 'a '}${L.RANK_NAME[cards[0].r] || cards[0].r}${cards.length > 1 ? 's' : ''}.`);
  if (!s.hands[p].length) { s.finish.push(p); s.log.push(`${p} is out (${s.finish.length}).`); }
  if (live(s).length <= 1) { s.finish.push(...live(s)); return endRound(s); }
  // A 2 (the top card) or a play nobody can follow clears the trick.
  if (cards[0].r === 2) { clearTrick(s); return; }
  nextTurn(s);
  if (s.players[s.turn] === p && !s.hands[p].length) clearTrick(s);
}
function view(s, p) { return { type: s.type, players: s.players, rules: s.rules, total: s.total, roundNo: s.roundNo, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], table: s.table, passed: s.passed, finish: s.finish, titles: s.titles, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), scores: s.scores, history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; }
module.exports = { name: 'President', minPlayers: 3, maxPlayers: 7, options: [{ id: 'rounds', label: 'Length', choices: ROUNDS, default: ROUNDS[0] }], create, move, view, summary: (s) => `Round ${Math.min(s.roundNo + 1, s.total)} of ${s.total}. ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`, turnMessage: () => 'Your turn in President.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), RANK };
