'use strict';
// Scrabble rules engine. Standard English set (100 tiles, two blanks), 15x15 board, racks of 7, 2-4 players.
// A turn is one of:
//   { type: 'play', tiles: [{ id, at, letter? }] }  place tiles from your rack (letter is required for a blank)
//   { type: 'exchange', ids: [id] }                swap tiles with the bag (needs 7 or more in the bag)
//   { type: 'pass' }
// Words are checked against the word list unless the game was started with that house rule off.
// The game ends when someone plays out with the bag empty (they collect everyone else's leftover tiles),
// or after a run of scoreless turns (two each, at least six); everyone loses what's left on their rack.
const crypto = require('crypto');
const R = require('../public/games/scrabble-rules');
const Words = require('./scrabble-words');

const options = [{ id: 'checkWords', label: 'Scrabble: check every word against the dictionary (off = play on the honor system)', default: true }];

function buildBag() {
  const bag = [];
  let id = 0;
  for (const [l, [n]] of Object.entries(R.TILES)) for (let k = 0; k < n; k++) bag.push({ id: id++, l });
  return bag;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const scorelessLimit = (state) => Math.max(6, 2 * state.players.length);

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 4) throw new Error('Scrabble is for 2 to 4 players.');
  const bag = shuffle(buildBag());
  return {
    type: 'scrabble',
    players: [...players],
    turn: crypto.randomInt(players.length),
    bag,
    racks: Object.fromEntries(players.map((p) => [p, bag.splice(0, R.RACK)])),
    board: new Array(R.N * R.N).fill(null),
    points: Object.fromEntries(players.map((p) => [p, 0])),
    rules: { checkWords: opts.rules ? !!opts.rules.checkWords : true },
    scoreless: 0,
    lastPlay: null, // { player, cells, words: [{ word, score }], score, bingo }
    lastDrawn: {}, // player -> ids of the tiles that just came out of the bag for them
    plays: [], // every turn: { player, kind, words?, score }
    lastAction: null,
    status: 'active',
    winners: [],
    scores: null,
    endNote: null,
    log: [],
  };
}

const currentPlayer = (state) => (state.status === 'active' ? state.players[state.turn] : null);
const upper = (w) => w.toUpperCase();

function draw(state, player, n) {
  const got = state.bag.splice(0, Math.min(n, state.bag.length));
  state.racks[player].push(...got);
  state.lastDrawn[player] = got.map((t) => t.id);
}

function finish(state, outPlayer) {
  state.status = 'finished';
  const left = Object.fromEntries(state.players.map((p) => [p, R.rackValue(state.racks[p])]));
  const notes = [];
  for (const p of state.players) {
    if (p === outPlayer) continue;
    state.points[p] -= left[p];
    if (left[p]) notes.push(`${p} −${left[p]}`);
  }
  if (outPlayer) {
    const bonus = Object.values(left).reduce((a, b) => a + b, 0);
    state.points[outPlayer] += bonus;
    state.endNote = `${outPlayer} went out${bonus ? ` and picks up ${bonus} from the tiles left${notes.length ? ` (${notes.join(', ')})` : ''}` : ''}.`;
  } else state.endNote = `Nobody could score. Tiles left come off each score${notes.length ? ` (${notes.join(', ')})` : ''}.`;
  state.scores = { ...state.points };
  const best = Math.max(...Object.values(state.points));
  state.winners = state.players.filter((p) => state.points[p] === best);
  state.log.push(state.endNote, state.winners.length > 1 ? `Game over. ${state.winners.join(' and ')} tie on ${best}.` : `Game over. ${state.winners[0]} wins with ${best}.`);
}

function nextTurn(state) {
  state.turn = (state.turn + 1) % state.players.length;
  if (state.scoreless >= scorelessLimit(state)) finish(state, null);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (currentPlayer(state) !== player) throw new Error(`It's ${currentPlayer(state)}'s turn.`);
  const rack = state.racks[player];
  if (!action || typeof action !== 'object') throw new Error('Bad move.');

  if (action.type === 'pass') {
    state.scoreless++;
    state.lastAction = `${player} passed`;
    state.plays.push({ player, kind: 'pass', score: 0 });
    state.lastDrawn[player] = [];
    state.log.push(`${state.lastAction}.`);
    return nextTurn(state);
  }

  if (action.type === 'exchange') {
    const ids = Array.isArray(action.ids) ? action.ids : [];
    if (!ids.length) throw new Error('Pick the tiles you want to swap.');
    if (state.bag.length < R.RACK) throw new Error(`You can only swap tiles while the bag has ${R.RACK} or more. It has ${state.bag.length}.`);
    if (new Set(ids).size !== ids.length || !ids.every((id) => rack.some((t) => t.id === id))) throw new Error("You can only swap tiles from your own rack.");
    const out = rack.filter((t) => ids.includes(t.id));
    state.racks[player] = rack.filter((t) => !ids.includes(t.id));
    draw(state, player, out.length);
    state.bag.push(...out);
    shuffle(state.bag);
    state.scoreless++;
    state.lastAction = `${player} swapped ${plural(out.length, 'tile')}`;
    state.plays.push({ player, kind: 'swap', count: out.length, score: 0 });
    state.log.push(`${state.lastAction}.`);
    return nextTurn(state);
  }

  if (action.type === 'play') {
    const list = Array.isArray(action.tiles) ? action.tiles : [];
    if (!list.length) throw new Error('Put at least one tile on the board.');
    const seen = new Set();
    const placed = [];
    for (const p of list) {
      const tile = rack.find((t) => t.id === p.id);
      if (!tile || seen.has(p.id)) throw new Error("One of those tiles isn't on your rack. Take your tiles back and try again.");
      seen.add(p.id);
      const blank = tile.l === '?';
      const l = blank ? String(p.letter || '').toLowerCase() : tile.l;
      if (blank && !/^[a-z]$/.test(l)) throw new Error('Pick a letter for your blank.');
      placed.push({ id: tile.id, at: p.at, l, b: blank });
    }
    const res = R.evaluate(state.board, placed);
    if (!res.ok) throw new Error(res.error);
    if (state.rules.checkWords) {
      const bad = res.words.filter((w) => !Words.isWord(w.word)).map((w) => upper(w.word));
      if (bad.length) throw new Error(`${bad.join(', ')} ${bad.length === 1 ? "isn't a word" : "aren't words"} in the dictionary.`);
    }
    for (const p of placed) state.board[p.at] = { id: p.id, l: p.l, b: p.b, by: player };
    state.racks[player] = rack.filter((t) => !seen.has(t.id));
    state.points[player] += res.score;
    state.scoreless = res.score ? 0 : state.scoreless + 1;
    const words = res.words.map((w) => ({ word: w.word, score: w.score }));
    state.lastPlay = { player, cells: placed.map((p) => p.at), words, score: res.score, bingo: res.bingo };
    state.plays.push({ player, kind: 'play', words, score: res.score, bingo: res.bingo });
    const main = words[0].word;
    state.lastAction = `${player} played ${upper(main)}${words.length > 1 ? ` (+${words.slice(1).map((w) => upper(w.word)).join(', ')})` : ''} for ${res.score}${res.bingo ? `, a bingo` : ''}`;
    state.log.push(`${state.lastAction}.`);
    draw(state, player, R.RACK - state.racks[player].length);
    if (!state.racks[player].length && !state.bag.length) return finish(state, player);
    return nextTurn(state);
  }
  throw new Error('Unknown move.');
}

// What everyone else is holding plus what's in the bag, as one sorted pile: what you haven't seen.
function unseenFor(state, player) {
  const ls = [...state.bag, ...state.players.filter((p) => p !== player).flatMap((p) => state.racks[p])].map((t) => t.l);
  return ls.sort((a, b) => (a === '?') - (b === '?') || a.localeCompare(b)).join('');
}

function view(state, player) {
  const done = state.status === 'finished';
  const seated = state.players.includes(player);
  return {
    type: state.type,
    players: state.players,
    turn: currentPlayer(state),
    board: state.board.map((c) => (c ? { l: c.l, b: c.b, by: c.by } : null)),
    rack: seated ? state.racks[player] : [],
    bagCount: state.bag.length,
    rackCounts: Object.fromEntries(state.players.map((p) => [p, state.racks[p].length])),
    points: state.points,
    lastPlay: state.lastPlay,
    lastDrawn: (seated && state.lastDrawn[player]) || [],
    plays: state.plays.slice(-12),
    unseen: seated && !done ? unseenFor(state, player) : '',
    rules: state.rules,
    canSwap: state.bag.length >= R.RACK,
    scoreless: state.scoreless,
    scorelessLimit: scorelessLimit(state),
    status: state.status,
    winners: state.winners,
    scores: state.scores,
    endNote: state.endNote,
    finalRacks: done ? Object.fromEntries(state.players.map((p) => [p, state.racks[p].map((t) => t.l)])) : null,
    log: state.log.slice(-8),
  };
}

function summary(state) {
  if (state.status === 'finished') return `Finished. ${state.winners.join(' and ')} won.`;
  return `${state.players.map((p) => `${p} ${state.points[p]}`).join(', ')}. ${state.bag.length} in the bag.`;
}

function turnMessage(state) {
  return `${state.lastAction ? `${state.lastAction}. ` : ''}Your turn in Scrabble.`;
}

const finalScores = (state) => ({ scores: state.scores, lowWins: false });

module.exports = { name: 'Scrabble', minPlayers: 2, maxPlayers: 4, options, create, move, view, summary, turnMessage, currentPlayer, finalScores, buildBag, isWord: Words.isWord };
