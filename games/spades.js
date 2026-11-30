'use strict';
// Spades for two, three or four.
// Four players: the classic game. Partners sit across (seats 1 & 3 against 2 & 4), 13 cards each.
//   Partners' bids add up to one contract; a nil bid is made or lost alone.
// Three players: cutthroat. The two of clubs comes out, 17 cards each, everyone plays for themselves.
// Two players: the draw. The deck is split, and each player drafts 13 cards from their own 26-card half
//   at the same time, so nobody waits on the other. Each pick shows you the top card: keep it and the
//   next card is thrown out, or pass on it and you take the next card instead.
// Bidding starts left of the dealer, who also leads the first trick. Follow suit if you can; spades
// can't be led until one has been played, unless you hold nothing else.
// Making your bid scores 10 a trick plus 1 a bag for each extra; missing it costs 10 a trick.
// Nil is worth 100 either way. Every 10 bags costs 100. First to 500 wins; a tie at the top plays another hand.
const crypto = require('crypto');
const R = require('../public/games/spades-rules');

const SUITS = ['S', 'H', 'C', 'D'];
const NAME = { 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' };
const SUIT_NAME = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };
const describe = (c) => `the ${NAME[c.r] || c.r} of ${SUIT_NAME[c.s]}`;

function buildDeck() {
  const cards = [];
  let id = 0;
  for (const s of SUITS) for (let r = 2; r <= 14; r++) cards.push({ id: id++, r, s });
  return cards;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const count = (state) => state.players.length;
const handSize = (state) => (count(state) === 3 ? 17 : 13);
const teamsFor = (players) => (players.length === 4 ? [[players[0], players[2]], [players[1], players[3]]] : null);
// A "side" scores together: a partnership at four players, otherwise one player.
const sidesOf = (state) => state.teams || state.players.map((p) => [p]);
const sideOf = (state, p) => sidesOf(state).find((t) => t.includes(p));

function deal(state) {
  const deck = shuffle(buildDeck());
  const n = count(state);
  state.hands = {};
  state.passed = {};
  state.bids = {};
  state.won = {};
  for (const p of state.players) { state.hands[p] = []; state.passed[p] = []; state.bids[p] = null; state.won[p] = 0; }
  if (n === 2) {
    const [a, b] = state.players;
    state.stocks = { [a]: deck.slice(0, 26), [b]: deck.slice(26) };
    state.phase = 'draft';
  } else {
    const cards = n === 3 ? deck.filter((c) => !(c.s === 'C' && c.r === 2)) : deck;
    const size = handSize(state);
    state.players.forEach((p, i) => { state.hands[p] = cards.slice(i * size, (i + 1) * size); });
    state.stocks = null;
    state.phase = 'bid';
  }
  state.trick = [];
  state.lastTrick = null;
  state.broken = false;
  state.leader = (state.dealer + 1) % n; // left of the dealer bids first and leads first
  state.turn = state.leader;
}

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Spades is for two, three or four players.');
  const state = {
    type: 'spades',
    players: [...players],
    teams: teamsFor(players),
    handNo: 0,
    dealer: crypto.randomInt(players.length),
    scores: Object.fromEntries(players.map((p) => [p, 0])),
    bags: Object.fromEntries(players.map((p) => [p, 0])),
    history: [],
    status: 'active',
    winners: [],
    log: [],
  };
  deal(state);
  state.log.push(`Hand 1. ${players[state.dealer]} deals; ${players.length === 2 ? 'both of you pick your 13 cards' : `${players[state.leader]} bids first`}.`);
  return state;
}

const waitingOn = (state) => {
  if (state.status !== 'active') return [];
  if (state.phase === 'draft') return state.players.filter((p) => state.hands[p].length < 13);
  return [state.players[state.turn]];
};
const currentPlayer = (state) => waitingOn(state)[0] || null;

