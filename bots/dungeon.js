'use strict';
// Claude for Scoundrel and Dungeon Bounty.
//   Scoundrel: medium and hard try every order for the room and keep the line that leaves it healthiest
//     with a useful weapon; medium runs only to dodge death, hard also runs from rooms that would cost too much. Easy plays loosely.
//   Dungeon Bounty: keeps the most useful card, catches outlaws with the fewest snares it can, and
//     decides between paying off and losing grit. Easy keeps cards at random.
const { scoundrel: SC, 'dungeon-bounty': DB } = require('../games/race/dungeon')._specs;
const val = (c) => (c.r === 1 ? 14 : c.r);
const isMon = (c) => c.s === 'C' || c.s === 'S';

function scEval(b, smart) {
  if (b.dead || b.hp <= 0) return -1000; let h = b.hp * 3; const reach = b.weapon ? Math.min(b.weapon.r, b.lastKill === null ? 14 : b.lastKill - 1) : 0; if (b.weapon) h += reach * 1.6;
  // Hard also weighs the card it leaves behind for the next room.
  if (smart) for (const c of b.room) h += isMon(c) ? -Math.max(0, val(c) - reach) * 1.2 : c.s === 'H' ? Math.min(c.r, 20 - b.hp) * 1.2 : (c.r - reach) * 0.8;
  return h;
}
function scOptions(b) {
  const out = []; for (const c of b.room) { if (isMon(c)) { if (b.weapon && (b.lastKill === null || val(c) < b.lastKill)) out.push({ type: 'play', card: c.id }); out.push({ type: 'play', card: c.id, bare: true }); } else out.push({ type: 'play', card: c.id }); }
  return out;
}
function scoundrel(v, level) {
  const b = { deck: [], room: v.room.slice(), hp: v.hp, weapon: v.weapon, lastKill: v.lastKill, ranLast: !v.canRun, potionUsed: v.potionUsed, played: v.played, dead: false, lastPotion: 0 };
  const opts = scOptions(b);
  if (level === 'easy') { if (v.canRun && Math.random() < 0.1) return { type: 'avoid' }; const nonBare = opts.filter((o) => !o.bare || !b.weapon); return nonBare[Math.floor(Math.random() * nonBare.length)] || opts[0]; }
  // Simulate within the room only (the next cards are unknown), with SC.move on copies.
  const sim = (x, a) => { const y = structuredClone(x); y.deck = []; try { SC.move(y, a); } catch (e) { return null; } return y; };
  const toPlay = 3 - v.played;
  let best = { v: -Infinity, a: null };
  const go = (x, depth, first) => {
    if (depth === 0 || x.dead || !x.room.length || x.played === 0 && first) { const e = scEval(x, level === 'hard'); if (e > best.v) best = { v: e, a: first }; return; }
    for (const a of scOptions(x)) { const y = sim(x, a); if (!y) continue; go(y, depth - 1, first || a); }
  };
  go(b, toPlay, null);
  if (v.canRun && level === 'medium' && best.v <= -1000) return { type: 'avoid' };
  if (v.canRun && level === 'hard') {
    const lose = scEval(b, true) - best.v; const room = v.room.filter(isMon).reduce((s, c) => s + val(c), 0);
    if (best.v <= -1000 || (lose > 60 && room > 18)) return { type: 'avoid' };
  }
  return best.a || opts[0];
}

function cardWorth(v, c, level) {
  const tools = v.pack.filter((x) => x.s === 'C');
  if (c.s === 'D') return c.r + (level === 'hard' && tools.some((t) => t.r === c.r) ? c.r * 1.2 : 0);
  if (c.s === 'C') { if (c.r > v.grit) return c.r * 0.3; const weakest = tools.length >= 2 ? Math.min(...tools.map((t) => t.r)) : 0; return tools.length >= 2 ? (c.r - weakest) * 1.4 : c.r * 1.6; }
  if (c.s === 'S') return c.r * 0.9 + (level === 'hard' && tools.some((t) => t.r === c.r) ? c.r * 0.8 : 0);
  return 0;
}
function bounty(v, level) {
  const out = v.up.find((c) => c.r > 10);
  if (out) {
    const need = v.cost - v.power; const snares = v.pack.filter((c) => c.s === 'S');
    const tools = v.pack.filter((c) => c.s === 'C' && v.grit >= c.r);
    const sv = (s) => s.r * (tools.some((t) => t.r === s.r) ? 2 : 1);
    if (need <= 0) return { type: 'face', snares: [] };
    // Smallest set of snares that's enough (hard tries every subset; others add the biggest first).
    let pick = null;
    if (level === 'hard') { let bestSum = Infinity; for (let m = 1; m < 1 << snares.length; m++) { const set = snares.filter((_, k) => (m >> k) & 1); const tot = set.reduce((s, x) => s + sv(x), 0); const cost = set.reduce((s, x) => s + x.r, 0); if (tot >= need && cost < bestSum) { bestSum = cost; pick = set; } } }
    else { const sorted = [...snares].sort((a, b) => sv(b) - sv(a)); const set = []; let tot = 0; for (const s of sorted) { if (tot >= need) break; set.push(s); tot += sv(s); } if (tot >= need) pick = set; }
    if (pick) return { type: 'face', snares: pick.map((s) => s.id) };
    const cheap = [...v.pack].sort((a, b) => cardWorth(v, a, level) - cardWorth(v, b, level))[0];
    if (cheap && (v.grit <= 2 || cardWorth(v, cheap, level) < (level === 'hard' ? 5 : 3))) return { type: 'payoff', card: cheap.id };
    return { type: 'letgo' };
  }
  if (v.up.length === 1) { const c = v.up[0]; return cardWorth(v, c, level) > 0.5 ? keep(v, c, level) : { type: 'leave' }; }
  const pickC = level === 'easy' ? v.up[Math.floor(Math.random() * v.up.length)] : [...v.up].sort((a, b) => cardWorth(v, b, level) - cardWorth(v, a, level))[0];
  return keep(v, pickC, level);
}
function keep(v, c, level) {
  const tools = v.pack.filter((x) => x.s === 'C');
  if (c.s === 'C' && tools.length >= 2) { const drop = [...tools].sort((a, b) => a.r - b.r)[0]; return { type: 'keep', card: c.id, drop: drop.id }; }
  return { type: 'keep', card: c.id };
}

function choose(view, me, level) {
  const v = view.mine; if (!v || view.myMoves > 400) return [{ type: 'finish' }];
  const a = v.game === 'scoundrel' ? scoundrel(v, level) : bounty(v, level);
  const fall = v.game === 'scoundrel' ? (v.room[0] ? [{ type: 'play', card: v.room[0].id, bare: true }] : []) : [{ type: 'letgo' }, v.up[0] ? { type: 'keep', card: v.up[0].id } : null, { type: 'leave' }].filter(Boolean);
  return [a, ...fall, { type: 'finish' }].filter(Boolean);
}
module.exports = { scoundrel: { choose }, 'dungeon-bounty': { choose } };
