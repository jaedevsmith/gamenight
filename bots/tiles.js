'use strict';
// Claude for Dominoes and Qwirkle.
const SM = require('../public/games/shape-match-rules');

// ---------- Dominoes ----------
// Hard: plays the move that scores (All Fives) or sheds the most pips, keeping a spread of numbers.
function dominoes(v, me, level) {
  const ids = Object.keys(v.playable).map(Number);
  if (!ids.length) return [{ type: 'draw' }];
  const hand = v.hand;
  const moves = [];
  for (const id of ids) for (const side of v.playable[id]) {
    const t = hand.find((x) => x.id === id);
    let score = t.a + t.b + (t.a === t.b ? 3 : 0);
    if (v.rules.fives && v.ends) {
      const [l, r] = v.ends;
      const match = side === 'left' ? l : r;
      const out = t.a === match ? t.b : t.a;
      const lone = v.line.length === 1 ? v.line[0] : null;
      let other = side === 'left' ? r : l;
      const otherEnd = side === 'left' ? v.line[v.line.length - 1] : v.line[0];
      if (!lone && otherEnd.a === otherEnd.b) other *= 2;
      if (lone && lone.a === lone.b) other = lone.a * 2;
      const ends = (t.a === t.b ? out * 2 : out) + other;
      if (ends % 5 === 0) score += ends * 3;
    }
    if (v.rules.f3 && v.ends) {
      const [l, r] = v.ends; const match = side === 'left' ? l : r; const out = t.a === match ? t.b : t.a; let other = side === 'left' ? r : l;
      const otherEnd = side === 'left' ? v.line[v.line.length - 1] : v.line[0]; if (v.line.length > 1 && otherEnd.a === otherEnd.b) other *= 2;
      const n = (t.a === t.b ? out * 2 : out) + other; const pts = (n % 5 === 0 ? n / 5 : 0) + (n % 3 === 0 ? n / 3 : 0);
      if (level !== 'easy') score += pts * 6;
    }
    // Keep numbers we still hold matches for.
    const rest = hand.filter((x) => x.id !== id);
    const keepsOut = rest.filter((x) => x.a === t.a || x.b === t.a || x.a === t.b || x.b === t.b).length;
    score += keepsOut;
    if (level === 'easy') score = Math.random();
    moves.push({ score, m: { type: 'play', tileId: id, side } });
  }
  moves.sort((a, b) => b.score - a.score);
  return moves.map((x) => x.m);
}

