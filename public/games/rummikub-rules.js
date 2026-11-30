'use strict';
// Rummikub set rules, shared by the server engine and the browser so both agree on what's valid.
// Tile: { id, n: 1..13 (0 = joker), c: 'r' | 'b' | 'k' | 'o' | 'j' }
(function (root) {
  const COLOR_ORDER = { r: 0, b: 1, k: 2, o: 3, j: 4 };

  // Is this pile of tiles a legal set? Order doesn't matter; jokers fill whatever is needed.
  // Returns { valid, kind, value, ordered }. A joker counts as the tile it stands in for.
  function analyze(tiles) {
    const size = tiles.length;
    const nat = tiles.filter((t) => t.n !== 0);
    const jokers = tiles.filter((t) => t.n === 0);
    const fallback = [...nat].sort((a, b) => a.n - b.n || COLOR_ORDER[a.c] - COLOR_ORDER[b.c]).concat(jokers);
    if (size < 3 || nat.length === 0) return { valid: false, kind: null, value: 0, ordered: fallback };

    let group = null;
    if (size <= 4 && nat.every((t) => t.n === nat[0].n) && new Set(nat.map((t) => t.c)).size === nat.length) {
      group = { valid: true, kind: 'group', value: nat[0].n * size, ordered: [...nat].sort((a, b) => COLOR_ORDER[a.c] - COLOR_ORDER[b.c]).concat(jokers) };
    }

    let run = null;
    const nums = nat.map((t) => t.n);
    const lo = Math.min(...nums);
    const hi = Math.max(...nums);
    if (size <= 13 && nat.every((t) => t.c === nat[0].c) && new Set(nums).size === nums.length && hi - lo + 1 <= size) {
      const start = Math.min(lo, 14 - size); // spare jokers go on the high end when there's room
      const spare = [...jokers];
      const ordered = [];
      for (let n = start; n < start + size; n++) ordered.push(nat.find((t) => t.n === n) || spare.shift());
      run = { valid: true, kind: 'run', value: (size * (2 * start + size - 1)) / 2, ordered };
    }

    if (group && run) return group.value >= run.value ? group : run;
    return group || run || { valid: false, kind: null, value: 0, ordered: fallback };
  }

  const rackPoints = (tiles) => tiles.reduce((a, t) => a + (t.n === 0 ? 30 : t.n), 0);

  const api = { analyze, rackPoints, COLOR_ORDER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RummikubRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
