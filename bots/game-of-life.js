'use strict';
// Claude for The Game of Life. Most of it is the spinner; the choices are college or work, which career,
// and which house. Hard goes to college, takes the best salary and only buys a house it can pay for in
// cash (loans cost 20% more to repay). Medium chooses by feel; easy grabs the fanciest house it sees.
function choose(v, me, level) {
  if (v.turn !== me) return [];
  const pl = v.ps[me];
  if (v.phase === 'path') return [{ type: 'path', path: level === 'hard' ? 'college' : level === 'easy' ? 'career' : Math.random() < 0.5 ? 'college' : 'career' }];
  if (v.phase === 'career') { const best = v.offer.reduce((b, o, i) => (o.salary > v.offer[b].salary ? i : b), 0); return [{ type: 'career', pick: level === 'easy' ? Math.floor(Math.random() * v.offer.length) : best }]; }
  if (v.phase === 'house') {
    const idx = v.offer.map((o, i) => i);
    if (level === 'easy') return [{ type: 'house', pick: idx.sort((a, b) => v.offer[b].price - v.offer[a].price)[0] }];
    if (level === 'medium') return [{ type: 'house', pick: Math.random() < 0.7 ? idx.sort((a, b) => v.offer[a].price - v.offer[b].price)[0] : null }];
    const ok = idx.filter((i) => v.offer[i].price <= pl.cash).sort((a, b) => v.offer[b].price - v.offer[a].price);
    return [{ type: 'house', pick: ok.length ? ok[0] : null }];
  }
  return [{ type: 'spin' }];
}
module.exports = { 'game-of-life': { choose } };
