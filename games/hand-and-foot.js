'use strict';
// Hand and Foot for two to six. One deck with jokers per player, plus one (three decks for two).
// Each player gets an 11-card hand and an 11-card foot; you play your hand first, then pick up your foot.
// Four or six players play in partnerships (partners sit across: seats 1 & 3 and 2 & 4, or 1 & 4,
// 2 & 5 and 3 & 6): partners share one set of melds, open together, need the books together to go out,
// and score as one. Two, three or five players play for themselves.
// Turn: draw two from the stock (or pick up the discard pile), lay down melds, discard one.
// A round ends when someone goes out or the stock runs dry. Four rounds, highest total wins.
const crypto = require('crypto');
const R = require('../public/games/handfoot-rules');

const SUITS = ['S', 'H', 'D', 'C'];
const DECKS = 3;
const DEAL = 11;
const PICKUP = 7; // cards taken when you pick up the discard pile
const CLEAN = 500;
const DIRTY = 300;
const OUT = 100;
const RANK = { 0: 'Joker', 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' };
const describe = (c) => (c.r === 0 ? 'a joker' : `a ${RANK[c.r] || c.r}`);

function buildDeck(decks = DECKS) {
  const cards = [];
  let id = 0;
  for (let d = 0; d < decks; d++) {
    for (const s of SUITS) for (let r = 1; r <= 13; r++) cards.push({ id: id++, r, s });
    cards.push({ id: id++, r: 0, s: 'J' }, { id: id++, r: 0, s: 'J' });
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

// Partnerships: four players play two teams of two, six play three teams of two, partners across the table.
function teamsFor(players) {
  const n = players.length;
  if (n !== 4 && n !== 6) return null;
  const half = n / 2;
  return Array.from({ length: half }, (_, i) => [players[i], players[i + half]]);
}
// The key a player's melds, opening and books are kept under: their team's name, or their own.
const sideKey = (team) => team.join(' & ');
const side = (state, p) => (state.sideOf && state.sideOf[p]) || p;
const sides = (state) => [...new Set(state.players.map((p) => side(state, p)))];
const membersOf = (state, key) => state.players.filter((p) => side(state, p) === key);

function deal(state) {
  const deck = shuffle(buildDeck(state.decks || DECKS));
  for (const p of state.players) {
    state.hands[p] = deck.splice(0, DEAL);
    state.feet[p] = deck.splice(0, DEAL);
    state.inFoot[p] = false;
  }
  for (const k of sides(state)) {
    state.melds[k] = [];
    state.opened[k] = false;
  }
  state.stock = deck;
  state.discard = [deck.pop()];
  state.turn = (state.starter + state.round) % state.players.length;
  state.step = 'draw';
  state.drawn = null;
}

function create(players) {
  if (players.length < 2 || players.length > 6) throw new Error('Hand and Foot is for two to six players.');
  const teams = teamsFor(players);
  const state = {
    type: 'hand-and-foot',
    players: [...players],
    decks: players.length + 1,
    teams,
    sideOf: Object.fromEntries(players.map((p) => [p, teams ? sideKey(teams.find((t) => t.includes(p))) : p])),
    round: 0,
    rounds: R.MINIMUMS.length,
    starter: crypto.randomInt(players.length),
    turn: 0,
    step: 'draw',
    stock: [],
    discard: [],
    hands: {},
    feet: {},
    inFoot: {},
    melds: {},
    opened: {},
    scores: Object.fromEntries(players.map((p) => [p, []])),
    history: [],
    status: 'active',
    winners: [],
    log: [],
  };
  deal(state);
  return state;
}

const currentPlayer = (state) => (state.status === 'active' ? state.players[state.turn] : null);
const total = (state, p) => state.scores[p].reduce((a, b) => a + b, 0);
const minimum = (state) => R.MINIMUMS[state.round];
const books = (state, p) => state.melds[side(state, p)].filter(R.isBook);
const hasBothBooks = (melds) => melds.some((m) => R.isBook(m) && R.isClean(m)) && melds.some((m) => R.isBook(m) && !R.isClean(m));
const canGoOut = (state, p) => hasBothBooks(state.melds[side(state, p)]);

function endRound(state, outBy) {
  const results = {};
  // Partners score as one: their books and melds, less everything either of them still holds.
  for (const k of sides(state)) {
    const members = membersOf(state, k);
    const bk = state.melds[k].filter(R.isBook);
    const clean = bk.filter(R.isClean).length;
    const dirty = bk.length - clean;
    const melded = state.melds[k].reduce((a, m) => a + R.meldValue(m.cards), 0);
    const leftOf = (p) => [...state.hands[p], ...(state.inFoot[p] ? [] : state.feet[p])];
    const held = members.reduce((a, p) => a + leftOf(p).reduce((b, c) => b + R.penalty(c), 0), 0);
    const out = members.includes(outBy);
    const points = clean * CLEAN + dirty * DIRTY + melded - held + (out ? OUT : 0);
    for (const p of members) {
      results[p] = { clean, dirty, melded, held, left: leftOf(p), out: outBy === p, points };
      state.scores[p].push(points);
    }
  }
  state.history.push({ round: state.round, outBy, results });
  if (state.round === state.rounds - 1) {
    const best = Math.max(...state.players.map((p) => total(state, p)));
    state.status = 'finished';
    state.winners = state.players.filter((p) => total(state, p) === best);
    state.log.push(`Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${best}.`);
    return;
  }
  state.round++;
  deal(state);
}

// After cards leave the hand: if it's empty and the foot hasn't been picked up, pick it up.
function maybePickUpFoot(state, player) {
  if (state.hands[player].length || state.inFoot[player]) return false;
  state.hands[player] = state.feet[player];
  state.feet[player] = [];
  state.inFoot[player] = true;
  state.log.push(`${player} picked up their foot.`);
  return true;
}

// Melds on the table are kept in order: finished books first (clean, then dirty), then melds in
// progress, each by rank from fours up to aces. Sorted after every move so the indices the
// browser sends for "add" always match what it was shown.
const rankKey = (r) => (r === 1 ? 14 : r);
const meldKey = (m) => (R.isBook(m) ? (R.isClean(m) ? 0 : 100) : 200) + rankKey(m.r);
function sortMelds(state) {
  for (const k of Object.keys(state.melds)) state.melds[k].sort((a, b) => meldKey(a) - meldKey(b));
}

function move(state, player, action) {
  try {
    return play(state, player, action);
  } finally {
    sortMelds(state);
  }
}

function play(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];
  const us = side(state, player);
  const mine = state.melds[us];
  const byId = (id) => {
    const c = hand.find((x) => x.id === id);
    if (!c) throw new Error("That card isn't in your hand.");
    return c;
  };
  const remove = (ids) => { state.hands[player] = state.hands[player].filter((c) => !ids.includes(c.id)); };
  // In your foot you go out by discarding your last card, so one card always stays back for that.
  // If you don't have the books to go out yet, you need a second card to hold after you discard.
  const mustKeep = (using, meldsAfter) => {
    if (!state.inFoot[player]) return;
    const left = hand.length - using;
    if (left < 1) throw new Error('Keep one card back. You go out by discarding your last card.');
    if (left === 1 && !hasBothBooks(meldsAfter)) throw new Error("You can't go out yet (you need one clean book and one dirty book), so keep at least two cards: one to discard and one to hold.");
  };

  if (action.type === 'draw') {
    if (state.step !== 'draw') throw new Error('You already drew.');
    if (!state.stock.length) return endRound(state, null);
    const two = state.stock.splice(-2);
    hand.push(...two);
    state.drawn = { player, ids: two.map((c) => c.id) };
    state.log.push(`${player} drew from the stock.`);
    state.step = 'play';
    return;
  }

  if (action.type === 'pickup') {
    if (state.step !== 'draw') throw new Error('You already drew.');
    const top = state.discard[state.discard.length - 1];
    if (!top) throw new Error('The discard pile is empty.');
    if (R.isWild(top) || R.isThree(top)) throw new Error("A wild card or a three on top blocks the pile.");
    if (!state.opened[us]) throw new Error(`You can pick up the pile once you've laid down your first melds (${minimum(state)} points this round).`);
    const pair = hand.filter((c) => c.r === top.r).slice(0, 2);
    if (pair.length < 2) throw new Error(`You need two ${R.RANK_NAME[top.r].toLowerCase()} in your hand to pick up the pile.`);
    const open = mine.findIndex((m) => m.r === top.r && !R.isBook(m));
    if (open >= 0 && mine[open].cards.length + 3 > R.BOOK) throw new Error(`Your ${R.RANK_NAME[top.r].toLowerCase()} meld doesn't have room for three more cards.`);
    const meldsAfter = open >= 0 ? mine.map((m, i) => (i === open ? R.addTo(m, [top, ...pair]) : m)) : [...mine, R.checkMeld([top, ...pair])];
    mustKeep(2 - (Math.min(PICKUP, state.discard.length) - 1), meldsAfter);
    const taken = state.discard.splice(-PICKUP);
    taken.pop(); // the top card goes straight into the meld
    const trio = [top, ...pair];
    if (open >= 0) mine[open] = R.addTo(mine[open], trio);
    else mine.push(R.checkMeld(trio));
    remove(pair.map((c) => c.id));
    state.hands[player].push(...taken);
    state.drawn = { player, ids: taken.map((c) => c.id) };
    state.log.push(`${player} picked up the pile (${taken.length + 1} card${taken.length ? 's' : ''}) and melded ${R.RANK_NAME[top.r].toLowerCase()}.`);
    state.step = 'play';
    maybePickUpFoot(state, player);
    return;
  }

  if (state.step !== 'play') throw new Error('Draw two cards or pick up the pile first.');

  if (action.type === 'meld') {
    const groups = action.groups;
    if (!Array.isArray(groups) || !groups.length || !groups.every((g) => Array.isArray(g) && g.every(Number.isInteger))) throw new Error('Bad move.');
    const ids = groups.flat();
    if (new Set(ids).size !== ids.length) throw new Error('A card is in two melds.');
    const built = groups.map((g) => R.checkMeld(g.map(byId)));
    if (built.some((m) => !m)) throw new Error('A meld is 3 to 7 cards of one rank, fours through aces, with more real cards than wilds. Threes can\'t be melded.');
    const ranks = built.map((m) => m.r);
    if (new Set(ranks).size !== ranks.length) throw new Error('Put cards of the same rank in one meld.');
    for (const m of built) if (mine.some((x) => x.r === m.r && !R.isBook(x))) throw new Error(`You already have ${R.RANK_NAME[m.r].toLowerCase()} on the table. Add to that meld instead.`);
    if (!state.opened[us]) {
      const worth = built.reduce((a, m) => a + R.meldValue(m.cards), 0);
      if (worth < minimum(state)) throw new Error(`Your first melds this round have to add up to ${minimum(state)} points. Those come to ${worth}.`);
    }
    mustKeep(ids.length, [...mine, ...built]);
    state.opened[us] = true;
    mine.push(...built);
    remove(ids);
    state.log.push(`${player} laid down ${built.map((m) => R.RANK_NAME[m.r].toLowerCase()).join(' and ')}.`);
    for (const m of built) if (R.isBook(m)) state.log.push(`${player} completed a ${R.isClean(m) ? 'clean' : 'dirty'} book of ${R.RANK_NAME[m.r].toLowerCase()}.`);
    maybePickUpFoot(state, player);
    return;
  }

  if (action.type === 'add') {
    if (!state.opened[us]) throw new Error(`Lay down your first melds (${minimum(state)} points) before adding to them.`);
    const target = mine[action.meld];
    if (!target) throw new Error("That meld isn't on the table.");
    const ids = action.cardIds;
    if (!Array.isArray(ids) || !ids.length || !ids.every(Number.isInteger) || new Set(ids).size !== ids.length) throw new Error('Bad move.');
    const grown = R.addTo(target, ids.map(byId));
    if (!grown) throw new Error(R.isBook(target) ? 'That book is finished. Start a new meld.' : `Those don't fit. A meld takes its own rank and wilds, up to 7 cards, with more real cards than wilds.`);
    mustKeep(ids.length, mine.map((m, i) => (i === action.meld ? grown : m)));
    mine[action.meld] = grown;
    remove(ids);
    state.log.push(`${player} added ${ids.length} card${ids.length > 1 ? 's' : ''} to ${R.RANK_NAME[target.r].toLowerCase()}.`);
    if (R.isBook(grown)) state.log.push(`${player} completed a ${R.isClean(grown) ? 'clean' : 'dirty'} book of ${R.RANK_NAME[grown.r].toLowerCase()}.`);
    maybePickUpFoot(state, player);
    return;
  }

  if (action.type === 'discard') {
    const card = byId(action.cardId);
    const goingOut = state.inFoot[player] && hand.length === 1;
    if (goingOut && !canGoOut(state, player)) throw new Error(state.teams ? 'Your team needs one clean book and one dirty book before you can go out.' : 'You need one clean book and one dirty book before you can go out.');
    remove([card.id]);
    state.discard.push(card);
    state.drawn = null;
    state.log.push(`${player} discarded ${describe(card)}.`);
    if (goingOut) {
      state.log.push(`${player} went out!`);
      return endRound(state, player);
    }
    maybePickUpFoot(state, player);
    state.turn = (state.turn + 1) % state.players.length;
    state.step = 'draw';
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  return {
    type: state.type,
    players: state.players,
    round: state.round,
    rounds: state.rounds,
    minimum: minimum(state),
    turn: currentPlayer(state),
    step: state.step,
    hand: state.hands[player] || [],
    drawn: state.drawn && state.drawn.player === player ? state.drawn.ids : [], // cards you just drew, for the gold ring
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    inFoot: state.inFoot,
    // Melds and opening belong to a side: a team in a partnership game, otherwise the player.
    // `sideOf` maps each player to the key their melds are under; `opened` is by player for convenience.
    teams: state.teams || null,
    sideOf: Object.fromEntries(state.players.map((p) => [p, side(state, p)])),
    opened: Object.fromEntries(state.players.map((p) => [p, !!state.opened[side(state, p)]])),
    melds: state.melds,
    canGoOut: Object.fromEntries(state.players.map((p) => [p, canGoOut(state, p)])),
    discardTop: state.discard[state.discard.length - 1] || null,
    pileCount: state.discard.length,
    stockCount: state.stock.length,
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
  return `Round ${state.round + 1} of ${state.rounds}. ${sides(state).map((k) => `${k} ${total(state, membersOf(state, k)[0])}`).join(', ')}`;
}
function turnMessage(state) {
  const p = state.players[state.turn];
  return `Your turn in Hand and Foot. Round ${state.round + 1}, you're in your ${state.inFoot[p] ? 'foot' : 'hand'}.`;
}
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, total(state, p)])), lowWins: false });

module.exports = { name: 'Hand and Foot', minPlayers: 2, maxPlayers: 6, teamSizes: [4, 6], teamsFor, create, move, sortMelds, view, summary, turnMessage, currentPlayer, finalScores, buildDeck };
