'use strict';
// Texas Hold'em, no limit, played as a tournament: everyone starts with the same stack, the blinds go up
// as the hands go by, and you're out when you run out of chips. Last one with chips wins.
// Two to ten players. Heads-up (two left), the button posts the small blind and acts first before the
// flop, last after it. A raise has to be at least as big as the last bet or raise; an all-in for less
// doesn't reopen the betting to players who have already acted. Side pots are split out at showdown,
// a split pot's odd chips go to the first winner left of the button.
const crypto = require('crypto');
const R = require('../public/games/poker-rules');

const SUITS = ['S', 'H', 'C', 'D'];
const STARTS = ['1,000', '2,000', '5,000'];
const RISES = ['Every 5 hands', 'Every 10 hands', 'Every 20 hands', 'Never'];
const options = [
  { id: 'chips', label: 'Starting chips', choices: STARTS, default: '1,000' },
  { id: 'blinds', label: 'Blinds go up', choices: RISES, default: 'Every 10 hands' },
];
const KEEP_DETAIL = 30; // finished hands kept in full; older ones shrink to a line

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

const n = (state) => state.players.length;
const alive = (state) => state.players.filter((p) => state.chips[p] > 0 || (state.inHand && state.inHand[p]));
const cardName = (c) => `${{ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[c.r] || c.r}${{ S: '♠', H: '♥', D: '♦', C: '♣' }[c.s]}`;
// Seat index of the next player after `i` (clockwise) who passes the test.
function nextSeat(state, i, test) {
  for (let k = 1; k <= n(state); k++) {
    const j = (i + k) % n(state);
    if (test(state.players[j])) return j;
  }
  return -1;
}
const live = (state) => (p) => state.inHand[p] && !state.folded[p]; // still holding cards
const canAct = (state) => (p) => live(state)(p) && state.chips[p] > 0; // and still has chips to bet
const levelOf = (state) => (state.every ? Math.floor(state.handNo / state.every) : 0);

function post(state, p, amount) {
  const paid = Math.min(amount, state.chips[p]);
  state.chips[p] -= paid;
  state.bet[p] += paid;
  state.contrib[p] += paid;
  return paid;
}

function startHand(state) {
  const { sb, bb } = R.blindsFor(state.start, levelOf(state));
  state.blinds = { sb, bb };
  const deck = shuffle(buildDeck());
  state.inHand = {};
  state.folded = {};
  state.holes = {};
  state.bet = {};
  state.contrib = {};
  state.acted = {};
  state.raiseOpen = {};
  for (const p of state.players) {
    state.inHand[p] = state.chips[p] > 0;
    state.folded[p] = false;
    state.bet[p] = 0;
    state.contrib[p] = 0;
    state.holes[p] = [];
  }
  // The button moves to the next player still in the tournament.
  state.button = state.handNo === 0 ? state.button : nextSeat(state, state.button, (p) => state.inHand[p]);
  const inCount = state.players.filter((p) => state.inHand[p]).length;
  let sbSeat, bbSeat;
  if (inCount === 2) { sbSeat = state.button; bbSeat = nextSeat(state, sbSeat, (p) => state.inHand[p]); } else {
    sbSeat = nextSeat(state, state.button, (p) => state.inHand[p]);
    bbSeat = nextSeat(state, sbSeat, (p) => state.inHand[p]);
  }
  state.sbSeat = sbSeat;
  state.bbSeat = bbSeat;
  // Deal two each, one at a time, starting left of the button.
  const order = [];
  for (let k = 1; k <= n(state); k++) { const p = state.players[(state.button + k) % n(state)]; if (state.inHand[p]) order.push(p); }
  for (let round = 0; round < (state.variant === 'omaha' ? 4 : 2); round++) for (const p of order) state.holes[p].push(deck.pop());
  state.deck = deck;
  state.board = [];
  state.street = 'preflop';
  const sbP = state.players[sbSeat];
  const bbP = state.players[bbSeat];
  const sbPaid = post(state, sbP, sb);
  const bbPaid = post(state, bbP, bb);
  // A big blind who's all in for less still makes everyone else call the full blind; whatever nobody
  // can match comes back as its own pot at showdown.
  state.currentBet = bb;
  void sbPaid; void bbPaid;
  state.minRaise = bb;
  for (const p of state.players) state.raiseOpen[p] = true;
  state.lastAction = null;
  state.log.push(`Hand ${state.handNo + 1}. Blinds ${sb}/${bb}. ${state.players[state.button]} has the button.`);
  // First to act: left of the big blind (heads-up that's the button, who posted the small blind).
  state.turn = nextSeat(state, bbSeat, canAct(state));
  beginStreetIfStuck(state, true);
}

