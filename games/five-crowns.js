'use strict';
// Five Crowns rules engine.
// Two 58-card decks: five suits (spades, hearts, diamonds, clubs, stars), ranks 3..K, 3 jokers each.
// 11 rounds: round 1 deals 3 cards with 3s wild, up to round 11 with 13 cards and Kings wild.
const crypto = require('crypto');

const SUITS = ['S', 'H', 'D', 'C', 'T']; // T = stars
const ROUNDS = 11;
const RANK_NAMES = { 0: 'Joker', 11: 'J', 12: 'Q', 13: 'K' };
const rankName = (r) => RANK_NAMES[r] || String(r);

function buildDeck() {
  const cards = [];
  let id = 0;
  for (let d = 0; d < 2; d++) {
    for (const s of SUITS) for (let r = 3; r <= 13; r++) cards.push({ id: id++, r, s });
    for (let j = 0; j < 3; j++) cards.push({ id: id++, r: 0, s: 'J' });
  }
  return cards;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const wildRankFor = (round) => round + 3;
const isWild = (c, wr) => c.r === 0 || c.r === wr;
const cardPoints = (c, wr) => (c.r === 0 ? 50 : c.r === wr ? 20 : c.r);

// A meld is a book (3+ of one rank) or a run (3+ consecutive ranks in one suit). Wilds fill any gap.
function isMeld(cards, wr) {
  if (cards.length < 3) return false;
  const nat = cards.filter((c) => !isWild(c, wr));
  if (nat.length === 0) return true;
  if (nat.every((c) => c.r === nat[0].r)) return true; // book
  if (!nat.every((c) => c.s === nat[0].s)) return false;
  const ranks = nat.map((c) => c.r);
  if (new Set(ranks).size !== ranks.length) return false;
  const span = Math.max(...ranks) - Math.min(...ranks) + 1;
  return span <= cards.length && cards.length <= 11;
}

// Best possible arrangement of a hand: the set of melds that leaves the fewest points.
function solve(hand, wr) {
  const n = hand.length;
  if (n > 16) throw new Error('Hand too large to solve');
  const full = (1 << n) - 1;
  const byLow = Array.from({ length: n }, () => []);
  for (let m = 1; m <= full; m++) {
    let bits = 0;
    for (let x = m; x; x &= x - 1) bits++;
    if (bits < 3) continue;
    const cards = [];
    for (let i = 0; i < n; i++) if (m & (1 << i)) cards.push(hand[i]);
    if (isMeld(cards, wr)) byLow[31 - Math.clz32(m & -m)].push(m);
  }
  const best = new Int32Array(full + 1);
  const pick = new Int32Array(full + 1);
  for (let mask = 1; mask <= full; mask++) {
    const low = 31 - Math.clz32(mask & -mask);
    let b = cardPoints(hand[low], wr) + best[mask & (mask - 1)];
    let p = 0;
    for (const m of byLow[low]) {
      if ((m & mask) === m && best[mask ^ m] < b) {
        b = best[mask ^ m];
        p = m;
      }
    }
    best[mask] = b;
    pick[mask] = p;
  }
  const melds = [];
  const leftover = [];
  let mask = full;
  while (mask) {
    const p = pick[mask];
    if (p) {
      melds.push(hand.filter((_, i) => p & (1 << i)));
      mask ^= p;
    } else {
      leftover.push(hand[31 - Math.clz32(mask & -mask)]);
      mask &= mask - 1;
    }
  }
  return { melds: melds.map((m) => orderMeld(m, wr)), leftover, points: best[full] };
}

// Display order: naturals ascending, wilds slotted into the gaps of a run.
function orderMeld(cards, wr) {
  const nat = cards.filter((c) => !isWild(c, wr)).sort((a, b) => a.r - b.r);
  const wilds = cards.filter((c) => isWild(c, wr));
  if (nat.length < 2 || nat[0].r === nat[1].r) return [...nat, ...wilds];
  const out = [];
  for (let i = 0; i < nat.length; i++) {
    out.push(nat[i]);
    if (i < nat.length - 1) for (let g = nat[i].r + 1; g < nat[i + 1].r; g++) out.push(wilds.shift());
  }
  return [...out, ...wilds];
}

function deal(state) {
  const n = state.round + 3;
  state.deck = shuffle(buildDeck());
  for (const p of state.players) state.hands[p] = state.deck.splice(0, n);
  state.discard = [state.deck.pop()];
  state.turn = (state.dealer + 1) % state.players.length;
  state.phase = 'draw';
  state.wentOut = null;
  state.drawn = null;
}

function create(players) {
  if (players.length < 2 || players.length > 7) throw new Error('Five Crowns is for 2 to 7 players.');
  const state = {
    type: 'five-crowns',
    players: [...players],
    round: 0,
    dealer: crypto.randomInt(players.length),
    turn: 0,
    phase: 'draw',
    deck: [],
    discard: [],
    hands: {},
    wentOut: null,
    scores: Object.fromEntries(players.map((p) => [p, []])),
    history: [],
    status: 'active',
    winners: [],
    log: [],
  };
  deal(state);
  return state;
}

const total = (state, p) => state.scores[p].reduce((a, b) => a + b, 0);
const currentPlayer = (state) => (state.status === 'active' ? state.players[state.turn] : null);
const describe = (c) => (c.r === 0 ? 'a Joker' : `the ${rankName(c.r)} of ${{ S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs', T: 'stars' }[c.s]}`);

function endRound(state) {
  const wr = wildRankFor(state.round);
  const results = {};
  for (const p of state.players) {
    const res = solve(state.hands[p], wr);
    results[p] = res;
    state.scores[p].push(res.points);
  }
  state.history.push({ round: state.round, wildRank: wr, outBy: state.wentOut, results });
  if (state.round === ROUNDS - 1) {
    state.status = 'finished';
    const low = Math.min(...state.players.map((p) => total(state, p)));
    state.winners = state.players.filter((p) => total(state, p) === low);
    state.log.push(`Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${low}.`);
    return;
  }
  state.round++;
  state.dealer = (state.dealer + 1) % state.players.length;
  deal(state);
}

// Applies an action. Throws an Error with a player-readable message when the move isn't allowed.
function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];
  const wr = wildRankFor(state.round);

  if (action.type === 'draw') {
    if (state.phase !== 'draw') throw new Error('You already drew. Discard a card.');
    if (action.from === 'discard') {
      if (!state.discard.length) throw new Error('The discard pile is empty.');
      const c = state.discard.pop();
      hand.push(c);
      state.drawn = { player, ids: [c.id] };
      state.log.push(`${player} took ${describe(c)} from the discard pile.`);
    } else {
      if (!state.deck.length) {
        const top = state.discard.pop();
        state.deck = shuffle(state.discard);
        state.discard = top ? [top] : [];
        if (!state.deck.length) throw new Error('No cards left to draw. Take the discard.');
      }
      hand.push(state.deck.pop());
      state.drawn = { player, ids: [hand[hand.length - 1].id] };
      state.log.push(`${player} drew from the deck.`);
    }
    state.phase = 'discard';
    return;
  }

  if (action.type === 'discard') {
    if (state.phase !== 'discard') throw new Error('Draw a card first.');
    const idx = hand.findIndex((c) => c.id === action.cardId);
    if (idx < 0) throw new Error("That card isn't in your hand.");
    if (action.goOut) {
      if (state.wentOut) throw new Error(`${state.wentOut} already went out. Just discard.`);
      const rest = hand.filter((_, i) => i !== idx);
      const res = solve(rest, wr);
      if (res.points > 0) throw new Error(`You can't go out with that discard. ${res.leftover.length} card${res.leftover.length > 1 ? 's' : ''} wouldn't fit in a book or run.`);
    }
    const [c] = hand.splice(idx, 1);
    state.discard.push(c);
    state.log.push(`${player} discarded ${describe(c)}${action.goOut ? ' and went out!' : '.'}`);
    if (action.goOut) state.wentOut = player;
    state.drawn = null;
    state.turn = (state.turn + 1) % state.players.length;
    state.phase = 'draw';
    if (state.wentOut && state.players[state.turn] === state.wentOut) endRound(state);
    return;
  }
  throw new Error('Unknown move.');
}

// What one player is allowed to see.
function view(state, player) {
  const wr = wildRankFor(state.round);
  return {
    type: state.type,
    players: state.players,
    round: state.round,
    rounds: ROUNDS,
    wildRank: wr,
    turn: currentPlayer(state),
    phase: state.phase,
    hand: state.hands[player] || [],
    drawn: state.drawn && state.drawn.player === player ? state.drawn.ids : [], // cards you just drew, for the gold ring
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    discardTop: state.discard[state.discard.length - 1] || null,
    deckCount: state.deck.length,
    wentOut: state.wentOut,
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
  const score = state.players.map((p) => `${p} ${total(state, p)}`).join(', ');
  return `Round ${state.round + 1} of ${ROUNDS}, ${rankName(wildRankFor(state.round))}s wild. ${score}`;
}

function turnMessage(state) {
  const wr = rankName(wildRankFor(state.round));
  if (state.wentOut) return `${state.wentOut} went out. You get one last turn (round ${state.round + 1}, ${wr}s wild).`;
  return `Your turn in Five Crowns. Round ${state.round + 1}, ${wr}s wild.`;
}

// When someone has gone out, the alert to the other player says so up front.
const turnTitle = (state) => (state.wentOut ? `Five Crowns: ${state.wentOut} went out!` : null);

// For the win/loss record: lower is better.
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, total(state, p)])), lowWins: true });

module.exports = { name: 'Five Crowns', minPlayers: 2, maxPlayers: 7, create, move, view, summary, turnMessage, currentPlayer, finalScores, turnTitle, solve, isMeld, buildDeck, wildRankFor, cardPoints };
