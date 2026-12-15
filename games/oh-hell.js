'use strict';
// Oh Hell! for 2 to 7. Each hand has a different number of cards: by default 10 down to 1 (fewer
// when the table is big), or up from 1 and back down. After the deal the next card is turned up for
// trump (on a hand that uses the whole deck there's no trump). Everyone bids exactly how many tricks
// they'll take; the dealer bids last and can't make the bids add up to the number of tricks, so
// somebody always misses. Hit your bid exactly: 10 plus your bid. Miss: nothing. High score wins.
const L = require('./lib');
const R = require('../public/games/tricks-rules');

const ROUNDS = ['10 down to 1', 'Up and down'];
const options = [{ id: 'rounds', label: 'Hands', choices: ROUNDS, default: ROUNDS[0] }];

function plan(n, mode) {
  const most = Math.min(10, Math.floor(51 / n));
  const down = Array.from({ length: most }, (_, i) => most - i);
  if (mode === ROUNDS[1]) return [...down.slice().reverse(), ...down.slice(1)];
  return down;
}

function deal(state) {
  const n = state.players.length;
  const size = state.plan[state.handNo];
  const cards = L.shuffle(L.deck());
  state.hands = {};
  state.bids = {};
  state.won = {};
  state.players.forEach((p, i) => { state.hands[p] = cards.slice(i * size, (i + 1) * size); state.bids[p] = null; state.won[p] = 0; });
  state.trumpCard = cards[n * size] || null;
  state.trump = state.trumpCard ? state.trumpCard.s : null;
  state.phase = 'bid';
  state.turn = (state.dealer + 1) % n;
  state.trick = [];
  state.lastTrick = null;
  state.log.push(`Hand ${state.handNo + 1} of ${state.plan.length}: ${size} card${size > 1 ? 's' : ''}. ${state.trumpCard ? `${L.describe(state.trumpCard)} turned up, ${L.SUIT_NAME[state.trump]} are trump` : 'No trump'}.`);
}

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 7) throw new Error('Oh Hell! is for 2 to 7 players.');
  const mode = ROUNDS.includes((opts.rules || {}).rounds) ? opts.rules.rounds : ROUNDS[0];
  const state = {
    type: 'oh-hell', players: [...players], rules: { rounds: mode }, plan: plan(players.length, mode), handNo: 0,
    dealer: L.rand(players.length), scores: Object.fromEntries(players.map((p) => [p, 0])),
    history: [], status: 'active', winners: [], log: [],
  };
  deal(state);
  return state;
}

const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;
const lensOf = (state) => R.lens('oh-hell', state.trump);
const legalFor = (state, p) => R.follow(state.hands[p], state.trick.length ? state.trick[0].card.s : null, lensOf(state));
// The bid the dealer isn't allowed to make, or null.
function hook(state, player) {
  if (state.players[state.dealer] !== player) return null;
  const sum = state.players.filter((p) => p !== player).reduce((a, p) => a + state.bids[p], 0);
  const bad = state.plan[state.handNo] - sum;
  return bad >= 0 ? bad : null;
}

function endHand(state) {
  const results = {};
  for (const p of state.players) {
    const made = state.won[p] === state.bids[p];
    const pts = made ? 10 + state.bids[p] : 0;
    state.scores[p] += pts;
    results[p] = { bid: state.bids[p], won: state.won[p], made, points: pts, total: state.scores[p] };
  }
  state.history.push({ hand: state.handNo, size: state.plan[state.handNo], results });
  state.handNo++;
  if (state.handNo >= state.plan.length) {
    const best = Math.max(...Object.values(state.scores));
    state.status = 'finished';
    state.winners = state.players.filter((p) => state.scores[p] === best);
    state.log.push(`Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${best}.`);
    return;
  }
  state.dealer = (state.dealer + 1) % state.players.length;
  deal(state);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const n = state.players.length;
  const size = state.plan[state.handNo];
  if (action.type === 'bid') {
    if (state.phase !== 'bid') throw new Error("It isn't time to bid.");
    const b = action.bid;
    if (!Number.isInteger(b) || b < 0 || b > size) throw new Error(`Bid 0 to ${size}.`);
    if (hook(state, player) === b) throw new Error(`The dealer can't bid ${b}: the bids would add up to ${size}.`);
    state.bids[player] = b;
    state.log.push(`${player} bid ${b}.`);
    if (state.turn === state.dealer) { state.phase = 'play'; state.turn = (state.dealer + 1) % n; }
    else state.turn = (state.turn + 1) % n;
    return;
  }
  if (action.type === 'play') {
    if (state.phase !== 'play') throw new Error("It isn't time to play a card.");
    const card = state.hands[player].find((c) => c.id === action.cardId);
    if (!card) throw new Error("That card isn't in your hand.");
    if (!legalFor(state, player).includes(card)) throw new Error('Follow suit.');
    state.hands[player] = state.hands[player].filter((c) => c !== card);
    state.trick.push({ p: player, card });
    if (state.trick.length < n) { state.turn = (state.turn + 1) % n; return; }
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
  return {
    type: state.type, players: state.players, handNo: state.handNo, hands: state.plan.length,
    handSize: state.plan[Math.min(state.handNo, state.plan.length - 1)], plan: state.plan, rules: state.rules,
    dealer: state.players[state.dealer], phase: state.phase,
    turn: currentPlayer(state), waitingOn: waitingOn(state),
    trumpCard: state.trumpCard, trump: state.trump,
    hand: state.hands[player] || [],
    legal: state.phase === 'play' && state.players[state.turn] === player ? legalFor(state, player).map((c) => c.id) : [],
    banned: state.phase === 'bid' && state.players[state.turn] === player ? hook(state, player) : null,
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    bids: state.bids, won: state.won, trick: state.trick, lastTrick: state.lastTrick,
    scores: state.scores, history: state.history,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `Hand ${state.handNo + 1} of ${state.plan.length}. ${state.players.map((p) => `${p} ${state.scores[p]}`).join(', ')}`);
const turnMessage = (state) => (state.phase === 'bid' ? 'Your bid in Oh Hell!' : 'Your turn in Oh Hell!');
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = { name: 'Oh Hell!', minPlayers: 2, maxPlayers: 7, options, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores };
