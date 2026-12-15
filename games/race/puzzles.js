'use strict';
// Puzzle races: Minesweeper, Lights Out, 15 Puzzle, 2048, Peg Solitaire, Simon, Nonograms, Queens and
// KenKen. Everyone gets the very same puzzle; best result wins, ties go to fewer moves.
const { makeRace, shuffle } = require('./core');
const ri = (rand, n) => Math.floor(rand() * n);
const nb8 = (w, h, i) => { const x = i % w; const y = Math.floor(i / w); const o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx; const ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h) o.push(ny * w + nx); } return o; };
const nb4 = (w, h, i) => { const x = i % w; const y = Math.floor(i / w); return [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < w && b < h).map(([a, b]) => b * w + a); };

// ---------- Minesweeper ----------
const MS = { Small: [9, 9, 10], Medium: [16, 16, 40], Large: [16, 30, 80] };
const minesweeper = {
  type: 'minesweeper', name: 'Minesweeper', options: [{ id: 'size', label: 'Board', choices: ['Small', 'Medium', 'Large'], default: 'Small' }],
  rules: ['Clear every square that isn\'t a mine. A number tells how many mines touch that square.', 'Tap to dig; switch to flag mode to mark a mine. Everyone gets the same minefield, with the same safe opening already dug.', 'Hit a mine and you\'re done. Most squares cleared wins; a tie goes to fewer moves.'],
  init(rand, r) {
    const [w, h, m] = MS[r.size] || MS.Small; const n = w * h;
    // Keep a 3×3 opening near the middle mine-free so everyone starts from the same safe dig.
    const c0 = Math.floor(h / 2) * w + Math.floor(w / 2); const safe = new Set([c0, ...nb8(w, h, c0)]);
    const cells = shuffle([...Array(n).keys()].filter((i) => !safe.has(i)), rand).slice(0, m);
    const mine = Array(n).fill(false); for (const i of cells) mine[i] = true;
    const b = { w, h, m, mine, open: Array(n).fill(false), flag: Array(n).fill(false), boom: -1 };
    msOpen(b, c0); return b;
  },
  move(b, a) {
    const i = Number(a.cell); if (!(i >= 0 && i < b.w * b.h)) throw new Error('Pick a square.');
    if (a.type === 'flag') { if (b.open[i]) throw new Error('That square is already dug.'); b.flag[i] = !b.flag[i]; return; }
    if (a.type !== 'dig') throw new Error('Dig or flag.');
    if (b.flag[i]) throw new Error('Unflag it first.');
    if (b.open[i]) {
      // Chord: a dug number with that many flags around digs the rest of its neighbours.
      const around = nb8(b.w, b.h, i); if (around.filter((k) => b.flag[k]).length !== msCount(b, i)) throw new Error('Already dug.');
      for (const k of around) if (!b.flag[k] && !b.open[k]) { if (b.mine[k]) { b.boom = k; return; } msOpen(b, k); }
      return;
    }
    if (b.mine[i]) { b.boom = i; return; }
    msOpen(b, i);
  },
  done: (b) => b.boom >= 0 || minesweeper.score(b) === b.w * b.h - b.m,
  score: (b) => b.open.filter(Boolean).length,
  scoreText: (b) => (b.boom >= 0 ? `hit a mine after clearing ${minesweeper.score(b)}` : minesweeper.score(b) === b.w * b.h - b.m ? 'cleared the field' : `${minesweeper.score(b)} of ${b.w * b.h - b.m} cleared`),
  progress: (b) => `${minesweeper.score(b)}/${b.w * b.h - b.m}${b.boom >= 0 ? ' 💥' : ''}`,
  view: (b, r, over) => ({ w: b.w, h: b.h, mines: b.m, flags: b.flag.filter(Boolean).length, boom: b.boom,
    cells: b.open.map((o, i) => (o ? msCount(b, i) : (over || b.boom >= 0) && b.mine[i] ? 'm' : b.flag[i] ? 'f' : null)) }),
};
function msCount(b, i) { return nb8(b.w, b.h, i).filter((k) => b.mine[k]).length; }
function msOpen(b, i) { const st = [i]; while (st.length) { const k = st.pop(); if (b.open[k] || b.mine[k]) continue; b.open[k] = true; b.flag[k] = false; if (!msCount(b, k)) st.push(...nb8(b.w, b.h, k)); } }

