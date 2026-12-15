'use strict';
// Claude for the puzzle races. It plays from the screen: in Minesweeper it reasons about the numbers it
// can see, in Nonograms it solves line by line from the clues, and so on.
//   Easy: plays a little and slips or stops early. Medium: solid, but takes the long way round.
//   Hard: plays close to perfectly where the puzzle allows it.
const { clue, pegJumps, PEG_HOLES, g48slide, nb4, nb8 } = require('../games/race/puzzles')._internals;
const cache = new Map();
const remember = (k, v) => { if (cache.size > 300) cache.clear(); cache.set(k, v); return v; };

// ---------- Minesweeper ----------
function mines(v, level) {
  const { w, h } = v; const n = w * h; const c = v.cells; const mine = new Set(); const safe = new Set();
  const unk = (i) => c[i] === null || c[i] === 'f';
  for (let pass = 0; pass < 30; pass++) {
    let changed = false; const cons = [];
    for (let i = 0; i < n; i++) {
      if (typeof c[i] !== 'number') continue;
      const u = nb8(w, h, i).filter((k) => unk(k) && !mine.has(k) && !safe.has(k)); const left = c[i] - nb8(w, h, i).filter((k) => mine.has(k)).length;
      if (!u.length) continue;
      if (left === 0) { u.forEach((k) => safe.add(k)); changed = true; } else if (left === u.length) { u.forEach((k) => mine.add(k)); changed = true; } else cons.push({ u, left });
    }
    if (level === 'hard' && !changed) {
      // Subset rule: if one number's unknowns sit inside another's, the difference is decided.
      for (const a of cons) for (const b of cons) {
        if (a === b || a.u.length >= b.u.length || !a.u.every((k) => b.u.includes(k))) continue;
        const rest = b.u.filter((k) => !a.u.includes(k)); const d = b.left - a.left;
        if (d === 0) { rest.forEach((k) => safe.add(k)); changed = true; } else if (d === rest.length) { rest.forEach((k) => mine.add(k)); changed = true; }
      }
    }
    if (!changed) break;
  }
  const digs = [...safe].filter((k) => unk(k));
  if (digs.length && !(level === 'easy' && Math.random() < 0.15)) return { type: 'dig', cell: digs[0] };
  // A guess. Hard picks the square least likely to hide a mine.
  const cand = [...Array(n).keys()].filter((k) => unk(k) && !mine.has(k)); if (!cand.length) return null;
  if (level !== 'hard') return { type: 'dig', cell: cand[Math.floor(Math.random() * cand.length)] };
  const left = v.mines - mine.size; const free = cand.filter((k) => !nb8(w, h, k).some((j) => typeof c[j] === 'number'));
  const p = (k) => { const ps = nb8(w, h, k).filter((j) => typeof c[j] === 'number').map((j) => { const u = nb8(w, h, j).filter((q) => unk(q) && !safe.has(q)); const m = nb8(w, h, j).filter((q) => mine.has(q)).length; return (c[j] - m) / Math.max(1, u.filter((q) => !mine.has(q)).length); }); return ps.length ? Math.max(...ps) : left / Math.max(1, cand.length); };
  let best = cand[0]; let bp = 9; for (const k of cand) { const q = p(k) - (free.includes(k) && nb8(w, h, k).length < 8 ? 0.02 : 0); if (q < bp) { bp = q; best = k; } }
  return { type: 'dig', cell: best };
}

// ---------- Lights Out ----------
function lightsSolve(on) {
  // Gaussian elimination over GF(2); of the four solutions on 5×5, take the one with fewest presses.
  const A = []; for (let i = 0; i < 25; i++) { const row = Array(26).fill(0); for (const k of [i, ...nb4(5, 5, i)]) row[k] = 1; row[25] = on[i] ? 1 : 0; A.push(row); }
  const piv = []; let r = 0;
  for (let col = 0; col < 25 && r < 25; col++) { const p = A.findIndex((row, k) => k >= r && row[col]); if (p < 0) continue; [A[r], A[p]] = [A[p], A[r]]; for (let k = 0; k < 25; k++) if (k !== r && A[k][col]) for (let j = col; j < 26; j++) A[k][j] ^= A[r][j]; piv.push(col); r++; }
  const freeCols = [...Array(25).keys()].filter((c) => !piv.includes(c)); let best = null;
  for (let m = 0; m < 1 << freeCols.length; m++) {
    const x = Array(25).fill(0); freeCols.forEach((c, k) => { x[c] = (m >> k) & 1; });
    piv.forEach((c, k) => { let s = A[k][25]; for (const f of freeCols) if (A[k][f]) s ^= x[f]; x[c] = s; });
    const cnt = x.reduce((s, y) => s + y, 0); if (!best || cnt < best.cnt) best = { x, cnt };
  }
  return best.x;
}
function lights(v, level) {
  const on = v.on;
  if (level === 'hard') { const x = lightsSolve(on); const i = x.indexOf(1); return i >= 0 ? { type: 'press', cell: i } : null; }
  // Chase the lights down, row by row; medium then finishes with the full solve.
  for (let i = 0; i < 20; i++) if (on[i]) return { type: 'press', cell: i + 5 };
  if (level === 'easy') return null;
  const x = lightsSolve(on); const i = x.indexOf(1); return i >= 0 ? { type: 'press', cell: i } : null;
}

// ---------- 15 Puzzle ----------
function fifteenPlan(t, weight) {
  const goal = (v) => (v - 1);
  const hfn = (s) => { let d = 0; for (let i = 0; i < 16; i++) { const v = s[i]; if (!v) continue; const g = goal(v); d += Math.abs((g % 4) - (i % 4)) + Math.abs(Math.floor(g / 4) - Math.floor(i / 4)); } return d; };
  const key = (s) => s.join(',');
  const start = t.slice(); const came = new Map([[key(start), null]]);
  // A binary heap keyed on f = g + weight·h.
  const heap = []; const push = (x) => { heap.push(x); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t0 = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1; const r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t0; };
  push([hfn(start) * weight, 0, start, start.indexOf(0)]);
  let nodes = 0; const t0 = Date.now();
  while (heap.length && nodes < 1500000 && Date.now() - t0 < 1200) {
    const [, g, s, gap] = pop(); nodes++;
    if (hfn(s) === 0) { const path = []; let k = key(s); while (came.get(k)) { const [prev, tile] = came.get(k); path.push(tile); k = prev; } return path.reverse(); }
    const ks = key(s);
    for (const n of nb4(4, 4, gap)) {
      const ns = s.slice(); ns[gap] = ns[n]; ns[n] = 0; const k = key(ns); if (came.has(k)) continue;
      came.set(k, [ks, n]); push([g + 1 + hfn(ns) * weight, g + 1, ns, n]);
    }
  }
  return null;
}
function fifteen(v, level, me, moves) {
  const ck = `15:${me}:${v.t.join(',')}`;
  if (level === 'easy' && moves > 120) return null;
  let plan = cache.get(ck);
  if (!plan) { plan = fifteenPlan(v.t, level === 'hard' ? 2.2 : level === 'medium' ? 5 : 12) || fifteenPlan(v.t, 8) || []; }
  if (!plan.length) return null;
  const cell = plan[0]; const t2 = v.t.slice(); const gap = t2.indexOf(0); t2[gap] = t2[cell]; t2[cell] = 0;
  remember(`15:${me}:${t2.join(',')}`, plan.slice(1));
  return { type: 'slide', cell };
}

// ---------- 2048 ----------
function score48(g) {
  let s = g.filter((x) => !x).length * 2.7; const lg = g.map((x) => (x ? Math.log2(x) : 0));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { s -= Math.abs(lg[r * 4 + c] - lg[r * 4 + c + 1]) * 0.35; s -= Math.abs(lg[c * 4 + r] - lg[(c + 1) * 4 + r]) * 0.35; }
  const mx = Math.max(...lg); if ([0, 3, 12, 15].some((i) => lg[i] === mx)) s += mx * 1.2;
  let mono = 0; for (let r = 0; r < 4; r++) { let inc = 0; let dec = 0; for (let c = 0; c < 3; c++) { const d = lg[r * 4 + c + 1] - lg[r * 4 + c]; if (d > 0) inc += d; else dec -= d; } mono -= Math.min(inc, dec); inc = 0; dec = 0; for (let c = 0; c < 3; c++) { const d = lg[(c + 1) * 4 + r] - lg[c * 4 + r]; if (d > 0) inc += d; else dec -= d; } mono -= Math.min(inc, dec); }
  return s + mono * 1.1;
}
function expect48(g, depth) {
  const e = g.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0); if (!e.length) return score48(g);
  const pick = e.length > 6 ? e.filter((_, k) => k % Math.ceil(e.length / 6) === 0) : e; let tot = 0;
  for (const i of pick) for (const [val, p] of [[2, 0.9], [4, 0.1]]) { const ng = g.slice(); ng[i] = val; tot += p * (depth ? best48(ng, depth - 1).v : score48(ng)); }
  return tot / pick.length;
}
function best48(g, depth) { let best = { v: -1e9, d: null }; for (const d of [0, 1, 2, 3]) { const r = g48slide(g, d); if (!r.moved) continue; const v = expect48(r.g, depth) + r.gain * 0.02; if (v > best.v) best = { v, d }; } return best; }
function g2048(v, level) {
  const dirs = ['left', 'right', 'up', 'down'];
  if (level === 'easy') { for (const d of [3, 0, 1, 2]) if (g48slide(v.g, d).moved && Math.random() < 0.8) return { type: 'slide', dir: dirs[d] }; const ok = [0, 1, 2, 3].filter((d) => g48slide(v.g, d).moved); return ok.length ? { type: 'slide', dir: dirs[ok[0]] } : null; }
  const b = best48(v.g, level === 'hard' ? 1 : 0); return b.d === null ? null : { type: 'slide', dir: dirs[b.d] };
}

// ---------- Peg Solitaire ----------
function pegPlan(p, budget) {
  let nodes = 0; const seen = new Set(); let best = { left: p.filter(Boolean).length, path: [] }; const t0 = Date.now();
  (function dfs(b, path) {
    if (++nodes > budget || Date.now() - t0 > 1200) return true;
    const left = b.filter(Boolean).length; if (left < best.left || (left === 1 && b[24] && !(best.left === 1))) best = { left, path: path.slice() };
    if (left === 1 && b[24]) return true;
    const k = b.map((x) => (x ? 1 : 0)).join(''); if (seen.has(k)) return false; seen.add(k);
    for (const j of pegJumps(b)) { const nb = b.slice(); nb[j.from] = false; nb[(j.from + j.to) / 2] = false; nb[j.to] = true; path.push(j); if (dfs(nb, path)) return true; path.pop(); }
    return false;
  })(p.slice(), []);
  return best.path;
}
function peg(v, level, me) {
  const js = v.jumps; if (!js.length) return null;
  if (level === 'easy') return js[Math.floor(Math.random() * js.length)];
  const ck = `peg:${me}:${v.p.map((x) => (x ? 1 : 0)).join('')}`; let plan = cache.get(ck);
  if (!plan) plan = pegPlan(v.p, level === 'hard' ? 600000 : 300);
  if (!plan.length) return js[0];
  const j = plan[0]; const nb = v.p.slice(); nb[j.from] = false; nb[(j.from + j.to) / 2] = false; nb[j.to] = true;
  remember(`peg:${me}:${nb.map((x) => (x ? 1 : 0)).join('')}`, plan.slice(1));
  return j;
}

// ---------- Simon ----------
const SLIP = { easy: 0.13, medium: 0.065, hard: 0.03 };
function simon(v, level) { const taps = v.show.slice(); if (Math.random() < SLIP[level]) taps[Math.floor(Math.random() * taps.length)] = (taps[0] + 1) % 4; return { type: 'answer', taps }; }

// ---------- Nonograms ----------
function linePlacements(len, runs, known, cap = 20000) {
  // Every filling of the line matching the runs and the known cells (1 filled, 2 empty). Returns per-cell sure values.
  if (runs.length === 1 && runs[0] === 0) return known.every((k) => k !== 1) ? Array(len).fill(2) : null;
  const can1 = Array(len).fill(false); const can2 = Array(len).fill(false); let count = 0; const cur = Array(len).fill(2);
  (function place(r, pos) {
    if (count > cap) return;
    if (r === runs.length) { for (let i = pos; i < len; i++) if (known[i] === 1) return; count++; for (let i = 0; i < len; i++) { if (i < pos && cur[i] === 1) can1[i] = true; else can2[i] = true; } return; }
    const need = runs.slice(r).reduce((s, x) => s + x, 0) + runs.length - r - 1;
    for (let s = pos; s + need <= len; s++) {
      let ok = true; for (let i = pos; i < s; i++) if (known[i] === 1) { ok = false; break; } if (!ok) break;
      for (let i = s; i < s + runs[r]; i++) if (known[i] === 2) { ok = false; break; }
      if (ok && s + runs[r] < len && known[s + runs[r]] === 1) ok = false;
      if (ok) { for (let i = pos; i < s; i++) cur[i] = 2; for (let i = s; i < s + runs[r]; i++) cur[i] = 1; if (s + runs[r] < len) cur[s + runs[r]] = 2; place(r + 1, Math.min(len, s + runs[r] + 1)); }
    }
  })(0, 0);
  if (!count) return null; if (count > cap) return Array(len).fill(0);
  return can1.map((a, i) => (a && !can2[i] ? 1 : !a && can2[i] ? 2 : 0));
}
function nonoSolve(n, rows, cols, start) {
  const g = start.slice();
  for (let pass = 0; pass < 4 * n; pass++) {
    let changed = false;
    for (let k = 0; k < 2 * n; k++) {
      const idx = k < n ? [...Array(n).keys()].map((x) => k * n + x) : [...Array(n).keys()].map((y) => y * n + (k - n));
      const res = linePlacements(n, k < n ? rows[k] : cols[k - n], idx.map((i) => g[i])); if (!res) return null;
      idx.forEach((i, j) => { if (res[j] && !g[i]) { g[i] = res[j]; changed = true; } });
    }
    if (!changed) break;
  }
  return g;
}
function nonogram(v, level, me, moves) {
  const n = v.n; const filled = v.cell.map((x) => (x === 1 ? 1 : 0));
  if (level === 'easy' && moves > n * n * 0.35) return null;
  let g = nonoSolve(n, v.rows, v.cols, filled);
  if (g && level === 'hard' && g.some((x) => !x)) {
    // Stuck: probe a cell both ways; a contradiction decides it, otherwise just commit to filling it.
    for (let i = 0; i < n * n && g.some((x) => !x); i++) {
      if (g[i]) continue; const tryFill = g.slice(); tryFill[i] = 1; const a = nonoSolve(n, v.rows, v.cols, tryFill);
      if (!a) { g[i] = 2; g = nonoSolve(n, v.rows, v.cols, g) || g; continue; }
      g = a.every(Boolean) ? a : (g[i] = 1, nonoSolve(n, v.rows, v.cols, g) || g); break;
    }
  }
  if (!g) return null;
  const todo = g.map((x, i) => (x === 1 && v.cell[i] !== 1 ? i : -1)).filter((i) => i >= 0);
  if (!todo.length) return null;
  return { type: 'fill', cell: todo[level === 'medium' ? Math.floor(Math.random() * todo.length) : 0] };
}

// ---------- Queens ----------
function queensSolve(region) {
  const N = 8; const col = Array(N).fill(-1); const usedC = new Set(); const usedR = new Set();
  return (function go(y) {
    if (y === N) return col.slice();
    for (let x = 0; x < N; x++) {
      const i = y * N + x; if (usedC.has(x) || usedR.has(region[i]) || (y && Math.abs(col[y - 1] - x) <= 1)) continue;
      col[y] = x; usedC.add(x); usedR.add(region[i]); const r = go(y + 1); if (r) return r; usedC.delete(x); usedR.delete(region[i]);
    }
    return null;
  })(0);
}
function queens(v, level, me, moves) {
  const sol = queensSolve(v.region); if (!sol) return null;
  const want = sol.map((x, y) => y * 8 + x);
  const wrong = v.q.map((q, i) => (q === 1 && !want.includes(i) ? i : -1)).filter((i) => i >= 0); if (wrong.length) return { type: 'clear', cell: wrong[0] };
  const missing = want.filter((i) => v.q[i] !== 1);
  if (level === 'easy' && missing.length <= 3) return null;
  if (level === 'medium' && Math.random() < 0.25 && moves < 40) { const free = v.q.map((q, i) => (q ? -1 : i)).filter((i) => i >= 0); return { type: 'mark', cell: free[Math.floor(Math.random() * free.length)] }; }
  return missing.length ? { type: 'queen', cell: missing[0] } : null;
}

// ---------- KenKen ----------
function kenSolve(v) {
  const val = Array(25).fill(0);
  const cageOk = (c, partial) => { const vs = c.cells.map((i) => val[i]); if (vs.some((x) => !x)) { if (!partial) return false; if (c.op === '+') return vs.reduce((s, x) => s + x, 0) < c.target; if (c.op === '×') return c.target % vs.filter(Boolean).reduce((s, x) => s * x, 1) === 0; return true; } if (!c.op) return vs[0] === c.target; if (c.op === '+') return vs.reduce((s, x) => s + x, 0) === c.target; if (c.op === '×') return vs.reduce((s, x) => s * x, 1) === c.target; const [x, y] = [Math.max(...vs), Math.min(...vs)]; return c.op === '−' ? x - y === c.target : x === y * c.target; };
  return (function go(i) {
    if (i === 25) return val.slice();
    for (let d = 1; d <= 5; d++) {
      let ok = true; for (let k = 0; k < 5; k++) if (val[Math.floor(i / 5) * 5 + k] === d || val[k * 5 + (i % 5)] === d) { ok = false; break; } if (!ok) continue;
      val[i] = d; if (cageOk(v.cages[v.cage[i]], true)) { const r = go(i + 1); if (r) return r; } val[i] = 0;
    }
    return null;
  })(0);
}
function kenken(v, level, me, moves) {
  const ck = `kk:${me}:${v.cage.join(',')}`; const sol = cache.get(ck) || remember(ck, kenSolve(v)); if (!sol) return null;
  const todo = sol.map((d, i) => (v.val[i] !== d ? i : -1)).filter((i) => i >= 0); if (!todo.length) return null;
  if (level === 'easy' && todo.length <= 9) return null;
  if (level === 'medium' && Math.random() < 0.2 && moves < 40) { const i = todo[Math.floor(Math.random() * todo.length)]; return { type: 'set', cell: i, value: (sol[i] % 5) + 1 }; }
  return { type: 'set', cell: todo[0], value: sol[todo[0]] };
}

const F = { minesweeper: mines, 'lights-out': lights, 'fifteen-puzzle': fifteen, 2048: g2048, 'peg-solitaire': peg, simon, nonograms: nonogram, queens, kenken };
function choose(view, me, level) {
  const v = view.mine; if (!v || view.myMoves > 1500) return [{ type: 'finish' }];
  const a = F[v.game](v, level, me, view.myMoves);
  return a ? [a, { type: 'finish' }] : [{ type: 'finish' }];
}
module.exports = Object.fromEntries(Object.keys(F).map((k) => [k, { choose }]));
void clue; void PEG_HOLES;
