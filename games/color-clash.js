'use strict';
// UNO, 2 to 10 players. 108 cards: in red, yellow, green and blue, one 0,
// two each of 1-9, Skip, Reverse and Draw Two; plus four Wilds and four Wild Draw Fours. Seven each.
// Match the top card by color, number or symbol, or play a Wild and name a color. Can't (or won't)?
// Draw one; you can play it right away if it fits, or pass. Skip skips the next player, Reverse turns
// play around (with two players it acts as a Skip), Draw Two and Wild Draw Four make the next player
// draw and lose their turn. Out of cards wins the hand and scores everyone else's cards: numbers at face
// value, action cards 20, wilds 50. One hand, or first to 500.
const L = require('./lib');

const COLORS = ['R', 'Y', 'G', 'B'];
const COLOR_NAME = { R: 'red', Y: 'yellow', G: 'green', B: 'blue' };
const LENGTH = ['One hand', 'First to 500'];
const options = [{ id: 'length', label: 'Length', choices: LENGTH, default: LENGTH[0] }];
const VALUE = (c) => (typeof c.v === 'number' ? c.v : c.c === 'W' ? 50 : 20);
const label = (c) => `${c.c === 'W' ? '' : `${COLOR_NAME[c.c]} `}${{ skip: 'Skip', rev: 'Reverse', draw2: 'Draw Two', wild: 'Wild', wild4: 'Wild Draw Four' }[c.v] ?? c.v}`;

function deck() {
  const cards = [];
  let id = 0;
  for (const c of COLORS) {
    cards.push({ id: id++, c, v: 0 });
    for (let k = 0; k < 2; k++) {
      for (let v = 1; v <= 9; v++) cards.push({ id: id++, c, v });
      for (const v of ['skip', 'rev', 'draw2']) cards.push({ id: id++, c, v });
    }
  }
  for (let k = 0; k < 4; k++) { cards.push({ id: id++, c: 'W', v: 'wild' }); cards.push({ id: id++, c: 'W', v: 'wild4' }); }
  return L.shuffle(cards);
}
const topOf = (state) => state.discard[state.discard.length - 1];
const canPlay = (state, card) => card.c === 'W' || card.c === state.color || card.v === topOf(state).v;

function draw(state, p, n) {
  const got = [];
  for (let k = 0; k < n; k++) {
    if (!state.pile.length) {
      const top = state.discard.pop();
      state.pile = L.shuffle(state.discard);
      state.discard = [top];
    }
    if (!state.pile.length) break;
    const c = state.pile.pop();
    state.hands[p].push(c);
    got.push(c.id);
  }
  return got;
}
function deal(state) {
  state.pile = deck();
  state.discard = [];
  state.hands = {};
  for (const p of state.players) { state.hands[p] = []; }
  for (const p of state.players) draw(state, p, 7);
  let first = state.pile.pop();
  while (typeof first.v !== 'number') { state.pile.unshift(first); first = state.pile.pop(); }
  state.discard.push(first);
  state.color = first.c;
  state.dir = 1;
  state.turn = (state.dealer + 1) % state.players.length;
  state.drawn = null;
  state.newCards = {};
}

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 10) throw new Error('UNO is for 2 to 10 players.');
  const length = LENGTH.includes((opts.rules || {}).length) ? opts.rules.length : LENGTH[0];
  const state = {
    type: 'color-clash', players: [...players], rules: { length }, target: length === LENGTH[0] ? 0 : 500,
    scores: Object.fromEntries(players.map((p) => [p, 0])), handNo: 0, dealer: L.rand(players.length),
    history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [],
  };
  deal(state);
  state.log.push(`Hand 1. ${state.players[state.turn]} goes first.`);
  return state;
}
const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;
const step = (state, k = 1) => { const n = state.players.length; state.turn = (((state.turn + state.dir * k) % n) + n) % n; };