// ---------- Lights Out ----------
const lightsOut = {
  type: 'lights-out', name: 'Lights Out',
  rules: ['A 5×5 grid of lights, some on. Tapping a light toggles it and the four next to it.', 'Turn every light off. Fewest taps wins; if nobody finishes, most lights off wins.'],
  init(rand) { const on = Array(25).fill(false); for (let k = 0; k < 14; k++) loPress(on, ri(rand, 25)); if (!on.some(Boolean)) loPress(on, 12); return { on }; },
  move(b, a) { const i = Number(a.cell); if (a.type !== 'press' || !(i >= 0 && i < 25)) throw new Error('Tap a light.'); loPress(b.on, i); },
  done: (b) => !b.on.some(Boolean), score: (b) => b.on.filter((x) => !x).length,
  scoreText: (b) => (b.on.some(Boolean) ? `${b.on.filter(Boolean).length} lights left on` : 'all lights out'), progress: (b) => `${b.on.filter(Boolean).length} on`,
  view: (b) => ({ on: b.on.slice() }),
};
function loPress(on, i) { for (const k of [i, ...nb4(5, 5, i)]) on[k] = !on[k]; }

// ---------- 15 Puzzle ----------
const fifteen = {
  type: 'fifteen-puzzle', name: '15 Puzzle',
  rules: ['Slide the numbered tiles into order, 1 to 15, with the gap at the bottom right.', 'Tap a tile next to the gap (or in line with it) to slide.', 'Fewest moves wins; if nobody finishes, most tiles in place wins.'],
  init(rand) { const t = [...Array(15).keys()].map((x) => x + 1).concat(0); let gap = 15; let prev = -1; for (let k = 0; k < 400; k++) { const opts = nb4(4, 4, gap).filter((x) => x !== prev); const n = opts[ri(rand, opts.length)]; t[gap] = t[n]; t[n] = 0; prev = gap; gap = n; } if (fifteen.score({ t }) === 15) [t[0], t[1]] = [t[1], t[0]]; return { t }; },
  move(b, a) {
    const i = Number(a.cell); const gap = b.t.indexOf(0); if (a.type !== 'slide' || !(i >= 0 && i < 16) || i === gap) throw new Error('Tap a tile.');
    const [x, y, gx, gy] = [i % 4, Math.floor(i / 4), gap % 4, Math.floor(gap / 4)];
    if (x !== gx && y !== gy) throw new Error('That tile isn\'t in line with the gap.');
    const step = x === gx ? (y > gy ? 4 : -4) : (x > gx ? 1 : -1); let g = gap;
    while (g !== i) { b.t[g] = b.t[g + step]; g += step; } b.t[i] = 0;
  },
  score: (b) => b.t.filter((v, i) => v && v === i + 1).length, done: (b) => fifteen.score(b) === 15,
  scoreText: (b) => (fifteen.score(b) === 15 ? 'solved it' : `${fifteen.score(b)} of 15 in place`), progress: (b) => `${fifteen.score(b)}/15`,
  view: (b) => ({ t: b.t.slice() }),
};

