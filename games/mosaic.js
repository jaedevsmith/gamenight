'use strict';
// Azul, 2 to 4 players. 100 tiles, 20 in each of five colors. Each round fills the
// factory displays (5 / 7 / 9 for 2 / 3 / 4 players) with four tiles each from the bag.
// On your turn take every tile of one color from one display (the rest slide to the middle) or from
// the middle (the first to dip into the middle also takes the first-player marker, which goes on their
// floor). Put them all in one of your five pattern lines (row n holds n tiles of one color, and not a
// color that row of your wall already has); extras drop to the floor. Floor spots cost 1, 1, 2, 2, 2, 3, 3.
// When the displays and middle are empty, each full pattern line moves one tile to the wall and scores:
// 1, or the length of the touching run across plus the run down (each counted when 2 or more).
// The game ends after a round where someone finishes a row across. Bonuses: 2 per full row, 7 per full
// column, 10 per color placed five times. Ties go to more full rows.
const L = require('./lib');

const FLOOR = [1, 1, 2, 2, 2, 3, 3];
const DISPLAYS = { 2: 5, 3: 7, 4: 9 };
const wallCol = (row, color) => (color + row) % 5;
const MARKER = 'first';

function newBoard() {
  return { lines: Array.from({ length: 5 }, () => ({ color: null, n: 0 })), wall: Array.from({ length: 5 }, () => Array(5).fill(false)), floor: [] };
}
function draw(state) {
  if (!state.bag.length) { state.bag = L.shuffle(state.lid); state.lid = []; }
  return state.bag.length ? state.bag.pop() : null;
}
function fill(state) {
  state.displays = [];
  for (let i = 0; i < DISPLAYS[state.players.length]; i++) {
    const d = [];
    for (let k = 0; k < 4; k++) { const t = draw(state); if (t !== null) d.push(t); }
    state.displays.push(d);
  }
  state.middle = [];
  state.markerIn = true;
}

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Azul is for 2 to 4 players.');
  const bag = [];
  for (let c = 0; c < 5; c++) for (let k = 0; k < 20; k++) bag.push(c);
  const state = {
    type: 'mosaic', players: [...players], bag: L.shuffle(bag), lid: [],
    boards: Object.fromEntries(players.map((p) => [p, newBoard()])),
    scores: Object.fromEntries(players.map((p) => [p, 0])), roundNo: 0, turn: L.rand(players.length),
    history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [],
  };
  fill(state);
  state.log.push(`Round 1. ${state.players[state.turn]} goes first.`);
  return state;
}
const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

// Can this color go in pattern line `row` of board b?
function lineOk(b, row, color) {
  const line = b.lines[row];
  if (b.wall[row][wallCol(row, color)]) return false;
  if (line.n && line.color !== color) return false;
  return line.n < row + 1;
}
function placeScore(wall, r, c) {
  let h = 1;
  for (let x = c - 1; x >= 0 && wall[r][x]; x--) h++;
  for (let x = c + 1; x < 5 && wall[r][x]; x++) h++;
  let v = 1;
  for (let y = r - 1; y >= 0 && wall[y][c]; y--) v++;
  for (let y = r + 1; y < 5 && wall[y][c]; y++) v++;
  if (h > 1 && v > 1) return h + v;
  return Math.max(h, v);
}
const floorCost = (n) => FLOOR.slice(0, Math.min(n, 7)).reduce((a, x) => a + x, 0);

function endRound(state) {
  const results = {};
  let firstNext = null;
  for (const p of state.players) {
    const b = state.boards[p];
    let gained = 0;
    const placed = [];
    b.lines.forEach((line, r) => {
      if (line.n === r + 1) {
        const c = wallCol(r, line.color);
        b.wall[r][c] = true;
        const pts = placeScore(b.wall, r, c);
        gained += pts;
        placed.push({ r, c, color: line.color, pts });
        for (let k = 0; k < r; k++) state.lid.push(line.color);
        b.lines[r] = { color: null, n: 0 };
      }
    });
    const tiles = b.floor.filter((t) => t !== MARKER);
    if (b.floor.includes(MARKER)) firstNext = p;
    const lost = floorCost(b.floor.length);
    state.lid.push(...tiles);
    b.floor = [];
    const before = state.scores[p];
    state.scores[p] = Math.max(0, before + gained - lost);
    results[p] = { placed, gained, lost, points: state.scores[p] - before, total: state.scores[p] };
  }
  const over = state.players.some((p) => state.boards[p].wall.some((row) => row.every(Boolean)));
  if (over) {
    for (const p of state.players) {
      const w = state.boards[p].wall;
      const rows = w.filter((row) => row.every(Boolean)).length;
      const cols = [0, 1, 2, 3, 4].filter((c) => w.every((row) => row[c])).length;
      const colors = [0, 1, 2, 3, 4].filter((col) => [0, 1, 2, 3, 4].every((r) => w[r][wallCol(r, col)])).length;
      const bonus = rows * 2 + cols * 7 + colors * 10;
      state.scores[p] += bonus;
      results[p].bonus = bonus;
      results[p].rows = rows;
      results[p].points += bonus;
      results[p].total = state.scores[p];
    }
  }
  state.history.push({ round: state.roundNo, results, final: over });
  if (over) {
    const rowsOf = (p) => state.boards[p].wall.filter((row) => row.every(Boolean)).length;
    const best = Math.max(...Object.values(state.scores));
    let top = state.players.filter((p) => state.scores[p] === best);
    const mostRows = Math.max(...top.map(rowsOf));
    top = top.filter((p) => rowsOf(p) === mostRows);
    state.status = 'finished';
    state.winners = top;
    state.log.push(`Game over. ${top.join(' and ')} ${top.length > 1 ? 'tie' : 'wins'} with ${best}.`);
    return;
  }
  state.roundNo++;
  fill(state);
  state.turn = state.players.indexOf(firstNext || state.players[state.turn]);
  state.log.push(`Round ${state.roundNo + 1}. ${state.players[state.turn]} goes first.`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  if (action.type !== 'take') throw new Error('Unknown move.');
  const { from, color } = action;
  const row = action.row; // 0-4, or -1 for the floor
  const src = from === 'middle' ? state.middle : state.displays[from];
  if (!src) throw new Error('Pick a display or the middle.');
  const got = src.filter((t) => t === color);
  if (!got.length) throw new Error("That color isn't there.");
  const b = state.boards[player];
  if (row !== -1 && !(Number.isInteger(row) && row >= 0 && row < 5)) throw new Error('Pick a row or the floor.');
  if (row !== -1 && !lineOk(b, row, color)) throw new Error(b.wall[row][wallCol(row, color)] ? 'That row of your wall already has that color.' : 'That row is full or holds another color.');
  if (from === 'middle') {
    state.middle = state.middle.filter((t) => t !== color);
    if (state.markerIn) { state.markerIn = false; b.floor.push(MARKER); }
  } else {
    state.middle.push(...src.filter((t) => t !== color));
    state.displays[from] = [];
  }
  let left = got.length;
  if (row >= 0) {
    const line = b.lines[row];
    const room = row + 1 - line.n;
    const put = Math.min(room, left);
    line.color = color;
    line.n += put;
    left -= put;
  }
  for (let k = 0; k < left; k++) {
    if (b.floor.length < 7) b.floor.push(color);
    else state.lid.push(color);
  }
  state.last = { player, from, color, count: got.length, row };
  state.log.push(`${player} took ${got.length} from ${from === 'middle' ? 'the middle' : `display ${from + 1}`}${row >= 0 ? ` into row ${row + 1}` : ' onto the floor'}.`);
  state.moveNo++;
  if (state.displays.every((d) => !d.length) && !state.middle.length) return endRound(state);
  state.turn = (state.turn + 1) % state.players.length;
}

function legalMoves(state, player) {
  const b = state.boards[player];
  const out = [];
  const sources = [...state.displays.map((d, i) => [i, d]), ['middle', state.middle]];
  for (const [from, src] of sources) for (const color of new Set(src)) {
    for (let r = 0; r < 5; r++) if (lineOk(b, r, color)) out.push({ type: 'take', from, color, row: r });
    out.push({ type: 'take', from, color, row: -1 });
  }
  return out;
}

function view(state, player) {
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state),
    displays: state.displays, middle: state.middle, markerIn: state.markerIn,
    boards: state.boards, scores: state.scores, roundNo: state.roundNo, bagCount: state.bag.length,
    history: state.history, last: state.last, moveNo: state.moveNo, floorCosts: FLOOR,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `Round ${state.roundNo + 1}. ${state.players.map((p) => `${p} ${state.scores[p]}`).join(', ')}`);
const turnMessage = () => 'Your turn in Azul.';
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = { name: 'Azul', minPlayers: 2, maxPlayers: 4, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, legalMoves, wallCol, lineOk, placeScore, floorCost };
