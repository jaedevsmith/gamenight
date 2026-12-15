'use strict';
// Claude for the layout solitaires (TriPeaks, Pyramid, Golf, Clock, Addiction, Black Hole, Elevens,
// Aces Up, Monte Carlo, Poker Squares). It only uses what's on screen: unknown cards (face down, in the
// stock, or coming next) are blanks it can't plan around. It searches the moves it can see for the line
// that clears the most, plays its first move, and only turns the stock (or redeals) when nothing helps.
//   Easy: any legal move, picked at random. Medium: the best next move. Hard: looks ahead.
const L = require('../games/race/layouts');
const S = L._specs;
const { handScore, LINES } = L._internals;
let blankId = -1;
const blank = () => ({ id: blankId--, r: -(1000 + Math.floor(Math.random() * 1e6)), s: '?' });
const top = (a) => a[a.length - 1];
const TERMINAL = new Set(['draw', 'deal', 'redeal']);

// ---- rebuild a board from the view ----
const R = {
  tripeaks: (v) => ({ peaks: v.peaks.map((c) => (c && c.up ? c : blank())), gone: v.peaks.map((c) => !c), stock: Array.from({ length: v.stock }, blank), waste: v.waste.slice(), cleared: v.score }),
  pyramid: (v) => ({ pyr: v.pyr.map((c) => c || blank()), gone: v.pyr.map((c) => !c), stock: Array.from({ length: v.stock }, blank), waste: v.waste.slice(), passes: 2 - v.passesLeft, cleared: v.score }),
  'golf-solitaire': (v) => ({ cols: v.cols.map((c) => c.slice()), stock: Array.from({ length: v.stock }, blank), waste: v.waste.slice(), cleared: v.score }),
  addiction: (v) => ({ grid: v.grid.slice(), redeals: v.redeals, seed: 1 }),
  'black-hole': (v) => ({ fans: v.fans.map((f) => f.slice()), hole: [...Array(v.inHole - 1).fill(blank()), v.hole] }),
  elevens: (v) => ({ grid: v.grid.slice(), stock: Array.from({ length: v.stock }, blank), removed: v.score }),
  'aces-up': (v) => ({ piles: v.piles.map((p) => p.slice()), stock: Array.from({ length: v.stock }, blank), discarded: v.score }),
  'monte-carlo': (v) => ({ grid: v.grid.slice(), stock: Array.from({ length: v.stock }, blank), removed: v.score }),
};
// ---- how good a position looks, beyond the score ----
const EXTRA = {
  tripeaks: (b) => b.peaks.reduce((s, c, i) => s + (!b.gone[i] && c.r < 0 && S.tripeaks.exposed(b, i) ? 0.6 : 0), 0),
  pyramid: () => 0,
  'golf-solitaire': () => 0,
  addiction: (b) => { let n = 0; b.grid.forEach((x, i) => { if (!x && i % 13 && b.grid[i - 1] && b.grid[i - 1].r === 13) n--; }); return n * 0.6; },
  'black-hole': () => 0,
  elevens: (b) => S.elevens.legal(b).length * 0.3,
  'aces-up': (b) => { let h = 0; b.piles.forEach((p) => { if (!p.length) h += 1.5; else { if (p[0].r === 1) h += 1; for (let i = 1; i < p.length; i++) if (p[i].s === p[i - 1].s && (p[i].r === 1 ? 14 : p[i].r) > (p[i - 1].r === 1 ? 14 : p[i - 1].r)) h -= 0.6; } }); return h; },
  'monte-carlo': (b) => S['monte-carlo'].legal(b).length * 0.2,
};
const BUDGET = { medium: 1, hard: 4000 };

