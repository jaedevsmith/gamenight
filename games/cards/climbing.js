'use strict';
// Climbing games: Big Two and Thirteen (Tiến Lên). Beat the last play with a higher play of the same
// kind, or pass (and you're out of that trick). When everyone else passes, whoever played last leads
// anything. First to empty their hand wins the hand; everyone else takes a penalty point per card left.
// 2s are the highest rank. Low total after the last hand wins.
const L = require('../lib');

const RANKS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 2];
const rv = (c) => RANKS.indexOf(c.r);
const SUITS = { 'big-two': ['D', 'C', 'H', 'S'], thirteen: ['S', 'C', 'D', 'H'] };

function combos(type) {
  const sv = (c) => SUITS[type].indexOf(c.s);
  const key = (c) => rv(c) * 4 + sv(c);
  const top = (cs) => cs.reduce((a, c) => (key(c) > key(a) ? c : a));
  const sameRank = (cs) => cs.every((c) => c.r === cs[0].r);
  const consecutive = (vals) => { const s = [...vals].sort((a, b) => a - b); return s.every((x, i) => i === 0 || x === s[i - 1] + 1); };
  function classify(cs) {
    const n = cs.length;
    if (!n) return null;
    if (n <= 3 && sameRank(cs)) return { kind: ['single', 'pair', 'triple'][n - 1], n, power: key(top(cs)) };
    if (type === 'big-two') {
      if (n !== 5) return null;
      const vals = cs.map(rv); const flush = cs.every((c) => c.s === cs[0].s);
      const straight = !cs.some((c) => c.r === 2) && new Set(vals).size === 5 && consecutive(vals);
      const counts = {}; for (const c of cs) counts[c.r] = (counts[c.r] || 0) + 1;
      const groups = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      if (straight && flush) return { kind: 'five', n, tier: 5, power: key(top(cs)), name: 'straight flush' };
      if (groups[0][1] === 4) return { kind: 'five', n, tier: 4, power: rv({ r: Number(groups[0][0]) }), name: 'four of a kind' };
      if (groups[0][1] === 3 && groups[1][1] === 2) return { kind: 'five', n, tier: 3, power: rv({ r: Number(groups[0][0]) }), name: 'full house' };
      if (flush) return { kind: 'five', n, tier: 2, power: key(top(cs)), name: 'flush' };
      if (straight) return { kind: 'five', n, tier: 1, power: key(top(cs)), name: 'straight' };
      return null;
    }
    // Thirteen.
    if (n === 4 && sameRank(cs)) return { kind: 'quad', n, power: rv(cs[0]) };
    if (n >= 3 && !cs.some((c) => c.r === 2) && new Set(cs.map(rv)).size === n && consecutive(cs.map(rv))) return { kind: 'seq', n, power: key(top(cs)) };
    if (n >= 6 && n % 2 === 0 && !cs.some((c) => c.r === 2)) {
      const byR = {}; for (const c of cs) (byR[c.r] = byR[c.r] || []).push(c);
      const rs = Object.keys(byR).map(Number);
      if (rs.every((r) => byR[r].length === 2) && consecutive(rs.map((r) => rv({ r })))) return { kind: 'dseq', n, power: key(top(cs)) };
    }
    return null;
  }
  // Does play b beat a?
  function beats(b, a) {
    if (!a) return true;
    if (type === 'big-two') {
      if (b.kind !== a.kind || b.n !== a.n) return false;
      if (b.kind === 'five' && b.tier !== a.tier) return b.tier > a.tier;
      return b.power > a.power;
    }
    // Thirteen bombs: a quad or 3+ pair run beats a single 2; a quad or 4+ pair run beats a pair of 2s.
    if (a.kind === 'single' && a.power >= 48 && (b.kind === 'quad' || (b.kind === 'dseq' && b.n >= 6))) return true;
    if (a.kind === 'pair' && a.power >= 48 && (b.kind === 'quad' || (b.kind === 'dseq' && b.n >= 8))) return true;
    if (b.kind !== a.kind || b.n !== a.n) return false;
    return b.power > a.power;
  }
  return { classify, beats, key, sv };
}

function make(type) {
  const C = combos(type);
  const NAME = type === 'big-two' ? 'Big Two' : 'Thirteen';
  const lowest = type === 'big-two' ? (c) => c.r === 3 && c.s === 'D' : (c) => c.r === 3 && c.s === 'S';
  const options = [{ id: 'hands', label: 'Hands', choices: ['1', '3', '5'], default: '3' }];
  function create(players, opts = {}) {
    if (players.length < 2 || players.length > 4) throw new Error(`${NAME} is for 2 to 4 players.`);
    const h = String((opts.rules || {}).hands || '3');
    const s = { type, players: [...players], rules: { hands: options[0].choices.includes(h) ? h : '3' }, scores: Object.fromEntries(players.map((p) => [p, 0])), handNo: 0, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
    deal(s, null); return s;
  }
  function deal(s, winner) {
    const d = L.shuffle(L.deck());
    s.hands = {}; for (const p of s.players) s.hands[p] = d.splice(0, 13);
    s.trick = null; s.passed = {}; s.first = winner === null;
    if (winner === null) {
      // Whoever holds the lowest card leads. With fewer than four players it might not be dealt: then the lowest dealt card.
      let best = null; for (const p of s.players) for (const c of s.hands[p]) if (!best || C.key(c) < C.key(best.c)) best = { p, c };
      s.turn = s.players.indexOf(best.p); s.mustLead = best.c.id;
    } else { s.turn = s.players.indexOf(winner); s.mustLead = null; }
    s.log.push(`Hand ${s.handNo + 1} dealt.`);
  }
  const nextActive = (s, i) => { for (let k = 1; k <= s.players.length; k++) { const j = (i + k) % s.players.length; if (!s.passed[s.players[j]]) return j; } return i; };
  function endHand(s, w) {
    const pts = {};
    for (const p of s.players) { const n = s.hands[p].length; pts[p] = type === 'big-two' ? n * (n === 13 ? 3 : n >= 10 ? 2 : 1) : n; s.scores[p] += pts[p]; }
    s.history.push({ hand: s.handNo, winner: w, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p], total: s.scores[p], left: s.hands[p].length }])) });
    s.log.push(`${w} went out first. ${s.players.filter((p) => p !== w).map((p) => `${p} +${pts[p]}`).join(', ')}.`);
    if (s.handNo + 1 >= Number(s.rules.hands)) { const low = Math.min(...Object.values(s.scores)); s.status = 'finished'; s.winners = s.players.filter((p) => s.scores[p] === low); s.log.push(`${s.winners.join(' and ')} win${s.winners.length > 1 ? '' : 's'} with ${low}.`); return; }
    s.handNo++; deal(s, w);
  }
  function move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
    if (a.type === 'pass') {
      if (!s.trick) throw new Error("You're leading: play something.");
      s.passed[p] = true; s.moveNo++; s.log.push(`${p} passed.`); s.last = { player: p, passed: true };
      const left = s.players.filter((q) => !s.passed[q]);
      if (left.length === 1 || (left.length === 0)) {
        const lead = s.trick.by; s.trick = null; s.passed = {}; s.turn = s.players.indexOf(lead); s.log.push(`Everyone passed. ${lead} leads.`);
      } else s.turn = nextActive(s, s.turn);
      return;
    }
    if (a.type !== 'play') throw new Error('Play cards or pass.');
    const ids = a.cardIds || [];
    const cards = ids.map((id) => s.hands[p].find((c) => c.id === id));
    if (!cards.length || cards.some((c) => !c) || new Set(ids).size !== ids.length) throw new Error('Pick cards from your hand.');
    const combo = C.classify(cards);
    if (!combo) throw new Error(type === 'big-two' ? 'Play a single, pair, three of a kind or a five-card poker hand.' : 'Play a single, pair, triple, four of a kind, a run of 3+, or a run of pairs.');
    if (s.mustLead !== null && !ids.includes(s.mustLead)) throw new Error('The first play has to include the lowest card.');
    if (s.trick && !C.beats(combo, s.trick.combo)) throw new Error(`That doesn't beat the ${s.trick.combo.name || s.trick.combo.kind}.`);
    s.hands[p] = s.hands[p].filter((c) => !cards.includes(c)); s.mustLead = null; s.moveNo++;
    s.trick = { combo, cards: [...cards].sort((x, y) => C.key(x) - C.key(y)), by: p };
    s.last = { player: p, cards }; s.log.push(`${p} played ${cards.length} card${cards.length > 1 ? 's' : ''}.`);
    if (!s.hands[p].length) return endHand(s, p);
    s.turn = nextActive(s, s.turn);
    if (s.turn === s.players.indexOf(p)) { s.trick = null; s.passed = {}; }
  }
  const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
  function view(s, p) {
    return { type, players: s.players, rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], trick: s.trick, passed: s.passed, mustLead: s.players[s.turn] === p ? s.mustLead : null, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), scores: s.scores, history: s.history, handNo: s.handNo, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
  }
  return { name: NAME, minPlayers: 2, maxPlayers: 4, options, create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `${NAME}, hand ${s.handNo + 1}: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`), turnMessage: () => `Your turn in ${NAME}.`, finalScores: (s) => ({ scores: { ...s.scores }, lowWins: true }), climb: C };
}
module.exports = { 'big-two': make('big-two'), thirteen: make('thirteen'), combos, RANKS };
