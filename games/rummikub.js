'use strict';
// Rummikub rules engine.
// 106 tiles: 1..13 in four colors, twice, plus two jokers. 14 tiles each.
// A turn is either "play" (the player submits the whole table as it should look afterwards)
// or "draw" (take one tile from the pool; a pass when the pool is empty).
const crypto = require('crypto');
const { analyze, rackPoints } = require('../public/games/rummikub-rules');

const COLORS = ['r', 'b', 'k', 'o'];
const RACK_SIZE = 14;
const FIRST_PLAY_MIN = 30;

function buildTiles() {
  const tiles = [];
  let id = 0;
  for (let copy = 0; copy < 2; copy++) for (const c of COLORS) for (let n = 1; n <= 13; n++) tiles.push({ id: id++, n, c });
  tiles.push({ id: id++, n: 0, c: 'j' }, { id: id++, n: 0, c: 'j' });
  return tiles;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Rummikub is for 2 to 4 players.');
  const pool = shuffle(buildTiles());
  const state = {
    type: 'rummikub',
    players: [...players],
    turn: crypto.randomInt(players.length),
    pool,
    racks: Object.fromEntries(players.map((p) => [p, pool.splice(0, RACK_SIZE)])),
    table: [],
    melded: Object.fromEntries(players.map((p) => [p, false])),
    passes: 0,
    lastPlay: null,
    lastDrawn: null, // { player, id }: the tile a player most recently drew, shown only to them
    lastAction: null,
    status: 'active',
    winners: [],
    scores: null,
    log: [],
  };
  return state;
}

const currentPlayer = (state) => (state.status === 'active' ? state.players[state.turn] : null);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function finish(state, winners) {
  state.status = 'finished';
  state.winners = winners;
  // Losers score minus what they're holding beyond the winner's count; the winner gets the total.
  const base = Math.min(...winners.map((w) => rackPoints(state.racks[w])));
  state.scores = {};
  let pot = 0;
  for (const p of state.players) {
    if (winners.includes(p)) continue;
    const owed = rackPoints(state.racks[p]) - base;
    state.scores[p] = -owed;
    pot += owed;
  }
  for (const w of winners) state.scores[w] = Math.round(pot / winners.length);
  state.log.push(winners.length > 1 ? `Game over. ${winners.join(' and ')} tie.` : `Game over. ${winners[0]} wins.`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const rack = state.racks[player];

  if (action.type === 'draw') {
    if (state.pool.length) {
      const drawn = state.pool.pop();
      rack.push(drawn);
      state.lastDrawn = { player, id: drawn.id };
      state.passes = 0;
      state.lastAction = `${player} drew a tile`;
    } else {
      state.passes++;
      state.lastAction = `${player} passed (the pool is empty)`;
      if (state.lastDrawn && state.lastDrawn.player === player) state.lastDrawn = null;
    }
    state.log.push(`${state.lastAction}.`);
    state.turn = (state.turn + 1) % state.players.length;
    if (state.passes >= state.players.length) {
      const low = Math.min(...state.players.map((p) => rackPoints(state.racks[p])));
      finish(state, state.players.filter((p) => rackPoints(state.racks[p]) === low));
    }
    return;
  }

  if (action.type === 'play') {
    const next = action.table;
    if (!Array.isArray(next) || !next.every((s) => Array.isArray(s) && s.every(Number.isInteger))) throw new Error('Bad move.');
    const onTable = new Map(state.table.flat().map((t) => [t.id, t]));
    const inRack = new Map(rack.map((t) => [t.id, t]));
    const seen = new Set();
    const placed = [];
    for (const id of next.flat()) {
      if (seen.has(id)) throw new Error('A tile is on the table twice. Reset and try again.');
      seen.add(id);
      if (inRack.has(id)) placed.push(id);
      else if (!onTable.has(id)) throw new Error("One of those tiles isn't yours to play. Reset and try again.");
    }
    for (const id of onTable.keys()) if (!seen.has(id)) throw new Error('Tiles already on the table have to stay on the table.');
    if (!placed.length) throw new Error('Play at least one tile from your rack, or draw.');

    const tile = (id) => onTable.get(id) || inRack.get(id);
    const sets = next.filter((s) => s.length).map((ids) => analyze(ids.map(tile)));
    const bad = sets.filter((s) => !s.valid).length;
    if (bad) throw new Error(`${plural(bad, 'set')} on the table ${bad === 1 ? "isn't" : "aren't"} valid. A set is 3 or 4 of one number in different colors, or 3 or more in a row in one color.`);

    const key = (tiles) => tiles.map((t) => t.id).sort((a, b) => a - b).join(',');
    if (!state.melded[player]) {
      const after = new Set(sets.map((s) => key(s.ordered)));
      if (!state.table.every((s) => after.has(key(s)))) throw new Error(`Your first play can't touch sets already on the table. Lay down new sets worth ${FIRST_PLAY_MIN} or more first.`);
      const points = sets.filter((s) => s.ordered.every((t) => inRack.has(t.id))).reduce((a, s) => a + s.value, 0);
      if (points < FIRST_PLAY_MIN) throw new Error(`Your first play has to be worth ${FIRST_PLAY_MIN} or more. That's ${points}.`);
      state.melded[player] = true;
    }

    // Which sets are new or different after this play, so the table can show what just happened.
    const before = new Set(state.table.map(key));
    const changed = sets.map((s) => key(s.ordered)).filter((k) => !before.has(k));
    state.table = sets.map((s) => s.ordered);
    state.racks[player] = rack.filter((t) => !seen.has(t.id));
    state.passes = 0;
    state.lastPlay = { player, ids: placed, changed };
    if (state.lastDrawn && state.lastDrawn.player === player) state.lastDrawn = null;
    state.lastAction = `${player} played ${plural(placed.length, 'tile')}`;
    state.log.push(`${state.lastAction}.`);
    state.turn = (state.turn + 1) % state.players.length;
    if (!state.racks[player].length) finish(state, [player]);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  const done = state.status === 'finished';
  return {
    type: state.type,
    players: state.players,
    turn: currentPlayer(state),
    rack: state.racks[player] || [],
    table: state.table,
    poolCount: state.pool.length,
    rackCounts: Object.fromEntries(state.players.map((p) => [p, state.racks[p].length])),
    melded: state.melded,
    firstPlayMin: FIRST_PLAY_MIN,
    lastPlay: state.lastPlay,
    lastDrawn: state.lastDrawn && state.lastDrawn.player === player ? state.lastDrawn.id : null,
    status: state.status,
    winners: state.winners,
    scores: state.scores,
    finalRacks: done ? state.racks : null,
    log: state.log.slice(-8),
  };
}

function summary(state) {
  if (state.status === 'finished') return `Finished. ${state.winners.join(' and ')} won.`;
  return `${state.players.map((p) => `${p} holds ${state.racks[p].length}`).join(', ')}. ${state.pool.length} in the pool.`;
}

function turnMessage(state) {
  return `${state.lastAction ? `${state.lastAction}. ` : ''}Your turn in Rummikub.`;
}

// For the win/loss record: higher is better.
const finalScores = (state) => ({ scores: state.scores, lowWins: false });

const handCount = (state, player) => (state.racks[player] || []).length;
module.exports = { name: 'Rummikub', minPlayers: 2, maxPlayers: 4, handCount, tapNoun: 'tile', create, move, view, summary, turnMessage, currentPlayer, finalScores, buildTiles, analyze, rackPoints };
