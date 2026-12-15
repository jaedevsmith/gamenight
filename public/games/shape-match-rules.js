'use strict';
// Qwirkle rules, shared by the server, Claude and the browser.
// Tile: { id, c, sh } with color c and shape sh, each 0-5. Board: { "x,y": tile }.
// A line is a straight run of touching tiles. Every line must be all one color with no shape twice, or
// all one shape with no color twice (so at most 6 long). Placed tiles go in one row or column, touch the
// board, and form one unbroken run with whatever's already there. You score every line your tiles are
// in (a lone tile scores nothing on its own unless it's the very first), plus 6 for completing a line of six.
(function (root) {
  const COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
  const SHAPES = ['circle', 'square', 'diamond', 'star', 'clover', 'burst'];
  const key = (x, y) => `${x},${y}`;

  function lineOk(tiles) {
    if (tiles.length < 2) return true;
    if (tiles.length > 6) return false;
    const sameC = tiles.every((t) => t.c === tiles[0].c);
    const sameS = tiles.every((t) => t.sh === tiles[0].sh);
    if (sameC && !sameS) return new Set(tiles.map((t) => t.sh)).size === tiles.length;
    if (sameS && !sameC) return new Set(tiles.map((t) => t.c)).size === tiles.length;
    return false;
  }
  // The full run through (x, y) along (dx, dy).
  function run(board, x, y, dx, dy) {
    let sx = x;
    let sy = y;
    while (board[key(sx - dx, sy - dy)]) { sx -= dx; sy -= dy; }
    const out = [];
    let cx = sx;
    let cy = sy;
    while (board[key(cx, cy)]) { out.push({ x: cx, y: cy, t: board[key(cx, cy)] }); cx += dx; cy += dy; }
    return out;
  }

  // Checks a placement [{ x, y, tile }] against a board. Returns { ok, error, points, sixes }.
  function check(board, placed) {
    if (!placed.length) return { ok: false, error: 'Place at least one tile.' };
    const empty = !Object.keys(board).length;
    const next = { ...board };
    for (const p of placed) {
      if (!Number.isInteger(p.x) || !Number.isInteger(p.y)) return { ok: false, error: 'Bad square.' };
      if (next[key(p.x, p.y)]) return { ok: false, error: 'That square is taken.' };
      next[key(p.x, p.y)] = p.tile;
    }
    const sameRow = placed.every((p) => p.y === placed[0].y);
    const sameCol = placed.every((p) => p.x === placed[0].x);
    if (!sameRow && !sameCol) return { ok: false, error: 'Put your tiles in one row or one column.' };
    const horiz = placed.length > 1 ? sameRow : null;
    // One unbroken run along the line of play.
    if (placed.length > 1) {
      const [dx, dy] = horiz ? [1, 0] : [0, 1];
      const line = run(next, placed[0].x, placed[0].y, dx, dy);
      const inLine = new Set(line.map((q) => key(q.x, q.y)));
      if (!placed.every((p) => inLine.has(key(p.x, p.y)))) return { ok: false, error: 'Your tiles have to touch, with no gaps between them.' };
    }
    if (!empty && !placed.some((p) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => board[key(p.x + dx, p.y + dy)]))) {
      return { ok: false, error: 'Your tiles have to touch tiles already on the table.' };
    }
    // Score every line the new tiles are part of, checking each one.
    const seen = new Set();
    let points = 0;
    let sixes = 0;
    for (const p of placed) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const line = run(next, p.x, p.y, dx, dy);
        if (!lineOk(line.map((q) => q.t))) return { ok: false, error: 'Each line needs one color with no shape twice, or one shape with no color twice.' };
        if (line.length < 2) continue;
        const id = `${dx}:${key(line[0].x, line[0].y)}`;
        if (seen.has(id)) continue;
        seen.add(id);
        points += line.length;
        if (line.length === 6) { points += 6; sixes++; }
      }
    }
    if (!points) points = 1; // a lone first tile
    return { ok: true, points, sixes };
  }

  // Squares a tile could go next to: empty squares touching the board (or 0,0 on an empty board).
  function frontier(board) {
    const keys = Object.keys(board);
    if (!keys.length) return [[0, 0]];
    const out = new Map();
    for (const k of keys) {
      const [x, y] = k.split(',').map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const kk = key(x + dx, y + dy);
        if (!board[kk]) out.set(kk, [x + dx, y + dy]);
      }
    }
    return [...out.values()];
  }

  const api = { COLORS, SHAPES, key, lineOk, run, check, frontier };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShapeMatchRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
