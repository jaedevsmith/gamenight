'use strict';
// Sudoku helpers: solution counting (for uniqueness), a human-style solver that grades difficulty by the
// techniques a puzzle needs, and difficulty-preserving shuffles. A grid is an array of 81 numbers, 0 = empty.
//   Level 1 (Easy):   naked and hidden singles only
//   Level 2 (Medium): plus pointing pairs / box-line reduction, naked and hidden pairs
//   Level 3 (Hard):   plus naked and hidden triples, X-wing, swordfish, XY-wing
//   Level 4 (Expert): needs more than that, but one-step what-ifs on two-candidate squares are enough
//   Level 5: harder still (deep trial and error): not used

const ROW = (i) => Math.floor(i / 9);
const COL = (i) => i % 9;
const BOX = (i) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);
const UNITS = [];
for (let r = 0; r < 9; r++) UNITS.push([...Array(9)].map((_, c) => r * 9 + c));
for (let c = 0; c < 9; c++) UNITS.push([...Array(9)].map((_, r) => r * 9 + c));
for (let b = 0; b < 9; b++) UNITS.push([...Array(9)].map((_, k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3)));
const PEERS = [...Array(81)].map((_, i) => [...new Set([...UNITS[ROW(i)], ...UNITS[9 + COL(i)], ...UNITS[18 + BOX(i)]])].filter((j) => j !== i));
const ALL = 0b1111111110;
const bit = (d) => 1 << d;
const bits = (m) => { const out = []; for (let d = 1; d <= 9; d++) if (m & (1 << d)) out.push(d); return out; };
const pop = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };

function candidates(grid) {
  const cand = new Array(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (grid[i]) continue;
    let m = ALL;
    for (const j of PEERS[i]) if (grid[j]) m &= ~bit(grid[j]);
    cand[i] = m;
  }
  return cand;
}
// Is the grid consistent so far (no repeats)?
function valid(grid) {
  for (const u of UNITS) { let seen = 0; for (const i of u) { const d = grid[i]; if (!d) continue; if (seen & bit(d)) return false; seen |= bit(d); } }
  return true;
}

// Count solutions up to `limit` (2 is enough to know a puzzle is unique). Fills `out` with the first one.
function countSolutions(grid, limit = 2, out = null) {
  const g = grid.slice();
  let count = 0;
  const rec = () => {
    let best = -1, bestM = 0, bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      let m = ALL;
      for (const j of PEERS[i]) if (g[j]) m &= ~bit(g[j]);
      const n = pop(m);
      if (n === 0) return false;
      if (n < bestN) { best = i; bestM = m; bestN = n; if (n === 1) break; }
    }
    if (best < 0) { count++; if (out && count === 1) out.splice(0, 81, ...g); return count >= limit; }
    for (const d of bits(bestM)) { g[best] = d; if (rec()) return true; }
    g[best] = 0;
    return false;
  };
  if (!valid(g)) return 0;
  rec();
  return count;
}

// A random complete grid.
function randomSolution(rand = Math.random) {
  const g = new Array(81).fill(0);
  const rec = (i) => {
    if (i === 81) return true;
    let m = ALL;
    for (const j of PEERS[i]) if (g[j]) m &= ~bit(g[j]);
    const ds = bits(m).sort(() => rand() - 0.5);
    for (const d of ds) { g[i] = d; if (rec(i + 1)) return true; }
    g[i] = 0;
    return false;
  };
  rec(0);
  return g;
}

// Solve like a person. Returns { solved, level, steps, grid, cand }. Level 5 = too hard to use (needs more
// than one-step what-ifs); level 4 = Expert: stuck after the Hard techniques, but trying one candidate of a
// two-candidate square and seeing it break things is enough to move on.
function grade(puzzle) {
  const g = puzzle.slice();
  const cand = candidates(g);
  const r = logic(g, cand, 3, true);
  return { ...r, grid: g, cand };
}

// Run techniques up to `maxTier` until solved or stuck. With `forcing`, also try one-step what-ifs (tier 4).
function logic(g, cand, maxTier, forcing) {
  const T = techniques(g, cand);
  let level = 1;
  let steps = 0;
  for (;;) {
    if (g.every(Boolean)) return { solved: true, level, steps };
    if (T.broken()) return { solved: false, level: 5, steps, broken: true };
    let did = false;
    for (const [lv, techs] of T.tiers) {
      if (lv > maxTier) break;
      for (const t of techs) if (t()) { did = true; level = Math.max(level, lv); break; }
      if (did) break;
    }
    if (!did && forcing) {
      // What-if: put each candidate of a two-candidate square in a copy; if the copy falls apart, it's the other one.
      for (let i = 0; i < 81 && !did; i++) {
        if (g[i] || pop(cand[i]) !== 2) continue;
        for (const d of bits(cand[i])) {
          const g2 = g.slice(), c2 = cand.slice();
          techniques(g2, c2).place(i, d);
          const res = logic(g2, c2, maxTier, false);
          if (res.broken) { cand[i] &= ~bit(d); did = true; level = Math.max(level, 4); break; }
        }
      }
    }
    if (!did) return { solved: false, level: 5, steps };
    steps++;
  }
}

function techniques(g, cand) {
  const place = (i, d) => { g[i] = d; cand[i] = 0; for (const j of PEERS[i]) cand[j] &= ~bit(d); };
  const elim = (i, m) => { if (!g[i] && cand[i] & m) { cand[i] &= ~m; return true; } return false; };
  const broken = () => {
    for (let i = 0; i < 81; i++) if (!g[i] && !cand[i]) return true;
    for (const u of UNITS) {
      let seen = 0, have = 0;
      for (const i of u) { if (g[i]) { if (seen & bit(g[i])) return true; seen |= bit(g[i]); } else have |= cand[i]; }
      if ((seen | have) !== ALL) return true; // some digit has nowhere to go
    }
    return false;
  };
  const singles = () => {
    for (let i = 0; i < 81; i++) if (!g[i] && pop(cand[i]) === 1) { place(i, bits(cand[i])[0]); return true; }
    for (const u of UNITS) for (let d = 1; d <= 9; d++) {
      let where = -1, n = 0;
      for (const i of u) if (!g[i] && cand[i] & bit(d)) { where = i; n++; }
      if (n === 1 && !u.some((i) => g[i] === d)) { place(where, d); return true; }
    }
    return false;
  };
  const pointing = () => {
    let did = false;
    for (let b = 0; b < 9; b++) for (let d = 1; d <= 9; d++) {
      const cells = UNITS[18 + b].filter((i) => !g[i] && cand[i] & bit(d));
      if (cells.length < 2) continue;
      const rows = new Set(cells.map(ROW)), cols = new Set(cells.map(COL));
      if (rows.size === 1) for (const i of UNITS[ROW(cells[0])]) if (BOX(i) !== b) did = elim(i, bit(d)) || did;
      if (cols.size === 1) for (const i of UNITS[9 + COL(cells[0])]) if (BOX(i) !== b) did = elim(i, bit(d)) || did;
    }
    for (let u = 0; u < 18; u++) for (let d = 1; d <= 9; d++) {
      const cells = UNITS[u].filter((i) => !g[i] && cand[i] & bit(d));
      if (cells.length < 2) continue;
      const boxes = new Set(cells.map(BOX));
      if (boxes.size === 1) for (const i of UNITS[18 + BOX(cells[0])]) if (!UNITS[u].includes(i)) did = elim(i, bit(d)) || did;
    }
    return did;
  };
  // Naked subsets of size k: k cells whose candidates together are k digits.
  const naked = (k) => {
    let did = false;
    for (const u of UNITS) {
      const open = u.filter((i) => !g[i] && pop(cand[i]) <= k && pop(cand[i]) >= 2);
      combos(open, k, (set) => {
        const m = set.reduce((a, i) => a | cand[i], 0);
        if (pop(m) !== k) return;
        for (const i of u) if (!set.includes(i)) did = elim(i, m) || did;
      });
    }
    return did;
  };
  // Hidden subsets: k digits that only appear in the same k cells of a unit.
  const hidden = (k) => {
    let did = false;
    for (const u of UNITS) {
      const digits = [];
      for (let d = 1; d <= 9; d++) { const n = u.filter((i) => !g[i] && cand[i] & bit(d)).length; if (n >= 2 && n <= k) digits.push(d); }
      combos(digits, k, (ds) => {
        const m = ds.reduce((a, d) => a | bit(d), 0);
        const cells = u.filter((i) => !g[i] && cand[i] & m);
        if (cells.length !== k) return;
        for (const i of cells) did = elim(i, ALL & ~m) || did;
      });
    }
    return did;
  };
  // X-wing (k=2) and swordfish (k=3), rows to columns and columns to rows.
  const fish = (k) => {
    let did = false;
    for (let d = 1; d <= 9; d++) for (const [base, cover] of [[0, 9], [9, 0]]) {
      const lines = [];
      for (let u = 0; u < 9; u++) {
        const pos = UNITS[base + u].filter((i) => !g[i] && cand[i] & bit(d)).map((i) => (base === 0 ? COL(i) : ROW(i)));
        if (pos.length >= 2 && pos.length <= k) lines.push({ u, pos });
      }
      combos(lines, k, (set) => {
        const covered = new Set(set.flatMap((l) => l.pos));
        if (covered.size !== k) return;
        const inBase = new Set(set.map((l) => l.u));
        for (const c of covered) for (const i of UNITS[cover + c]) { const line = base === 0 ? ROW(i) : COL(i); if (!inBase.has(line)) did = elim(i, bit(d)) || did; }
      });
    }
    return did;
  };
  const xyWing = () => {
    const bi = [];
    for (let i = 0; i < 81; i++) if (!g[i] && pop(cand[i]) === 2) bi.push(i);
    for (const p of bi) {
      const [a, b] = bits(cand[p]);
      const wings = bi.filter((q) => q !== p && PEERS[p].includes(q));
      for (const x of wings) for (const y of wings) {
        if (x >= y) continue;
        const cx = cand[x], cy = cand[y];
        for (const [ca, cb] of [[a, b], [b, a]]) {
          if (!(cx & bit(ca)) || !(cy & bit(cb))) continue;
          const c1 = cx & ~bit(ca), c2 = cy & ~bit(cb);
          if (c1 !== c2 || pop(c1) !== 1 || c1 & cand[p]) continue;
          let did = false;
          for (const z of PEERS[x]) if (z !== y && z !== p && PEERS[y].includes(z)) did = elim(z, c1) || did;
          if (did) return true;
        }
      }
    }
    return false;
  };
  const tiers = [
    [1, [singles]],
    [2, [pointing, () => naked(2), () => hidden(2)]],
    [3, [() => naked(3), () => hidden(3), () => fish(2), () => fish(3), xyWing]],
  ];
  return { tiers, place, broken };
}

