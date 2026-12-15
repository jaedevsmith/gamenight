'use strict';
// Claude for the duel games: alpha-beta search over the game's pure rules, to a depth per level, with
// a node budget so a turn never takes long. Easy mixes in random moves; Medium searches shallow.
const WIN = 1e6;

function searchBest(spec, pos, depth, budget) {
  const me = pos.side;
  let nodes = 0;
  const order = (p, ms) => (spec.orderMoves ? spec.orderMoves(p, ms) : ms);
  function negamax(p, d, alpha, beta) {
    nodes++;
    const r = spec.result(p);
    if (r !== null && r !== undefined) return r === 'draw' ? 0 : (r === p.side ? WIN + d : -WIN - d);
    if (d === 0 || nodes > budget) return spec.evaluate(p, p.side);
    const ms = order(p, spec.moves(p));
    if (!ms.length) return spec.evaluate(p, p.side);
    let best = -Infinity;
    for (const m of ms) {
      const n = spec.play(p, m);
      // Games where a move can keep the turn (Dots and Boxes, Mancala) don't flip the sign.
      const v = n.side === p.side ? negamax(n, d - 1, alpha, beta) : -negamax(n, d - 1, -beta, -alpha);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
  const ms = order(pos, spec.moves(pos));
  const scored = [];
  for (const m of ms) {
    const n = spec.play(pos, m);
    const v = n.side === me ? negamax(n, depth - 1, -Infinity, Infinity) : -negamax(n, depth - 1, -Infinity, Infinity);
    scored.push({ m, v: v + Math.random() * 0.01 });
  }
  return scored.sort((a, b) => b.v - a.v);
}

function makeDuelBot(engine) {
  const spec = engine.duel;
  const D = spec.depth || { easy: 1, medium: 2, hard: 4 };
  const B = spec.budget || { easy: 2000, medium: 20000, hard: 120000 };
  return {
    choose(v, me, level) {
      const legal = v.legal;
      if (!legal.length) return [];
      if (level === 'easy' && Math.random() < (spec.easyRandom ?? 0.35)) {
        const shuffled = legal.slice().sort(() => Math.random() - 0.5);
        return shuffled.map((m) => ({ type: 'move', move: m }));
      }
      const ranked = searchBest(spec, v.pos, D[level] || 2, B[level] || 20000);
      return ranked.map((x) => ({ type: 'move', move: x.m }));
    },
  };
}

module.exports = { makeDuelBot, searchBest };
