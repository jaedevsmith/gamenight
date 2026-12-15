'use strict';
// Qwirkle, 2 to 4 players. 108 tiles: six colors x six shapes, three of each.
// Everyone holds six. On your turn either lay tiles in one row or column (see shape-match-rules.js),
// then refill to six, or swap any number of tiles with the bag. When the bag is empty, the first player
// to use up their tiles ends the game and scores 6 more. If nobody can move, the game ends too.
const L = require('./lib');
const R = require('../public/games/shape-match-rules');

function bag() {
  const tiles = [];
  let id = 0;
  for (let k = 0; k < 3; k++) for (let c = 0; c < 6; c++) for (let sh = 0; sh < 6; sh++) tiles.push({ id: id++, c, sh });
  return L.shuffle(tiles);
}
function refill(state, p) {
  while (state.hands[p].length < 6 && state.bag.length) state.hands[p].push(state.bag.pop());
}

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Qwirkle is for 2 to 4 players.');
  const state = {
    type: 'shape-match', players: [...players], bag: bag(), hands: {}, board: {},
    scores: Object.fromEntries(players.map((p) => [p, 0])), turn: L.rand(players.length), passes: 0,
    last: null, moveNo: 0, status: 'active', winners: [], log: [],
  };
  for (const p of players) { state.hands[p] = []; refill(state, p); }
  state.log.push(`${state.players[state.turn]} goes first.`);
  return state;
}
const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

function finish(state, why) {
  const best = Math.max(...Object.values(state.scores));
  state.status = 'finished';
  state.winners = state.players.filter((p) => state.scores[p] === best);
  state.log.push(`${why} ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${best}.`);
}
function next(state) {
  state.turn = (state.turn + 1) % state.players.length;
  state.moveNo++;
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];
  if (action.type === 'place') {
    const list = Array.isArray(action.tiles) ? action.tiles : [];
    const ids = new Set();
    const placed = list.map((q) => {
      const tile = hand.find((t) => t.id === q.id);
      if (!tile || ids.has(q.id)) throw new Error("Those tiles aren't all in your hand.");
      ids.add(q.id);
      return { x: q.x, y: q.y, tile };
    });
    const res = R.check(state.board, placed);
    if (!res.ok) throw new Error(res.error);
    for (const p of placed) state.board[R.key(p.x, p.y)] = p.tile;
    state.hands[player] = hand.filter((t) => !ids.has(t.id));
    let pts = res.points;
    refill(state, player);
    const out = !state.hands[player].length;
    if (out) pts += 6;
    state.scores[player] += pts;
    state.passes = 0;
    state.last = { player, cells: placed.map((p) => R.key(p.x, p.y)), points: pts, sixes: res.sixes };
    state.log.push(`${player} laid ${placed.length} tile${placed.length > 1 ? 's' : ''} for ${pts}${res.sixes ? ` (a line of six!)` : ''}.`);
    if (out) return finish(state, `${player} used every tile.`);
    next(state);
    return;
  }
  if (action.type === 'swap') {
    const ids = [...new Set(action.ids || [])];
    if (!ids.length) throw new Error('Pick tiles to swap.');
    if (ids.length > state.bag.length) throw new Error(`Only ${state.bag.length} tile${state.bag.length === 1 ? '' : 's'} left in the bag.`);
    const give = ids.map((id) => hand.find((t) => t.id === id));
    if (give.some((t) => !t)) throw new Error("Those tiles aren't all in your hand.");
    state.hands[player] = hand.filter((t) => !give.includes(t));
    refill(state, player);
    state.bag.push(...give);
    L.shuffle(state.bag);
    state.passes = 0;
    state.last = { player, swapped: give.length };
    state.log.push(`${player} swapped ${give.length} tile${give.length > 1 ? 's' : ''}.`);
    next(state);
    return;
  }
  if (action.type === 'pass') {
    if (state.bag.length) throw new Error('Swap tiles instead of passing while the bag has tiles.');
    state.passes++;
    state.last = { player, passed: true };
    state.log.push(`${player} passed.`);
    if (state.passes >= state.players.length) return finish(state, 'Nobody can move.');
    next(state);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state),
    board: state.board, hand: state.hands[player] || [], bagCount: state.bag.length,
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    scores: state.scores, last: state.last, moveNo: state.moveNo,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `${state.bag.length} in the bag. ${state.players.map((p) => `${p} ${state.scores[p]}`).join(', ')}`);
const turnMessage = (state) => (state.last && state.last.points ? `${state.last.player} scored ${state.last.points}. ` : '') + 'Your turn in Qwirkle.';
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = { name: 'Qwirkle', minPlayers: 2, maxPlayers: 4, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores };
