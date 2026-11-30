'use strict';
// Sudoku, solo. Puzzles come from a graded bank (games/sudoku-puzzles.json, built by tools/sudoku-gen.js),
// shuffled each game so they look new but keep their difficulty. Every puzzle has exactly one solution.
// Moves (t = seconds on the clock so far, sent by the screen; the clock only runs while the game is open):
//   { type: 'set', cell, n }     put n (1-9) in a square        { type: 'clear', cell }
//   { type: 'note', cell, n }    toggle a pencil mark            { type: 'hint', cell? }  fill one square in
//   { type: 'undo' }             take back the last change       { type: 'time', t }      just save the clock
// Mistakes (chosen when starting):
//   'Show right away'  a wrong number turns red at once, no limit
//   '3 strikes'        red at once; the third wrong number ends the game
//   'Check when full'  no checking until every square is filled
const crypto = require('crypto');
const S = require('./sudoku-solver');
const BANK = require('./sudoku-puzzles.json');

const LEVELS = ['Easy', 'Medium', 'Hard', 'Expert'];
const MODES = ['Show right away', '3 strikes', 'Check when full'];
const STRIKES = 3;
const options = [
  { id: 'level', label: 'Difficulty', choices: LEVELS, default: 'Medium' },
  { id: 'mistakes', label: 'Wrong numbers', choices: MODES, default: MODES[0] },
];
const rand = () => crypto.randomInt(1 << 30) / (1 << 30);

function create(players, opts = {}) {
  const rules = opts.rules || {};
  const level = LEVELS.includes(rules.level) ? rules.level : 'Medium';
  const mode = MODES.includes(rules.mistakes) ? rules.mistakes : MODES[0];
  const [p, s] = BANK[level][crypto.randomInt(BANK[level].length)];
  const { puzzle, solution } = S.shuffle(S.fromStr(p), S.fromStr(s), rand);
  return {
    type: 'sudoku',
    players: [players[0]],
    level,
    mode,
    puzzle,
    solution,
    grid: puzzle.slice(),
    notes: new Array(81).fill(0), // bitmask: bit n = pencil mark n
    hinted: [],
    mistakes: 0,
    hints: 0,
    time: 0,
    undo: [], // [{ cells: [[i, value, notes]] }] snapshots of what each change touched
    fullWrong: false,
    status: 'active',
    winners: [],
    scores: null,
    log: [`New ${level} puzzle, ${puzzle.filter(Boolean).length} given.`],
  };
}

const currentPlayer = (state) => (state.status === 'active' ? state.players[0] : null);
const locked = (state, i) => !!state.puzzle[i] || state.hinted.includes(i);
const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const checks = (state) => state.mode !== 'Check when full';

function snapshot(state, cells) { return { cells: cells.map((i) => [i, state.grid[i], state.notes[i]]) }; }

// Put a number in, clearing its pencil marks and that number's marks from the row, column and box.
function put(state, i, n) {
  state.grid[i] = n;
  state.notes[i] = 0;
  if (n) for (const j of S.PEERS[i]) state.notes[j] &= ~(1 << n);
}

