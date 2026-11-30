'use strict';
// Rummikub bot: lays down the biggest sets it can make from its rack (30 points' worth for the first
// play), then tacks single tiles onto the ends of runs and onto groups already on the table.
// It doesn't rearrange the table the way a strong human player would.
const { analyze } = require('../public/games/rummikub-rules');

const isJoker = (t) => t.n === 0;

// Candidate sets from these tiles, best first: groups and runs from real tiles, then ones a joker completes.
function candidates(tiles) {
  const nat = tiles.filter((t) => !isJoker(t));
  const jokers = tiles.filter(isJoker);
  const out = [];
  for (let n = 1; n <= 13; n++) {
    const same = [...new Map(nat.filter((t) => t.n === n).map((t) => [t.c, t])).values()];
    if (same.length >= 3) out.push(same.slice(0, 4));
    else if (same.length === 2 && jokers.length) out.push([...same, jokers[0]]);
  }
  for (const c of ['r', 'b', 'k', 'o']) {
    const nums = [...new Map(nat.filter((t) => t.c === c).map((t) => [t.n, t])).values()].sort((a, b) => a.n - b.n);
    let run = [];
    const flush = () => {
      if (run.length >= 3) out.push(run);
      else if (run.length === 2 && jokers.length) out.push([...run, jokers[0]]);
      run = [];
    };
    for (const t of nums) {
      if (run.length && t.n !== run[run.length - 1].n + 1) flush();
      run.push(t);
    }
    flush();
    // Two tiles with a one-number gap, filled by a joker.
    if (jokers.length) for (let i = 0; i + 1 < nums.length; i++) if (nums[i + 1].n === nums[i].n + 2) out.push([nums[i], jokers[0], nums[i + 1]]);
  }
  return out.map((s) => ({ tiles: s, a: analyze(s) })).filter((x) => x.a.valid).sort((x, y) => y.tiles.length - x.tiles.length || y.a.value - x.a.value);
}

// Greedily pick non-overlapping sets from the rack.
function setsFrom(rack) {
  let left = [...rack];
  const chosen = [];
  for (;;) {
    const best = candidates(left)[0];
    if (!best) break;
    chosen.push(best);
    left = left.filter((t) => !best.tiles.includes(t));
  }
  return { chosen, left };
}

// Easy only lays down sets from its rack. Medium also adds tiles onto the table. Hard also borrows tiles from the table.
function choose(v, me, level = 'hard') {
  const draw = [{ type: 'draw' }];
  const table = v.table.map((s) => [...s]);
  const { chosen, left } = setsFrom(v.rack);
  if (!v.melded[me]) {
    const value = chosen.reduce((a, s) => a + s.a.value, 0);
    if (value < v.firstPlayMin) return draw;
    return [{ type: 'play', table: [...table, ...chosen.map((s) => s.tiles)].map((s) => s.map((t) => t.id)) }, ...draw];
  }
  // Borrow: an end of a long run, or one tile of a four-group, can be pulled off to finish a new set
  // with two or more rack tiles.
  const sets = [...table];
  let rest = [...left];
  if (level === 'easy') {
    if (!chosen.length) return draw;
    return [{ type: 'play', table: [...table, ...chosen.map((s) => s.tiles)].map((s) => s.map((t) => t.id)) }, ...draw];
  }
  for (let changed = level === 'hard'; changed;) {
    changed = false;
    outer: for (let i = 0; i < sets.length; i++) {
      const set = sets[i];
      const a = analyze(set);
      const spare = a.kind === 'group' && set.length === 4 ? set : a.kind === 'run' && set.length >= 4 ? [a.ordered[0], a.ordered[a.ordered.length - 1]] : [];
      for (const t of spare) {
        if (isJoker(t)) continue;
        const remaining = set.filter((x) => x !== t);
        if (!analyze(remaining).valid) continue;
        const found = candidates([...rest, t]).find((c) => c.tiles.includes(t) && c.tiles.length - 1 >= 2);
        if (!found) continue;
        sets[i] = remaining;
        sets.push([...found.tiles]);
        rest = rest.filter((x) => !found.tiles.includes(x));
        changed = true;
        break outer;
      }
    }
  }
  sets.push(...chosen.map((s) => [...s.tiles]));
  for (let changed = true; changed;) {
    changed = false;
    for (const t of [...rest]) {
      if (isJoker(t) && rest.length > 1) continue; // save jokers unless it's the last tile
      const i = sets.findIndex((s) => analyze([...s, t]).valid);
      if (i >= 0) {
        sets[i] = [...sets[i], t];
        rest = rest.filter((x) => x !== t);
        changed = true;
      }
    }
  }
  if (rest.length === v.rack.length) return draw;
  const opts = [{ type: 'play', table: sets.map((s) => s.map((t) => t.id)) }];
  // Plainer fallback: only the new sets, no extensions.
  if (chosen.length) opts.push({ type: 'play', table: [...table, ...chosen.map((s) => s.tiles)].map((s) => s.map((t) => t.id)) });
  return [...opts, ...draw];
}

module.exports = { choose };
