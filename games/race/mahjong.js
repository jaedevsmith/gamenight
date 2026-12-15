'use strict';
// Mahjong Solitaire (the classic turtle layout, 144 tiles) as a race: everyone gets the same layout.
// A tile is free when nothing sits on it and its left or right side is open. Remove free tiles in matching
// pairs (any two flowers match, any two seasons match). Every deal can be cleared: it's built by
// removing pairs from the full layout, in reverse.
const { makeRace, shuffle } = require('./core');

// Positions in half-tile units: x2 = 2·column, y2 = 2·row, z = layer.
const POS = [];
const row = (y, x0, x1, z = 0) => { for (let x = x0; x <= x1; x++) POS.push({ x2: x * 2, y2: y * 2, z }); };
[[0, 1, 12], [1, 3, 10], [2, 2, 11], [3, 1, 12], [4, 1, 12], [5, 2, 11], [6, 3, 10], [7, 1, 12]].forEach(([y, a, b]) => row(y, a, b));
POS.push({ x2: 0, y2: 7, z: 0 }, { x2: 26, y2: 7, z: 0 }, { x2: 28, y2: 7, z: 0 });
for (let y = 1; y <= 6; y++) row(y, 4, 9, 1);
for (let y = 2; y <= 5; y++) row(y, 5, 8, 2);
for (let y = 3; y <= 4; y++) row(y, 6, 7, 3);
POS.push({ x2: 13, y2: 7, z: 4 });
const N = POS.length; // 144
const overlap = (a, b) => Math.abs(a.x2 - b.x2) < 2 && Math.abs(a.y2 - b.y2) < 2;
const ABOVE = POS.map((p) => POS.map((q, j) => (q.z === p.z + 1 && overlap(p, q) ? j : -1)).filter((j) => j >= 0));
const LEFT = POS.map((p) => POS.map((q, j) => (q.z === p.z && q.x2 === p.x2 - 2 && Math.abs(q.y2 - p.y2) < 2 ? j : -1)).filter((j) => j >= 0));
const RIGHT = POS.map((p) => POS.map((q, j) => (q.z === p.z && q.x2 === p.x2 + 2 && Math.abs(q.y2 - p.y2) < 2 ? j : -1)).filter((j) => j >= 0));
// The lone tile at the far left and the two at the far right sit beside the middle rows.
const isFree = (on, i) => on[i] && ABOVE[i].every((j) => !on[j]) && (LEFT[i].every((j) => !on[j]) || RIGHT[i].every((j) => !on[j]));

// Tiles: 3 suits × 9 × 4, winds × 4, dragons × 4, 4 flowers, 4 seasons.
const KINDS = [];
for (const s of ['dot', 'bam', 'char']) for (let n = 1; n <= 9; n++) KINDS.push(`${s}${n}`);
for (const w of ['E', 'S', 'W', 'N']) KINDS.push(`wind${w}`);
for (const d of ['R', 'G', 'W']) KINDS.push(`drag${d}`);
const TILES = []; for (const k of KINDS) for (let c = 0; c < 4; c++) TILES.push(k);
for (let i = 1; i <= 4; i++) TILES.push(`flower${i}`, `season${i}`);
const group = (t) => (t.startsWith('flower') ? 'flower' : t.startsWith('season') ? 'season' : t);
const match = (a, b) => group(a) === group(b);

function deal(rand) {
  // Pair up the tiles, then hand pairs out by removing two free positions at a time from the full layout.
  for (let tries = 0; tries < 200; tries++) {
    const groups = {}; for (const t of TILES) (groups[group(t)] = groups[group(t)] || []).push(t);
    const pairs = []; for (const g of Object.values(groups)) { const a = shuffle(g.slice(), rand); for (let k = 0; k < a.length; k += 2) pairs.push([a[k], a[k + 1]]); }
    shuffle(pairs, rand);
    const on = Array(N).fill(true); const tile = Array(N).fill(null); let ok = true;
    for (const [a, b] of pairs) {
      const free = []; for (let i = 0; i < N; i++) if (isFree(on, i)) free.push(i);
      if (free.length < 2) { ok = false; break; }
      const i = free[Math.floor(rand() * free.length)]; on[i] = false;
      const free2 = free.filter((j) => j !== i && isFree(on, j));
      if (!free2.length) { ok = false; break; }
      const j = free2[Math.floor(rand() * free2.length)]; on[j] = false;
      tile[i] = a; tile[j] = b;
    }
    if (ok) return tile;
  }
  throw new Error('Could not deal a layout.');
}
const pairsFree = (b) => { const f = []; for (let i = 0; i < N; i++) if (isFree(b.on, i)) f.push(i); const out = []; for (let x = 0; x < f.length; x++) for (let y = x + 1; y < f.length; y++) if (match(b.tile[f[x]], b.tile[f[y]])) out.push([f[x], f[y]]); return out; };
const spec = {
  type: 'mahjong-solitaire', name: 'Mahjong Solitaire', noun: 'layout', giveUpWord: 'stopped',
  init: (rand) => ({ tile: deal(rand), on: Array(N).fill(true), removed: 0, shuffles: 1, seed: Math.floor(rand() * 2 ** 31) }),
  move(b, a) {
    if (a.type === 'shuffle') {
      if (!b.shuffles) throw new Error('No shuffles left.'); b.shuffles--;
      const { rngFrom } = require('./core'); const idx = []; for (let i = 0; i < N; i++) if (b.on[i]) idx.push(i);
      const t = shuffle(idx.map((i) => b.tile[i]), rngFrom(b.seed)); idx.forEach((i, k) => { b.tile[i] = t[k]; }); return;
    }
    const i = Number(a.a); const j = Number(a.b);
    if (a.type !== 'pair' || i === j || !(i >= 0 && i < N) || !(j >= 0 && j < N)) throw new Error('Pick two tiles.');
    if (!isFree(b.on, i) || !isFree(b.on, j)) throw new Error('Both tiles have to be free (nothing on top, and a free side).');
    if (!match(b.tile[i], b.tile[j])) throw new Error('Those don\'t match.');
    b.on[i] = false; b.on[j] = false; b.removed += 2;
  },
  done: (b) => b.removed === N || (!pairsFree(b).length && !b.shuffles),
  score: (b) => b.removed,
  scoreText: (b) => (b.removed === N ? 'cleared it' : `${b.removed} of ${N} tiles`), progress: (b) => `${b.removed}/${N}`,
  // Tiles completely covered stay hidden.
  view: (b) => ({ game: 'mahjong-solitaire', rules: ['Remove free tiles in matching pairs. A tile is free when nothing sits on it and its left or right side is open.', 'Any two flowers match, and any two seasons. Every layout can be cleared.', 'Stuck? You get one shuffle of the tiles left. Most tiles removed wins; ties go to fewer moves.'],
    tiles: POS.map((p, i) => (b.on[i] ? { ...p, i, t: ABOVE[i].some((j) => b.on[j] && POS[j].x2 === p.x2 && POS[j].y2 === p.y2) ? null : b.tile[i], free: isFree(b.on, i) } : null)).filter(Boolean),
    removed: b.removed, shuffles: b.shuffles, moves: pairsFree(b).length }),
};
const race = makeRace(spec);
module.exports = { 'mahjong-solitaire': race };
module.exports._internals = { POS, isFree, match, pairsFree, N, ABOVE };
