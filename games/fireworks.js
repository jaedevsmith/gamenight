'use strict';
// Hanabi, a team game for 2 to 5. Fifty cards: five colors, each with three 1s,
// two each of 2, 3 and 4, and one 5. You hold your cards facing away: you see everyone's cards but your
// own. Together, build each color from 1 up to 5. On your turn do one thing:
//  - Give a hint (costs a hint token): point out every card of one color, or one number, in a teammate's hand.
//  - Discard a card (gets a hint token back, up to 8).
//  - Play a card: if it's the next one for its color it goes up (finishing a 5 earns a hint token back);
//    if not, it's discarded and the fuse burns down. Three mistakes and the show's over.
// When the deck runs out everyone gets one last turn. Your score is the total of the stacks, out of 25.
const L = require('./lib');

const COLORS = ['R', 'Y', 'G', 'B', 'W'];
const COLOR_NAME = { R: 'red', Y: 'yellow', G: 'green', B: 'blue', W: 'white' };
const COPIES = { 1: 3, 2: 2, 3: 2, 4: 2, 5: 1 };
const MAX_HINTS = 8;
const FUSES = 3;

function create(players) {
  if (players.length < 2 || players.length > 5) throw new Error('Hanabi is for 2 to 5 players.');
  const deck = [];
  let id = 0;
  for (const c of COLORS) for (let n = 1; n <= 5; n++) for (let k = 0; k < COPIES[n]; k++) deck.push({ id: id++, c, n });
  L.shuffle(deck);
  const size = players.length <= 3 ? 5 : 4;
  const hands = {};
  for (const p of players) hands[p] = deck.splice(0, size).map((card) => ({ ...card, hint: { c: null, n: null, notC: [], notN: [] } }));
  return {
    type: 'fireworks', players: [...players], deck, hands, stacks: Object.fromEntries(COLORS.map((c) => [c, 0])),
    discards: [], hints: MAX_HINTS, fuses: FUSES, turn: L.rand(players.length), finalTurns: null,
    last: null, moveNo: 0, status: 'active', winners: [], log: ['The show begins.'],
  };
}
const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;
const score = (state) => Object.values(state.stacks).reduce((a, n) => a + n, 0);

function finish(state, why) {
  state.status = 'finished';
  const s = state.fuses <= 0 ? 0 : score(state);
  state.final = s;
  state.winners = s > 0 ? [...state.players] : [];
  state.log.push(`${why} Final score: ${s} of 25.`);
}
function drawTo(state, p) {
  if (state.deck.length) {
    state.hands[p].unshift({ ...state.deck.shift(), hint: { c: null, n: null, notC: [], notN: [] } });
    if (!state.deck.length) { state.finalTurns = state.players.length + 1; state.log.push('The deck is out: one more turn each.'); }
  }
}
function endTurn(state) {
  state.moveNo++;
  if (state.status !== 'active') return;
  if (score(state) === 25) return finish(state, 'Every color is up to 5. A perfect show!');
  if (state.finalTurns !== null) {
    if (state.finalTurns <= 0) return finish(state, 'The last turns are done.');
    state.finalTurns--;
  }
  state.turn = (state.turn + 1) % state.players.length;
  if (state.finalTurns === 0) finish(state, 'The last turns are done.');
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This show is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];
  if (action.type === 'hint') {
    if (state.hints <= 0) throw new Error('No hint tokens left. Discard or play.');
    const to = action.to;
    if (to === player || !state.players.includes(to)) throw new Error('Hint a teammate.');
    const isColor = COLORS.includes(action.color);
    const num = action.number;
    if (!isColor && !(Number.isInteger(num) && num >= 1 && num <= 5)) throw new Error('Hint a color or a number.');
    const touched = state.hands[to].filter((c) => (isColor ? c.c === action.color : c.n === num));
    if (!touched.length) throw new Error(`${to} has no ${isColor ? COLOR_NAME[action.color] : `${num}s`}. Hints have to point at something.`);
    for (const c of state.hands[to]) {
      if (isColor) { if (c.c === action.color) c.hint.c = action.color; else if (!c.hint.notC.includes(action.color)) c.hint.notC.push(action.color); }
      else if (c.n === num) c.hint.n = num; else if (!c.hint.notN.includes(num)) c.hint.notN.push(num);
    }
    state.hints--;
    const what = isColor ? COLOR_NAME[action.color] : `${num}${touched.length > 1 ? 's' : ''}`;
    state.last = { player, hint: { to, what, ids: touched.map((c) => c.id) } };
    state.log.push(`${player} told ${to}: ${touched.length === 1 ? 'this one is' : `these ${touched.length} are`} ${what}.`);
    return endTurn(state);
  }
  const card = hand.find((c) => c.id === action.cardId);
  if (!card) throw new Error("That card isn't in your hand.");
  if (action.type === 'discard') {
    if (state.hints >= MAX_HINTS) throw new Error("You've got all 8 hint tokens. Give a hint or play.");
    state.hands[player] = hand.filter((c) => c !== card);
    state.discards.push({ id: card.id, c: card.c, n: card.n });
    state.hints++;
    state.last = { player, discard: { c: card.c, n: card.n } };
    state.log.push(`${player} discarded a ${COLOR_NAME[card.c]} ${card.n}.`);
    drawTo(state, player);
    return endTurn(state);
  }
  if (action.type === 'play') {
    state.hands[player] = hand.filter((c) => c !== card);
    let ok = state.stacks[card.c] === card.n - 1;
    if (ok) {
      state.stacks[card.c] = card.n;
      if (card.n === 5 && state.hints < MAX_HINTS) state.hints++;
      state.log.push(`${player} played a ${COLOR_NAME[card.c]} ${card.n}. Boom!`);
    } else {
      state.discards.push({ id: card.id, c: card.c, n: card.n });
      state.fuses--;
      state.log.push(`${player} played a ${COLOR_NAME[card.c]} ${card.n}, but it didn't fit. The fuse burns (${state.fuses} left).`);
      ok = false;
    }
    state.last = { player, play: { c: card.c, n: card.n, ok } };
    if (state.fuses <= 0) return finish(state, 'Three mistakes: the fireworks went off in the box.');
    drawTo(state, player);
    return endTurn(state);
  }
  throw new Error('Hint, discard or play.');
}

function view(state, player) {
  const mine = (state.hands[player] || []).map((c) => ({ id: c.id, hint: c.hint }));
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state),
    hand: mine, hands: Object.fromEntries(state.players.filter((p) => p !== player).map((p) => [p, state.hands[p]])),
    stacks: state.stacks, discards: state.discards, hints: state.hints, maxHints: MAX_HINTS, fuses: state.fuses,
    deckCount: state.deck.length, finalTurns: state.finalTurns, score: score(state), final: state.final,
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    teams: [state.players], last: state.last, moveNo: state.moveNo,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished with ${state.final} of 25.` : `Score ${score(state)} of 25 · ${state.hints} hints · ${state.fuses} fuses · ${state.deck.length} in the deck`);
const turnMessage = (state) => (state.last && state.last.hint ? `${state.last.player} gave a hint. ` : '') + 'Your turn in Hanabi.';
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, state.final || 0])), lowWins: false });

module.exports = { name: 'Hanabi', minPlayers: 2, maxPlayers: 5, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, COLORS, COPIES };