function combos(arr, k, fn, start = 0, acc = []) {
  if (acc.length === k) return fn(acc.slice());
  for (let i = start; i < arr.length; i++) { acc.push(arr[i]); combos(arr, k, fn, i + 1, acc); acc.pop(); }
}

// Shuffle a puzzle without changing its difficulty: relabel digits, shuffle bands/stacks and the rows/columns
// inside them, maybe transpose. Applies the same change to the solution.
function shuffle(puzzle, solution, rand = Math.random) {
  const perm = (n) => [...Array(n).keys()].sort(() => rand() - 0.5);
  const digits = [0, ...perm(9).map((x) => x + 1)];
  const bands = perm(3), stacks = perm(3);
  const rows = bands.flatMap((b) => perm(3).map((r) => b * 3 + r));
  const cols = stacks.flatMap((s) => perm(3).map((c) => s * 3 + c));
  const flip = rand() < 0.5;
  const map = (src) => {
    const out = new Array(81);
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
      const [sr, sc] = flip ? [cols[c], rows[r]] : [rows[r], cols[c]];
      out[r * 9 + c] = digits[src[sr * 9 + sc]];
    }
    return out;
  };
  return { puzzle: map(puzzle), solution: map(solution) };
}

const toStr = (g) => g.map((d) => d || '.').join('');
const fromStr = (s) => [...s].map((ch) => (ch === '.' || ch === '0' ? 0 : Number(ch)));

module.exports = { ROW, COL, BOX, UNITS, PEERS, candidates, countSolutions, randomSolution, grade, shuffle, toStr, fromStr, valid };
