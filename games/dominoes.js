'use strict';
// Dominoes: the draw game with a double-six set, 2 to 4 players. Deal 7 tiles (6 at three, 5 at four).
// The highest double starts the line (if nobody has a double, the heaviest tile). Play a tile that
// matches either end of the line; if nothing fits, draw from the boneyard until something does, and
// pass once it's empty. Go out and you score every pip left in the other hands. If the line is
// blocked, the lightest hand wins and scores the other hands' pips less its own.
// "All Fives" scoring (a house rule, on by default): whenever the two ends add up to a multiple of 5
// you score that many on the spot (a double on an end counts both halves), and round scores are
// rounded to the nearest 5. First to the target wins.
const L = require('./lib');

const TARGETS = ['100', '150', '250'];
const options = [
  { id: 'target', label: 'Play to', choices: TARGETS, default: '150' },
  { id: 'fives', label: 'All Fives scoring (score multiples of 5 on the ends)', default: true },
];
const HAND = { 2: 7, 3: 6, 4: 5 };
const pips = (t) => t.a + t.b;

function set() {
  const tiles = [];
  let id = 0;
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) tiles.push({ id: id++, a, b });
  return tiles;
}

function deal(state) {
  const tiles = L.shuffle(set());
  const size = HAND[state.players.length];
  state.hands = {};
  state.players.forEach((p, i) => { state.hands[p] = tiles.slice(i * size, (i + 1) * size); });
  state.boneyard = tiles.slice(state.players.length * size);
  state.line = []; // [{ tile, a, b }] laid out left to right, a/b as they face
  state.passes = 0;
  state.drew = 0;
  // Highest double leads; failing that, the heaviest tile.
  let best = null;
  for (const p of state.players) for (const t of state.hands[p]) {
    const score = (t.a === t.b ? 100 : 0) + pips(t);
    if (!best || score > best.score) best = { p, t, score };
  }
  state.turn = state.players.indexOf(best.p);
  state.opener = best.t.id;
}
const ends = (state) => (state.line.length ? [state.line[0].a, state.line[state.line.length - 1].b] : null);
function endCount(state) {
  if (!state.line.length) return 0;
  const first = state.line[0];
  const last = state.line[state.line.length - 1];
  if (state.line.length === 1) return pips(first.tile);
  return (first.a === first.b ? 2 * first.a : first.a) + (last.a === last.b ? 2 * last.b : last.b);
}
function fits(state, t) {
  if (!state.line.length) return t.id === state.opener ? ['left'] : [];
  const [l, r] = ends(state);
  const out = [];
  if (t.a === l || t.b === l) out.push('left');
  if (t.a === r || t.b === r) out.push('right');
  return out;
}
const canPlay = (state, p) => state.hands[p].some((t) => fits(state, t).length);
const round5 = (n) => Math.round(n / 5) * 5;

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 4) throw new Error('Dominoes is for 2 to 4 players.');
  const rules = opts.rules || {};
  const target = TARGETS.includes(String(rules.target)) ? Number(rules.target) : 150;
  const state = {
    type: opts.f3 ? 'fives-and-threes' : 'dominoes', players: [...players], rules: opts.f3 ? { target: 61, fives: false, f3: true } : { target, fives: rules.fives !== false && rules.fives !== 0 },
    roundNo: 0, scores: Object.fromEntries(players.map((p) => [p, 0])),
    history: [], status: 'active', winners: [], log: [], last: null,
  };
  deal(state);
  state.log.push(`Round 1. ${state.players[state.turn]} sets the first tile.`);
  return state;
}

const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

function checkWin(state) {
  const top = Math.max(...Object.values(state.scores));
  if (top >= state.rules.target) {
    state.status = 'finished';
    state.winners = state.players.filter((p) => state.scores[p] === top);
    state.log.push(`Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${top}.`);
    return true;
  }
  return false;
}
function endRound(state, winner, how) {
  const left = Object.fromEntries(state.players.map((p) => [p, state.hands[p].reduce((a, t) => a + pips(t), 0)]));
  let gain = state.players.filter((p) => p !== winner).reduce((a, p) => a + left[p], 0);
  if (how === 'blocked') gain = Math.max(0, gain - left[winner]);
  if (state.rules.fives) gain = round5(gain);
  if (state.rules.f3) gain = Math.round(gain / 5);
  if (winner) state.scores[winner] += gain;
  const results = Object.fromEntries(state.players.map((p) => [p, { left: left[p], points: p === winner ? gain : 0, total: state.scores[p] }]));
  state.history.push({ round: state.roundNo, winner, how, results });
  state.log.push(how === 'out' ? `${winner} went out and scores ${gain}.` : winner ? `Blocked. ${winner} has the lightest hand and scores ${gain}.` : 'Blocked with a tie for the lightest hand. Nobody scores.');
  if (checkWin(state)) return;
  state.roundNo++;
  deal(state);
  const holder = state.players.find((p) => state.hands[p].some((t) => t.id === state.opener));
  state.turn = state.players.indexOf(holder);
  state.log.push(`Round ${state.roundNo + 1}. ${holder} sets the first tile.`);
}
function nextTurn(state) {
  state.turn = (state.turn + 1) % state.players.length;
  state.drew = 0;
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];
  if (action.type === 'play') {
    const t = hand.find((x) => x.id === action.tileId);
    if (!t) throw new Error("That tile isn't in your hand.");
    const ok = fits(state, t);
    if (!ok.length) throw new Error(state.line.length ? "That tile doesn't match either end." : 'Start with the highest double.');
    const side = ok.includes(action.side) ? action.side : ok[0];
    state.hands[player] = hand.filter((x) => x !== t);
    if (!state.line.length) state.line.push({ tile: t, a: t.a, b: t.b });
    else if (side === 'left') { const l = state.line[0].a; state.line.unshift({ tile: t, a: t.a === l ? t.b : t.a, b: l }); }
    else { const r = state.line[state.line.length - 1].b; state.line.push({ tile: t, a: r, b: t.a === r ? t.b : t.a }); }
    state.passes = 0;
    let scored = 0;
    if (state.rules.fives) {
      const n = endCount(state);
      if (n && n % 5 === 0) { scored = n; state.scores[player] += n; }
    } else if (state.rules.f3) {
      const n = endCount(state);
      scored = (n && n % 5 === 0 ? n / 5 : 0) + (n && n % 3 === 0 ? n / 3 : 0);
      state.scores[player] += scored;
    }
    state.last = { player, tile: t.id, scored };
    state.log.push(`${player} played ${t.a}|${t.b}${scored ? ` and scored ${scored}` : ''}.`);
    if (scored && checkWin(state)) return;
    if (!state.hands[player].length) return endRound(state, player, 'out');
    nextTurn(state);
    return;
  }
  if (action.type === 'draw') {
    if (canPlay(state, player)) throw new Error('You have a tile that fits. Play it.');
    if (state.boneyard.length) {
      hand.push(state.boneyard.pop());
      state.drew++;
      return;
    }
    state.log.push(`${player} passed.`);
    state.passes++;
    if (state.passes >= state.players.length) {
      const left = state.players.map((p) => [p, state.hands[p].reduce((a, t) => a + pips(t), 0)]);
      const lo = Math.min(...left.map(([, n]) => n));
      const low = left.filter(([, n]) => n === lo);
      return endRound(state, low.length === 1 ? low[0][0] : null, 'blocked');
    }
    nextTurn(state);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  return {
    type: state.type, players: state.players, rules: state.rules, roundNo: state.roundNo,
    turn: currentPlayer(state), waitingOn: waitingOn(state),
    line: state.line, ends: ends(state), endCount: endCount(state), opener: state.line.length ? null : state.opener,
    hand: state.hands[player] || [],
    playable: state.players[state.turn] === player ? Object.fromEntries((state.hands[player] || []).map((t) => [t.id, fits(state, t)]).filter(([, f]) => f.length)) : {},
    drew: state.players[state.turn] === player ? state.drew : 0,
    boneyardCount: state.boneyard.length,
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    scores: state.scores, history: state.history, last: state.last,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `Round ${state.roundNo + 1}, to ${state.rules.target}. ${state.players.map((p) => `${p} ${state.scores[p]}`).join(', ')}`);
const turnMessage = (state) => `Your turn in ${state.type === 'fives-and-threes' ? 'Fives and Threes' : 'Dominoes'}.`;
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

// Fives and Threes: the same draw game, but whenever the ends add up to a multiple of 5 or 3 you score a
// point per five and a point per three (15 scores 8). Going out scores a point per five pips left in the
// other hands. First to 61.
const fivesAndThrees = { name: 'Fives and Threes', minPlayers: 2, maxPlayers: 4, create: (players, opts = {}) => create(players, { ...opts, f3: true }), move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, handCount: (state, p) => state.hands[p].length, tapNoun: 'tile' };
module.exports = { fivesAndThrees, name: 'Dominoes', minPlayers: 2, maxPlayers: 4, options, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, handCount: (state, p) => state.hands[p].length, tapNoun: 'tile' };