// ---------- 2048 ----------
const g2048 = {
  type: '2048', name: '2048', lowerMovesBreakTies: false,
  rules: ['Swipe (or tap an arrow) to slide every tile. Two equal tiles that collide merge into one, and you score its new value.', 'A new tile appears after each move — in the same spot with the same value for everyone who has made the same number of moves.', 'When no move is possible, you\'re done. Highest score wins.'],
  init(rand) { const b = { g: Array(16).fill(0), score: 0, seed: Math.floor(rand() * 2 ** 31), n: 0 }; g48spawn(b); g48spawn(b); return b; },
  move(b, a) {
    const d = { left: 0, right: 1, up: 2, down: 3 }[a.dir]; if (a.type !== 'slide' || d === undefined) throw new Error('Pick a direction.');
    const r = g48slide(b.g, d); if (!r.moved) throw new Error('Nothing moves that way.'); b.g = r.g; b.score += r.gain; g48spawn(b);
  },
  done: (b) => [0, 1, 2, 3].every((d) => !g48slide(b.g, d).moved), score: (b) => b.score,
  scoreText: (b) => `${b.score} points, top tile ${Math.max(...b.g)}`, progress: (b) => `${b.score} pts`,
  view: (b) => ({ g: b.g.slice(), score: b.score, best: Math.max(...b.g) }),
};
function g48spawn(b) { const { rngFrom } = require('./core'); const r = rngFrom(b.seed + b.n * 7919); b.n++; const e = b.g.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0); if (!e.length) return; b.g[e[Math.floor(r() * e.length)]] = r() < 0.9 ? 2 : 4; }
function g48slide(g, d) {
  const out = g.slice(); let gain = 0; let moved = false;
  for (let k = 0; k < 4; k++) {
    const idx = [0, 1, 2, 3].map((j) => (d === 0 ? k * 4 + j : d === 1 ? k * 4 + 3 - j : d === 2 ? j * 4 + k : (3 - j) * 4 + k));
    const vals = idx.map((i) => g[i]).filter(Boolean); const res = [];
    for (let j = 0; j < vals.length; j++) { if (vals[j] === vals[j + 1]) { res.push(vals[j] * 2); gain += vals[j] * 2; j++; } else res.push(vals[j]); }
    idx.forEach((i, j) => { const v = res[j] || 0; if (out[i] !== v) moved = true; out[i] = v; });
  }
  return { g: out, gain, moved };
}

// ---------- Peg Solitaire (English board) ----------
const PEG_HOLES = []; for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if ((x >= 2 && x <= 4) || (y >= 2 && y <= 4)) PEG_HOLES.push(y * 7 + x);
const PEG_SET = new Set(PEG_HOLES);
const pegJumps = (p) => { const o = []; for (const i of PEG_HOLES) { if (!p[i]) continue; for (const d of [1, -1, 7, -7]) { const m = i + d; const t = i + 2 * d; if (Math.abs(d) === 1 && Math.floor(t / 7) !== Math.floor(i / 7)) continue; if (PEG_SET.has(m) && PEG_SET.has(t) && p[m] && !p[t]) o.push({ type: 'jump', from: i, to: t }); } } return o; };
const peg = {
  type: 'peg-solitaire', name: 'Peg Solitaire',
  rules: ['The classic cross-shaped board: 32 pegs, the middle hole empty.', 'Jump a peg over a neighbour (not diagonally) into an empty hole; the jumped peg comes off.', 'Leave as few pegs as you can — one peg, in the middle, is perfect. Fewest pegs left wins.'],
  init() { const p = Array(49).fill(false); for (const i of PEG_HOLES) p[i] = i !== 24; return { p }; },
  move(b, a) {
    const f = Number(a.from); const t = Number(a.to); if (a.type !== 'jump' || !pegJumps(b.p).some((j) => j.from === f && j.to === t)) throw new Error('That isn\'t a jump.');
    b.p[f] = false; b.p[(f + t) / 2] = false; b.p[t] = true;
  },
  done: (b) => !pegJumps(b.p).length, score: (b) => 32 - b.p.filter(Boolean).length + (b.p.filter(Boolean).length === 1 && b.p[24] ? 1 : 0),
  scoreText: (b) => { const n = b.p.filter(Boolean).length; return n === 1 && b.p[24] ? 'one peg, dead centre!' : `${n} peg${n === 1 ? '' : 's'} left`; }, progress: (b) => `${b.p.filter(Boolean).length} pegs`,
  view: (b) => ({ p: b.p.slice(), holes: PEG_HOLES, jumps: pegJumps(b.p) }),
};