// Who still owes an action this street.
function owes(state, p) {
  if (!canAct(state)(p)) return false;
  return !state.acted[p] || state.bet[p] < state.currentBet;
}

// After the blinds, or at the start of a street: if betting can't happen (one or nobody with chips
// facing nothing to call), run the board out.
function beginStreetIfStuck(state, preflop) {
  const actors = state.players.filter(canAct(state));
  const someoneOwes = state.players.some((p) => owes(state, p));
  if (preflop) {
    // Before the flop, the blinds can force action even with one player able to act.
    if (actors.length >= 2 || (actors.length === 1 && state.bet[actors[0]] < state.currentBet)) return;
  } else if (actors.length >= 2 && someoneOwes) return;
  runOut(state);
}

function advance(state) {
  const liveP = state.players.filter(live(state));
  if (liveP.length === 1) return awardUncontested(state, liveP[0]);
  const next = nextSeat(state, state.turn, (p) => owes(state, p));
  if (next >= 0) { state.turn = next; return; }
  // Betting round over.
  if (state.street === 'river') return showdown(state);
  const actors = state.players.filter(canAct(state));
  if (actors.length < 2) return runOut(state);
  nextStreet(state);
}

function dealStreet(state) {
  state.deck.pop(); // burn
  if (state.street === 'preflop') { state.board.push(state.deck.pop(), state.deck.pop(), state.deck.pop()); state.street = 'flop'; }
  else if (state.street === 'flop') { state.board.push(state.deck.pop()); state.street = 'turn'; }
  else if (state.street === 'turn') { state.board.push(state.deck.pop()); state.street = 'river'; }
}

function nextStreet(state) {
  dealStreet(state);
  for (const p of state.players) { state.bet[p] = 0; state.acted[p] = false; state.raiseOpen[p] = true; }
  state.currentBet = 0;
  state.minRaise = state.blinds.bb;
  state.lastAction = null;
  state.log.push(`${state.street[0].toUpperCase()}${state.street.slice(1)}: ${state.board.map(cardName).join(' ')}.`);
  state.turn = nextSeat(state, state.button, canAct(state));
}

function runOut(state) {
  while (state.street !== 'river') dealStreet(state);
  state.log.push(`Board: ${state.board.map(cardName).join(' ')}.`);
  showdown(state);
}

// The pot split into a main pot and side pots by how much each player put in.
function pots(state) {
  const rest = { ...state.contrib };
  const out = [];
  for (;;) {
    const contenders = state.players.filter((p) => live(state)(p) && rest[p] > 0);
    if (!contenders.length) {
      const left = Object.values(rest).reduce((a, b) => a + b, 0);
      if (left && out.length) out[out.length - 1].amount += left;
      break;
    }
    const level = Math.min(...contenders.map((p) => rest[p]));
    let amount = 0;
    for (const p of state.players) { const take = Math.min(rest[p], level); amount += take; rest[p] -= take; }
    out.push({ amount, eligible: contenders });
  }
  // Merge pots with the same players (e.g. folded players' chips beyond a level).
  const merged = [];
  for (const pot of out) {
    const last = merged[merged.length - 1];
    if (last && last.eligible.length === pot.eligible.length && last.eligible.every((p) => pot.eligible.includes(p))) last.amount += pot.amount;
    else merged.push({ ...pot });
  }
  return merged;
}

// Seat order for odd chips: starting left of the button.
const leftOfButton = (state, list) => [...list].sort((a, b) => ((state.players.indexOf(a) - state.button - 1 + 2 * n(state)) % n(state)) - ((state.players.indexOf(b) - state.button - 1 + 2 * n(state)) % n(state)));

