'use strict';
// Gin Rummy melds: sets (3-4 of a rank) and runs (3+ in a suit, ace low). Finds the arrangement with
// the least deadwood. Card values: ace 1, faces 10.
const dv = (c) => (c.r === 14 ? 1 : Math.min(c.r, 10));
const low = (c) => (c.r === 14 ? 1 : c.r);
function candidates(cards) {
  const out = [];
  const byRank = new Map();
  for (const c of cards) { const k = low(c); if (!byRank.has(k)) byRank.set(k, []); byRank.get(k).push(c); }
  for (const g of byRank.values()) if (g.length >= 3) { out.push(g.slice(0, 3)); if (g.length === 4) { out.push(g); for (let i = 0; i < 4; i++) out.push(g.filter((_, j) => j !== i)); } }
  for (const s of ['S', 'H', 'C', 'D']) {
    const suit = cards.filter((c) => c.s === s).sort((a, b) => low(a) - low(b));
    for (let i = 0; i < suit.length; i++) { const run = [suit[i]]; for (let j = i + 1; j < suit.length && low(suit[j]) === low(run[run.length - 1]) + 1; j++) { run.push(suit[j]); if (run.length >= 3) out.push(run.slice()); } }
  }
  return out;
}
function best(cards) {
  const cand = candidates(cards);
  let top = { dead: cards.reduce((a, c) => a + dv(c), 0), melds: [] };
  const rec = (i, used, melds) => {
    const rest = cards.filter((c) => !used.has(c.id));
    const dead = rest.reduce((a, c) => a + dv(c), 0);
    if (dead < top.dead) top = { dead, melds: melds.slice() };
    for (let k = i; k < cand.length; k++) { const m = cand[k]; if (m.some((c) => used.has(c.id))) continue; m.forEach((c) => used.add(c.id)); melds.push(m); rec(k + 1, used, melds); melds.pop(); m.forEach((c) => used.delete(c.id)); }
  };
  rec(0, new Set(), []);
  const used = new Set(top.melds.flat().map((c) => c.id));
  return { dead: top.dead, melds: top.melds, deadwood: cards.filter((c) => !used.has(c.id)) };
}
// Lay off the defender's deadwood onto the knocker's melds, as far as possible.
function layoff(melds, cards) {
  const ms = melds.map((m) => m.slice()); let left = cards.slice(); let moved = true;
  while (moved) {
    moved = false;
    for (const c of left) for (const m of ms) {
      const isSet = m.every((x) => low(x) === low(m[0]));
      const fits = isSet ? low(c) === low(m[0]) && m.length < 4 : c.s === m[0].s && (low(c) === Math.min(...m.map(low)) - 1 || low(c) === Math.max(...m.map(low)) + 1);
      if (fits) { m.push(c); left = left.filter((x) => x !== c); moved = true; break; }
    }
  }
  return left;
}
module.exports = { best, layoff, dv };