// ---------- Simon ----------
const simon = {
  type: 'simon', name: 'Simon', lowerMovesBreakTies: false,
  rules: ['Watch the colours light up, then tap them back in the same order. Each round adds one more.', 'Everyone gets the same sequence. One slip and you\'re done. Longest sequence wins.'],
  init(rand) { return { seq: Array.from({ length: 60 }, () => ri(rand, 4)), round: 1, fail: false }; },
  move(b, a) {
    if (a.type !== 'answer' || !Array.isArray(a.taps)) throw new Error('Tap the colours back.');
    const want = b.seq.slice(0, b.round); const got = a.taps.map(Number);
    if (got.length !== want.length || got.some((x, i) => x !== want[i])) { b.fail = true; return; }
    b.round++;
  },
  done: (b) => b.fail || b.round > 60, score: (b) => b.round - 1,
  scoreText: (b) => `${b.round - 1} in a row`, progress: (b) => `${b.round - 1}${b.fail ? ' ✗' : ''}`,
  view: (b, r, over) => ({ show: b.fail || over ? b.seq.slice(0, b.round) : b.seq.slice(0, b.round), round: b.round, fail: b.fail }),
};

// ---------- Nonograms ----------
const clue = (line) => { const o = []; let n = 0; for (const v of line) { if (v) n++; else if (n) { o.push(n); n = 0; } } if (n) o.push(n); return o.length ? o : [0]; };
const NG = { Small: 5, Medium: 10, Large: 15 };
const nonogram = {
  type: 'nonograms', name: 'Nonograms', options: [{ id: 'size', label: 'Size', choices: ['Small', 'Medium', 'Large'], default: 'Medium' }],
  rules: ['The numbers by each row and column give the runs of filled squares in it, in order, with at least one gap between runs.', 'Fill squares (and mark the ones you know are empty with an ✕, which doesn\'t count). It\'s solved when every row and column matches its numbers.', 'Fewest moves wins; if nobody solves it, most rows and columns matching wins.'],
  init(rand, r) { const n = NG[r.size] || 10; const pic = Array.from({ length: n * n }, () => rand() < 0.58); const rows = []; const cols = []; for (let y = 0; y < n; y++) rows.push(clue(pic.slice(y * n, y * n + n))); for (let x = 0; x < n; x++) cols.push(clue(pic.filter((_, i) => i % n === x))); return { n, rows, cols, cell: Array(n * n).fill(0) }; },
  move(b, a) { const i = Number(a.cell); if (!(i >= 0 && i < b.n * b.n)) throw new Error('Pick a square.'); const v = { fill: 1, cross: 2, clear: 0 }[a.type]; if (v === undefined) throw new Error('Fill, cross or clear.'); b.cell[i] = b.cell[i] === v ? 0 : v; },
  lines(b) { const n = b.n; const f = b.cell.map((x) => x === 1); let ok = 0; for (let y = 0; y < n; y++) if (clue(f.slice(y * n, y * n + n)).join() === b.rows[y].join()) ok++; for (let x = 0; x < n; x++) if (clue(f.filter((_, i) => i % n === x)).join() === b.cols[x].join()) ok++; return ok; },
  done: (b) => nonogram.lines(b) === 2 * b.n, score: (b) => nonogram.lines(b),
  scoreText: (b) => (nonogram.lines(b) === 2 * b.n ? 'solved it' : `${nonogram.lines(b)} of ${2 * b.n} lines right`), progress: (b) => `${nonogram.lines(b)}/${2 * b.n} lines`,
  view: (b) => { const n = b.n; const f = b.cell.map((x) => x === 1); return { n, rows: b.rows, cols: b.cols, cell: b.cell.slice(), rowOk: b.rows.map((c, y) => clue(f.slice(y * n, y * n + n)).join() === c.join()), colOk: b.cols.map((c, x) => clue(f.filter((_, i) => i % n === x)).join() === c.join()) }; },
};

