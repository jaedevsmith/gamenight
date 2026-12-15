'use strict';
// Farkle scoring, shared by the server, Claude and the browser.
// Singles: 1 = 100, 5 = 50. Three of a kind: the face x 100 (three 1s = 1000). Four of a kind 1000,
// five 2000, six 3000. Six-dice sets: a 1-6 straight 1500, three pairs 1500, four of a kind plus a pair
// 1500, two triples 2500.
(function (root) {
  const TARGET = 10000;
  const counts = (dice) => { const c = [0, 0, 0, 0, 0, 0, 0]; for (const d of dice) c[d]++; return c; };
  const kind = (face, n) => (n === 3 ? (face === 1 ? 1000 : face * 100) : n === 4 ? 1000 : n === 5 ? 2000 : n === 6 ? 3000 : 0);

  // Points for a set of kept dice, if every die in it scores; 0 if any die is dead weight.
  function score(dice) {
    if (!dice.length) return 0;
    const c = counts(dice);
    if (dice.length === 6) {
      if (c.slice(1).every((n) => n === 1)) return 1500;
      const ns = c.slice(1).filter(Boolean).sort();
      if (ns.join() === '2,2,2') return 1500;
      if (ns.join() === '2,4') return 1500;
      if (ns.join() === '3,3') return 2500;
    }
    let pts = 0;
    for (let f = 1; f <= 6; f++) {
      let n = c[f];
      if (n >= 3) { pts += kind(f, n); n = 0; }
      if (f === 1) pts += n * 100;
      else if (f === 5) pts += n * 50;
      else if (n) return 0;
    }
    return pts;
  }
  // The most a roll can score if you keep the best dice (0 = farkle).
  function best(dice) {
    let top = 0;
    const n = dice.length;
    for (let mask = 1; mask < 1 << n; mask++) {
      const s = score(dice.filter((_, i) => mask & (1 << i)));
      if (s > top) top = s;
    }
    return top;
  }
  // Every scoring keep: [{ idx: [...], pts }], biggest first.
  function keeps(dice) {
    const out = [];
    const n = dice.length;
    for (let mask = 1; mask < 1 << n; mask++) {
      const idx = [];
      for (let i = 0; i < n; i++) if (mask & (1 << i)) idx.push(i);
      const s = score(idx.map((i) => dice[i]));
      if (s) out.push({ idx, pts: s });
    }
    return out.sort((a, b) => b.pts - a.pts || a.idx.length - b.idx.length);
  }
  const api = { TARGET, score, best, keeps, counts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FarkleRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
