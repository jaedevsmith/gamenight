'use strict';
// Claude for the race board games. Snakes and Ladders and Candy Land have nothing to decide, so every
// level just rolls or draws. Ludo and Trouble: Easy moves a random token. Medium captures when it can,
// then brings tokens out, then moves the leader. Hard also avoids stopping right in front of an
// opponent and spreads its tokens so one capture can't wreck it.
const R = require('../games/family/race');
function choose(type) {
  const E = R[type];
  return (v, me, level) => {
    if (v.phase === 'roll') return [{ type: 'roll' }];
    const C = v.cfg; const i = v.players.indexOf(me);
    const startOf = (j) => (v.seats[j] * C.T) / 4; const abs = (j, r) => (startOf(j) + r) % C.T;
    const oppSquares = []; v.players.forEach((q, j) => { if (j !== i) v.tokens[j].forEach((r) => { if (r >= 0 && r < C.main) oppSquares.push({ sq: abs(j, r), j, r }); }); });
    const score = (m) => {
      if (level === 'easy') return Math.random();
      let sc = 0;
      if (m.to < C.main) { const sq = abs(i, m.to); if (!C.safe.includes(sq) && oppSquares.some((o) => o.sq === sq)) sc += 50; }
      if (m.to === C.fin || (C.finishSlots && m.to >= C.main)) sc += 30;
      if (m.from === -1) sc += 25;
      if (m.to >= C.main) sc += 10;
      sc += m.to * 0.2;
      if (level === 'hard' && m.to < C.main) {
        const sq = abs(i, m.to); const danger = !C.safe.includes(sq) && oppSquares.some((o) => { const d = (sq - o.sq + C.T) % C.T; return d >= 1 && d <= 6; });
        const wasDanger = m.from >= 0 && m.from < C.main && oppSquares.some((o) => { const d = (abs(i, m.from) - o.sq + C.T) % C.T; return d >= 1 && d <= 6; });
        if (danger) sc -= 5; if (wasDanger && !danger) sc += 8; if (C.safe.includes(sq)) sc += 3;
      }
      return sc;
    };
    return [...v.legal].sort((a, b) => score(b) - score(a)).map((m) => ({ type: 'move', token: m.token }));
  };
}
module.exports = { ludo: { choose: choose('ludo') }, trouble: { choose: choose('trouble') }, 'snakes-and-ladders': { choose: () => [{ type: 'roll' }] }, 'candy-land': { choose: () => [{ type: 'draw' }] } };