// ---------- Qwirkle ----------
// A beam search over placements: start from every legal single tile, then keep extending the run.
function placements(board, hand, width = 30) {
  const found = [];
  let layer = [];
  for (const [x, y] of SM.frontier(board)) for (const t of hand) {
    const pl = [{ x, y, tile: t }];
    const r = SM.check(board, pl);
    if (r.ok) layer.push({ pl, pts: r.points });
  }
  const sig = (pl) => pl.map((p) => `${p.tile.id}@${p.x},${p.y}`).sort().join(';');
  const seen = new Set();
  while (layer.length) {
    layer.sort((a, b) => b.pts - a.pts);
    layer = layer.slice(0, width);
    found.push(...layer);
    const nextLayer = [];
    for (const cand of layer) {
      const used = new Set(cand.pl.map((p) => p.tile.id));
      const tmp = { ...board };
      for (const p of cand.pl) tmp[SM.key(p.x, p.y)] = p.tile;
      const dirs = cand.pl.length === 1 ? [[1, 0], [0, 1]] : cand.pl[0].y === cand.pl[1].y ? [[1, 0]] : [[0, 1]];
      for (const [dx, dy] of dirs) {
        const line = SM.run(tmp, cand.pl[0].x, cand.pl[0].y, dx, dy);
        const a = line[0];
        const b = line[line.length - 1];
        for (const [x, y] of [[a.x - dx, a.y - dy], [b.x + dx, b.y + dy]]) for (const t of hand) {
          if (used.has(t.id)) continue;
          const pl = [...cand.pl, { x, y, tile: t }];
          const s = sig(pl);
          if (seen.has(s)) continue;
          seen.add(s);
          const r = SM.check(board, pl);
          if (r.ok) nextLayer.push({ pl, pts: r.points });
        }
      }
    }
    layer = nextLayer;
  }
  return found;
}
function shapeMatch(v, me, level) {
  const all = placements(v.board, v.hand, level === 'hard' ? 40 : 12);
  const moves = [];
  if (all.length) {
    all.sort((a, b) => b.pts - a.pts);
    let pick = all;
    if (level === 'easy') pick = all.slice().sort(() => Math.random() - 0.5);
    else if (level === 'medium') pick = all.slice(Math.min(2, all.length - 1));
    for (const c of pick.slice(0, 6)) moves.push({ type: 'place', tiles: c.pl.map((p) => ({ id: p.tile.id, x: p.x, y: p.y })) });
    for (const c of all.slice(0, 3)) moves.push({ type: 'place', tiles: c.pl.map((p) => ({ id: p.tile.id, x: p.x, y: p.y })) });
  }
  if (v.bagCount) {
    // Swap duplicates and loners: keep the biggest group that shares a color or shape.
    const groups = [];
    for (let i = 0; i < 6; i++) {
      groups.push(v.hand.filter((t) => t.c === i));
      groups.push(v.hand.filter((t) => t.sh === i));
    }
    groups.sort((a, b) => b.length - a.length);
    const keep = new Set(groups[0].map((t) => t.id));
    const give = v.hand.filter((t) => !keep.has(t.id)).slice(0, v.bagCount);
    if (give.length) moves.push({ type: 'swap', ids: give.map((t) => t.id) });
    moves.push({ type: 'swap', ids: v.hand.slice(0, Math.min(v.hand.length, v.bagCount)).map((t) => t.id) });
  }
  moves.push({ type: 'pass' });
  return moves;
}

module.exports = { dominoes: { choose: dominoes }, 'fives-and-threes': { choose: dominoes }, 'shape-match': { choose: shapeMatch } };

// ---------- Azul ----------
// Rates every take: tiles that finish a pattern line are worth roughly what they'll score on the wall;
// tiles on the floor cost what the floor costs; part-filled lines get a little credit.
const Mo = require('../games/mosaic');
function mosaic(v, me, level) {
  const b = v.boards[me];
  const moves = [];
  const sources = [...v.displays.map((d, i) => [i, d]), ['middle', v.middle]];
  for (const [from, src] of sources) for (const color of new Set(src)) {
    const n = src.filter((t) => t === color).length;
    const marker = from === 'middle' && v.markerIn ? 1 : 0;
    const rows = [-1, 0, 1, 2, 3, 4].filter((r) => r === -1 || Mo.lineOk(b, r, color));
    for (const row of rows) {
      let val = 0;
      let over = n;
      if (row >= 0) {
        const room = row + 1 - b.lines[row].n;
        const put = Math.min(room, n);
        over = n - put;
        if (put === room) {
          const wall = b.wall.map((r) => r.slice());
          wall[row][Mo.wallCol(row, color)] = true;
          val += Mo.placeScore(wall, row, Mo.wallCol(row, color)) + 1.5;
        } else val += put * 0.6 - (room - put) * 0.25;
        val -= row * 0.1;
      }
      const floorNow = b.floor.length;
      val -= Mo.floorCost(floorNow + over + marker) - Mo.floorCost(floorNow);
      if (marker) val += 0.8; // going first next round is worth something
      if (level === 'easy') val = Math.random() * 3 - (row === -1 ? 2 : 0);
      moves.push({ val, m: { type: 'take', from, color, row } });
    }
  }
  moves.sort((a, b2) => b2.val - a.val);
  return moves.map((x) => x.m);
}
module.exports.mosaic = { choose: mosaic };