// ---------- Queens ----------
const QN = 8;
function queensConflicts(b) {
  const q = b.q.map((v, i) => (v === 1 ? i : -1)).filter((i) => i >= 0); const bad = new Set();
  for (let a = 0; a < q.length; a++) for (let c = a + 1; c < q.length; c++) {
    const [i, j] = [q[a], q[c]]; const [xi, yi, xj, yj] = [i % QN, Math.floor(i / QN), j % QN, Math.floor(j / QN)];
    if (xi === xj || yi === yj || b.region[i] === b.region[j] || (Math.abs(xi - xj) <= 1 && Math.abs(yi - yj) <= 1)) { bad.add(i); bad.add(j); }
  }
  return bad;
}
const queens = {
  type: 'queens', name: 'Queens',
  rules: ['Place eight queens: one in every row, one in every column and one in every coloured region.', 'No two queens may touch, not even corner to corner.', 'Tap once for an ✕ (a note to yourself), twice for a queen. Fewest moves wins; if nobody solves it, most queens placed without a clash wins.'],
  init(rand) {
    let sol;
    for (;;) { const perm = shuffle([...Array(QN).keys()], rand); if (perm.every((x, y) => y === 0 || Math.abs(x - perm[y - 1]) > 1)) { sol = perm; break; } }
    const region = Array(QN * QN).fill(-1); const fronts = sol.map((x, y) => y * QN + x); fronts.forEach((c, k) => { region[c] = k; });
    let open = QN * QN - QN;
    while (open) { const k = ri(rand, QN); const mine = region.map((r, i) => (r === k ? i : -1)).filter((i) => i >= 0); const grow = mine.flatMap((i) => nb4(QN, QN, i)).filter((i) => region[i] < 0); if (!grow.length) continue; region[grow[ri(rand, grow.length)]] = k; open--; }
    return { region, q: Array(QN * QN).fill(0) };
  },
  move(b, a) { const i = Number(a.cell); if (!(i >= 0 && i < QN * QN)) throw new Error('Pick a square.'); const v = { queen: 1, mark: 2, clear: 0 }[a.type]; if (v === undefined) throw new Error('Queen, mark or clear.'); b.q[i] = v; },
  good: (b) => b.q.filter((v) => v === 1).length - queensConflicts(b).size,
  done: (b) => b.q.filter((v) => v === 1).length === QN && !queensConflicts(b).size, score: (b) => Math.max(0, queens.good(b)),
  scoreText: (b) => (queens.done(b) ? 'solved it' : `${queens.score(b)} queens without a clash`), progress: (b) => `${b.q.filter((v) => v === 1).length}/8 queens`,
  view: (b) => ({ n: QN, region: b.region, q: b.q.slice(), bad: [...queensConflicts(b)] }),
};