function showdown(state) {
  const liveP = state.players.filter(live(state));
  const hands = {};
  for (const p of liveP) hands[p] = state.variant === 'omaha' ? R.omaha(state.holes[p], state.board) : R.evaluate([...state.holes[p], ...state.board]);
  const won = Object.fromEntries(state.players.map((p) => [p, 0]));
  const potResults = [];
  for (const pot of pots(state)) {
    if (pot.eligible.length === 1) { won[pot.eligible[0]] += pot.amount; potResults.push({ amount: pot.amount, winners: pot.eligible, hand: null, returned: true }); continue; }
    const best = Math.max(...pot.eligible.map((p) => hands[p].score));
    const winners = leftOfButton(state, pot.eligible.filter((p) => hands[p].score === best));
    const share = Math.floor(pot.amount / winners.length);
    let odd = pot.amount - share * winners.length;
    for (const w of winners) { won[w] += share + (odd > 0 ? 1 : 0); odd--; }
    potResults.push({ amount: pot.amount, winners, hand: R.describe(hands[winners[0]]) });
  }
  const shown = {};
  for (const p of liveP) shown[p] = { cards: state.holes[p], hand: R.describe(hands[p]), best: (state.variant === 'omaha' ? R.omahaBest(state.holes[p], state.board).five : R.bestFive([...state.holes[p], ...state.board])).map((c) => c.id) };
  finishHand(state, won, potResults, shown);
}

function awardUncontested(state, winner) {
  const total = Object.values(state.contrib).reduce((a, b) => a + b, 0);
  const won = Object.fromEntries(state.players.map((p) => [p, 0]));
  won[winner] = total;
  finishHand(state, won, [{ amount: total, winners: [winner], hand: null }], {});
}

function finishHand(state, won, potResults, shown) {
  const net = {};
  for (const p of state.players) {
    state.chips[p] += won[p];
    if (state.inHand[p]) net[p] = won[p] - state.contrib[p];
  }
  const showdownHappened = Object.keys(shown).length > 1;
  for (const r of potResults) {
    if (r.returned) continue;
    const who = r.winners.join(' and ');
    state.log.push(r.hand ? `${who} ${r.winners.length > 1 ? 'split' : 'won'} ${r.amount} with ${r.hand.toLowerCase()}.` : `${who} won ${r.amount}; everyone else folded.`);
  }
  // Busted this hand: everyone who started it with chips and has none now. Ties for place go by the bigger stack at the start.
  const bust = state.players.filter((p) => state.inHand[p] && state.chips[p] === 0);
  bust.sort((a, b) => state.contrib[b] - state.contrib[a]);
  const remaining = state.players.filter((p) => state.chips[p] > 0).length;
  bust.forEach((p, i) => {
    state.place[p] = remaining + 1 + i;
    state.log.push(`${p} is out of chips (${ordinal(state.place[p])} place).`);
  });
  state.past.push({
    hand: state.handNo,
    blinds: state.blinds,
    button: state.players[state.button],
    board: state.board.slice(),
    shown: showdownHappened ? shown : {},
    pots: potResults.filter((r) => !r.returned || potResults.length === 1),
    net,
    busted: bust,
    chips: { ...state.chips },
  });
  // Older hands shrink to their number and result, so the save file stays small over a long game.
  const old = state.past.length - KEEP_DETAIL - 1;
  if (old >= 0 && state.past[old].board) state.past[old] = { hand: state.past[old].hand, net: state.past[old].net };
  state.inHand = Object.fromEntries(state.players.map((p) => [p, false]));
  if (remaining <= 1) {
    const winner = state.players.find((p) => state.chips[p] > 0);
    state.place[winner] = 1;
    state.status = 'finished';
    state.winners = [winner];
    state.street = 'done';
    state.log.push(`${winner} has all the chips and wins the game.`);
    return;
  }
  const before = levelOf(state);
  state.handNo++;
  if (levelOf(state) !== before) {
    const { sb, bb } = R.blindsFor(state.start, levelOf(state));
    state.log.push(`The blinds go up to ${sb}/${bb}.`);
  }
  startHand(state);
}
const ordinal = (k) => `${k}${k % 100 >= 11 && k % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[k % 10] || 'th'}`;

function create(players, opts = {}) {
  const variant = opts.variant || null;
  if (players.length < 2 || players.length > (variant ? 9 : 10)) throw new Error(`${variant ? "Omaha Hold'em" : "Texas Hold'em"} is for two to ${variant ? 'nine' : 'ten'} players.`);
  const rules = opts.rules || {};
  const startText = STARTS.includes(rules.chips) ? rules.chips : '1,000';
  const riseText = RISES.includes(rules.blinds) ? rules.blinds : 'Every 10 hands';
  const start = Number(startText.replace(/,/g, ''));
  const every = { 'Every 5 hands': 5, 'Every 10 hands': 10, 'Every 20 hands': 20, Never: 0 }[riseText];
  const state = {
    type: variant || 'poker',
    variant,
    players: [...players],
    start,
    every,
    rules: { chips: startText, blinds: riseText },
    chips: Object.fromEntries(players.map((p) => [p, start])),
    place: {},
    handNo: 0,
    button: crypto.randomInt(players.length),
    past: [],
    status: 'active',
    winners: [],
    log: [],
  };
  startHand(state);
  return state;
}

const waitingOn = (state) => (state.status === 'active' && state.turn >= 0 && owes(state, state.players[state.turn]) ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (!state.players.includes(player)) throw new Error("You're not in this game.");
  if (currentPlayer(state) !== player) {
    if (!state.inHand[player]) throw new Error("You're out of chips. You can watch the rest.");
    throw new Error(`It's ${currentPlayer(state)}'s turn.`);
  }
  const toCall = state.currentBet - state.bet[player];
  const stack = state.chips[player];
  let type = action.type;
  if (type === 'allin') {
    const all = state.bet[player] + stack;
    if (all <= state.currentBet) type = 'call';
    else { type = 'raise'; action = { type: 'raise', to: all }; }
  }
  if (type === 'fold') {
    state.folded[player] = true;
    state.acted[player] = true;
    state.lastAction = { p: player, what: 'fold' };
    state.log.push(`${player} folded.`);
  } else if (type === 'check') {
    if (toCall > 0) throw new Error(`You can't check; it's ${toCall} to call.`);
    state.acted[player] = true;
    state.raiseOpen[player] = false;
    state.lastAction = { p: player, what: 'check' };
    state.log.push(`${player} checked.`);
  } else if (type === 'call') {
    if (toCall <= 0) throw new Error('Nothing to call. Check instead.');
    const paid = post(state, player, toCall);
    state.acted[player] = true;
    state.raiseOpen[player] = false;
    state.lastAction = { p: player, what: 'call', amount: paid, allIn: state.chips[player] === 0 };
    state.log.push(`${player} called ${paid}${state.chips[player] === 0 ? ' and is all in' : ''}.`);
  } else if (type === 'raise') {
    const to = Math.floor(Number(action.to));
    const most = state.bet[player] + stack;
    if (!Number.isFinite(to)) throw new Error('How much?');
    if (to > most) throw new Error(`You only have ${stack} more to put in.`);
    if (to <= state.currentBet) throw new Error(state.currentBet ? `A raise has to go over ${state.currentBet}.` : 'A bet has to be more than nothing.');
    if (toCall > 0 && !state.raiseOpen[player]) throw new Error("The betting wasn't reopened to you (the last all-in was short of a full raise). Call or fold.");
    // Someone still able to answer? Otherwise a raise is pointless; just call.
    const others = state.players.filter((p) => p !== player && canAct(state)(p));
    if (!others.length) throw new Error('Nobody left can call a raise. Call or fold.');
    const minTo = state.currentBet + state.minRaise;
    const allIn = to === most;
    if (to < minTo && !allIn) throw new Error(`The smallest ${state.currentBet ? 'raise' : 'bet'} is to ${Math.min(minTo, most)}.`);
    const increment = to - state.currentBet;
    const wasBet = state.currentBet === 0;
    post(state, player, to - state.bet[player]);
    state.acted[player] = true;
    state.raiseOpen[player] = false;
    if (increment >= state.minRaise) {
      state.minRaise = increment;
      for (const p of state.players) if (p !== player && canAct(state)(p)) state.raiseOpen[p] = true;
    }
    state.currentBet = to;
    state.lastAction = { p: player, what: wasBet ? 'bet' : 'raise', amount: to, allIn };
    state.log.push(`${player} ${wasBet ? 'bet' : 'raised to'} ${to}${allIn ? ' (all in)' : ''}.`);
  } else throw new Error('Unknown move.');
  advance(state);
}

function view(state, player) {
  const me = state.players.includes(player) ? player : null;
  const total = Object.values(state.contrib || {}).reduce((a, b) => a + b, 0);
  const toCall = me && state.inHand[me] ? Math.max(0, state.currentBet - state.bet[me]) : 0;
  const myTurn = currentPlayer(state) === me && !!me;
  const most = me ? state.bet[me] + state.chips[me] : 0;
  const othersCanAnswer = me ? state.players.some((p) => p !== me && canAct(state)(p)) : false;
  const canRaise = myTurn && most > state.currentBet && othersCanAnswer && (toCall === 0 || state.raiseOpen[me]);
  const level = levelOf(state);
  const nextLevelAt = state.every ? (level + 1) * state.every : null;
  return {
    type: state.type,
    players: state.players,
    status: state.status,
    winners: state.winners,
    handNo: state.handNo,
    street: state.street,
    button: state.players[state.button],
    sb: state.status === 'active' ? state.players[state.sbSeat] : null,
    bb: state.status === 'active' ? state.players[state.bbSeat] : null,
    blinds: state.blinds,
    nextBlinds: nextLevelAt !== null ? R.blindsFor(state.start, level + 1) : null,
    handsToRise: nextLevelAt !== null ? nextLevelAt - state.handNo : null,
    rules: state.rules,
    start: state.start,
    chips: state.chips,
    place: state.place,
    inHand: state.inHand,
    folded: state.folded,
    allIn: Object.fromEntries(state.players.map((p) => [p, !!state.inHand[p] && !state.folded[p] && state.chips[p] === 0])),
    bet: state.bet,
    board: state.board,
    pot: total,
    hole: me ? state.holes[me] || [] : [],
    turn: currentPlayer(state),
    waitingOn: waitingOn(state),
    lastAction: state.lastAction,
    // Your options when it's your turn.
    toCall,
    canCheck: myTurn && toCall === 0,
    canRaise,
    minRaiseTo: canRaise ? Math.min(state.currentBet + state.minRaise, most) : null,
    maxRaiseTo: canRaise ? most : null,
    currentBet: state.currentBet,
    // Finished hands, newest last; only the last 12 go out with each view.
    past: state.past.slice(-12),
    handsDone: state.past.length,
    log: state.log.slice(-14),
  };
}

function summary(state) {
  if (state.status === 'finished') return `Finished. ${state.winners[0]} won with all ${state.start * state.players.length} chips.`;
  const standing = state.players.filter((p) => state.chips[p] > 0 || state.inHand[p]).sort((a, b) => (state.chips[b] + state.contrib[b]) - (state.chips[a] + state.contrib[a]));
  return `Hand ${state.handNo + 1}, blinds ${state.blinds.sb}/${state.blinds.bb}. ${standing.slice(0, 4).map((p) => `${p} ${state.chips[p] + state.contrib[p]}`).join(', ')}${standing.length > 4 ? '…' : ''}`;
}
function turnMessage(state) {
  const p = currentPlayer(state);
  const toCall = p ? state.currentBet - state.bet[p] : 0;
  return `Your turn in Texas Hold'em${toCall > 0 ? `: ${toCall} to call` : ''}.`;
}
// Final chips decide the record; when everyone else busted that's all of them for the winner.
const finalScores = (state) => ({ scores: { ...state.chips }, lowWins: false });

const omahaEngine = { name: "Omaha Hold'em", minPlayers: 2, maxPlayers: 9, options, create: (players, opts = {}) => create(players, { ...opts, variant: 'omaha' }), move, view, summary, turnMessage: (s) => turnMessage(s).replace("Texas Hold'em", "Omaha"), currentPlayer, waitingOn, finalScores };
module.exports = { omaha: omahaEngine, name: "Texas Hold'em", minPlayers: 2, maxPlayers: 10, options, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, buildDeck, pots, startHand, STARTS, RISES };
