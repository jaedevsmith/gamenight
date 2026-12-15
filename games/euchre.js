'use strict';
// Euchre: four players in two partnerships (seats 1 & 3 against 2 & 4), 24 cards (9 through ace),
// five each. One card is turned up. Going round from the dealer's left, each player can order it up
// (it becomes trump and the dealer picks it up, then throws one away) or pass. If everyone passes, the
// card is turned down and each player in turn can name any other suit, or pass; the dealer can't pass
// that second time ("stick the dealer"). Whoever makes trump can go alone: their partner sits out.
// The jack of trump is the top card (right bower), then the other jack of the same color (left bower).
// Makers take 3 or 4 tricks: 1 point. All 5: 2 points, or 4 alone. Fewer than 3: euchred, the other
// side scores 2. First side to 10 wins.
const L = require('./lib');
const R = require('../public/games/tricks-rules');

const TARGET = 10;
const teamsFor = (players) => [[players[0], players[2]], [players[1], players[3]]];
const sideOf = (state, p) => state.teams.find((t) => t.includes(p));
const partnerOf = (state, p) => sideOf(state, p).find((x) => x !== p);

function deal(state) {
  const cards = L.shuffle(L.deck(9, 14));
  state.hands = {};
  state.won = {};
  state.players.forEach((p, i) => { state.hands[p] = cards.slice(i * 5, i * 5 + 5); state.won[p] = 0; });
  state.kitty = cards.slice(20);
  state.upcard = state.kitty[0];
  state.trump = null;
  state.maker = null;
  state.alone = false;
  state.out = null; // the partner sitting out when someone goes alone
  state.phase = 'order1';
  state.turn = (state.dealer + 1) % 4;
  state.passes = 0;
  state.trick = [];
  state.lastTrick = null;
}

function create(players) {
  if (players.length !== 4) throw new Error('Euchre is for four players, two against two.');
  const state = {
    type: 'euchre', players: [...players], teams: teamsFor(players), handNo: 0,
    dealer: L.rand(4), scores: Object.fromEntries(players.map((p) => [p, 0])),
    history: [], status: 'active', winners: [], log: [],
  };
  deal(state);
  state.log.push(`Hand 1. ${players[state.dealer]} deals and turns up ${L.describe(state.upcard)}.`);
  return state;
}

const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;
const lensOf = (state) => R.lens('euchre', state.trump);
function nextSeat(state, i) {
  let j = (i + 1) % 4;
  if (state.out && state.players[j] === state.out) j = (j + 1) % 4;
  return j;
}
function legalFor(state, p) {
  const Ls = lensOf(state);
  return R.follow(state.hands[p], state.trick.length ? Ls.suit(state.trick[0].card) : null, Ls);
}
function makeTrump(state, player, suit, alone) {
  state.trump = suit;
  state.maker = player;
  state.alone = !!alone;
  if (state.alone) state.out = partnerOf(state, player);
  state.log.push(`${player} ${state.phase === 'order1' ? 'ordered it up' : `named ${L.SUIT_NAME[suit]}`}${state.alone ? ' and is going alone' : ''}. Trump is ${L.SUIT_NAME[suit]}.`);
}
function startPlay(state) {
  state.phase = 'play';
  state.turn = nextSeat(state, state.dealer);
}

function endHand(state) {
  const makers = sideOf(state, state.maker);
  const defenders = state.teams.find((t) => t !== makers);
  const tricks = makers.reduce((a, p) => a + state.won[p], 0);
  let side;
  let pts;
  let how;
  if (tricks >= 3) { side = makers; pts = tricks === 5 ? (state.alone ? 4 : 2) : 1; how = tricks === 5 ? (state.alone ? 'took all 5 alone' : 'took all 5 (march)') : `made it with ${tricks}`; }
  else { side = defenders; pts = 2; how = `euchred ${makers.join(' & ')}`; }
  for (const p of side) state.scores[p] += pts;
  const results = Object.fromEntries(state.players.map((p) => [p, { won: state.won[p], points: side.includes(p) ? pts : 0, total: state.scores[p] }]));
  state.history.push({ hand: state.handNo, maker: state.maker, trump: state.trump, alone: state.alone, tricks, scorers: side, how, results });
  state.log.push(`${side.join(' & ')} ${tricks >= 3 ? how : how}: +${pts}.`);
  if (state.scores[side[0]] >= TARGET) {
    state.status = 'finished';
    state.winners = [...side];
    state.log.push(`Game over. ${side.join(' and ')} win, ${state.scores[side[0]]} to ${state.scores[(side === makers ? defenders : makers)[0]]}.`);
    return;
  }
  state.handNo++;
  state.dealer = (state.dealer + 1) % 4;
  deal(state);
  state.log.push(`Hand ${state.handNo + 1}. ${state.players[state.dealer]} deals and turns up ${L.describe(state.upcard)}.`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const dealer = state.players[state.dealer];
  if (state.phase === 'order1') {
    if (action.type === 'pass') {
      state.log.push(`${player} passed.`);
      state.passes++;
      if (state.passes >= 4) { state.phase = 'order2'; state.passes = 0; state.log.push(`${L.describe(state.upcard)} is turned down.`); }
      state.turn = (state.turn + 1) % 4;
      return;
    }
    if (action.type !== 'order') throw new Error('Order it up or pass.');
    makeTrump(state, player, state.upcard.s, action.alone);
    if (state.out === dealer) { startPlay(state); return; } // the dealer sits out: the card stays in the kitty
    state.hands[dealer].push(state.upcard);
    state.phase = 'discard';
    state.turn = state.dealer;
    return;
  }
  if (state.phase === 'order2') {
    if (action.type === 'pass') {
      if (player === dealer) throw new Error("The dealer has to name trump now (stick the dealer).");
      state.log.push(`${player} passed.`);
      state.turn = (state.turn + 1) % 4;
      return;
    }
    if (action.type !== 'name' || !L.SUITS.includes(action.suit)) throw new Error('Name a suit or pass.');
    if (action.suit === state.upcard.s) throw new Error(`${L.SUIT_NAME[action.suit]} was turned down. Pick another suit.`);
    makeTrump(state, player, action.suit, action.alone);
    startPlay(state);
    return;
  }
  if (state.phase === 'discard') {
    if (action.type !== 'discard') throw new Error('Throw away one card.');
    const card = state.hands[player].find((c) => c.id === action.cardId);
    if (!card) throw new Error("That card isn't in your hand.");
    state.hands[player] = state.hands[player].filter((c) => c !== card);
    startPlay(state);
    return;
  }
  if (state.phase === 'play') {
    if (action.type !== 'play') throw new Error('Play a card.');
    const card = state.hands[player].find((c) => c.id === action.cardId);
    if (!card) throw new Error("That card isn't in your hand.");
    if (!legalFor(state, player).includes(card)) throw new Error('Follow suit (the left bower counts as trump).');
    state.hands[player] = state.hands[player].filter((c) => c !== card);
    state.trick.push({ p: player, card });
    const seats = state.out ? 3 : 4;
    if (state.trick.length < seats) { state.turn = nextSeat(state, state.turn); return; }
    const winner = R.trickWinner(state.trick, lensOf(state));
    state.won[winner]++;
    state.lastTrick = { cards: state.trick, winner };
    state.log.push(`${winner} took the trick with ${L.describe(state.trick.find((t) => t.p === winner).card)}.`);
    state.trick = [];
    state.turn = state.players.indexOf(winner);
    if (!state.hands[player].length) endHand(state);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  const side = sideOf(state, player) || [];
  return {
    type: state.type, players: state.players, teams: state.teams,
    partner: side.find((p) => p !== player) || null,
    handNo: state.handNo, dealer: state.players[state.dealer], phase: state.phase,
    turn: currentPlayer(state), waitingOn: waitingOn(state),
    upcard: state.phase === 'order1' || state.phase === 'order2' || state.trump === state.upcard.s ? state.upcard : null,
    trump: state.trump, maker: state.maker, alone: state.alone, out: state.out,
    hand: state.hands[player] || [],
    legal: state.phase === 'play' && state.players[state.turn] === player ? legalFor(state, player).map((c) => c.id) : [],
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    won: state.won, trick: state.trick, lastTrick: state.lastTrick,
    scores: state.scores, target: TARGET, history: state.history,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `Hand ${state.handNo + 1}. ${state.teams.map((t) => `${t.join(' & ')} ${state.scores[t[0]]}`).join(', ')}`);
const turnMessage = (state) => (state.phase === 'play' ? 'Your turn in Euchre.' : state.phase === 'discard' ? 'Euchre: throw one card away.' : 'Euchre: call trump or pass.');
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = { name: 'Euchre', minPlayers: 4, maxPlayers: 4, teamSizes: [4], teamsFor, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, TARGET };
