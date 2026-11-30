'use strict';
// Mexican Train rules engine. Double-12 set (91 tiles), 15 tiles each, 13 rounds (double 12 down to double blank).
// One tile per turn on your own train, the Mexican train, or an opponent's train if it's open.
// Can't play: draw one. Still can't: your train opens. A double gives you another turn and must be
// covered before anyone plays anywhere else.
// House rule "firstTrain" (chosen when the game is started): on your first turn of each round you may lay
// a whole run of tiles on your own train. Doubles inside that run needn't be covered; if it ends on a
// double, that double has to be covered next. Stop with "done", or it ends when nothing else fits.
const crypto = require('crypto');

const MAX = 12;
const HAND = 15;
// Tiles dealt each round: 15 for up to four players, 12 for five or six, 10 for seven or eight.
const handSize = (n) => (n <= 4 ? HAND : n <= 6 ? 12 : 10);
const MEX = '*'; // key of the shared Mexican train

function buildTiles() {
  const tiles = [];
  let id = 0;
  for (let a = 0; a <= MAX; a++) for (let b = a; b <= MAX; b++) tiles.push({ id: id++, a, b });
  return tiles;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pips = (tiles) => tiles.reduce((s, t) => s + t.a + t.b, 0);
const engineOf = (state) => MAX - state.round;
const trainName = (state, key, viewer) => (key === MEX ? 'the Mexican train' : key === viewer ? 'their own train' : `${key}'s train`);

function deal(state) {
  const e = engineOf(state);
  const tiles = shuffle(buildTiles().filter((t) => !(t.a === e && t.b === e)));
  state.trains = { [MEX]: { tiles: [], open: true } };
  for (const p of state.players) {
    state.hands[p] = tiles.splice(0, handSize(state.players.length));
    state.trains[p] = { tiles: [], open: false };
  }
  state.boneyard = tiles;
  state.openDouble = null;
  state.turn = (state.starter + state.round) % state.players.length;
  state.drew = false;
  state.passes = 0;
  state.drawn = null;
  state.firstTurnDone = Object.fromEntries(state.players.map((p) => [p, false]));
  state.chaining = null; // the player in the middle of laying a first-turn train
}

// House rules this game can be started with (shown on the home screen).
const options = [{ id: 'firstTrain', label: 'Mexican Train: play a whole train on your first turn of each round', default: true }];
// Tap-tap: how many tiles a player is holding (the server lets them tap their last one).
const handCount = (state, player) => (state.hands[player] || []).length;

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 8) throw new Error('Mexican Train is for 2 to 8 players.');
  const state = {
    type: 'mexican-train',
    players: [...players],
    rules: { firstTrain: !!(opts.rules && opts.rules.firstTrain) },
    round: 0,
    rounds: MAX + 1,
    starter: crypto.randomInt(players.length),
    turn: 0,
    drew: false,
    passes: 0,
    hands: {},
    boneyard: [],
    trains: {},
    openDouble: null,
    scores: Object.fromEntries(players.map((p) => [p, []])),
    history: [],
    status: 'active',
    winners: [],
    log: [],
  };
  deal(state);
  return state;
}

const currentPlayer = (state) => (state.status === 'active' ? state.players[state.turn] : null);
const total = (state, p) => state.scores[p].reduce((a, b) => a + b, 0);
const endOf = (state, key) => {
  const t = state.trains[key].tiles;
  return t.length ? t[t.length - 1].out : engineOf(state);
};

// Every (tile, train) the player could legally play right now.
function legalMoves(state, player) {
  const keys = state.chaining === player ? [player] : state.openDouble ? [state.openDouble] : Object.keys(state.trains).filter((k) => k === player || state.trains[k].open);
  const moves = [];
  for (const key of keys) {
    const end = endOf(state, key);
    for (const t of state.hands[player]) if (t.a === end || t.b === end) moves.push({ tileId: t.id, train: key });
  }
  return moves;
}

function endRound(state, outBy) {
  const results = {};
  for (const p of state.players) {
    const pts = pips(state.hands[p]);
    results[p] = { points: pts, left: state.hands[p] };
    state.scores[p].push(pts);
  }
  state.history.push({ round: state.round, engine: engineOf(state), outBy, results });
  if (state.round === MAX) {
    const low = Math.min(...state.players.map((p) => total(state, p)));
    state.status = 'finished';
    state.winners = state.players.filter((p) => total(state, p) === low);
    state.log.push(`Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${low}.`);
    return;
  }
  state.round++;
  deal(state);
}

// Ends a turn and hands it on.
function nextTurn(state, player) {
  if (state.firstTurnDone) state.firstTurnDone[player] = true;
  state.turn = (state.turn + 1) % state.players.length;
  state.drew = false;
}
// Can this player start (or carry on) a first-turn train right now?
const mayChain = (state, player) => !!(state.rules && state.rules.firstTrain) && state.firstTurnDone && !state.firstTurnDone[player] && !state.openDouble && !state.drew;
// Finish a first-turn train: if it ended on a double, that double has to be covered next.
function endChain(state, player) {
  state.chaining = null;
  const tiles = state.trains[player].tiles;
  const last = tiles[tiles.length - 1];
  state.openDouble = last && last.a === last.b ? player : null;
  nextTurn(state, player);
}

function pass(state, player) {
  state.trains[player].open = true;
  state.passes++;
  nextTurn(state, player);
  if (!state.boneyard.length && state.passes >= state.players.length) endRound(state, null);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];

  if (action.type === 'play') {
    const tile = hand.find((t) => t.id === action.tileId);
    if (!tile) throw new Error("That tile isn't in your hand.");
    const key = action.train;
    if (!Object.prototype.hasOwnProperty.call(state.trains, key)) throw new Error("That train doesn't exist.");
    if (state.chaining === player && key !== player) throw new Error('On your first-turn train you can only add to your own train. Tap Done to stop.');
    if (state.openDouble && key !== state.openDouble) throw new Error(`The double on ${trainName(state, state.openDouble, null).replace('their own', 'your')} has to be covered first.`);
    if (!state.openDouble && key !== player && !state.trains[key].open) throw new Error(`${key}'s train isn't open.`);
    const end = endOf(state, key);
    if (tile.a !== end && tile.b !== end) throw new Error(`That tile doesn't have a ${end}.`);
    const isDouble = tile.a === tile.b;
    state.trains[key].tiles.push({ id: tile.id, a: tile.a, b: tile.b, out: tile.a === end ? tile.b : tile.a });
    hand.splice(hand.indexOf(tile), 1);
    if (state.drawn && state.drawn.player === player) state.drawn = null; // your own play clears your ring; theirs leaves it
    if (key === player) state.trains[key].open = false;
    state.passes = 0;
    state.log.push(`${player} played ${tile.a}|${tile.b} on ${trainName(state, key, player)}.`);
    if (!hand.length) return endRound(state, player);
    // First-turn train: keep going on your own train until you stop or nothing else fits.
    if (key === player && (state.chaining === player || mayChain(state, player))) {
      state.chaining = player;
      state.openDouble = null;
      state.drew = false;
      if (!legalMoves(state, player).length) endChain(state, player);
      return;
    }
    if (isDouble) {
      state.openDouble = key; // same player goes again and must cover it
      state.drew = false;
      return;
    }
    state.openDouble = null;
    nextTurn(state, player);
    return;
  }

  if (action.type === 'done') {
    if (state.chaining !== player) throw new Error("You're not laying a first-turn train.");
    state.log.push(`${player} finished their first-turn train.`);
    endChain(state, player);
    return;
  }

  if (action.type === 'draw') {
    if (state.chaining === player) throw new Error('Tap Done to finish your train.');
    if (legalMoves(state, player).length) throw new Error('You have a tile that fits. You have to play it.');
    if (state.drew) throw new Error('You already drew this turn.');
    if (!state.boneyard.length) {
      state.log.push(`${player} couldn't play and the boneyard is empty. Their train is open.`);
      return pass(state, player);
    }
    hand.push(state.boneyard.pop());
    state.drawn = { player, ids: [hand[hand.length - 1].id] };
    state.drew = true;
    if (legalMoves(state, player).length) {
      state.log.push(`${player} drew a tile.`);
      state.passes = 0;
      return;
    }
    state.log.push(`${player} drew and still couldn't play. Their train is open.`);
    return pass(state, player);
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  const mine = currentPlayer(state) === player;
  return {
    type: state.type,
    players: state.players,
    mex: MEX,
    round: state.round,
    rounds: state.rounds,
    engine: engineOf(state),
    turn: currentPlayer(state),
    drew: state.drew,
    hand: state.hands[player] || [],
    drawn: state.drawn && state.drawn.player === player ? state.drawn.ids : [], // cards you just drew, for the gold ring
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    trains: state.trains,
    openDouble: state.openDouble,
    boneyardCount: state.boneyard.length,
    legal: mine ? legalMoves(state, player) : [],
    rules: state.rules || { firstTrain: false },
    chaining: state.chaining === player,
    mayChain: mine && mayChain(state, player),
    scores: state.scores,
    totals: Object.fromEntries(state.players.map((p) => [p, total(state, p)])),
    history: state.history,
    status: state.status,
    winners: state.winners,
    log: state.log.slice(-8),
  };
}

function summary(state) {
  if (state.status === 'finished') return `Finished. ${state.winners.join(' and ')} won.`;
  return `Round ${state.round + 1} of ${state.rounds}, double ${engineOf(state)}. ${state.players.map((p) => `${p} ${total(state, p)}`).join(', ')}`;
}
function turnMessage(state) {
  const p = state.players[state.turn];
  const must = state.openDouble ? ' There is a double to cover.' : '';
  return `Your turn in Mexican Train. Round ${state.round + 1}, double ${engineOf(state)}.${must}${state.trains[p] && state.trains[p].open ? ' Your train is open.' : ''}`;
}
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, total(state, p)])), lowWins: true });

module.exports = { name: 'Mexican Train', minPlayers: 2, maxPlayers: 8, options, handCount, tapNoun: 'tile', create, move, view, summary, turnMessage, currentPlayer, finalScores, legalMoves, buildTiles, pips, MEX };
