'use strict';
// Backgammon move rules, shared by the server, Claude and the browser.
// Each player's checkers are counted from their own side: pos[0] = borne off, pos[1..24] = points
// (1 is the last point before bearing off, 24 is the far end), pos[25] = the bar. A point q of mine is
// point 25 - q of my opponent's.
(function (root) {
  const START = () => { const a = Array(26).fill(0); a[24] = 2; a[13] = 5; a[8] = 3; a[6] = 5; return a; };
  const pip = (pos) => pos.reduce((a, n, i) => a + (i === 25 ? 25 : i) * n * (i > 0 ? 1 : 0), 0);

  // One checker moving `d` from `from` (1-25). Returns the new [mine, theirs] or null if illegal.
  function step(mine, theirs, from, d) {
    if (!mine[from]) return null;
    if (mine[25] && from !== 25) return null;
    const to = from - d;
    if (to <= 0) {
      for (let i = 7; i <= 25; i++) if (mine[i]) return null; // everyone home first
      if (to < 0) for (let i = from + 1; i <= 6; i++) if (mine[i]) return null; // overshoot only from the back checker
      const m = mine.slice();
      m[from]--; m[0]++;
      return [m, theirs, { from, to: 0, d, hit: false }];
    }
    const opp = 25 - to;
    if (theirs[opp] >= 2) return null;
    const m = mine.slice();
    const t = theirs.slice();
    m[from]--; m[to]++;
    let hit = false;
    if (t[opp] === 1) { t[opp] = 0; t[25]++; hit = true; }
    return [m, t, { from, to, d, hit }];
  }

  // Every way to play the dice: sequences of steps using as many dice as possible (and the bigger die
  // when only one of two can be played). Returns [{ steps, mine, theirs }].
  function sequences(mine, theirs, dice) {
    const out = [];
    const seen = new Set();
    function rec(m, t, left, steps) {
      let moved = false;
      const tried = new Set();
      for (let i = 0; i < left.length; i++) {
        const d = left[i];
        if (tried.has(d)) continue;
        tried.add(d);
        for (let from = 25; from >= 1; from--) {
          const r = step(m, t, from, d);
          if (!r) continue;
          moved = true;
          rec(r[0], r[1], [...left.slice(0, i), ...left.slice(i + 1)], [...steps, r[2]]);
        }
      }
      if (!moved) {
        const key = `${m.join(',')}|${t.join(',')}|${steps.length}`;
        if (!seen.has(key) || !steps.length) { seen.add(key); out.push({ steps, mine: m, theirs: t }); }
      }
    }
    rec(mine, theirs, dice, []);
    const most = Math.max(...out.map((s) => s.steps.length));
    let best = out.filter((s) => s.steps.length === most);
    if (most === 1 && dice.length === 2 && dice[0] !== dice[1]) {
      const big = Math.max(...dice);
      if (best.some((s) => s.steps[0].d === big)) best = best.filter((s) => s.steps[0].d === big);
    }
    return best;
  }
  // The steps you can take right now: first steps of the best sequences.
  function firstSteps(mine, theirs, dice) {
    const seqs = sequences(mine, theirs, dice);
    const map = new Map();
    for (const s of seqs) if (s.steps.length) { const st = s.steps[0]; map.set(`${st.from}:${st.d}`, st); }
    return [...map.values()];
  }

  const api = { START, pip, step, sequences, firstSteps };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BackgammonRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