function finishIfDone(state) {
  if (!state.grid.every(Boolean)) { state.fullWrong = false; return; }
  if (state.grid.every((d, i) => d === state.solution[i])) {
    state.status = 'finished';
    state.winners = [state.players[0]];
    state.scores = { [state.players[0]]: Math.round(state.time) };
    state.log.push(`Solved in ${fmt(state.time)}${state.mistakes ? `, ${state.mistakes} mistake${state.mistakes === 1 ? '' : 's'}` : ''}${state.hints ? `, ${state.hints} hint${state.hints === 1 ? '' : 's'}` : ''}.`);
  } else state.fullWrong = true;
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This puzzle is finished.');
  if (player !== state.players[0]) throw new Error("This isn't your puzzle.");
  if (!action || typeof action !== 'object') throw new Error('Bad move.');
  if (Number.isFinite(action.t) && action.t >= state.time && action.t < state.time + 6 * 3600) state.time = action.t;
  const i = action.cell;
  const cellOk = () => { if (!Number.isInteger(i) || i < 0 || i > 80) throw new Error('Pick a square.'); };
  const nOk = () => { if (!Number.isInteger(action.n) || action.n < 1 || action.n > 9) throw new Error('Pick a number from 1 to 9.'); };

  switch (action.type) {
    case 'time': return;
    case 'set': {
      cellOk(); nOk();
      if (locked(state, i)) throw new Error("That square is already filled in for you.");
      if (state.grid[i] === action.n) return;
      state.undo.push(snapshot(state, [i, ...S.PEERS[i]]));
      put(state, i, action.n);
      if (action.n !== state.solution[i]) {
        state.mistakes++;
        if (state.mode === '3 strikes' && state.mistakes >= STRIKES) {
          state.status = 'finished';
          state.winners = [];
          state.scores = { [state.players[0]]: 0 };
          state.lost = true;
          state.log.push(`Three strikes. Out after ${fmt(state.time)}.`);
          return;
        }
      }
      return finishIfDone(state);
    }
    case 'clear': {
      cellOk();
      if (locked(state, i)) throw new Error("That square can't be cleared.");
      if (!state.grid[i] && !state.notes[i]) return;
      state.undo.push(snapshot(state, [i]));
      state.grid[i] = 0;
      state.notes[i] = 0;
      state.fullWrong = false;
      return;
    }
    case 'note': {
      cellOk(); nOk();
      if (state.grid[i]) throw new Error('Clear the number first to pencil in marks.');
      state.undo.push(snapshot(state, [i]));
      state.notes[i] ^= 1 << action.n;
      return;
    }
    case 'hint': {
      // The square asked about if it's empty or wrong; otherwise an empty or wrong square with the fewest options.
      const open = (j) => !locked(state, j) && state.grid[j] !== state.solution[j];
      let j = Number.isInteger(i) && i >= 0 && i < 81 && open(i) ? i : -1;
      if (j < 0) {
        const cand = S.candidates(state.grid.map((d, k) => (d === state.solution[k] ? d : 0)));
        let best = 10;
        for (let k = 0; k < 81; k++) if (open(k)) { const n = cand[k].toString(2).split('1').length - 1; if (n < best) { best = n; j = k; } }
      }
      if (j < 0) throw new Error('Nothing left to hint.');
      put(state, j, state.solution[j]);
      state.hinted.push(j);
      state.hints++;
      state.lastHint = j;
      // Changes to a square that's now a hint can't be undone.
      state.undo = state.undo.map((u) => ({ cells: u.cells.filter(([k]) => k !== j) })).filter((u) => u.cells.length);
      return finishIfDone(state);
    }
    case 'undo': {
      const u = state.undo.pop();
      if (!u) throw new Error('Nothing to undo.');
      for (const [k, v, n] of u.cells) if (!locked(state, k)) { state.grid[k] = v; state.notes[k] = n; }
      state.fullWrong = false;
      return;
    }
  }
  throw new Error('Unknown move.');
}

function view(state) {
  const done = state.status === 'finished';
  const show = checks(state) || done;
  const counts = new Array(10).fill(0);
  for (const d of state.grid) if (d) counts[d]++;
  return {
    type: state.type,
    players: state.players,
    turn: currentPlayer(state),
    level: state.level,
    mode: state.mode,
    grid: state.grid,
    given: state.puzzle.map(Boolean),
    notes: state.notes,
    hinted: state.hinted,
    lastHint: state.lastHint ?? null,
    wrong: show ? state.grid.map((d, i) => !!d && d !== state.solution[i]) : null,
    mistakes: state.mistakes,
    strikes: state.mode === '3 strikes' ? STRIKES : null,
    hints: state.hints,
    time: state.time,
    counts,
    canUndo: state.undo.length > 0,
    fullWrong: state.fullWrong,
    solution: done ? state.solution : null,
    lost: !!state.lost,
    status: state.status,
    winners: state.winners,
    scores: state.scores,
    log: state.log.slice(-6),
  };
}

function summary(state) {
  if (state.status === 'finished') return state.lost ? `${state.level}: three strikes.` : `${state.level}: solved in ${fmt(state.time)}.`;
  const left = state.grid.filter((d) => !d).length;
  return `${state.level}: ${left} square${left === 1 ? '' : 's'} to go, ${fmt(state.time)} on the clock.`;
}
const turnMessage = () => 'Your Sudoku is waiting.';
const finalScores = (state) => ({ scores: state.scores, lowWins: true });
// What goes in the solo results (best times): only solved puzzles count.
const soloResult = (state) => ({ level: state.level, mode: state.mode, solved: !state.lost, time: Math.round(state.time), mistakes: state.mistakes, hints: state.hints });

module.exports = { name: 'Sudoku', solo: true, minPlayers: 1, maxPlayers: 1, options, create, move, view, summary, turnMessage, currentPlayer, finalScores, soloResult, LEVELS, MODES, fmt };
