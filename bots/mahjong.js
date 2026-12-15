'use strict';
// Claude for Mahjong Solitaire. It sees what you see (buried tiles are unknown).
//   Hard: weighs each pair by how many tiles it frees, clears a kind all at once when all four are free,
//     digs from the tall middle first, and looks one move ahead. Medium: likes four-of-a-kind and
//     uncovering tiles, otherwise picks freely. Easy: any pair.
const { POS, isFree, match, N } = require('../games/race/mahjong')._internals;
function choose(view, me, level) {
  const v = view.mine; if (!v || view.myMoves > 200) return [{ type: 'finish' }];
  const on = Array(N).fill(false); const tile = Array(N).fill(null);
  for (const t of v.tiles) { on[t.i] = true; tile[t.i] = t.t || `?${t.i}`; }
  const freeNow = () => { const f = []; for (let i = 0; i < N; i++) if (isFree(on, i) && !tile[i].startsWith('?')) f.push(i); return f; };
  const pairs = []; const f = freeNow(); for (let x = 0; x < f.length; x++) for (let y = x + 1; y < f.length; y++) if (match(tile[f[x]], tile[f[y]])) pairs.push([f[x], f[y]]);
  if (!pairs.length) return v.shuffles ? [{ type: 'shuffle' }, { type: 'finish' }] : [{ type: 'finish' }];
  if (level === 'easy') { const p = pairs[Math.floor(Math.random() * pairs.length)]; return [{ type: 'pair', a: p[0], b: p[1] }, { type: 'finish' }]; }
  const kindFree = (p) => f.filter((i) => match(tile[i], tile[p[0]])).length;
  const score = (p) => {
    const before = freeNow().length; on[p[0]] = false; on[p[1]] = false; const after = freeNow();
    let s = (after.length - before + 2) * 2 + (kindFree(p) === 4 ? 6 : kindFree(p) === 3 ? -3 : 0);
    if (level === 'hard') {
      s += (POS[p[0]].z + POS[p[1]].z) * 1.5;
      // How long a row each tile shortens: ends of long rows are where layouts get stuck.
      for (const i of p) s += Math.abs(POS[i].x2 - 13) * 0.08;
      let next = 0; for (let x = 0; x < after.length; x++) for (let y = x + 1; y < after.length; y++) if (match(tile[after[x]], tile[after[y]])) next++;
      s += Math.min(next, 8) * 0.6;
    }
    on[p[0]] = true; on[p[1]] = true; return s + (level === 'medium' ? Math.random() * 4 : 0);
  };
  let best = pairs[0]; let bv = -Infinity; for (const p of pairs) { const s = score(p); if (s > bv) { bv = s; best = p; } }
  return [{ type: 'pair', a: best[0], b: best[1] }, { type: 'finish' }];
}
module.exports = { 'mahjong-solitaire': { choose } };