function endHand(state) {
  const results = {};
  for (const side of sidesOf(state)) {
    const r = R.scoreSide(side.map((p) => ({ bid: state.bids[p], won: state.won[p] })), state.bags[side[0]]);
    for (const p of side) {
      state.scores[p] += r.points;
      state.bags[p] = r.bags;
      results[p] = { bid: state.bids[p], won: state.won[p], ...r, total: state.scores[p] };
    }
  }
  state.history.push({ hand: state.handNo, dealer: state.players[state.dealer], results });
  const tops = sidesOf(state).map((side) => ({ side, score: state.scores[side[0]] })).sort((a, b) => b.score - a.score);
  if (tops[0].score >= R.TARGET && tops[0].score !== tops[1].score) {
    state.status = 'finished';
    state.winners = [...tops[0].side];
    state.log.push(`Game over. ${tops[0].side.join(' and ')} ${tops[0].side.length > 1 ? 'win' : 'wins'}, ${tops[0].score} to ${tops.slice(1).map((t) => t.score).join(' and ')}.`);
    return;
  }
  if (tops[0].score >= R.TARGET) state.log.push(`Tied at ${tops[0].score}, so you play another hand.`);
  state.handNo++;
  state.dealer = (state.dealer + 1) % count(state);
  deal(state);
  state.log.push(`Hand ${state.handNo + 1}. ${state.players[state.dealer]} deals; ${count(state) === 2 ? 'pick your cards' : `${state.players[state.leader]} bids first`}.`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (!state.players.includes(player)) throw new Error("You're not in this game.");
  const n = count(state);

  if (action.type === 'draft') {
    if (state.phase !== 'draft') throw new Error('The draw is over.');
    const stock = state.stocks[player];
    if (state.hands[player].length >= 13 || stock.length < 2) throw new Error("You've got your 13. Waiting on the other hand.");
    const top = stock.pop();
    const next = stock.pop();
    const [keep, toss] = action.keep ? [top, next] : [next, top];
    state.hands[player].push(keep);
    state.passed[player].push(toss);
    if (state.players.every((p) => state.hands[p].length === 13)) {
      state.phase = 'bid';
      state.turn = state.leader;
      state.log.push(`Both hands are picked. ${state.players[state.turn]} bids first.`);
    }
    return;
  }

  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);

  if (action.type === 'bid') {
    if (state.phase !== 'bid') throw new Error("It isn't time to bid.");
    const b = action.bid;
    const most = handSize(state);
    if (!Number.isInteger(b) || b < 0 || b > most) throw new Error(`Bid 0 (nil) to ${most}.`);
    state.bids[player] = b;
    state.log.push(`${player} bid ${b === 0 ? 'nil' : b}.`);
    const next = (state.turn + 1) % n;
    if (state.bids[state.players[next]] === null) state.turn = next;
    else {
      state.phase = 'play';
      state.turn = state.leader;
      state.log.push(`${state.players[state.turn]} leads.`);
    }
    return;
  }

  if (action.type === 'play') {
    if (state.phase !== 'play') throw new Error("It isn't time to play a card.");
    const hand = state.hands[player];
    const card = hand.find((c) => c.id === action.cardId);
    if (!card) throw new Error("That card isn't in your hand.");
    const led = state.trick.length ? state.trick[0].card.s : null;
    if (!R.legal(hand, led, state.broken).includes(card)) {
      throw new Error(led ? `You have to follow suit with ${SUIT_NAME[led]}.` : "Spades aren't broken yet, so lead something else.");
    }
    state.hands[player] = hand.filter((c) => c !== card);
    state.trick.push({ p: player, card });
    if (card.s === 'S' && !state.broken) { state.broken = true; if (led) state.log.push(`${player} broke spades.`); }
    if (state.trick.length < n) {
      state.turn = (state.turn + 1) % n;
      return;
    }
    const winner = R.trickWinner(state.trick);
    state.won[winner]++;
    state.lastTrick = { cards: state.trick, winner, n: handSize(state) - state.hands[player].length };
    state.log.push(`${winner} took the trick with ${describe(state.trick.find((t) => t.p === winner).card)}.`);
    state.trick = [];
    state.turn = state.players.indexOf(winner);
    if (!state.hands[player].length) endHand(state);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  const stock = (state.stocks && state.stocks[player]) || [];
  const others = state.players.filter((p) => p !== player);
  const side = sideOf(state, player) || [];
  return {
    type: state.type,
    players: state.players,
    teams: state.teams || null,
    partner: side.find((p) => p !== player) || null,
    handSize: handSize(state),
    handNo: state.handNo,
    dealer: state.players[state.dealer],
    leader: state.players[state.leader],
    phase: state.phase,
    turn: currentPlayer(state),
    waitingOn: waitingOn(state),
    hand: state.hands[player] || [],
    offer: state.phase === 'draft' && state.hands[player].length < 13 ? stock[stock.length - 1] : null,
    picked: state.hands[player] ? state.hands[player].length : 0,
    passed: state.passed[player] || [],
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    // Bids: the other player's bid stays hidden while you're still picking cards.
    bids: Object.fromEntries(state.players.map((p) => [p, p === player || state.phase !== 'draft' ? state.bids[p] : null])),
    won: state.won,
    trick: state.trick,
    lastTrick: state.lastTrick,
    broken: state.broken,
    scores: state.scores,
    bags: state.bags,
    target: R.TARGET,
    history: state.history,
    status: state.status,
    winners: state.winners,
    log: state.log.slice(-8),
    opponent: others.length === 1 ? others[0] : null,
  };
}

function summary(state) {
  if (state.status === 'finished') return `Finished. ${state.winners.join(' and ')} won.`;
  return `Hand ${state.handNo + 1}. ${sidesOf(state).map((s) => `${s.join(' & ')} ${state.scores[s[0]]}`).join(', ')}`;
}
function turnMessage(state) {
  if (state.phase === 'draft') return `Spades hand ${state.handNo + 1}: pick your cards.`;
  if (state.phase === 'bid') return `Your bid in Spades, hand ${state.handNo + 1}.`;
  return `Your turn in Spades. ${state.trick.length ? 'Answer the lead.' : 'Your lead.'}`;
}
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = { name: 'Spades', minPlayers: 2, maxPlayers: 4, teamSizes: [4], teamsFor, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, buildDeck };
