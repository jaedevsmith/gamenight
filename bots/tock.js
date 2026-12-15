'use strict';
// Claude for Tock. Easy plays any legal card. Medium prefers sending opponents home, then getting pegs
// home or out, then the biggest move, and saves aces and kings when it has pegs to bring out. Hard also
// uses the 4 to slip backward past its own start toward home, avoids landing just in front of opponents,
// and swaps with the jack when the swap gains ground.
function choose(v, me, level) {
  if (!v.legal.length) return v.hand.slice().sort((a, b) => a.r - b.r).map((c) => ({ type: 'discard', card: c.id }));
  const i = v.actingFor; const T = v.T; const S = v.SEAT;
  const startAbs = (j) => v.seats[j] * S; const abs = (j, r) => (startAbs(j) + r) % T;
  const cardOf = (id) => v.hand.find((c) => c.id === id);
  const opp = []; v.pegs.forEach((ps, j) => { if (!v.teams.some((t) => t.includes(v.players[j]) && t.includes(v.players[i]))) ps.forEach((r) => { if (r >= 0 && r < T) opp.push(abs(j, r)); }); });
  const score = (m) => {
    if (level === 'easy') return Math.random();
    const from = v.pegs[i][m.peg]; const c = cardOf(m.card); let sc = 0;
    if (m.swap) { const theirR = v.pegs[m.swap.j][m.swap.k]; const gain = ((abs(m.swap.j, theirR) - startAbs(i) + T) % T) - from; return level === 'hard' ? gain : gain / 2; }
    if (m.to < T && opp.includes(abs(i, m.to))) sc += 40;
    if (m.to >= T) sc += 30;
    if (from === -1) sc += 20;
    const dist = from === -1 ? 0 : m.to >= from ? m.to - from : -(from - m.to);
    sc += dist * 0.8;
    if (level === 'hard' && c.r === 4 && from >= 0 && from <= 3) sc += 25; // back past start toward home
    if ((c.r === 14 || c.r === 13) && from !== -1 && v.pegs[i].some((r) => r === -1)) sc -= 15;
    if (level === 'hard' && m.to < T) { const a = abs(i, m.to); if (opp.some((o) => { const d = (a - o + T) % T; return d >= 1 && d <= 12; })) sc -= 6; }
    return sc;
  };
  return [...v.legal].sort((a, b) => score(b) - score(a)).map((m) => ({ type: 'play', card: m.card, peg: m.peg, swap: m.swap }));
}
module.exports = { tock: { choose } };
