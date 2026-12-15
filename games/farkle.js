'use strict';
// Farkle for 2 to 8. Roll six dice, set aside at least one scoring die, then roll the rest or bank.
// Roll nothing that scores and you farkle: the turn's points are gone. Score all six and you have
// hot dice: roll all six again. First past 10,000 triggers a last turn for everyone else; high score wins.
// House rule: you need 500 in one turn to get on the board.
const L = require('./lib');
const R = require('../public/games/farkle-rules');

const options = [{ id: 'entry', label: 'Need 500 in one turn to get on the board', default: false }];
const roll = (n) => Array.from({ length: n }, () => L.rand(6) + 1);

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 8) throw new Error('Farkle is for 2 to 8 players.');
  return {
    type: 'farkle', players: [...players], rules: { entry: !!(opts.rules || {}).entry },
    scores: Object.fromEntries(players.map((p) => [p, 0])), turn: L.rand(players.length),
    dice: [], kept: [], turnPts: 0, rolled: false, finalFrom: null, turnNo: 0,
    last: null, status: 'active', winners: [], log: [],
  };
}
const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

function passTurn(state, player, result) {
  state.last = { player, ...result };
  state.dice = [];
  state.kept = [];
  state.turnPts = 0;
  state.rolled = false;
  state.turnNo++;
  const n = state.players.length;
  state.turn = (state.turn + 1) % n;
  if (state.finalFrom !== null && state.turn === state.finalFrom) {
    const best = Math.max(...Object.values(state.scores));
    state.status = 'finished';
    state.winners = state.players.filter((p) => state.scores[p] === best);
    state.log.push(`Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${best}.`);
  }
}

function doRoll(state, player) {
  const n = state.kept.length >= 6 || !state.rolled ? 6 : 6 - state.kept.length;
  if (state.kept.length >= 6) state.kept = []; // hot dice
  state.dice = roll(n);
  state.rolled = true;
  if (!R.best(state.dice)) {
    state.log.push(`${player} rolled ${state.dice.join(' ')}: farkle!${state.turnPts ? ` Lost ${state.turnPts}.` : ''}`);
    passTurn(state, player, { farkle: true, lost: state.turnPts, dice: state.dice });
  }
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  if (action.type === 'roll' && !state.rolled) return doRoll(state, player);
  if (action.type !== 'keep') throw new Error('Set aside some scoring dice, then roll or bank.');
  if (!state.rolled) throw new Error('Roll first.');
  const idx = [...new Set(action.idx || [])].filter((i) => Number.isInteger(i) && i >= 0 && i < state.dice.length);
  if (!idx.length) throw new Error('Set aside at least one scoring die.');
  const keep = idx.map((i) => state.dice[i]);
  const pts = R.score(keep);
  if (!pts) throw new Error("Every die you set aside has to score.");
  state.turnPts += pts;
  state.kept.push(...keep);
  state.dice = state.dice.filter((_, i) => !idx.includes(i));
  if (action.then === 'bank') {
    const total = state.turnPts;
    if (state.rules.entry && state.scores[player] === 0 && total < 500) throw new Error('You need 500 in one turn to get on the board. Keep rolling.');
    state.scores[player] += total;
    state.log.push(`${player} banked ${total} (now ${state.scores[player]}).`);
    if (state.finalFrom === null && state.scores[player] >= R.TARGET) {
      state.finalFrom = state.turn;
      state.log.push(`${player} passed ${R.TARGET.toLocaleString()}! Everyone else gets one last turn.`);
    }
    return passTurn(state, player, { banked: total });
  }
  if (state.kept.length >= 6) state.log.push(`${player} has hot dice!`);
  state.dice = [];
  doRoll(state, player);
}

function view(state) {
  return {
    type: state.type, players: state.players, rules: state.rules, turn: currentPlayer(state), waitingOn: waitingOn(state),
    dice: state.dice, kept: state.kept, turnPts: state.turnPts, rolled: state.rolled, hot: state.kept.length >= 6,
    scores: state.scores, target: R.TARGET, finalFrom: state.finalFrom === null ? null : state.players[state.finalFrom],
    last: state.last, turnNo: state.turnNo,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : state.players.map((p) => `${p} ${state.scores[p].toLocaleString()}`).join(', '));
const turnMessage = (state) => (state.last ? `${state.last.player} ${state.last.farkle ? 'farkled' : `banked ${state.last.banked}`}. ` : '') + 'Your roll in Farkle.';
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = { name: 'Farkle', minPlayers: 2, maxPlayers: 8, options, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores };
