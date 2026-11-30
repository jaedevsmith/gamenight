'use strict';
// Phase 10 rules engine.
// 108 cards: 1..12 in four colors twice, 8 wilds, 4 skips. 10 cards each.
// Turn: draw, then optionally lay down your whole phase, hit on laid-down phases, and discard.
const crypto = require('crypto');
const R = require('../public/games/phase10-rules');

const COLORS = ['r', 'b', 'g', 'y'];
const HAND = 10;

function buildDeck() {
  const cards = [];
  let id = 0;
  for (let copy = 0; copy < 2; copy++) for (const c of COLORS) for (let n = 1; n <= 12; n++) cards.push({ id: id++, n, c });
  for (let i = 0; i < 8; i++) cards.push({ id: id++, n: 0, c: 'w' });
  for (let i = 0; i < 4; i++) cards.push({ id: id++, n: -1, c: 's' });
  return cards;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const COLOR_NAME = { r: 'red', b: 'blue', g: 'green', y: 'yellow' };
const describe = (c) => (R.isSkip(c) ? 'a Skip' : R.isWild(c) ? 'a Wild' : `a ${COLOR_NAME[c.c]} ${c.n}`);

function deal(state) {
  state.deck = shuffle(buildDeck());
  for (const p of state.players) {
    state.hands[p] = state.deck.splice(0, HAND);
    state.laid[p] = null;
    state.skipped[p] = false;
  }
  // A skip can't start the discard pile: bury it and flip again.
  let top = state.deck.pop();
  while (R.isSkip(top)) {
    state.deck.unshift(top);
    top = state.deck.pop();
  }
  state.discard = [top];
  state.turn = (state.dealer + 1) % state.players.length;
  state.step = 'draw';
  state.drawn = null;
}

function create(players) {
  if (players.length < 2 || players.length > 6) throw new Error('Phase 10 is for 2 to 6 players.');
  const state = {
    type: 'phase-10',
    players: [...players],
    round: 0,
    dealer: crypto.randomInt(players.length),
    turn: 0,
    step: 'draw',
    deck: [],
    discard: [],
    hands: {},
    laid: {},
    skipped: {},
    phase: Object.fromEntries(players.map((p) => [p, 1])),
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

function endRound(state, outBy) {
  const results = {};
  for (const p of state.players) {
    const pts = state.hands[p].reduce((a, c) => a + R.points(c), 0);
    results[p] = { phase: state.phase[p], done: !!state.laid[p], points: pts, left: state.hands[p] };
    state.scores[p] += pts;
    if (state.laid[p]) state.phase[p]++;
  }
  state.history.push({ round: state.round, outBy, results });
  const finished = state.players.filter((p) => state.phase[p] > 10);
  if (finished.length) {
    const low = Math.min(...finished.map((p) => state.scores[p]));
    state.status = 'finished';
    state.winners = finished.filter((p) => state.scores[p] === low);
    state.log.push(`Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'}.`);
    return;
  }
  state.round++;
  state.dealer = (state.dealer + 1) % state.players.length;
  deal(state);
}

// Who a Skip can be thrown at: everyone else not already skipped, starting with the next player in line.
function skipTargets(state, player) {
  const n = state.players.length;
  const at = state.players.indexOf(player);
  const out = [];
  for (let k = 1; k < n; k++) {
    const p = state.players[(at + k) % n];
    if (!state.skipped[p]) out.push(p);
  }
  return out;
}

function nextTurn(state) {
  const n = state.players.length;
  let next = (state.turn + 1) % n;
  while (state.skipped[state.players[next]]) {
    state.skipped[state.players[next]] = false;
    state.log.push(`${state.players[next]} was skipped.`);
    next = (next + 1) % n;
  }
  state.turn = next;
  state.step = 'draw';
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];
  const take = (id) => {
    const i = hand.findIndex((c) => c.id === id);
    if (i < 0) throw new Error("That card isn't in your hand.");
    return hand[i];
  };

  if (action.type === 'draw') {
    if (state.step !== 'draw') throw new Error('You already drew.');
    if (action.from === 'discard') {
      const top = state.discard[state.discard.length - 1];
      if (!top) throw new Error('The discard pile is empty.');
      if (R.isSkip(top)) throw new Error("You can't pick up a Skip.");
      hand.push(state.discard.pop());
      state.drawn = { player, ids: [top.id] };
      state.log.push(`${player} took ${describe(top)} from the discard pile.`);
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
    state.step = 'play';
    return;
  }

  if (state.step !== 'play') throw new Error('Draw a card first.');

  if (action.type === 'lay') {
    if (state.laid[player]) throw new Error("You've already laid down your phase this round.");
    const reqs = R.PHASES[state.phase[player] - 1];
    const groups = action.groups;
    if (!Array.isArray(groups) || groups.length !== reqs.length || !groups.every((g) => Array.isArray(g) && g.every(Number.isInteger))) throw new Error('Bad move.');
    const ids = groups.flat();
    if (new Set(ids).size !== ids.length) throw new Error('A card is in two groups.');
    const built = groups.map((g, i) => R.checkGroup(reqs[i], g.map(take)));
    const bad = built.findIndex((g) => !g);
    if (bad >= 0) throw new Error(`That isn't a ${R.describeReq(reqs[bad])}. Each group needs at least one card that isn't a Wild, and Skips can't be used.`);
    state.laid[player] = built;
    state.hands[player] = hand.filter((c) => !ids.includes(c.id));
    state.log.push(`${player} laid down phase ${state.phase[player]} (${R.describePhase(state.phase[player])}).`);
    if (!state.hands[player].length) endRound(state, player);
    return;
  }

  if (action.type === 'hit') {
    if (!state.laid[player]) throw new Error('Lay down your own phase before adding to anyone else\'s.');
    const target = state.laid[action.owner] && state.laid[action.owner][action.group];
    if (!target) throw new Error("That group isn't on the table.");
    const card = take(action.cardId);
    const grown = R.hit(target, card, action.end);
    if (!grown) throw new Error(`${describe(card).replace(/^a /, 'The ')} doesn't fit there.`);
    state.laid[action.owner][action.group] = grown;
    hand.splice(hand.indexOf(card), 1);
    state.log.push(`${player} added ${describe(card)} to ${action.owner === player ? 'their own' : `${action.owner}'s`} ${target.kind}.`);
    if (!hand.length) endRound(state, player);
    return;
  }

  if (action.type === 'discard') {
    const card = take(action.cardId);
    let skipWho = null;
    if (R.isSkip(card)) {
      // Official rule: you pick who to skip, but not someone who's already going to be skipped.
      const open = skipTargets(state, player);
      skipWho = action.target === undefined || action.target === null ? open[0] || null : action.target;
      if (skipWho !== null && !open.includes(skipWho)) throw new Error(skipWho === player ? "You can't skip yourself." : state.skipped[skipWho] ? `${skipWho} is already being skipped.` : `${skipWho} isn't in this game.`);
    }
    hand.splice(hand.indexOf(card), 1);
    state.discard.push(card);
    state.drawn = null;
    state.log.push(`${player} discarded ${describe(card)}.`);
    if (!hand.length) return endRound(state, player);
    if (skipWho) {
      state.skipped[skipWho] = true;
      if (state.players.length > 2) state.log.push(`${player} skipped ${skipWho}.`);
    }
    nextTurn(state);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  return {
    type: state.type,
    players: state.players,
    round: state.round,
    turn: currentPlayer(state),
    step: state.step,
    hand: state.hands[player] || [],
    drawn: state.drawn && state.drawn.player === player ? state.drawn.ids : [], // cards you just drew, for the gold ring
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    phase: state.phase,
    laid: state.laid,
    skipped: state.skipped,
    skipTargets: state.players.includes(player) ? skipTargets(state, player) : [],
    discardTop: state.discard[state.discard.length - 1] || null,
    deckCount: state.deck.length,
    scores: state.scores,
    history: state.history,
    status: state.status,
    winners: state.winners,
    log: state.log.slice(-8),
  };
}

function summary(state) {
  if (state.status === 'finished') return `Finished. ${state.winners.join(' and ')} won.`;
  return `Round ${state.round + 1}. ${state.players.map((p) => `${p} on phase ${state.phase[p]} (${state.scores[p]})`).join(', ')}`;
}
function turnMessage(state) {
  const p = state.players[state.turn];
  return `Your turn in Phase 10. You're on phase ${state.phase[p]}: ${R.describePhase(state.phase[p])}.`;
}
// For the win/loss record: lower is better.
const finalScores = (state) => ({ scores: state.scores, lowWins: true });

const handCount = (state, player) => (state.hands[player] || []).length;
module.exports = { name: 'Phase 10', minPlayers: 2, maxPlayers: 6, handCount, tapNoun: 'card', create, move, view, summary, turnMessage, currentPlayer, finalScores, buildDeck };