// ---------- KenKen ----------
const KK = 5;
const kenken = {
  type: 'kenken', name: 'KenKen',
  rules: ['Fill the 5×5 grid with 1 to 5 so no number repeats in a row or column.', 'Each outlined cage shows a target and an operation: its numbers must make the target (for − and ÷, the bigger number goes first).', 'Fewest moves wins; if nobody solves it, most cells correct... by the rules (rows, columns and cages all satisfied) wins.'],
  init(rand) {
    const base = shuffle([1, 2, 3, 4, 5], rand); const rows = shuffle([0, 1, 2, 3, 4], rand); const cols = shuffle([0, 1, 2, 3, 4], rand);
    const sol = Array.from({ length: 25 }, (_, i) => base[(rows[Math.floor(i / 5)] + cols[i % 5]) % 5]);
    const cage = Array(25).fill(-1); const cages = [];
    for (const start of shuffle([...Array(25).keys()], rand)) {
      if (cage[start] >= 0) continue; const want = [1, 2, 2, 3, 3][ri(rand, 5)]; const cells = [start]; cage[start] = cages.length;
      while (cells.length < want) { const opts = cells.flatMap((c) => nb4(KK, KK, c)).filter((c) => cage[c] < 0); if (!opts.length) break; const c = opts[ri(rand, opts.length)]; cage[c] = cages.length; cells.push(c); }
      const v = cells.map((c) => sol[c]); let op; let target;
      if (v.length === 1) { op = ''; target = v[0]; }
      else if (v.length === 2 && Math.max(...v) % Math.min(...v) === 0 && rand() < 0.5) { op = '÷'; target = Math.max(...v) / Math.min(...v); }
      else if (v.length === 2 && rand() < 0.5) { op = '−'; target = Math.abs(v[0] - v[1]); }
      else if (rand() < 0.5) { op = '+'; target = v.reduce((s, x) => s + x, 0); } else { op = '×'; target = v.reduce((s, x) => s * x, 1); }
      cages.push({ cells, op, target });
    }
    return { cage, cages, val: Array(25).fill(0) };
  },
  move(b, a) { const i = Number(a.cell); const v = Number(a.value); if (a.type !== 'set' || !(i >= 0 && i < 25) || !(v >= 0 && v <= 5)) throw new Error('Pick a square and a number.'); b.val[i] = v; },
  cageOk(b, c) { const v = c.cells.map((i) => b.val[i]); if (v.some((x) => !x)) return false; if (!c.op) return v[0] === c.target; if (c.op === '+') return v.reduce((s, x) => s + x, 0) === c.target; if (c.op === '×') return v.reduce((s, x) => s * x, 1) === c.target; const [x, y] = [Math.max(...v), Math.min(...v)]; return c.op === '−' ? x - y === c.target : x === y * c.target; },
  lineOk(vals) { return vals.every(Boolean) && new Set(vals).size === 5; },
  parts(b) { let n = 0; for (let k = 0; k < 5; k++) { if (kenken.lineOk(b.val.slice(k * 5, k * 5 + 5))) n++; if (kenken.lineOk(b.val.filter((_, i) => i % 5 === k))) n++; } return n + b.cages.filter((c) => kenken.cageOk(b, c)).length; },
  done: (b) => kenken.parts(b) === 10 + b.cages.length, score: (b) => kenken.parts(b),
  scoreText: (b) => (kenken.done(b) ? 'solved it' : `${kenken.parts(b)} of ${10 + b.cages.length} rows, columns and cages right`), progress: (b) => `${b.val.filter(Boolean).length}/25 filled`,
  view: (b) => ({ cage: b.cage, cages: b.cages.map((c) => ({ ...c, ok: kenken.cageOk(b, c) })), val: b.val.slice() }),
};
kenken.rules[2] = 'Fewest moves wins; if nobody solves it, the most rows, columns and cages satisfied wins.';

const ALL = [minesweeper, lightsOut, fifteen, g2048, peg, simon, nonogram, queens, kenken];
module.exports = Object.fromEntries(ALL.map((g) => [g.type, makeRace({
  type: g.type, name: g.name, noun: 'puzzle', options: g.options || [], giveUpWord: 'stopped', lowerMovesBreakTies: g.lowerMovesBreakTies,
  init: g.init, move: g.move, done: g.done, score: g.score, scoreText: g.scoreText, progress: g.progress,
  view: (b, r, over) => ({ game: g.type, rules: g.rules, score: g.score(b), ...g.view(b, r, over) }),
})]));
module.exports._internals = { clue, pegJumps, PEG_HOLES, g48slide, nb4, nb8, msCount: (b, i) => msCount(b, i), queensConflicts };
