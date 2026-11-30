'use strict';
// Cribbage for two, three or four, to 121.
// Two players: six cards each, both throw two to the dealer's crib.
// Three players: five cards each and one dealt straight to the crib; everyone throws one. Each plays for themselves.
// Four players: partners sit across (seats 1 & 3 against 2 & 4); five cards each, everyone throws one,
// and partners peg on one shared score.
// Each hand: discards go to the dealer's crib (starting left of the dealer), a starter is cut,
// the cards are pegged out to 31 going round the table, then hands and crib are counted automatically,
// starting left of the dealer and ending with the dealer's hand and crib.
// A player who can't play without going over 31 says "go" automatically; the last player to lay a card pegs the go.
const crypto = require('crypto');

const SUITS = ['S', 'H', 'D', 'C'];
const TARGET = 121;
const RANK = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const name = (c) => `${RANK[c.r] || c.r}${SYM[c.s]}`;
const value = (c) => Math.min(c.r, 10);

function buildDeck() {
  const cards = [];
  let id = 0;
  for (const s of SUITS) for (let r = 1; r <= 13; r++) cards.push({ id: id++, r, s });
  return cards;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Count a four-card hand with the starter. Returns { total, parts: [{ what, points }] }.
function scoreHand(hand, starter, isCrib) {
  const all = [...hand, starter];
  const parts = [];
  let fifteens = 0;
  let pairs = 0;
  for (let mask = 1; mask < 32; mask++) {
    let sum = 0;
    for (let i = 0; i < 5; i++) if (mask & (1 << i)) sum += value(all[i]);
    if (sum === 15) fifteens++;
  }
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) if (all[i].r === all[j].r) pairs++;
  if (fifteens) parts.push({ what: `${fifteens} fifteen${fifteens > 1 ? 's' : ''}`, points: fifteens * 2 });
  if (pairs) parts.push({ what: `${pairs} pair${pairs > 1 ? 's' : ''}`, points: pairs * 2 });
  for (let size = 5; size >= 3; size--) {
    let runs = 0;
    for (let mask = 1; mask < 32; mask++) {
      const ranks = [];
      for (let i = 0; i < 5; i++) if (mask & (1 << i)) ranks.push(all[i].r);
      if (ranks.length !== size) continue;
      ranks.sort((a, b) => a - b);
      if (ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1)) runs++;
    }
    if (runs) {
      parts.push({ what: runs > 1 ? `${runs} runs of ${size}` : `run of ${size}`, points: runs * size });
      break;
    }
  }
  const flush4 = hand.every((c) => c.s === hand[0].s);
  if (flush4 && starter.s === hand[0].s) parts.push({ what: 'flush of 5', points: 5 });
  else if (flush4 && !isCrib) parts.push({ what: 'flush of 4', points: 4 });
  if (hand.some((c) => c.r === 11 && c.s === starter.s)) parts.push({ what: 'jack matching the starter suit', points: 1 });
  return { total: parts.reduce((a, p) => a + p.points, 0), parts };
}

// Points for the card just played, given the cards since the count was last reset.
function scorePeg(seq) {
  const parts = [];
  const count = seq.reduce((a, c) => a + value(c), 0);
  if (count === 15) parts.push({ what: 'fifteen', points: 2 });
  if (count === 31) parts.push({ what: 'thirty-one', points: 2 });
  let same = 1;
  while (same < seq.length && seq[seq.length - 1 - same].r === seq[seq.length - 1].r) same++;
  if (same >= 2) parts.push({ what: ['pair', 'three of a kind', 'four of a kind'][same - 2], points: [2, 6, 12][same - 2] });
  for (let n = seq.length; n >= 3; n--) {
    const ranks = seq.slice(-n).map((c) => c.r).sort((a, b) => a - b);
    if (ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1)) {
      parts.push({ what: `run of ${n}`, points: n });
      break;
    }
  }
  return { total: parts.reduce((a, p) => a + p.points, 0), parts };
}

const n = (state) => state.players.length;
const pone = (state) => state.players[(state.dealer + 1) % n(state)];
const dealerName = (state) => state.players[state.dealer];
// Cards dealt and thrown to the crib, by table size.
const DEAL = { 2: 6, 3: 5, 4: 5 };
const toss = (state) => (n(state) === 2 ? 2 : 1);
// Partnerships at four: seats 0 & 2 against 1 & 3.
const teamsFor = (players) => (players.length === 4 ? [[players[0], players[2]], [players[1], players[3]]] : null);
const teamOf = (state, p) => (state.teams ? state.teams.find((t) => t.includes(p)) : [p]);
// Players starting left of `from` and going round the table, ending with `from` itself.
const around = (state, from) => Array.from({ length: n(state) }, (_, k) => state.players[(state.players.indexOf(from) + 1 + k) % n(state)]);

function deal(state) {
  const deck = shuffle(buildDeck());
  for (const p of state.players) {
    state.hands[p] = deck.splice(0, DEAL[n(state)]);
    state.kept[p] = null;
  }
  state.crib = n(state) === 3 ? deck.splice(0, 1) : [];
  state.deck = deck;
  state.starter = null;
  state.phase = 'discard';
  state.turn = state.players.indexOf(pone(state));
  state.seq = [];
  state.count = 0;
  state.pegged = [];
  state.lastPegger = null;
}

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Cribbage is for two, three or four players.');
  const state = {
    type: 'cribbage',
    players: [...players],
    teams: teamsFor(players),
    target: TARGET,
    hand: 0,
    dealer: crypto.randomInt(players.length),
    turn: 0,
    phase: 'discard',
    deck: [],
    hands: {},
    kept: {},
    crib: [],
    starter: null,
    seq: [],
    count: 0,
    pegged: [],
    lastPegger: null,
    scores: Object.fromEntries(players.map((p) => [p, 0])),
    history: [],
    status: 'active',
    winners: [],
    log: [],
  };
  deal(state);
  return state;
}

const currentPlayer = (state) => (state.status === 'active' ? state.players[state.turn] : null);

// Adds points (to both partners in a four-handed game); returns true if that ended the game.
function add(state, player, points, why) {
  if (!points || state.status !== 'active') return state.status !== 'active';
  const team = teamOf(state, player);
  for (const p of team) state.scores[p] = Math.min(state.target, state.scores[p] + points);
  if (why) state.log.push(`${player} pegs ${points} for ${why}.`);
  if (state.scores[player] >= state.target) {
    state.status = 'finished';
    state.winners = [...team];
    const rest = state.players.filter((p) => !team.includes(p)).map((p) => state.scores[p]);
    state.log.push(`Game over. ${team.join(' and ')} ${team.length > 1 ? 'win' : 'wins'} ${state.target} to ${[...new Set(rest)].join(' and ')}.`);
    return true;
  }
  return false;
}

function show(state) {
  const entry = { hand: state.hand, dealer: dealerName(state), starter: state.starter, counts: [] };
  state.history.push(entry);
  // Counting starts left of the dealer and goes round to the dealer, then the crib. Whoever reaches 121 first wins on the spot.
  const order = [...around(state, dealerName(state)).map((p) => [p, state.kept[p], false, 'hand']), [dealerName(state), state.crib, true, 'crib']];
  for (const [p, cards, isCrib, label] of order) {
    const res = scoreHand(cards, state.starter, isCrib);
    entry.counts.push({ player: p, label, cards, total: res.total, parts: res.parts });
    state.log.push(`${p}'s ${label} counts ${res.total}.`);
    if (add(state, p, res.total)) return;
  }
  state.hand++;
  state.dealer = (state.dealer + 1) % n(state);
  deal(state);
}

const canPlay = (state, p) => state.hands[p].some((c) => state.count + value(c) <= 31);

// After a card is laid: play passes to the next player round the table who can play without going
// past 31 (anyone who can't says go). The player who laid the card can keep going if nobody else can.
// When nobody can play, the last player to lay a card pegs 1 (2 for exactly 31, counted in scorePeg),
// the count starts again, and the next player after them with cards leads.
function afterPlay(state, player) {
  const ring = around(state, player); // others in order, then the player who just played
  if (state.count !== 31) {
    const next = ring.find((p) => canPlay(state, p));
    if (next) {
      const saidGo = ring.slice(0, ring.indexOf(next)).filter((p) => state.hands[p].length && !(state.said || []).includes(p));
      for (const p of saidGo) state.log.push(`${p} says go.`);
      state.said = [...(state.said || []), ...saidGo];
      state.turn = state.players.indexOf(next);
      return;
    }
    const anyLeft = state.players.some((p) => state.hands[p].length);
    if (add(state, player, 1, anyLeft ? 'the go' : 'last card')) return;
  }
  state.seq = [];
  state.count = 0;
  state.said = [];
  // Count was reset. The next player after the last to play leads, if anyone has cards.
  const lead = ring.find((p) => state.hands[p].length);
  if (lead) state.turn = state.players.indexOf(lead);
  else show(state);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];

  if (action.type === 'discard') {
    if (state.phase !== 'discard') throw new Error('The crib is already full.');
    const ids = action.cardIds;
    const need = toss(state);
    if (state.kept[player]) throw new Error("You've already put your cards in the crib.");
    if (!Array.isArray(ids) || ids.length !== need || new Set(ids).size !== need) throw new Error(need === 2 ? 'Pick exactly two cards for the crib.' : 'Pick one card for the crib.');
    const cards = ids.map((id) => hand.find((c) => c.id === id));
    if (cards.some((c) => !c)) throw new Error("That card isn't in your hand.");
    state.hands[player] = hand.filter((c) => !ids.includes(c.id));
    state.kept[player] = [...state.hands[player]];
    state.crib.push(...cards);
    state.log.push(`${player} put ${need === 2 ? 'two cards' : 'a card'} in ${dealerName(state) === player ? 'their own' : `${dealerName(state)}'s`} crib.`);
    if (state.crib.length < 4) {
      // Next to throw: the next player round the table who hasn't yet.
      const next = around(state, player).find((p) => !state.kept[p]);
      state.turn = state.players.indexOf(next);
      return;
    }
    state.starter = state.deck.splice(crypto.randomInt(state.deck.length), 1)[0];
    state.log.push(`The starter is ${name(state.starter)}.`);
    state.phase = 'peg';
    state.said = [];
    state.turn = state.players.indexOf(pone(state));
    if (state.starter.r === 11) add(state, dealerName(state), 2, 'the jack starter');
    return;
  }

  if (action.type === 'play') {
    if (state.phase !== 'peg') throw new Error('Put two cards in the crib first.');
    const card = hand.find((c) => c.id === action.cardId);
    if (!card) throw new Error("That card isn't in your hand.");
    if (state.count + value(card) > 31) throw new Error(`That would take the count past 31. It's at ${state.count}.`);
    hand.splice(hand.indexOf(card), 1);
    state.seq.push(card);
    state.count += value(card);
    const res = scorePeg(state.seq);
    state.pegged.push({ card, by: player, count: state.count, points: res.total });
    state.lastPegger = player;
    state.log.push(`${player} played ${name(card)} for ${state.count}.`);
    if (add(state, player, res.total, res.parts.map((p) => p.what).join(' and '))) return;
    afterPlay(state, player);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  return {
    type: state.type,
    players: state.players,
    teams: state.teams || null,
    toss: toss(state),
    target: state.target,
    hand: state.hands[player] || [],
    handNumber: state.hand,
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    dealer: dealerName(state),
    phase: state.phase,
    turn: currentPlayer(state),
    starter: state.starter,
    cribCount: state.crib.length,
    count: state.count,
    seqLength: state.seq.length,
    pegged: state.pegged,
    scores: state.scores,
    history: state.history,
    status: state.status,
    winners: state.winners,
    log: state.log.slice(-8),
  };
}

function summary(state) {
  if (state.status === 'finished') return `Finished. ${state.winners.join(' and ')} won.`;
  const sides = state.teams ? state.teams.map((t) => `${t.join(' & ')} ${state.scores[t[0]]}`) : state.players.map((p) => `${p} ${state.scores[p]}`);
  return `Hand ${state.hand + 1}, ${dealerName(state)} deals. ${sides.join(', ')}`;
}
function turnMessage(state) {
  const p = state.players[state.turn];
  if (state.phase === 'discard') return `Your turn in Cribbage. Put ${toss(state) === 2 ? 'two cards' : 'a card'} in ${dealerName(state) === p ? 'your' : `${dealerName(state)}'s`} crib.`;
  return `Your play in Cribbage. The count is ${state.count}.`;
}
const finalScores = (state) => ({ scores: state.scores, lowWins: false });

module.exports = { name: 'Cribbage', minPlayers: 2, maxPlayers: 4, teamSizes: [4], teamsFor, create, move, view, summary, turnMessage, currentPlayer, finalScores, scoreHand, scorePeg, value };
