'use strict';
// Five Dice: roll up to three times, keeping what you like, then score one of thirteen boxes.
// Thirteen turns each. The dice are rolled on the server.
const crypto = require('crypto');
const R = require('../public/games/dice-rules');

const roll = () => crypto.randomInt(6) + 1;

function create(players) {
  if (players.length < 2 || players.length > 8) throw new Error('Five Dice is for 2 to 8 players.');
  return {
    type: 'five-dice',
    players: [...players],
    turn: crypto.randomInt(players.length),
    dice: [0, 0, 0, 0, 0], // zeros until the first roll of a turn
    rollsLeft: 3,
    cards: Object.fromEntries(players.map((p) => [p, Object.fromEntries(R.CATEGORIES.map((c) => [c, null]))])),
    extra: Object.fromEntries(players.map((p) => [p, 0])), // bonus for five of a kind after the first
    last: null, // { player, category, points, dice } for "what just happened"
    status: 'active',
    winners: [],
    log: [],
  };
}
const currentPlayer = (state) => (state.status === 'active' ? state.players[state.turn] : null);
const total = (state, p) => R.totals(state.cards[p], state.extra[p]).total;

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);

  if (action.type === 'roll') {
    if (state.rollsLeft <= 0) throw new Error("That was your third roll. Pick a box to score.");
    const first = state.rollsLeft === 3;
    const hold = Array.isArray(action.hold) ? action.hold : [];
    if (!first && hold.filter(Boolean).length === 5) throw new Error("You're holding all five. Let at least one go, or score.");
    state.dice = state.dice.map((d, i) => (!first && hold[i] ? d : roll()));
    state.rollsLeft--;
    return;
  }

  if (action.type === 'score') {
    const cat = action.category;
    if (!R.CATEGORIES.includes(cat)) throw new Error("That isn't a box on the card.");
    if (state.rollsLeft === 3) throw new Error('Roll the dice first.');
    const card = state.cards[player];
    if (card[cat] != null) throw new Error(`You've already filled ${R.LABEL[cat]}.`);
    const points = R.score(cat, state.dice, card);
    const five = new Set(state.dice).size === 1;
    if (five && card['five-kind'] === 50) state.extra[player] += R.EXTRA_FIVE_KIND;
    card[cat] = points;
    state.last = { player, category: cat, points, dice: [...state.dice] };
    state.log.push(`${player} scored ${points} in ${R.LABEL[cat]} with ${[...state.dice].sort().join(' ')}.`);
    state.dice = [0, 0, 0, 0, 0];
    state.rollsLeft = 3;
    state.turn = (state.turn + 1) % state.players.length;
    if (state.players.every((p) => R.CATEGORIES.every((c) => state.cards[p][c] != null))) {
      const best = Math.max(...state.players.map((p) => total(state, p)));
      state.status = 'finished';
      state.winners = state.players.filter((p) => total(state, p) === best);
      state.log.push(`Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${best}.`);
    }
    return;
  }
  throw new Error('Unknown move.');
}

function view(state) {
  return {
    type: state.type,
    players: state.players,
    turn: currentPlayer(state),
    dice: state.dice,
    rollsLeft: state.rollsLeft,
    cards: state.cards,
    extra: state.extra,
    totals: Object.fromEntries(state.players.map((p) => [p, R.totals(state.cards[p], state.extra[p])])),
    last: state.last,
    status: state.status,
    winners: state.winners,
    log: state.log.slice(-8),
  };
}
function summary(state) {
  if (state.status === 'finished') return `Finished. ${state.winners.join(' and ')} won.`;
  const done = R.CATEGORIES.filter((c) => state.cards[state.players[0]][c] != null).length;
  return `Turn ${Math.min(done + 1, 13)} of 13. ${state.players.map((p) => `${p} ${total(state, p)}`).join(', ')}`;
}
const turnMessage = (state) => (state.last ? `${state.last.player} scored ${state.last.points} in ${R.LABEL[state.last.category]}. ` : '') + 'Your roll in Five Dice.';
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, total(state, p)])), lowWins: false });

module.exports = { name: 'Five Dice', minPlayers: 2, maxPlayers: 8, create, move, view, summary, turnMessage, currentPlayer, finalScores };
