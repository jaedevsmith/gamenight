'use strict';
// Claude for the word races.
//   Wordle: keeps only the words that fit every colour so far; hard picks the guess that splits the rest
//     best, medium any word that fits, easy sometimes forgets a clue.
//   Hangman: guesses the most common letter among dictionary words that fit the pattern; medium does
//     that most of the time and easy now and then, otherwise they go by common English letters.
//   Bulls and Cows: like Wordle, over all 5,040 codes.
//   Word Search: scans the grid for the listed words; easy and medium stop before finding them all.
//   Connections: Claude can't really reason about meanings offline, so it plays from the group lists
//     with a chance of a wrong word in a guess — small on hard, bigger on easy.
const { all } = require('../games/scrabble-words');
const { wordleMarks, bullsScore, WORDLE, CONNECTIONS } = require('../games/race/words')._internals;

function bestSplit(cands, pool, mark) {
  if (cands.length <= 2) return cands[0];
  let best = cands[0]; let bw = Infinity;
  for (const g of pool) { const parts = {}; for (const c of cands) { const k = mark(g, c); parts[k] = (parts[k] || 0) + 1; } const worst = Math.max(...Object.values(parts)) - (parts[mark(g, g)] && cands.includes(g) ? 0.5 : 0); if (worst < bw) { bw = worst; best = g; } }
  return best;
}
function wordle(v, level) {
  let cands = WORDLE.filter((w) => v.guesses.every((g) => wordleMarks(g.w, w) === g.m) && !v.guesses.some((g) => g.w === w));
  if (level === 'easy' && v.guesses.length && Math.random() < 0.5) { const last = v.guesses.slice(0, -1); cands = WORDLE.filter((w) => last.every((g) => wordleMarks(g.w, w) === g.m) && !v.guesses.some((g) => g.w === w)); }
  if (!cands.length) return null;
  if (level === 'hard') return { type: 'guess', word: v.guesses.length ? bestSplit(cands, cands.length > 60 ? cands.slice(0, 60).concat(WORDLE.slice(0, 120)) : cands.concat(WORDLE.slice(0, 80)), wordleMarks) : 'crane' };
  return { type: 'guess', word: cands[Math.floor(Math.random() * cands.length)] };
}
const FREQ = 'etaoinsrhldcumfpgwybvkxjqz';
function hangman(v, level) {
  const left = [...FREQ].filter((l) => !v.tried.includes(l));
  // Easy and medium only sometimes think about which words fit; otherwise they go by common letters.
  if (Math.random() > { easy: 0.3, medium: 0.6, hard: 1 }[level]) return { type: 'letter', letter: left[level === 'easy' ? Math.min(left.length - 1, Math.floor(Math.random() * 4)) : 0] };
  const n = v.pattern.length; const re = new RegExp(`^${v.pattern.map((c) => c || `[^${v.tried.join('') || '#'}]`).join('')}$`);
  const cands = [...all()].filter((w) => w.length === n && re.test(w));
  const cnt = {}; for (const w of cands) for (const l of new Set(w)) if (!v.tried.includes(l)) cnt[l] = (cnt[l] || 0) + 1;
  const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  return { type: 'letter', letter: best ? best[0] : left[0] };
}
let CODES = null;
function bulls(v, level) {
  if (!CODES) { CODES = []; for (let n = 0; n < 10000; n++) { const s = String(n).padStart(4, '0'); if (new Set(s).size === 4) CODES.push(s); } }
  const mark = (g, c) => { const r = bullsScore(g, c); return `${r.bulls}${r.cows}`; };
  let cands = CODES.filter((c) => v.guesses.every((g) => mark(g.g, c) === `${g.bulls}${g.cows}`) && !v.guesses.some((g) => g.g === c));
  if (level === 'easy' && Math.random() < 0.35) cands = CODES.filter((c) => !v.guesses.some((g) => g.g === c));
  if (!cands.length) return null;
  if (level === 'hard') return { type: 'guess', code: v.guesses.length ? bestSplit(cands, cands.length > 300 ? cands.filter((_, i) => i % Math.ceil(cands.length / 300) === 0) : cands, mark) : '0123' };
  return { type: 'guess', code: cands[Math.floor(Math.random() * cands.length)] };
}
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];
function search(v, level) {
  const left = v.words.filter((w) => !v.found.includes(w));
  const quota = { easy: 0.5, medium: 0.8, hard: 1 }[level];
  if (!left.length || v.found.length >= Math.ceil(v.words.length * quota)) return null;
  const w = left[Math.floor(Math.random() * left.length)]; const n = v.n;
  for (let i = 0; i < n * n; i++) for (const [dx, dy] of DIRS) {
    const x = i % n; const y = Math.floor(i / n); const ex = x + dx * (w.length - 1); const ey = y + dy * (w.length - 1);
    if (ex < 0 || ey < 0 || ex >= n || ey >= n) continue; let ok = true; for (let k = 0; k < w.length; k++) if (v.g[(y + dy * k) * n + x + dx * k] !== w[k]) { ok = false; break; }
    if (ok) return { type: 'select', from: i, to: ey * n + ex };
  }
  return null;
}
function connections(v, level) {
  const groups = CONNECTIONS.filter((g) => g.slice(1).every((w) => v.left.includes(w))); if (!groups.length || !v.left.length) return null;
  const g = groups[0].slice(1); const slip = { easy: 0.55, medium: 0.33, hard: 0.15 }[level];
  let words = g.slice();
  if (Math.random() < slip && v.left.length > 4) { const others = v.left.filter((w) => !g.includes(w)); words[Math.floor(Math.random() * 4)] = others[Math.floor(Math.random() * others.length)]; }
  if (v.tries.includes([...words].sort().join(','))) words = g.slice();
  if (v.tries.includes([...words].sort().join(','))) return null;
  return { type: 'submit', words };
}
const F = { wordle, hangman, 'bulls-and-cows': bulls, 'word-search': search, connections };
function choose(view, me, level) {
  const v = view.mine; if (!v || view.myMoves > 200) return [{ type: 'finish' }];
  const game = Object.keys(F).find((k) => view.type === k) || view.type;
  const a = F[game](v, level); return a ? [a, { type: 'finish' }] : [{ type: 'finish' }];
}
module.exports = Object.fromEntries(Object.keys(F).map((k) => [k, { choose }]));
