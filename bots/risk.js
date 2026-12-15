'use strict';
// Claude for Risk.
//   Hard: picks a continent to take or hold, stacks reinforcements on the front that serves it, attacks
//     with good odds (blitzing), trades cards as soon as it can, and pulls idle armies to the front.
//   Medium: reinforces its weakest-looking front and attacks only with a big edge (2 to 1, easing to
//     1.1 to 1 by round 45 so a long standoff still ends).
//   Easy: scatters reinforcements and attacks on a whim, rolling once at a time from small stacks and
//     blitzing from big ones (late-game stacks run to the thousands).
const { T, ADJ, CONT, isSet, connected } = require('../games/risk');
function setIn(hand) { for (let a = 0; a < hand.length; a++) for (let b = a + 1; b < hand.length; b++) for (let c = b + 1; c < hand.length; c++) if (isSet([hand[a], hand[b], hand[c]])) return [a, b, c]; return null; }
const enemies = (v, me, t) => ADJ[t].filter((x) => v.own[x] !== me);
function targetContinent(v, me) {
  let best = null; let bs = -Infinity;
  for (const [name, [bonus, ts]] of Object.entries(CONT)) {
    const mine = ts.filter((t) => v.own[t] === me).length; const foes = ts.filter((t) => v.own[t] !== me).reduce((n, t) => n + v.army[t], 0);
    const sc = mine / ts.length * 10 + bonus - foes * 0.4 - ts.length * 0.3; if (sc > bs) { bs = sc; best = name; }
  }
  return best;
}
function choose(v, me, level) {
  if (v.turn !== me) return [];
  const mine = T.filter((t) => v.own[t] === me); const front = mine.filter((t) => enemies(v, me, t).length);
  if (v.phase === 'reinforce') {
    const set = setIn(v.hand); if (set && (v.hand.length >= 5 || level === 'hard')) return [{ type: 'trade', cards: set }];
    let pick;
    if (level === 'easy') pick = front[Math.floor(Math.random() * front.length)] || mine[0];
    else if (level === 'medium') pick = [...front].sort((a, b) => v.army[a] - enemies(v, me, a).reduce((n, x) => Math.max(n, v.army[x]), 0) - (v.army[b] - enemies(v, me, b).reduce((n, x) => Math.max(n, v.army[x]), 0)))[0] || mine[0];
    else {
      const goal = CONT[targetContinent(v, me)][1];
      const cand = front.map((t) => { const tgt = enemies(v, me, t); const inGoal = tgt.filter((x) => goal.includes(x)); const weak = Math.min(...tgt.map((x) => v.army[x])); return { t, sc: (goal.includes(t) ? 3 : 0) + inGoal.length * 2 - weak * 0.3 + v.army[t] * 0.15 }; });
      pick = (cand.sort((a, b) => b.sc - a.sc)[0] || { t: mine[0] }).t;
    }
    return [{ type: 'place', t: pick, n: level === 'easy' ? 1 : v.reserve }];
  }
  if (v.phase === 'occupy') { const m = v.pendingMove; const keep = enemies(v, me, m.from).filter((x) => x !== m.to).length ? Math.floor((v.army[m.from] - 1) / 2) : 0; return [{ type: 'occupy', n: Math.max(m.min, v.army[m.from] - 1 - keep) }]; }
  if (v.phase === 'attack') {
    const ratio = { easy: 1.0, medium: Math.max(1.1, 2.0 - (v.round || 1) * 0.02), hard: 1.35 }[level]; const goal = level === 'hard' ? CONT[targetContinent(v, me)][1] : [];
    const opts = [];
    for (const f of front) for (const t of enemies(v, me, f)) { if (v.army[f] < 3 && !(level === 'easy' && v.army[f] >= 2)) continue; if (v.army[f] - 1 < v.army[t] * ratio) continue; opts.push({ f, t, sc: (v.army[f] - v.army[t]) + (goal.includes(t) ? 5 : 0) + (level === 'easy' ? Math.random() * 6 : 0) }); }
    if (!opts.length || (level === 'easy' && Math.random() < 0.3)) return [{ type: 'end-attack' }];
    const o = opts.sort((a, b) => b.sc - a.sc)[0];
    return [{ type: 'attack', from: o.f, to: o.t, blitz: level !== 'easy' || v.army[o.f] >= 10 }, { type: 'end-attack' }];
  }
  if (v.phase === 'fortify') {
    if (level === 'easy') return [{ type: 'end' }];
    const inner = mine.filter((t) => !enemies(v, me, t).length && v.army[t] > 1).sort((a, b) => v.army[b] - v.army[a]);
    for (const src of inner) {
      const dst = front.filter((t) => connected({ own: v.own }, me, src, t)).sort((a, b) => enemies(v, me, b).reduce((n, x) => n + v.army[x], 0) - enemies(v, me, a).reduce((n, x) => n + v.army[x], 0))[0];
      if (dst) return [{ type: 'fortify', from: src, to: dst, n: v.army[src] - 1 }, { type: 'end' }];
    }
    return [{ type: 'end' }];
  }
  return [{ type: 'end' }];
}
module.exports = { risk: { choose } };
