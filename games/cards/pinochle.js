'use strict';
// Partnership Pinochle, four players (partners across), 48 cards: two each of 9, J, Q, K, 10, A in
// every suit. Card order A, 10, K, Q, J, 9. Twelve cards each.
// Bid how many points your team will make (meld plus counters), from 20 up; a pass is final. If all pass,
// the dealer is stuck at 20. The high bidder names trump. Then everyone's meld is shown and scored:
//   Run in trump (A 10 K Q J) 15 · royal marriage (K Q of trump) 4 · marriage (K Q of another suit) 2
//   Pinochle (Q♠ J♦) 4 · double pinochle 30 · nine of trump 1 · aces around 10 · kings 8 · queens 6 · jacks 4
// Play: follow suit and beat the winning card if you can; if you can't follow, trump (beating any trump
// already played if you can). Of two identical cards, the first played wins. Counters: every ace, ten and
// king taken is 1 point, and the last trick 1 more (25 in all).
// If the bidders' meld plus counters reach the bid they score it; otherwise they lose the bid. The
// defenders always score theirs. First team to the target.
const L = require('../lib');
const POWER = { 14: 6, 10: 5, 13: 4, 12: 3, 11: 2, 9: 1 };
const RANKS = [9, 11, 12, 13, 10, 14];
function deck() { const d = []; let id = 0; for (const s of ['S', 'H', 'D', 'C']) for (const r of RANKS) for (let i = 0; i < 2; i++) d.push({ id: id++, r, s }); return L.shuffle(d); }
function meld(hand, trump) {
  const n = (r, s) => hand.filter((c) => c.r === r && c.s === s).length;
  const parts = [];
  if (trump) {
    const runs = Math.min(n(14, trump), n(10, trump), n(13, trump), n(12, trump), n(11, trump));
    if (runs) parts.push([`Run${runs > 1 ? ' ×2' : ''}`, 15 * runs]);
    const royal = Math.min(n(13, trump) - runs, n(12, trump) - runs);
    if (royal > 0) parts.push([`Royal marriage${royal > 1 ? ' ×2' : ''}`, 4 * royal]);
    const dix = n(9, trump); if (dix) parts.push([`Nine of trump${dix > 1 ? ' ×2' : ''}`, dix]);
  }
  for (const s of ['S', 'H', 'D', 'C']) if (s !== trump) { const m = Math.min(n(13, s), n(12, s)); if (m) parts.push([`Marriage ${L.SUIT_NAME[s]}${m > 1 ? ' ×2' : ''}`, 2 * m]); }
  const pin = Math.min(n(12, 'S'), n(11, 'D')); if (pin === 2) parts.push(['Double pinochle', 30]); else if (pin === 1) parts.push(['Pinochle', 4]);
  for (const [r, name, v] of [[14, 'Aces', 10], [13, 'Kings', 8], [12, 'Queens', 6], [11, 'Jacks', 4]]) {
    const k = Math.min(...['S', 'H', 'D', 'C'].map((s) => n(r, s))); if (k) parts.push([`${name} around${k > 1 ? ' ×2' : ''}`, v * k]);
  }
  return { parts, total: parts.reduce((a, x) => a + x[1], 0) };
}
const counters = (cards) => cards.filter((c) => c.r === 14 || c.r === 10 || c.r === 13).length;
const TARGETS = ['100', '150', '250'];
function create(players, opts = {}) {
  if (players.length !== 4) throw new Error('Pinochle is for four players in two partnerships.');
  const t = String((opts.rules || {}).target || '150');
  const s = { type: 'pinochle', players: [...players], teams: [[players[0], players[2]], [players[1], players[3]]], rules: { target: TARGETS.includes(t) ? t : '150' }, scores: Object.fromEntries(players.map((p) => [p, 0])), dealer: L.rand(4), handNo: 0, history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  const d = deck(); s.hands = {}; s.players.forEach((p, i) => { s.hands[p] = d.slice(i * 12, i * 12 + 12); });
  s.phase = 'bid'; s.bids = {}; s.passed = {}; s.high = null; s.trump = null; s.melds = null; s.trick = []; s.lastTrick = null;
  s.taken = Object.fromEntries(s.players.map((p) => [p, []])); s.turn = (s.dealer + 1) % 4; s.lastTaker = null;
  s.log.push(`Hand ${s.handNo + 1}. Bidding starts at 20.`);
}
const teamOf = (s, p) => s.teams.find((t) => t.includes(p));
function power(s, c) { return POWER[c.r] + (c.s === s.trump ? 10 : 0); }
function winning(s, trick) { let b = trick[0]; for (const t of trick.slice(1)) { const x = t.card; const y = b.card; if ((x.s === y.s && POWER[x.r] > POWER[y.r]) || (x.s === s.trump && y.s !== s.trump)) b = t; } return b; }
function legal(s, p) {
  const h = s.hands[p]; if (!s.trick.length) return h;
  const led = s.trick[0].card.s; const best = winning(s, s.trick).card;
  const follow = h.filter((c) => c.s === led);
  if (follow.length) {
    if (best.s === s.trump && led !== s.trump) return follow; // can't beat a trump with the suit led
    const beat = follow.filter((c) => POWER[c.r] > POWER[best.r]); return beat.length ? beat : follow;
  }
  const trumps = h.filter((c) => c.s === s.trump);
  if (trumps.length) { if (best.s === s.trump) { const beat = trumps.filter((c) => POWER[c.r] > POWER[best.r]); return beat.length ? beat : trumps; } return trumps; }
  return h;
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (s.phase === 'bid') {
    if (a.type === 'pass') {
      const others = s.players.filter((q) => q !== p && !s.passed[q]);
      if (!s.high && others.length === 0) throw new Error('Everyone else passed: you have to bid 20.');
      s.passed[p] = true; s.log.push(`${p} passed.`);
    } else if (a.type === 'bid') {
      const min = s.high ? s.high.bid + 1 : 20; const b = Number(a.bid);
      if (!(b >= min && b <= 80)) throw new Error(`Bid at least ${min}.`);
      s.bids[p] = b; s.high = { p, bid: b }; s.log.push(`${p} bid ${b}.`);
    } else throw new Error('Bid or pass.');
    const still = s.players.filter((q) => !s.passed[q]);
    if (s.high && still.length === 1) { s.phase = 'trump'; s.turn = s.players.indexOf(s.high.p); s.log.push(`${s.high.p} wins the bid at ${s.high.bid}.`); return; }
    let i = s.turn; do { i = (i + 1) % 4; } while (s.passed[s.players[i]]); s.turn = i; return;
  }
  if (s.phase === 'trump') {
    if (a.type !== 'trump' || !['S', 'H', 'D', 'C'].includes(a.suit)) throw new Error('Name trump.');
    s.trump = a.suit; s.melds = Object.fromEntries(s.players.map((q) => [q, meld(s.hands[q], s.trump)]));
    s.log.push(`${p} names ${L.SUIT_NAME[a.suit]} trump. Meld: ${s.teams.map((t) => `${t.join(' & ')} ${t.reduce((x, q) => x + s.melds[q].total, 0)}`).join(', ')}.`);
    s.phase = 'play'; s.turn = s.players.indexOf(p); return;
  }
  if (a.type !== 'play') throw new Error('Play a card.');
  const c = s.hands[p].find((x) => x.id === a.cardId); if (!c) throw new Error("That card isn't in your hand.");
  if (!legal(s, p).includes(c)) throw new Error('Follow suit and beat the high card if you can; trump if you can\'t follow.');
  s.hands[p] = s.hands[p].filter((x) => x !== c); s.trick.push({ p, card: c }); s.last = { player: p, card: c };
  if (s.trick.length < 4) { s.turn = (s.turn + 1) % 4; return; }
  const w = winning(s, s.trick).p; s.taken[w].push(...s.trick.map((t) => t.card)); s.lastTrick = { cards: s.trick, winner: w }; s.trick = []; s.lastTaker = w;
  s.turn = s.players.indexOf(w);
  if (s.players.every((q) => !s.hands[q].length)) endHand(s);
}
function endHand(s) {
  const pts = {}; const notes = [];
  for (const t of s.teams) {
    const m = t.reduce((a, q) => a + s.melds[q].total, 0); const c = t.reduce((a, q) => a + counters(s.taken[q]), 0) + (t.includes(s.lastTaker) ? 1 : 0);
    let v = m + c; const bidders = t.includes(s.high.p);
    if (bidders && v < s.high.bid) { notes.push(`${t.join(' & ')} bid ${s.high.bid} and made ${v}: set, -${s.high.bid}`); v = -s.high.bid; }
    else notes.push(`${t.join(' & ')} meld ${m} + counters ${c} = ${v}`);
    for (const q of t) pts[q] = v;
  }
  for (const q of s.players) s.scores[q] += pts[q];
  s.history.push({ hand: s.handNo, note: notes.join('; ') + '.', results: Object.fromEntries(s.players.map((q) => [q, { points: pts[q], total: s.scores[q] }])) });
  s.log.push(notes.join('; ') + '.');
  const target = Number(s.rules.target); const over = s.teams.filter((t) => s.scores[t[0]] >= target);
  if (over.length) {
    // If both teams cross, the bidders win.
    const w = over.length === 1 ? over[0] : teamOf(s, s.high.p);
    s.status = 'finished'; s.winners = [...w]; s.log.push(`${w.join(' & ')} win!`); return;
  }
  s.handNo++; s.dealer = (s.dealer + 1) % 4; deal(s);
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function view(s, p) {
  const me = s.players.indexOf(p);
  return { type: 'pinochle', players: s.players, teams: s.teams, partner: s.players[(me + 2) % 4], rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, dealer: s.players[s.dealer], hand: s.hands[p] || [], bids: s.bids, passed: s.passed, high: s.high, trump: s.trump, melds: s.melds, myMeld: s.trump ? null : Object.fromEntries(['S', 'H', 'D', 'C'].map((x) => [x, meld(s.hands[p] || [], x).total])), trick: s.trick, lastTrick: s.lastTrick, legal: s.phase === 'play' && s.players[s.turn] === p ? legal(s, p).map((c) => c.id) : [], counters: Object.fromEntries(s.players.map((q) => [q, counters(s.taken[q])])), handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), scores: s.scores, history: s.history, handNo: s.handNo, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Pinochle', minPlayers: 4, maxPlayers: 4, sizes: [4], teamSizes: [4], teamsFor: (pl) => [[pl[0], pl[2]], [pl[1], pl[3]]], options: [{ id: 'target', label: 'Play to', choices: TARGETS, default: '150' }], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' & ')} won.` : `Pinochle hand ${s.handNo + 1}: ${s.teams.map((t) => `${t.join(' & ')} ${s.scores[t[0]]}`).join(', ')}`), turnMessage: (s) => (s.phase === 'bid' ? 'Your bid in Pinochle.' : s.phase === 'trump' ? 'Name trump in Pinochle.' : 'Your turn in Pinochle.'), finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), meld, POWER };
