'use strict';
// Claude for Clank!. Plays its hand, fights monsters it can beat, buys movement and skill (avoiding noisy
// cards), heads for an artifact, grabs it and runs for the exit — earlier if it's badly hurt or the
// countdown is ticking.
//   Hard: weighs each artifact's points against the walk there and back. Medium: goes for the nearest.
//   Easy: buys at random and doesn't watch its health as closely.
const { ROOMS, tunnelsFrom } = require('../games/clank');
const PREF = { 'Boots of Swiftness': 9, 'Master Burglar': 9, Archmage: 8, Brilliance: 7, Explorer: 7, 'Dead Run': 6, 'Rebel Scout': 6, 'Elven Cloak': 6, 'Crown Jewel': 6, Pickaxe: 5, 'Dragon Shrine': 5, 'Treasure Hunter': 5, Mercenary: 4, 'Silver Spear': 4, 'Healing Draught': 4, 'Treasure Map': 3, 'Lucky Coin': 2, 'Loud Brute': 1 };
function dist(from) { const d = { [from]: 0 }; const prev = {}; const q = [from]; while (q.length) { const u = q.shift(); for (const t of tunnelsFrom(u)) { if (d[t.to] !== undefined) continue; d[t.to] = d[u] + (t.kind === 'steep' ? 2 : 1) + (t.kind === 'monster' ? 0.6 : 0); prev[t.to] = u; q.push(t.to); } } return { d, prev }; }
function stepToward(from, target) { const { prev } = dist(from); let x = target; if (x === from) return null; while (prev[x] !== from) { x = prev[x]; if (x === undefined) return null; } return x; }
function choose(v, me, level) {
  if (v.turn !== me) return [];
  if (v.hand.length) return [{ type: 'play-all' }];
  const pl = v.seats[me]; const pool = v.pool;
  // Fight, then buy.
  const mi = v.row.findIndex((c) => c.monster && c.monster[0] <= pool.swords); if (mi >= 0) return [{ type: 'buy', i: mi }];
  const buys = v.row.map((c, i) => ({ c, i })).filter((x) => !x.c.monster && x.c.cost <= pool.skill);
  if (buys.length) { const pick = level === 'easy' ? buys[Math.floor(Math.random() * buys.length)] : buys.sort((a, b) => (PREF[b.c.name] || 3) - (PREF[a.c.name] || 3) || b.c.cost - a.c.cost)[0]; if (level !== 'easy' || Math.random() < 0.7) return [{ type: 'buy', i: pick.i }, { type: 'end' }]; }
  // Where to?
  const here = pl.at; const hurt = pl.dmg >= (level === 'easy' ? 9 : 7); const { d } = dist(here);
  if (!pl.artifact && v.rooms[here].art) return [{ type: 'take' }];
  let target;
  const home = dist(0).d;
  if (pl.artifact || hurt || (v.countdown && pl.turnsLeft !== null && home[here] > pl.turnsLeft * 1.5 - 1)) target = 0;
  else {
    const arts = v.rooms.map((r, i) => ({ i, art: r.art })).filter((x) => x.art);
    if (!arts.length) target = 0;
    else if (level === 'hard') target = arts.sort((a, b) => (b.art - (d[b.i] + home[b.i]) * 2.2) - (a.art - (d[a.i] + home[a.i]) * 2.2))[0].i;
    else target = arts.sort((a, b) => d[a.i] - d[b.i])[0].i;
  }
  if (target === 0 && here === 0) return [{ type: 'leave' }, { type: 'end' }];
  const next = stepToward(here, target);
  if (next !== null) { const t = v.exits.find((x) => x.to === next); const cost = t && t.kind === 'steep' ? 2 : 1; if (t && pool.boots >= cost && !(t.kind === 'monster' && pool.swords < 1 && pl.dmg >= 8)) return [{ type: 'go', to: next }, { type: 'end' }]; }
  return [{ type: 'end' }];
}
module.exports = { clank: { choose } };