function endHand(state, winner) {
  const gain = state.players.filter((p) => p !== winner).reduce((a, p) => a + state.hands[p].reduce((s, c) => s + VALUE(c), 0), 0);
  state.scores[winner] += gain;
  state.history.push({ hand: state.handNo, winner, results: Object.fromEntries(state.players.map((p) => [p, { left: state.hands[p].length, points: p === winner ? gain : 0, total: state.scores[p] }])) });
  state.log.push(`${winner} went out and scores ${gain}.`);
  if (!state.target || state.scores[winner] >= state.target) {
    state.status = 'finished';
    state.winners = [winner];
    return;
  }
  state.handNo++;
  state.dealer = (state.dealer + 1) % state.players.length;
  deal(state);
  state.log.push(`Hand ${state.handNo + 1}. ${state.players[state.turn]} goes first.`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];
  {
    if (action.type === 'draw') {
      if (state.drawn !== null) throw new Error('You already drew. Play that card or pass.');
      const [id] = draw(state, player, 1);
      state.newCards = { [player]: id === undefined ? [] : [id] };
      const card = hand.find((c) => c.id === id);
      if (card && canPlay(state, card)) { state.drawn = id; state.log.push(`${player} drew a card.`); return; }
      state.log.push(`${player} drew and passed.`);
      state.last = { player, drew: true };
      state.moveNo++;
      step(state);
      return;
    }
    if (action.type === 'pass') {
      if (state.drawn === null) throw new Error('Draw a card first.');
      state.drawn = null;
      state.log.push(`${player} passed.`);
      state.last = { player, drew: true };
      state.moveNo++;
      step(state);
      return;
    }
    if (action.type !== 'play') throw new Error('Play a card or draw.');
    const card = hand.find((c) => c.id === action.cardId);
    if (!card) throw new Error("That card isn't in your hand.");
    if (state.drawn !== null && card.id !== state.drawn) throw new Error('After drawing you can only play the card you drew.');
    if (!canPlay(state, card)) throw new Error(`That doesn't match the ${COLOR_NAME[state.color]} ${label(topOf(state)).split(' ').slice(1).join(' ') || ''}.`.replace(' .', '.'));
    if (card.c === 'W' && !COLORS.includes(action.color)) throw new Error('Pick a color for your wild.');
    state.hands[player] = hand.filter((c) => c !== card);
    state.discard.push(card);
    state.color = card.c === 'W' ? action.color : card.c;
    state.drawn = null;
    state.newCards = {};
    state.moveNo++;
    let note = '';
    if (!state.hands[player].length) {
      state.last = { player, card, color: state.color };
      // An action card going out still makes the next player draw.
      if (card.v === 'draw2' || card.v === 'wild4') { step(state); draw(state, state.players[state.turn], card.v === 'draw2' ? 2 : 4); }
      return endHand(state, player);
    }
    const n = state.players.length;
    if (card.v === 'skip') { step(state); note = `${state.players[state.turn]} is skipped`; step(state); }
    else if (card.v === 'rev') {
      if (n === 2) { step(state, 2); note = 'go again'; }
      else { state.dir *= -1; note = 'play reverses'; step(state); }
    } else if (card.v === 'draw2' || card.v === 'wild4') {
      step(state);
      const victim = state.players[state.turn];
      const ids = draw(state, victim, card.v === 'draw2' ? 2 : 4);
      state.newCards = { [victim]: ids };
      note = `${victim} draws ${ids.length} and loses a turn`;
      step(state);
    } else step(state);
    state.last = { player, card, color: state.color, note };
    state.log.push(`${player} played ${label(card)}${card.c === 'W' ? ` and picked ${COLOR_NAME[state.color]}` : ''}${note ? `: ${note}` : ''}.`);
  }
}

function view(state, player) {
  const top = topOf(state);
  const hand = state.hands[player] || [];
  const mine = state.players[state.turn] === player && state.status === 'active';
  const fits = (c) => c.c === 'W' || c.c === state.color || c.v === top.v;
  return {
    type: state.type, players: state.players, rules: state.rules, target: state.target,
    turn: currentPlayer(state), waitingOn: waitingOn(state), dir: state.dir,
    top, color: state.color, hand, drawn: mine ? state.drawn : null,
    playable: mine ? hand.filter((c) => fits(c) && (state.drawn === null || c.id === state.drawn)).map((c) => c.id) : [],
    newCards: state.newCards[player] || [],
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    pileCount: state.pile.length, scores: state.scores, history: state.history, handNo: state.handNo,
    last: state.last, moveNo: state.moveNo, status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `${state.target ? `Hand ${state.handNo + 1}. ` : ''}Cards left: ${state.players.map((p) => `${p} ${state.hands[p].length}`).join(', ')}`);
const turnMessage = (state) => (state.last && state.last.card ? `${state.last.player} played ${label(state.last.card)}. ` : '') + 'Your turn in UNO.';
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = { name: 'UNO', minPlayers: 2, maxPlayers: 10, options, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, handCount: (state, p) => state.hands[p].length, tapNoun: 'card', label };
