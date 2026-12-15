'use strict';
// Blokus, 2 to 4 players. Everyone has the same 21 pieces (1 to 5 squares). Your first piece has to
// cover your starting square; after that each new piece must touch one of your own pieces corner to
// corner, and never side to side. Other colors can touch any way. Can't place anything? You're out of
// moves. When nobody can move, you lose a point for every square you didn't place; placing all 21 earns
// +15 (+20 if the monomino went last). Highest score wins.
// Two players use a 14 × 14 board with starting squares near the middle (like Blokus Duo); three or four
// play on 20 × 20 starting in the corners.
const SHAPES = {
  I1: [[0, 0]], I2: [[0, 0], [1, 0]], I3: [[0, 0], [1, 0], [2, 0]], V3: [[0, 0], [1, 0], [0, 1]],
  I4: [[0, 0], [1, 0], [2, 0], [3, 0]], O4: [[0, 0], [1, 0], [0, 1], [1, 1]], T4: [[0, 0], [1, 0], [2, 0], [1, 1]], L4: [[0, 0], [0, 1], [0, 2], [1, 2]], Z4: [[0, 0], [1, 0], [1, 1], [2, 1]],
  F: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], I5: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], L5: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]], N: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]],
  P: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], T5: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]], U: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]], V5: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],
  W: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]], X: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], Y: [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3]], Z5: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]],
};
const norm = (cs) => { const mx = Math.min(...cs.map((c) => c[0])); const my = Math.min(...cs.map((c) => c[1])); return cs.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]); };
const ORIENT = Object.fromEntries(Object.entries(SHAPES).map(([k, cs]) => {
  const seen = new Set(); const out = [];
  let cur = cs;
  for (let f = 0; f < 2; f++) { for (let r = 0; r < 4; r++) { const n = norm(cur); const key = JSON.stringify(n); if (!seen.has(key)) { seen.add(key); out.push(n); } cur = cur.map(([x, y]) => [-y, x]); } cur = cs.map(([x, y]) => [-x, y]); }
  return [k, out];
}));
const COLORS = ['blue', 'yellow', 'red', 'green'];
function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Blokus is for 2 to 4 players.');
  const n = players.length === 2 ? 14 : 20;
  const starts = n === 14 ? [[4, 4], [9, 9]] : [[0, 0], [19, 0], [19, 19], [0, 19]];
  return { type: 'blokus', players: [...players], n, board: Array(n * n).fill(-1), starts: starts.slice(0, players.length), left: players.map(() => Object.keys(SHAPES)), placed: players.map(() => 0), lastPiece: players.map(() => null), out: players.map(() => false), turn: 0, moveNo: 0, last: null, status: 'active', winners: [], log: [] };
}
function fits(s, pl, piece, o, ax, ay) {
  const n = s.n; const shape = ORIENT[piece][o]; if (!shape) return null;
  const cells = []; let corner = false; const first = s.placed[pl] === 0;
  for (const [dx, dy] of shape) {
    const x = ax + dx; const y = ay + dy; if (x < 0 || y < 0 || x >= n || y >= n) return null;
    const i = y * n + x; if (s.board[i] !== -1) return null;
    for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + ex; const yy = y + ey; if (xx >= 0 && yy >= 0 && xx < n && yy < n && s.board[yy * n + xx] === pl) return null; }
    if (!first) for (const [ex, ey] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const xx = x + ex; const yy = y + ey; if (xx >= 0 && yy >= 0 && xx < n && yy < n && s.board[yy * n + xx] === pl) corner = true; }
    cells.push(i);
  }
  if (first) { const [sx, sy] = s.starts[pl]; if (!cells.includes(sy * n + sx)) return null; } else if (!corner) return null;
  return cells;
}
// Every legal placement for a player (used for "can you move?" and by Claude).
function placements(s, pl, limit = Infinity) {
  const n = s.n; const out = [];
  const anchorsNear = new Set();
  if (s.placed[pl] === 0) { const [sx, sy] = s.starts[pl]; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) anchorsNear.add(`${sx + dx},${sy + dy}`); }
  else for (let i = 0; i < n * n; i++) if (s.board[i] === pl) { const x = i % n; const y = (i / n) | 0; for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) anchorsNear.add(`${x + dx},${y + dy}`); }
  for (const piece of s.left[pl]) ORIENT[piece].forEach((_, o) => {
    for (const a of anchorsNear) { const [ax, ay] = a.split(',').map(Number); const cells = fits(s, pl, piece, o, ax, ay); if (cells) { out.push({ piece, o, x: ax, y: ay, cells }); if (out.length >= limit) return; } }
  });
  return out;
}
const canMove = (s, pl) => placements(s, pl, 1).length > 0;
function advance(s) {
  for (let k = 1; k <= s.players.length; k++) {
    const j = (s.turn + k) % s.players.length;
    if (s.out[j]) continue;
    if (!s.left[j].length || !canMove(s, j)) { s.out[j] = true; s.log.push(`${s.players[j]} can't place any more pieces.`); continue; }
    s.turn = j; return;
  }
  // Nobody can move.
  s.status = 'finished'; const sc = scores(s); const top = Math.max(...sc); s.winners = s.players.filter((_, i) => sc[i] === top);
  s.log.push(`Final: ${s.players.map((p, i) => `${p} ${sc[i]}`).join(', ')}.`);
}
function scores(s) {
  return s.players.map((_, i) => { const leftSq = s.left[i].reduce((a, k) => a + SHAPES[k].length, 0); if (!leftSq) return 15 + (s.lastPiece[i] === 'I1' ? 5 : 0); return -leftSq; });
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  const pl = s.players.indexOf(p); if (pl !== s.turn) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  if (a.type !== 'place') throw new Error('Place a piece.');
  if (!s.left[pl].includes(a.piece)) throw new Error("You've already played that piece.");
  const cells = fits(s, pl, a.piece, Number(a.o), Number(a.x), Number(a.y));
  if (!cells) throw new Error(s.placed[pl] === 0 ? 'Your first piece has to cover your starting square.' : 'It has to touch your color at a corner, and never along a side.');
  for (const i of cells) s.board[i] = pl;
  s.left[pl] = s.left[pl].filter((k) => k !== a.piece); s.placed[pl]++; s.lastPiece[pl] = a.piece; s.moveNo++;
  s.last = { player: p, cells }; s.log.push(`${p} placed a ${SHAPES[a.piece].length}-square piece.`);
  advance(s);
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function view(s, p) {
  const pl = s.players.indexOf(p);
  return { type: 'blokus', players: s.players, colors: COLORS.slice(0, s.players.length), n: s.n, board: s.board, starts: s.starts, left: s.left, mine: pl, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), out: s.out, placedCount: s.placed, scores: scores(s), squaresLeft: s.left.map((l) => l.reduce((a, k) => a + SHAPES[k].length, 0)), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Blokus', minPlayers: 2, maxPlayers: 4, create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Blokus: ${s.players.map((p, i) => `${p} ${s.left[i].length} pieces left`).join(', ')}`), turnMessage: () => 'Your turn in Blokus.', finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p, i) => [p, scores(s)[i]])), lowWins: false }), placements, fits, SHAPES, ORIENT };