function search(type, b0, level) {
  const spec = S[type]; const score = (b) => spec.score(b) + EXTRA[type](b);
  const start = score(b0);
  let best = { v: start, first: null }; let nodes = 0; const seen = new Set();
  const limit = BUDGET[level]; const t0 = Date.now();
  // Depth-first over the moves we can see; a stock turn or redeal ends a line (what comes is unknown).
  (function dfs(b, first, depth) {
    if (nodes++ > limit || (nodes % 64 === 0 && Date.now() - t0 > 300)) { nodes = limit + 1; return; }
    for (const a of spec.legal(b)) {
      if (TERMINAL.has(a.type)) continue;
      const nb = structuredClone(b);
      try { spec.move(nb, a); } catch (e) { continue; }
      const f = first || a; const v = score(nb) - depth * 0.001;
      if (v > best.v + 0.01) best = { v, first: f };
      if (level === 'medium') continue;
      const k = JSON.stringify(nb); if (seen.has(k)) continue; seen.add(k);
      dfs(nb, f, depth + 1);
      if (nodes > limit) return;
    }
  })(b0, null, 0);
  return best.first;
}

function pokerPlace(v, level) {
  const c = v.next; const empties = v.grid.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
  if (level === 'easy') return empties[Math.floor(Math.random() * empties.length)];
  // Score each line by its promise: pairs, trips, suits and runs kept alive, weighted by space left.
  const promise = (cards, n) => {
    if (n === 5) return handScore(cards);
    const real = cards.filter(Boolean); if (!real.length) return 2;
    const cnt = {}; for (const x of real) cnt[x.r] = (cnt[x.r] || 0) + 1; const g = Object.values(cnt).sort((a, b) => b - a);
    let p = g[0] === 4 ? 50 : g[0] === 3 ? (g[1] === 2 ? 25 : 12) : g[0] === 2 ? (g[1] === 2 ? 8 : 3.5) : 0;
    const suits = new Set(real.map((x) => x.s)); if (suits.size === 1) p = Math.max(p, 20 * (0.25 + real.length * 0.15));
    const rs = real.map((x) => x.r).sort((a, b) => a - b); if (g[0] === 1 && rs[rs.length - 1] - rs[0] <= 4) p = Math.max(p, 15 * (0.2 + real.length * 0.12));
    return p;
  };
  let best = empties[0]; let bv = -Infinity;
  for (const i of empties) {
    const g = v.grid.slice(); g[i] = c; let val = 0;
    for (const l of LINES) { if (!l.includes(i)) continue; const cards = l.map((k) => g[k]); val += promise(cards, cards.filter(Boolean).length) - promise(l.map((k) => v.grid[k]), l.filter((k) => v.grid[k]).length); }
    if (level === 'medium') val += Math.random() * 7;
    if (val > bv) { bv = val; best = i; }
  }
  return best;
}

function choose(view, me, level) {
  const v = view.mine; if (!v) return [{ type: 'finish' }];
  const type = v.game; const spec = S[type];
  if (view.myMoves >= 600) return [{ type: 'finish' }];
  if (type === 'clock-solitaire') return [{ type: 'flip' }, { type: 'finish' }];
  if (type === 'poker-squares') return v.next ? [{ type: 'place', cell: pokerPlace(v, level) }, { type: 'finish' }] : [{ type: 'finish' }];
  const b = R[type](v);
  const legal = spec.legal(b);
  const plays = legal.filter((a) => !TERMINAL.has(a.type));
  const terminal = legal.filter((a) => TERMINAL.has(a.type));
  const out = [];
  if (level === 'easy') { if (plays.length && Math.random() < 0.85) out.push(plays[Math.floor(Math.random() * plays.length)]); }
  else { const a = search(type, b, level); if (a) out.push(a); }
  out.push(...terminal);
  // Nothing better and the only plays left are sideways shuffles (Aces Up moves): take one before giving up.
  if (!terminal.length && plays.length) out.push(plays[0]);
  out.push({ type: 'finish' });
  return out;
}
module.exports = Object.fromEntries(Object.keys(S).map((k) => [k, { choose }]));
