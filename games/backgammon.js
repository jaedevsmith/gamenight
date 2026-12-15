'use strict';
// Backgammon for two. The dice are rolled for you at the start of each turn. Move one checker at a time;
// you must use as many dice as you can (doubles give four moves), and the bigger die when only one
// fits. Tap Undo to take back this turn's moves before the last one. No doubling cube.
// Single game or a match: a plain win is 1 point, a gammon (loser bore off none) 2, a backgammon
// (and a loser's checker still on the bar or in the winner's home board) 3.
const L = require('./lib');
const R = require('../public/games/backgammon-rules');

const MATCH = ['One game', 'Match to 3', 'Match to 5'];
const options = [{ id: 'match', label: 'Length', choices: MATCH, default: MATCH[0] }];
const die = () => L.rand(6) + 1;

function startGame(state, first) {
  const [a, b] = state.players;
  state.pos = { [a]: R.START(), [b]: R.START() };
  let d1;
  let d2;
  do { d1 = die(); d2 = die(); } while (d1 === d2);
  // Opening roll: one die each, the higher goes first and plays both.
  state.turn = first !== undefined ? first : d1 > d2 ? 0 : 1;
  state.opening = { [a]: d1, [b]: d2 };
  setDice(state, first !== undefined ? [die(), die()] : [d1, d2]);
  state.log.push(`Game ${state.gameNo + 1}. ${first !== undefined ? '' : `Opening roll ${a} ${d1}, ${b} ${d2}. `}${state.players[state.turn]} goes first.`);
}
function setDice(state, dice) {
  state.dice = dice;
  state.left = dice[0] === dice[1] ? [dice[0], dice[0], dice[0], dice[0]] : [...dice];
  state.snapshot = { pos: structuredClone(state.pos), left: [...state.left] };
  state.moved = [];
  autoPass(state);
}
const me = (state) => state.players[state.turn];
const foe = (state) => state.players[1 - state.turn];
function stepsNow(state) {
  return R.firstSteps(state.pos[me(state)], state.pos[foe(state)], state.left);
}
function autoPass(state) {
  if (state.status !== 'active') return;
  if (!stepsNow(state).length) {
    state.log.push(state.moved.length ? '' : `${me(state)} rolled ${state.dice.join('-')} and can't move.`);
    state.log = state.log.filter(Boolean);
    endTurn(state);
  }
}
function endTurn(state) {
  state.lastTurn = { player: me(state), dice: state.dice, moved: state.moved };
  state.turn = 1 - state.turn;
  state.turnNo++;
  setDice(state, [die(), die()]);
}

function create(players, opts = {}) {
  if (players.length !== 2) throw new Error('Backgammon is for two players.');
  const m = MATCH.includes((opts.rules || {}).match) ? opts.rules.match : MATCH[0];
  const state = {
    type: 'backgammon', players: [...players], rules: { match: m }, target: m === MATCH[0] ? 1 : m === MATCH[1] ? 3 : 5,
    scores: Object.fromEntries(players.map((p) => [p, 0])), gameNo: 0, turnNo: 0,
    history: [], lastTurn: null, status: 'active', winners: [], log: [],
  };
  startGame(state);
  return state;
}
const waitingOn = (state) => (state.status === 'active' ? [me(state)] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

function gameOver(state, winner) {
  const loser = state.players.find((p) => p !== winner);
  const lp = state.pos[loser];
  let pts = 1;
  let kind = 'win';
  if (lp[0] === 0) {
    pts = 2; kind = 'gammon';
    // Winner's home board is the loser's points 19-24; the bar is 25.
    for (let i = 19; i <= 25; i++) if (lp[i]) { pts = 3; kind = 'backgammon'; }
  }
  state.scores[winner] += pts;
  state.history.push({ game: state.gameNo, winner, kind, results: Object.fromEntries(state.players.map((p) => [p, { points: p === winner ? pts : 0, total: state.scores[p] }])) });
  state.log.push(`${winner} wins ${kind === 'win' ? 'the game' : `a ${kind}`} (${pts} point${pts > 1 ? 's' : ''}).`);
  if (state.scores[winner] >= state.target) {
    state.status = 'finished';
    state.winners = [winner];
    return;
  }
  state.gameNo++;
  startGame(state, state.players.indexOf(winner));
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (me(state) !== player) throw new Error(`It's ${me(state)}'s turn.`);
  if (action.type === 'undo') {
    if (!state.moved.length) throw new Error('Nothing to take back.');
    state.pos = structuredClone(state.snapshot.pos);
    state.left = [...state.snapshot.left];
    state.moved = [];
    return;
  }
  if (action.type !== 'step') throw new Error('Unknown move.');
  const ok = stepsNow(state).find((s) => s.from === action.from && s.d === action.d);
  if (!ok) throw new Error(state.pos[player][25] && action.from !== 25 ? 'Bring your checker in from the bar first.' : "That move isn't allowed with these dice.");
  const r = R.step(state.pos[player], state.pos[foe(state)], action.from, action.d);
  state.pos[player] = r[0];
  state.pos[foe(state)] = r[1];
  state.left.splice(state.left.indexOf(action.d), 1);
  state.moved.push(r[2]);
  if (state.pos[player][0] === 15) {
    state.lastTurn = { player, dice: state.dice, moved: state.moved };
    return gameOver(state, player);
  }
  if (!stepsNow(state).length) {
    state.log.push(`${player} played ${state.dice.join('-')}: ${state.moved.map((m) => `${m.from === 25 ? 'bar' : m.from}/${m.to || 'off'}${m.hit ? '*' : ''}`).join(' ')}.`);
    endTurn(state);
  }
}

function view(state, player) {
  const mine = player === me(state);
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state),
    pos: state.pos, dice: state.dice, left: state.left, moved: mine ? state.moved : [],
    steps: mine && state.status === 'active' ? stepsNow(state) : [],
    pips: Object.fromEntries(state.players.map((p) => [p, R.pip(state.pos[p])])),
    lastTurn: state.lastTurn, opening: state.opening, rules: state.rules, target: state.target,
    scores: state.scores, gameNo: state.gameNo, turnNo: state.turnNo, history: state.history,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `${state.target > 1 ? `Match to ${state.target}: ${state.players.map((p) => `${p} ${state.scores[p]}`).join(', ')}. ` : ''}Pips ${state.players.map((p) => `${p} ${R.pip(state.pos[p])}`).join(', ')}`);
const turnMessage = (state) => `You rolled ${state.dice.join('-')} in Backgammon.`;
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = { name: 'Backgammon', minPlayers: 2, maxPlayers: 2, options, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores };
