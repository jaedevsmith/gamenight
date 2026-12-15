'use strict';
// Hearts for 3 to 6. Avoid hearts (1 point each) and the queen of spades (13). Low score wins once
// someone reaches 100. Take all of them ("shoot the moon") and everyone else gets 26 instead.
// Before each hand everyone passes three cards at the same time: left, right, across (at four), then
// a hand with no passing. Small decks: at 3 the 2 of diamonds comes out; at 5 the 2s of diamonds and
// clubs; at 6 the 2s and 3s of diamonds and clubs. The lowest club leads the first trick, which can't
// carry points unless that's all someone holds. Hearts can't be led until one has been played.
const L = require('./lib');
const R = require('../public/games/tricks-rules');

const TARGET = 100;
const OUT = { 3: ['2D'], 4: [], 5: ['2D', '2C'], 6: ['2D', '2C', '3D', '3C'] };
const cycleFor = (n) => (n === 4 ? [1, -1, 2, 0] : [1, -1, 0]);
const PASS_NAME = { 1: 'left', '-1': 'right', 2: 'across', 0: 'no pass' };
const lens = R.lens('hearts');

function deal(state) {
  const n = state.players.length;
  const cards = L.shuffle(L.deck().filter((c) => !OUT[n].includes(`${c.r}${c.s}`)));
  const size = cards.length / n;
  state.hands = {};
  state.taken = {};
  state.passes = {};
  state.received = {};
  state.players.forEach((p, i) => { state.hands[p] = cards.slice(i * size, (i + 1) * size); state.taken[p] = []; state.passes[p] = null; state.received[p] = []; });
  state.passDir = cycleFor(n)[state.handNo % cycleFor(n).length];
  state.trick = [];
  state.lastTrick = null;
  state.broken = false;
  state.first = true;
  if (state.passDir) state.phase = 'pass';
  else startPlay(state);
}
function lowClub(state) {
  const all = state.players.flatMap((p) => state.hands[p]).filter((c) => c.s === 'C').sort((a, b) => a.r - b.r);
  return all[0];
}
function startPlay(state) {
  state.phase = 'play';
  const lc = lowClub(state);
  state.lowClub = lc.id;
  state.turn = state.players.findIndex((p) => state.hands[p].some((c) => c.id === lc.id));
  state.log.push(`${state.players[state.turn]} leads the ${lc.r} of clubs.`);
}

function create(players) {
  if (players.length < 3 || players.length > 6) throw new Error('Hearts is for 3 to 6 players.');
  const state = {
    type: 'hearts', players: [...players], handNo: 0,
    scores: Object.fromEntries(players.map((p) => [p, 0])),
    history: [], status: 'active', winners: [], log: ['Hand 1.'],
  };
  deal(state);
  return state;
}

const waitingOn = (state) => {
  if (state.status !== 'active') return [];
  if (state.phase === 'pass') return state.players.filter((p) => !state.passes[p]);
  return [state.players[state.turn]];
};
const currentPlayer = (state) => waitingOn(state)[0] || null;
const legalFor = (state, p) => R.heartsLegal(state.hands[p], state.trick, state.broken, state.first, state.lowClub);

function endHand(state) {
  const pts = Object.fromEntries(state.players.map((p) => [p, R.heartsPoints(state.taken[p])]));
  const moon = state.players.find((p) => pts[p] === 26);
  const results = {};
  for (const p of state.players) {
    const add = moon ? (p === moon ? 0 : 26) : pts[p];
    state.scores[p] += add;
    results[p] = { took: pts[p], points: add, total: state.scores[p] };
  }
  state.history.push({ hand: state.handNo, moon: moon || null, results });
  if (moon) state.log.push(`${moon} shot the moon! Everyone else takes 26.`);
  const hi = Math.max(...Object.values(state.scores));
  const lo = Math.min(...Object.values(state.scores));
  if (hi >= TARGET) {
    state.status = 'finished';
    state.winners = state.players.filter((p) => state.scores[p] === lo);
    state.log.push(`Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${lo}.`);
    return;
  }
  state.handNo++;
  state.log.push(`Hand ${state.handNo + 1}.`);
  deal(state);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (!state.players.includes(player)) throw new Error("You're not in this game.");
  const n = state.players.length;
  if (action.type === 'pass') {
    if (state.phase !== 'pass') throw new Error("It isn't time to pass cards.");
    if (state.passes[player]) throw new Error("You've already passed.");
    const ids = [...new Set(action.cardIds || [])];
    if (ids.length !== 3) throw new Error('Pick three cards to pass.');
    const cards = ids.map((id) => state.hands[player].find((c) => c.id === id));
    if (cards.some((c) => !c)) throw new Error("Those cards aren't all in your hand.");
    state.passes[player] = cards;
    if (state.players.every((p) => state.passes[p])) {
      state.players.forEach((p, i) => {
        const to = state.players[(i + state.passDir + n) % n];
        const give = state.passes[p];
        state.hands[p] = state.hands[p].filter((c) => !give.includes(c));
        state.hands[to] = state.hands[to].concat(give);
        state.received[to] = give.map((c) => c.id);
      });
      state.log.push('Cards passed.');
      startPlay(state);
    }
    return;
  }
  if (action.type === 'play') {
    if (state.phase !== 'play') throw new Error('Pass your cards first.');
    if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
    const hand = state.hands[player];
    const card = hand.find((c) => c.id === action.cardId);
    if (!card) throw new Error("That card isn't in your hand.");
    if (!legalFor(state, player).includes(card)) {
      if (!state.trick.length && state.first) throw new Error('The lowest club leads the first trick.');
      if (!state.trick.length) throw new Error("Hearts aren't broken yet. Lead something else.");
      if (hand.some((c) => c.s === state.trick[0].card.s)) throw new Error('Follow suit.');
      throw new Error("No points on the first trick unless that's all you have.");
    }
    state.hands[player] = hand.filter((c) => c !== card);
    state.trick.push({ p: player, card });
    if (card.s === 'H' && !state.broken) { state.broken = true; state.log.push(`${player} broke hearts.`); }
    if (state.trick.length < n) { state.turn = (state.turn + 1) % n; return; }
    const winner = R.trickWinner(state.trick, lens);
    const cards = state.trick.map((t) => t.card);
    state.taken[winner].push(...cards);
    const pts = R.heartsPoints(cards);
    state.lastTrick = { cards: state.trick, winner, points: pts };
    state.log.push(`${winner} took the trick${pts ? ` (${pts} point${pts > 1 ? 's' : ''})` : ''}.`);
    state.trick = [];
    state.first = false;
    state.turn = state.players.indexOf(winner);
    if (!state.hands[player].length) endHand(state);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  const n = state.players.length;
  const i = state.players.indexOf(player);
  return {
    type: state.type, players: state.players, handNo: state.handNo, phase: state.phase,
    turn: currentPlayer(state), waitingOn: waitingOn(state),
    passDir: state.passDir, passName: PASS_NAME[state.passDir],
    passTo: state.passDir && i >= 0 ? state.players[(i + state.passDir + n) % n] : null,
    passed: !!(state.passes[player]),
    received: state.received[player] || [],
    hand: state.hands[player] || [],
    legal: state.phase === 'play' && state.players[state.turn] === player ? legalFor(state, player).map((c) => c.id) : [],
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    points: Object.fromEntries(state.players.map((p) => [p, R.heartsPoints(state.taken[p])])),
    trick: state.trick, lastTrick: state.lastTrick, broken: state.broken, first: state.first,
    scores: state.scores, target: TARGET, history: state.history,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `Hand ${state.handNo + 1}. ${state.players.map((p) => `${p} ${state.scores[p]}`).join(', ')}`);
const turnMessage = (state) => (state.phase === 'pass' ? `Hearts: pick three cards to pass ${PASS_NAME[state.passDir]}.` : 'Your turn in Hearts.');
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: true });

module.exports = { name: 'Hearts', minPlayers: 3, maxPlayers: 6, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, TARGET };
