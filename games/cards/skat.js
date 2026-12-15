'use strict';
// Skat, 3 players. 32 cards (7 to ace). Ten each and two face down (the skat).
// Bidding uses game values 18, 20, 22, 23, 24, 27, 30 ... Middlehand calls to forehand (left of the
// dealer), who holds or passes; then the dealer calls to whoever is left. The winner is the declarer and
// plays alone against the other two. If both others pass, forehand may play at 18 (or the deal is thrown in).
// The declarer either picks up the skat and discards two, or plays hand (skat unseen, +1). Then they name
// the game:
//   Suit (♦ 9, ♥ 10, ♠ 11, ♣ 12) or Grand (24): the four jacks are the top trumps (♣ ♠ ♥ ♦), then in a suit
//   game the named suit A 10 K Q 9 8 7. Value = base × (matadors + 1 + hand + schneider + schwarz).
//   Null: no trumps, A K Q J 10 9 8 7 order, and the declarer must lose every trick. 23, or 35 hand.
// Card points: ace 11, ten 10, king 4, queen 3, jack 2 (120 in all). The declarer needs 61. Schneider: 90+
// (or 30 or less); schwarz: every trick. If the game is worth less than the bid, it's lost.
// A win scores the game value; a loss costs double. Play a set number of rounds; most points wins.
const L = require('../lib');
const BIDS = [18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60, 63, 66, 70, 72, 77, 80, 81, 84, 88, 90, 96, 99, 100, 108, 110, 117, 120, 121, 126, 130, 132, 135, 140, 143, 144, 150, 153, 154, 156, 160, 162, 165, 168, 170, 176, 180, 187, 192, 198, 204, 216, 240, 264];
const BASE = { D: 9, H: 10, S: 11, C: 12, G: 24 };
const PTS = { 14: 11, 10: 10, 13: 4, 12: 3, 11: 2 };
const JACKS = ['C', 'S', 'H', 'D'];
const SUIT_ORDER = [14, 10, 13, 12, 9, 8, 7];
const NULL_ORDER = [14, 13, 12, 11, 10, 9, 8, 7];
function deck() { const d = []; let id = 0; for (const s of ['C', 'S', 'H', 'D']) for (const r of [7, 8, 9, 10, 11, 12, 13, 14]) d.push({ id: id++, r, s }); return L.shuffle(d); }
// Which suit a card follows as, given the game.
const eff = (c, g) => (g !== 'N' && c.r === 11 ? 'T' : g !== 'N' && g !== 'G' && c.s === g ? 'T' : c.s);
function rank(c, g) {
  if (g === 'N') return 8 - NULL_ORDER.indexOf(c.r);
  if (c.r === 11) return 100 - JACKS.indexOf(c.s);
  return 10 - SUIT_ORDER.indexOf(c.r) + (eff(c, g) === 'T' ? 50 : 0);
}
function matadors(cards, g) {
  const seq = [...JACKS.map((s) => ({ r: 11, s })), ...(g === 'G' ? [] : SUIT_ORDER.map((r) => ({ r, s: g })))];
  const has = (x) => cards.some((c) => c.r === x.r && c.s === x.s);
  const withIt = has(seq[0]); let n = 0;
  for (const x of seq) { if (has(x) === withIt) n++; else break; }
  return { n, with: withIt };
}
const ROUNDS = ['3', '6', '9'];
function create(players, opts = {}) {
  if (players.length !== 3) throw new Error('Skat is for exactly three players.');
  const r = String((opts.rules || {}).rounds || '6');
  const s = { type: 'skat', players: [...players], rules: { rounds: ROUNDS.includes(r) ? r : '6' }, scores: Object.fromEntries(players.map((p) => [p, 0])), dealer: L.rand(3), round: 0, history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  const d = deck(); s.hands = {}; for (const p of s.players) s.hands[p] = d.splice(0, 10); s.skat = d;
  const fore = (s.dealer + 1) % 3; const mid = (s.dealer + 2) % 3;
  s.phase = 'bid'; s.bid = 0; s.stage = 1; s.speaker = mid; s.listener = fore; s.turn = mid; s.passed = {};
  s.declarer = null; s.game = null; s.hand = false; s.trick = []; s.lastTrick = null; s.taken = Object.fromEntries(s.players.map((p) => [p, []]));
  s.log.push(`Round ${s.round + 1}. ${s.players[mid]} calls to ${s.players[fore]}.`);
}
const nextBid = (s) => BIDS.find((b) => b > s.bid);
function bidMove(s, i, a) {
  const p = s.players[i];
  if (s.stage === 3) { // forehand alone after two passes
    if (a.type === 'play18') { s.bid = 18; return declare(s, i); }
    if (a.type === 'pass') { s.log.push('Everyone passed: the cards are thrown in.'); s.history.push({ round: s.round, note: 'Thrown in.', results: Object.fromEntries(s.players.map((q) => [q, { points: 0, total: s.scores[q] }])) }); return nextRound(s); }
    throw new Error('Play at 18 or pass.');
  }
  if (i === s.speaker) {
    if (a.type === 'bid') { const b = Number(a.bid); if (!(BIDS.includes(b) && b > s.bid)) throw new Error(`Bid ${nextBid(s)} or more.`); s.bid = b; s.log.push(`${p}: ${b}?`); s.turn = s.listener; return; }
    if (a.type !== 'pass') throw new Error('Bid or pass.');
    s.passed[i] = true; s.log.push(`${p} passes.`); return afterStage(s, s.listener);
  }
  if (a.type === 'hold') { s.log.push(`${p}: yes.`); s.turn = s.speaker; return; }
  if (a.type !== 'pass') throw new Error('Hold or pass.');
  s.passed[i] = true; s.log.push(`${p} passes.`); return afterStage(s, s.speaker);
}
function afterStage(s, survivor) {
  if (s.stage === 1) {
    s.stage = 2; s.speaker = s.dealer; s.listener = survivor; s.turn = s.speaker;
    s.log.push(`${s.players[s.dealer]} calls to ${s.players[survivor]}.`); return;
  }
  // Stage 2 over.
  if (s.bid === 0) {
    const fore = (s.dealer + 1) % 3;
    if (s.passed[fore]) { s.log.push('Everyone passed: the cards are thrown in.'); s.history.push({ round: s.round, note: 'Thrown in.', results: Object.fromEntries(s.players.map((q) => [q, { points: 0, total: s.scores[q] }])) }); return nextRound(s); }
    if (survivor === fore) { s.stage = 3; s.turn = fore; return; }
    s.bid = 18;
  }
  declare(s, survivor);
}
function declare(s, i) { s.declarer = i; s.phase = 'skat'; s.turn = i; s.log.push(`${s.players[i]} is the declarer at ${s.bid}.`); }
function score(s) {
  const d = s.players[s.declarer]; const g = s.game; const all = [...s.hands[d], ...s.taken[d]]; void all;
  const dTricks = s.taken[d].length / 3; const totalTricks = 10;
  let won; let value; let note;
  if (g === 'N') {
    value = s.hand ? 35 : 23; won = dTricks === 0;
    note = `Null${s.hand ? ' hand' : ''}: ${won ? 'no tricks taken' : 'took a trick'}.`;
  } else {
    const pts = [...s.taken[d], ...s.skat].reduce((a, c) => a + (PTS[c.r] || 0), 0);
    const m = matadors([...s.origHand, ...s.skat], g);
    const schneider = pts >= 90 || pts <= 30; const schwarz = dTricks === totalTricks || dTricks === 0;
    const mult = m.n + 1 + (s.hand ? 1 : 0) + (schneider ? 1 : 0) + (schwarz ? 1 : 0);
    value = BASE[g] * mult; won = pts >= 61;
    note = `${g === 'G' ? 'Grand' : `${L.SUIT_NAME[g]}`}${s.hand ? ' hand' : ''}, ${m.with ? 'with' : 'without'} ${m.n}: ${pts} card points${schneider ? ', schneider' : ''}${schwarz ? ', schwarz' : ''}.`;
    if (value < s.bid) { won = false; note += ` Worth ${value}, less than the bid of ${s.bid}: overbid.`; value = BIDS.find((b) => b >= s.bid && b % BASE[g] === 0) || s.bid; }
  }
  const delta = won ? value : -2 * value;
  s.scores[d] += delta;
  s.history.push({ round: s.round, declarer: d, note: `${d}: ${note} ${won ? `Won ${value}.` : `Lost ${2 * value}.`}`, results: Object.fromEntries(s.players.map((q) => [q, { points: q === d ? delta : 0, total: s.scores[q] }])) });
  s.log.push(`${d} ${won ? 'wins' : 'loses'}: ${delta > 0 ? '+' : ''}${delta}.`);
  nextRound(s);
}
function nextRound(s) {
  s.round++;
  if (s.round >= Number(s.rules.rounds)) { const top = Math.max(...Object.values(s.scores)); s.status = 'finished'; s.winners = s.players.filter((p) => s.scores[p] === top); return; }
  s.dealer = (s.dealer + 1) % 3; deal(s);
}
function legal(s, p) {
  const h = s.hands[p]; if (!s.trick.length) return h;
  const led = eff(s.trick[0].card, s.game); const f = h.filter((c) => eff(c, s.game) === led); return f.length ? f : h;
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (s.phase === 'bid') return bidMove(s, s.turn, a);
  if (s.phase === 'skat') {
    s.origHand = [...s.hands[p]];
    if (a.type === 'hand') { s.hand = true; s.phase = 'game'; s.log.push(`${p} plays hand.`); return; }
    if (a.type === 'pickup') { s.hands[p].push(...s.skat); s.skat = []; s.phase = 'discard'; s.log.push(`${p} picks up the skat.`); return; }
    throw new Error('Pick up the skat or play hand.');
  }
  if (s.phase === 'discard') {
    const ids = a.cardIds || []; const cs = ids.map((id) => s.hands[p].find((c) => c.id === id));
    if (a.type !== 'discard' || cs.length !== 2 || cs.some((c) => !c) || cs[0] === cs[1]) throw new Error('Put two cards back in the skat.');
    s.hands[p] = s.hands[p].filter((c) => !cs.includes(c)); s.skat = cs; s.origHand = [...s.hands[p]]; s.phase = 'game'; return;
  }
  if (s.phase === 'game') {
    if (a.type !== 'game' || !['D', 'H', 'S', 'C', 'G', 'N'].includes(a.game)) throw new Error('Name the game.');
    if (a.game === 'N' && (s.hand ? 35 : 23) < s.bid) throw new Error(`Null is only worth ${s.hand ? 35 : 23}.`);
    s.game = a.game; s.phase = 'play'; s.turn = (s.dealer + 1) % 3;
    s.log.push(`${p} plays ${a.game === 'G' ? 'grand' : a.game === 'N' ? 'null' : L.SUIT_NAME[a.game]}${s.hand ? ' hand' : ''}.`); return;
  }
  if (a.type !== 'play') throw new Error('Play a card.');
  const c = s.hands[p].find((x) => x.id === a.cardId); if (!c) throw new Error("That card isn't in your hand.");
  if (!legal(s, p).includes(c)) throw new Error('Follow suit if you can (jacks count as trump).');
  s.hands[p] = s.hands[p].filter((x) => x !== c); s.trick.push({ p, card: c }); s.last = { player: p, card: c };
  if (s.trick.length < 3) { s.turn = (s.turn + 1) % 3; return; }
  const led = eff(s.trick[0].card, s.game); let best = s.trick[0];
  for (const t of s.trick.slice(1)) { const e = eff(t.card, s.game); const be = eff(best.card, s.game); if ((e === be && rank(t.card, s.game) > rank(best.card, s.game)) || (e === 'T' && be !== 'T')) best = t; }
  void led;
  s.taken[best.p].push(...s.trick.map((t) => t.card)); s.lastTrick = { cards: s.trick, winner: best.p }; s.trick = []; s.turn = s.players.indexOf(best.p);
  const d = s.players[s.declarer];
  if (s.game === 'N' && best.p === d) { for (const q of s.players) s.hands[q] = []; }
  if (s.players.every((q) => !s.hands[q].length)) score(s);
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function view(s, p) {
  const i = s.players.indexOf(p); const mine = s.status === 'active' && s.turn === i;
  return {
    type: 'skat', players: s.players, rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, stage: s.stage,
    dealer: s.players[s.dealer], hand: s.hands[p] || [], bid: s.bid, nextBid: nextBid(s), speaker: s.players[s.speaker], listener: s.players[s.listener],
    declarer: s.declarer === null ? null : s.players[s.declarer], game: s.game, playHand: s.hand, skat: s.phase === 'discard' && mine ? s.skat : null,
    trick: s.trick, lastTrick: s.lastTrick, legal: mine && s.phase === 'play' ? legal(s, p).map((c) => c.id) : [],
    cardPoints: Object.fromEntries(s.players.map((q) => [q, s.taken[q].reduce((a, c) => a + (PTS[c.r] || 0), 0)])),
    handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), scores: s.scores, round: s.round, history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8),
  };
}
module.exports = { name: 'Skat', minPlayers: 3, maxPlayers: 3, options: [{ id: 'rounds', label: 'Rounds', choices: ROUNDS, default: '6' }], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Skat round ${s.round + 1}: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`), turnMessage: () => 'Your turn in Skat.', finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), BIDS, BASE, matadors, rank, eff, PTS };
