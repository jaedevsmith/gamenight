'use strict';
// Sorry!, 2 to 4 players, four pawns each. A 60-square track runs round the
// board, 15 squares a side. Your pawns leave Start onto the square in front of it, go once round
// clockwise, turn into your 5-square safety zone just before your Start, and need an exact count Home.
// Each turn you draw a card and must use it if you can:
//   1: leave Start, or move 1.        2: leave Start, or move 2, then draw again.
//   3, 5, 8, 12: move that many.      4: move back 4.
//   7: move 7, or split 7 between two pawns.   10: move 10, or back 1.
//   11: move 11, or swap places with someone else's pawn.   Sorry!: a pawn from Start takes the place
//   of anyone's pawn on the track and sends it back to Start.
// Land on someone and they go back to Start (you can't land on your own). Land on the first square of
// a slide in someone else's color and you zoom to its end, sending everyone in the way back to Start.
const L = require('./lib');

const COLORS = ['red', 'blue', 'yellow', 'green'];
const SAFE = 58; // track progress where a pawn turns off into its safety zone
const HOME = 106; // 101-105 safety squares, 106 home
const START = -1;
const CARDS = [1, 1, 1, 1, 1, ...[2, 3, 4, 5, 7, 8, 10, 11, 12, 'sorry'].flatMap((c) => [c, c, c, c])];
const entry = (seat) => 15 * seat + 4;
// Slides: [start, end] squares on side j; they belong to color j.
const SLIDES = [0, 1, 2, 3].flatMap((j) => [[15 * j + 1, 15 * j + 4, j], [15 * j + 9, 15 * j + 13, j]]);

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Sorry! is for 2 to 4 players.');
  // Spread two players across the board.
  const seats = players.length === 2 ? [0, 2] : players.map((_, i) => i);
  const state = {
    type: 'slide-home', players: [...players], seats: Object.fromEntries(players.map((p, i) => [p, seats[i]])),
    pawns: Object.fromEntries(players.map((p) => [p, [START, START, START, START]])),
    pile: L.shuffle([...CARDS]), card: null, turn: L.rand(players.length), last: null, moveNo: 0,
    status: 'active', winners: [], log: [],
  };
  drawCard(state);
  state.log.push(`${state.players[state.turn]} goes first.`);
  return state;
}
function drawCard(state) {
  if (!state.pile.length) state.pile = L.shuffle([...CARDS]);
  state.card = state.pile.pop();
  state.options = options(state, state.players[state.turn]);
}
const square = (state, p, prog) => (prog >= 0 && prog < 60 ? (entry(state.seats[p]) + prog) % 60 : null);
const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

// Moving forward n from prog (no landing checks). Returns the new progress or null if it overshoots Home.
function forward(prog, n) {
  if (prog === START || prog === HOME) return null;
  if (prog > 100) { const t = prog + n; return t <= HOME ? t : null; }
  const t = prog + n;
  if (prog <= SAFE && t > SAFE) { const s = 100 + (t - SAFE); return s <= HOME ? s : null; }
  return t % 60;
}
function back(prog, n) {
  if (prog === START || prog === HOME) return null;
  if (prog > 100) { const i = prog - 100; return i - n >= 1 ? 100 + i - n : SAFE + (i - n); }
  return (prog - n + 60) % 60;
}
// Who's on an absolute track square: [{ p, k }].
function at(state, sq) {
  const out = [];
  for (const p of state.players) state.pawns[p].forEach((prog, k) => { if (square(state, p, prog) === sq) out.push({ p, k }); });
  return out;
}

// Simulates one pawn move on a copy of pawns; returns the new pawns or null if illegal.
function apply(state, pawns, p, k, to) {
  const next = Object.fromEntries(Object.entries(pawns).map(([q, a]) => [q, [...a]]));
  if (to !== HOME && to !== START && next[p].some((x, j) => j !== k && x === to)) return null; // own pawn there (safety squares too)
  next[p][k] = to;
  const sqOf = (q, prog) => (prog >= 0 && prog < 60 ? (entry(state.seats[q]) + prog) % 60 : null);
  const bump = (sq, except) => {
    for (const q of state.players) next[q].forEach((prog, j) => { if (!(q === except.p && j === except.k) && sqOf(q, prog) === sq) next[q][j] = START; });
  };
  const sq = sqOf(p, to);
  if (sq !== null) {
    bump(sq, { p, k });
    const slide = SLIDES.find(([s, , owner]) => s === sq && owner !== state.seats[p]);
    if (slide) {
      const [s, e] = slide;
      for (let x = s + 1; x <= e; x++) bump(x % 60, { p, k });
      // Slide to the end square: progress grows by the slide length.
      next[p][k] = (to + (e - s)) % 60;
      // A slide can carry a pawn past its own safety turn only in theory (slides aren't near your entrance).
    }
  }
  return next;
}

function options(state, p) {
  const c = state.card;
  const pawns = state.pawns;
  const out = [];
  const add = (desc, next) => { if (next) out.push({ desc, pawns: next }); };
  const mine = pawns[p];
  const nm = (k) => `pawn ${k + 1}`;
  if (c === 1 || c === 2) {
    const k = mine.indexOf(START);
    if (k >= 0 && !mine.includes(0)) add(`Move ${nm(k)} out of Start`, apply(state, pawns, p, k, 0));
  }
  if (typeof c === 'number' && ![4, 7, 10, 11].includes(c)) mine.forEach((prog, k) => { const t = forward(prog, c); if (t !== null) add(`${nm(k)} forward ${c}`, apply(state, pawns, p, k, t)); });
  if (c === 4) mine.forEach((prog, k) => { const t = back(prog, 4); if (t !== null) add(`${nm(k)} back 4`, apply(state, pawns, p, k, t)); });
  if (c === 10) mine.forEach((prog, k) => {
    const t = forward(prog, 10); if (t !== null) add(`${nm(k)} forward 10`, apply(state, pawns, p, k, t));
    const b = back(prog, 1); if (b !== null) add(`${nm(k)} back 1`, apply(state, pawns, p, k, b));
  });
  if (c === 11) mine.forEach((prog, k) => {
    const t = forward(prog, 11); if (t !== null) add(`${nm(k)} forward 11`, apply(state, pawns, p, k, t));
    if (prog >= 0 && prog < 60) for (const q of state.players) if (q !== p) pawns[q].forEach((qp, j) => {
      if (qp < 0 || qp >= 60) return;
      const next = Object.fromEntries(Object.entries(pawns).map(([x, a]) => [x, [...a]]));
      const mySq = square(state, p, prog);
      const theirSq = square(state, q, qp);
      next[q][j] = (mySq - entry(state.seats[q]) + 60) % 60;
      next[p][k] = START; // placeholder, then land properly (slides apply)
      const landed = apply(state, next, p, k, (theirSq - entry(state.seats[p]) + 60) % 60);
      if (landed) add(`Swap ${nm(k)} with ${q}'s pawn ${j + 1}`, landed);
    });
  });
  if (c === 7) {
    mine.forEach((prog, k) => { const t = forward(prog, 7); if (t !== null) add(`${nm(k)} forward 7`, apply(state, pawns, p, k, t)); });
    for (let a = 1; a <= 6; a++) for (let k1 = 0; k1 < 4; k1++) for (let k2 = 0; k2 < 4; k2++) {
      if (k1 === k2) continue;
      if (k1 > k2 && a !== 7 - a) { /* both orders matter for bumps; allow all */ }
      const t1 = forward(mine[k1], a);
      if (t1 === null) continue;
      const step1 = apply(state, pawns, p, k1, t1);
      if (!step1) continue;
      const t2 = forward(step1[p][k2], 7 - a);
      if (t2 === null) continue;
      add(`${nm(k1)} forward ${a}, ${nm(k2)} forward ${7 - a}`, apply(state, step1, p, k2, t2));
    }
  }
  if (c === 'sorry') {
    const k = mine.indexOf(START);
    if (k >= 0) for (const q of state.players) if (q !== p) pawns[q].forEach((qp, j) => {
      if (qp < 0 || qp >= 60) return;
      const sq = square(state, q, qp);
      const next = Object.fromEntries(Object.entries(pawns).map(([x, a]) => [x, [...a]]));
      next[q][j] = START;
      const landed = apply(state, next, p, k, (sq - entry(state.seats[p]) + 60) % 60);
      if (landed) add(`Sorry! Bump ${q}'s pawn ${j + 1}`, landed);
    });
  }
  // Drop duplicates (same end position).
  const seen = new Set();
  return out.filter((o) => { const key = JSON.stringify(o.pawns); if (seen.has(key)) return false; seen.add(key); return true; });
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const opts = state.options;
  if (action.type === 'pass') {
    if (opts.length) throw new Error('You have a move. You have to use the card if you can.');
    state.log.push(`${player} drew ${cardName(state.card)} and couldn't move.`);
    state.last = { player, card: state.card, desc: 'no move' };
  } else if (action.type === 'option') {
    const o = opts[action.i];
    if (!o) throw new Error('Pick one of the moves.');
    const before = state.pawns;
    state.pawns = o.pawns;
    const bumped = [];
    for (const q of state.players) if (q !== player) before[q].forEach((x, j) => { if (x !== START && o.pawns[q][j] === START) bumped.push(q); });
    state.last = { player, card: state.card, desc: o.desc, bumped };
    state.log.push(`${player} drew ${cardName(state.card)}: ${o.desc}${bumped.length ? ` (sent ${[...new Set(bumped)].join(' and ')} back to Start)` : ''}.`);
    if (state.pawns[player].every((x) => x === HOME)) {
      state.status = 'finished';
      state.winners = [player];
      state.log.push(`${player} got every pawn home!`);
      return;
    }
  } else throw new Error('Pick a move.');
  state.moveNo++;
  if (state.card !== 2) state.turn = (state.turn + 1) % state.players.length;
  drawCard(state);
}
const cardName = (c) => (c === 'sorry' ? 'Sorry!' : `a ${c}`);

function view(state) {
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state),
    seats: state.seats, colors: Object.fromEntries(state.players.map((p) => [p, COLORS[state.seats[p]]])),
    pawns: state.pawns, card: state.card, options: state.options.map((o) => ({ desc: o.desc, pawns: o.pawns })),
    home: Object.fromEntries(state.players.map((p) => [p, state.pawns[p].filter((x) => x === HOME).length])),
    slides: SLIDES, last: state.last, moveNo: state.moveNo, pileCount: state.pile.length,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `Home: ${state.players.map((p) => `${p} ${state.pawns[p].filter((x) => x === HOME).length}`).join(', ')}`);
const turnMessage = (state) => `You drew ${cardName(state.card)} in Sorry!`;
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, state.pawns[p].filter((x) => x === HOME).length])), lowWins: false });

module.exports = { name: 'Sorry!', minPlayers: 2, maxPlayers: 4, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, forward, back, entry, SAFE, HOME, START, SLIDES };
