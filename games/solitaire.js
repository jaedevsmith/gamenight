'use strict';
// Klondike solitaire, one player. Draw one card at a time, unlimited passes through the stock.
// Card: { id, r: 1..13, s: 'S' | 'H' | 'D' | 'C', up: boolean }
const crypto = require('crypto');

const SUITS = ['S', 'H', 'D', 'C'];
const RED = { H: true, D: true };
const UNDO_DEPTH = 60;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function create(players, opts = {}) {
  const who = opts.creator || players[0];
  const deck = [];
  let id = 0;
  for (const s of SUITS) for (let r = 1; r <= 13; r++) deck.push({ id: id++, r, s, up: false });
  shuffle(deck);
  const tableau = [];
  for (let i = 0; i < 7; i++) {
    const pile = deck.splice(0, i + 1);
    pile[pile.length - 1].up = true;
    tableau.push(pile);
  }
  return {
    type: 'solitaire',
    players: [who],
    stock: deck,
    waste: [],
    foundations: Object.fromEntries(SUITS.map((s) => [s, []])),
    tableau,
    moves: 0,
    undo: [],
    status: 'active',
    winners: [],
    log: [],
  };
}

const currentPlayer = (state) => (state.status === 'active' ? state.players[0] : null);
const home = (state) => SUITS.reduce((n, s) => n + state.foundations[s].length, 0);
const fitsFoundation = (state, c) => state.foundations[c.s].length === c.r - 1;
const fitsTableau = (pile, c) => (pile.length ? pile[pile.length - 1].up && !!RED[pile[pile.length - 1].s] !== !!RED[c.s] && pile[pile.length - 1].r === c.r + 1 : c.r === 13);

const snapshot = (state) => JSON.stringify({ stock: state.stock, waste: state.waste, foundations: state.foundations, tableau: state.tableau });
function remember(state) {
  state.undo.push(snapshot(state));
  if (state.undo.length > UNDO_DEPTH) state.undo.shift();
}
function settle(state) {
  for (const pile of state.tableau) if (pile.length) pile[pile.length - 1].up = true;
  state.moves++;
  if (home(state) === 52) {
    state.status = 'finished';
    state.winners = [state.players[0]];
    state.undo = [];
    state.log.push(`Solved in ${state.moves} moves.`);
  }
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[0] !== player) throw new Error("This isn't your game.");

  if (action.type === 'undo') {
    if (!state.undo.length) throw new Error('Nothing to undo.');
    Object.assign(state, JSON.parse(state.undo.pop()));
    state.moves++;
    return;
  }

  if (action.type === 'draw') {
    if (!state.stock.length && !state.waste.length) throw new Error('No cards left to draw.');
    remember(state);
    if (state.stock.length) {
      const c = state.stock.pop();
      c.up = true;
      state.waste.push(c);
    } else {
      state.stock = state.waste.reverse().map((c) => ({ ...c, up: false }));
      state.waste = [];
    }
    state.moves++;
    return;
  }

  if (action.type === 'auto') {
    // Send everything that fits up to the foundations, repeating until nothing more goes.
    const before = snapshot(state);
    let moved = 0;
    for (let again = true; again; ) {
      again = false;
      for (const pile of [state.waste, ...state.tableau]) {
        const c = pile[pile.length - 1];
        if (c && c.up && fitsFoundation(state, c)) {
          state.foundations[c.s].push(pile.pop());
          if (pile !== state.waste && pile.length) pile[pile.length - 1].up = true;
          moved++;
          again = true;
        }
      }
    }
    if (!moved) throw new Error('Nothing can go up to the foundations right now.');
    state.undo.push(before);
    if (state.undo.length > UNDO_DEPTH) state.undo.shift();
    settle(state);
    return;
  }

  if (action.type === 'move') {
    const { from, to } = action;
    if (!from || !to) throw new Error('Bad move.');
    let source;
    let count = 1;
    if (from.pile === 'waste') source = state.waste;
    else if (from.pile === 'foundation') source = state.foundations[from.suit];
    else if (from.pile === 'tableau') {
      source = state.tableau[from.index];
      count = Number.isInteger(from.count) ? from.count : 1;
    }
    if (!Array.isArray(source) || count < 1 || count > source.length) throw new Error("There's no card there to move.");
    const moving = source.slice(-count);
    if (!moving.every((c) => c.up)) throw new Error("You can't move face-down cards.");

    if (to.pile === 'foundation') {
      if (count !== 1) throw new Error('Only one card at a time can go to a foundation.');
      if (from.pile === 'foundation') throw new Error("It's already there.");
      if (!fitsFoundation(state, moving[0])) throw new Error("That card can't go up yet. Foundations build from the ace, one suit each.");
      remember(state);
      state.foundations[moving[0].s].push(source.pop());
    } else if (to.pile === 'tableau') {
      const dest = state.tableau[to.index];
      if (!Array.isArray(dest) || dest === source) throw new Error("That isn't somewhere you can move it.");
      if (!fitsTableau(dest, moving[0])) throw new Error(dest.length ? 'Columns build down in alternating colors.' : 'Only a king can start an empty column.');
      remember(state);
      dest.push(...source.splice(-count));
    } else throw new Error('Bad move.');
    settle(state);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state) {
  return {
    type: state.type,
    solo: true,
    players: state.players,
    turn: currentPlayer(state),
    stockCount: state.stock.length,
    waste: state.waste.slice(-3),
    wasteCount: state.waste.length,
    foundations: Object.fromEntries(SUITS.map((s) => [s, state.foundations[s].length ? state.foundations[s][state.foundations[s].length - 1] : null])),
    tableau: state.tableau.map((pile) => ({ down: pile.filter((c) => !c.up).length, up: pile.filter((c) => c.up) })),
    home: home(state),
    moves: state.moves,
    canUndo: state.undo.length > 0,
    status: state.status,
    winners: state.winners,
    log: state.log.slice(-3),
  };
}

const summary = (state) => (state.status === 'finished' ? `Solved in ${state.moves} moves.` : `${home(state)} of 52 cards home, ${state.moves} moves.`);
const turnMessage = () => 'Your solitaire game is waiting.';
const finalScores = (state) => ({ scores: { [state.players[0]]: state.moves }, lowWins: true });

module.exports = { name: 'Solitaire', solo: true, minPlayers: 1, maxPlayers: 1, create, move, view, summary, turnMessage, currentPlayer, finalScores, fitsTableau, home };
