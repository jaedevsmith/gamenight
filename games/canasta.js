'use strict';
// Classic Canasta for 2, 3, 4 or 6 (rules after pagat.com).
//   2 players: 15 cards each, draw two and discard one, two canastas to go out, game to 5,000.
//   3 players: 13 cards each, draw two and discard one, one canasta to go out, game to 7,500.
//     (Pagat's three-hand game has the first player to take the pile play alone against a temporary
//     partnership of the other two; here everyone plays for themselves.)
//   4 players: two partnerships of two (partners across), 11 cards each, draw one, one canasta, game to 5,000.
//   6 players: three partnerships of two (seats 1 & 4, 2 & 5, 3 & 6), three packs and six jokers,
//     13 cards each, draw one, two canastas to go out, game to 7,500.
// Partners share their melds, red threes, opening and score.
// Turn: draw from the stock or take the whole discard pile, meld, then discard one.
const crypto = require('crypto');
const R = require('../public/games/canasta-rules');

const SUITS = ['S', 'H', 'D', 'C'];
const SIZES = [2, 3, 4, 6];
const SETUP = {
  2: { deal: 15, draw: 2, need: 2, target: 5000, decks: 2 },
  3: { deal: 13, draw: 2, need: 1, target: 7500, decks: 2 },
  4: { deal: 11, draw: 1, need: 1, target: 5000, decks: 2 },
  6: { deal: 13, draw: 1, need: 2, target: 7500, decks: 3 },
};
const OUT = 100;
const CONCEALED = 200;
const RANK = { 0: 'joker', 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' };
const describe = (c) => (c.r === 0 ? 'a joker' : c.r === 3 ? `a ${R.isRedThree(c) ? 'red' : 'black'} three` : `${c.r === 8 || c.r === 1 ? 'an' : 'a'} ${RANK[c.r] || c.r}`);

function buildDeck(decks) {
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

// Partners sit across: four players make two pairs, six make three pairs.
function teamsFor(players) {
  const n = players.length;
  if (n !== 4 && n !== 6) return null;
  const half = n / 2;
  return Array.from({ length: half }, (_, i) => [players[i], players[i + half]]);
}
const sideKey = (team) => team.join(' & ');
const side = (state, p) => state.sideOf[p];
const sides = (state) => [...new Set(state.players.map((p) => side(state, p)))];
const membersOf = (state, key) => state.players.filter((p) => side(state, p) === key);
const total = (state, p) => state.scores[p].reduce((a, b) => a + b, 0);
const minimum = (state, p) => R.minimumFor(total(state, p));
const canastas = (melds) => melds.filter(R.isCanasta).length;
const canGoOut = (state, p, melds = state.melds[side(state, p)]) => canastas(melds) >= state.need;

// Red threes go face up to your side as soon as you get them, and you draw a card to replace each.
// Returns false if the stock ran dry while replacing one (that ends the hand).
function layRedThrees(state, p) {
  const k = side(state, p);
  for (;;) {
    const reds = state.hands[p].filter(R.isRedThree);
    if (!reds.length) return true;
    state.hands[p] = state.hands[p].filter((c) => !R.isRedThree(c));
    state.red3[k].push(...reds);
    state.log.push(`${p} laid down ${reds.length === 1 ? 'a red three' : `${reds.length} red threes`}.`);
    for (let i = 0; i < reds.length; i++) {
      if (!state.stock.length) return false;
      state.hands[p].push(state.stock.pop());
    }
  }
}

function deal(state) {
  const deck = shuffle(buildDeck(state.decks));
  state.stock = deck;
  state.hands = {};
  for (const p of state.players) state.hands[p] = state.stock.splice(0, state.handSize);
  state.melds = {};
  state.red3 = {};
  state.opened = {};
  for (const k of sides(state)) { state.melds[k] = []; state.red3[k] = []; state.opened[k] = false; }
  state.meldedEver = Object.fromEntries(state.players.map((p) => [p, false]));
  state.meldedBefore = { ...state.meldedEver };
  const n = state.players.length;
  for (let i = 1; i <= n; i++) layRedThrees(state, state.players[(state.dealer + i) % n]);
  // Turn the first card of the pile. A wild or a red three freezes it for everyone; keep turning.
  state.pile = [];
  state.frozen = false;
  for (;;) {
    const c = state.stock.pop();
    state.pile.push(c);
    if (R.isWild(c) || R.isRedThree(c)) { state.frozen = true; continue; }
    break;
  }
  if (state.frozen) state.log.push('A wild card or red three was turned to start the pile, so the pile is frozen.');
  state.turn = (state.dealer + 1) % n;
  state.step = 'draw';
  state.drawn = null;
}

function create(players) {
  if (!SIZES.includes(players.length)) throw new Error('Canasta is for 2, 3, 4 or 6 players.');
  const cfg = SETUP[players.length];
  const teams = teamsFor(players);
  const state = {
    type: 'canasta',
    players: [...players],
    teams,
    sideOf: Object.fromEntries(players.map((p) => [p, teams ? sideKey(teams.find((t) => t.includes(p))) : p])),
    handSize: cfg.deal,
    drawCount: cfg.draw,
    need: cfg.need,
    target: cfg.target,
    decks: cfg.decks,
    handNo: 0,
    dealer: crypto.randomInt(players.length),
    scores: Object.fromEntries(players.map((p) => [p, []])),
    history: [],
    status: 'active',
    winners: [],
    log: [],
  };
  deal(state);
  state.log.push(`Hand 1. ${players[state.dealer]} dealt; ${players[state.turn]} goes first.`);
  return state;
}

const currentPlayer = (state) => (state.status === 'active' ? state.players[state.turn] : null);

function endHand(state, outBy) {
  const results = {};
  const concealed = !!outBy && !state.meldedBefore[outBy];
  for (const k of sides(state)) {
    const members = membersOf(state, k);
    const melds = state.melds[k];
    const naturalCanastas = melds.filter((m) => R.isCanasta(m) && R.isNatural(m)).length;
    const mixedCanastas = melds.filter((m) => R.isCanasta(m) && !R.isNatural(m)).length;
    const melded = melds.reduce((a, m) => a + R.meldValue(m.cards), 0);
    const reds = state.red3[k].length;
    // Red threes count against a side that melded nothing at all.
    const red = R.redThreeValue(reds, state.decks) * (melds.length ? 1 : -1);
    const held = members.reduce((a, p) => a + R.meldValue(state.hands[p]), 0);
    const out = members.includes(outBy);
    const bonus = out ? (concealed ? CONCEALED : OUT) : 0;
    const points = naturalCanastas * 500 + mixedCanastas * 300 + melded + red + bonus - held;
    for (const p of members) {
      results[p] = { naturalCanastas, mixedCanastas, melded, reds, red, held, left: state.hands[p].length, out: outBy === p, concealed: outBy === p && concealed, bonus, points };
      state.scores[p].push(points);
    }
  }
  state.history.push({ hand: state.handNo, outBy: outBy || null, results });
  state.log.push(outBy ? `${outBy} went out${concealed ? ' concealed' : ''}. Hand ${state.handNo + 1} is over.` : `The stock ran out. Hand ${state.handNo + 1} is over.`);
  // Game over once a side reaches the target: the highest side wins; a tie at the top plays on.
  const tops = sides(state).map((k) => ({ k, score: total(state, membersOf(state, k)[0]) })).sort((a, b) => b.score - a.score);
  if (tops[0].score >= state.target && (tops.length < 2 || tops[0].score > tops[1].score)) {
    state.status = 'finished';
    state.winners = membersOf(state, tops[0].k);
    state.log.push(`Game over. ${tops[0].k} ${state.winners.length > 1 ? 'win' : 'wins'} with ${tops[0].score}.`);
    return;
  }
  state.handNo++;
  state.dealer = (state.dealer + 1) % state.players.length;
  deal(state);
  state.log.push(`Hand ${state.handNo + 1}. ${state.players[state.dealer]} dealt; ${state.players[state.turn]} goes first.`);
}

function nextTurn(state) {
  state.turn = (state.turn + 1) % state.players.length;
  state.step = 'draw';
}

// What taking the pile would use: the top card and the cards from your hand it melds with,
// or the meld it goes on. Throws a plain-language reason when you can't take it.
function pilePlan(state, p) {
  const top = state.pile[state.pile.length - 1];
  if (!top) throw new Error('The discard pile is empty.');
  if (R.isWild(top)) throw new Error("A wild card on top blocks the pile.");
  if (R.isBlackThree(top)) throw new Error('A black three on top blocks the pile this turn.');
  const k = side(state, p);
  const hand = state.hands[p];
  const frozen = state.frozen || !state.opened[k];
  const naturals = hand.filter((c) => !R.isWild(c) && c.r === top.r);
  const wilds = hand.filter(R.isWild);
  const at = state.melds[k].findIndex((m) => m.r === top.r);
  if (frozen) {
    if (naturals.length < 2) throw new Error(state.opened[k] ? `The pile is frozen: you need two natural ${R.RANK_NAME[top.r].toLowerCase()} in your hand to take it.` : `Until your side has melded, you need two natural ${R.RANK_NAME[top.r].toLowerCase()} in your hand to take the pile.`);
    return { top, use: naturals.slice(0, 2), to: at }; // onto the meld of that rank if the side has one
  }
  if (at >= 0) return { top, use: [], to: at };
  if (naturals.length >= 2) return { top, use: naturals.slice(0, 2), to: -1 };
  if (naturals.length === 1 && wilds.length) return { top, use: [naturals[0], wilds[0]], to: -1 };
  throw new Error(`To take the pile you need two cards that meld with the ${RANK[top.r] || top.r} on top, or a meld of them already down.`);
}

// Checks a set of new melds from the hand (cards by id). Returns { melds, used } or throws.
function buildGroups(state, p, groups, alsoUsed = []) {
  const hand = state.hands[p];
  const byId = new Map(hand.map((c) => [c.id, c]));
  const used = new Set(alsoUsed.map((c) => c.id));
  const k = side(state, p);
  const ranks = new Set(state.melds[k].map((m) => m.r));
  const melds = [];
  for (const ids of groups || []) {
    if (!Array.isArray(ids)) throw new Error('Bad meld.');
    const cards = ids.map((id) => byId.get(id));
    if (cards.some((c) => !c)) throw new Error("A card in that meld isn't in your hand.");
    for (const c of cards) { if (used.has(c.id)) throw new Error('A card is used twice.'); used.add(c.id); }
    const m = R.checkMeld(cards);
    if (!m) throw new Error('A meld needs three or more cards of one rank, at least two of them natural and no more than three wild. Threes only go down as three or four black threes when you go out.');
    if (ranks.has(m.r)) throw new Error(`Your side already has ${R.RANK_NAME[m.r].toLowerCase()} down. Add to that meld instead.`);
    ranks.add(m.r);
    melds.push(m);
  }
  return { melds, used };
}

// After melding, you need cards left to discard unless you're going out.
function checkLeft(state, p, left, melds, blackThrees) {
  const out = canGoOut(state, p, melds);
  if (blackThrees && !(out && left <= 1)) throw new Error('Black threes only go down on the turn you go out.');
  if (left === 0 && !out) throw new Error(`You can't meld your last card: your side needs ${state.need === 1 ? 'a canasta' : 'two canastas'} before you can go out.`);
  if (left === 1 && !out) throw new Error(`Keep two cards: you'd have to discard your last one, and your side needs ${state.need === 1 ? 'a canasta' : 'two canastas'} before you can go out.`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const k = side(state, player);
  const hand = () => state.hands[player];

  if (action.type === 'draw') {
    if (state.step !== 'draw') throw new Error("You've already drawn this turn.");
    if (!state.stock.length) { endHand(state); return; }
    const before = new Set(hand().map((c) => c.id));
    for (let i = 0; i < state.drawCount && state.stock.length; i++) hand().push(state.stock.pop());
    const ok = layRedThrees(state, player);
    state.meldedBefore[player] = state.meldedEver[player];
    state.drawn = { player, ids: hand().filter((c) => !before.has(c.id)).map((c) => c.id) };
    if (!ok) { endHand(state); return; }
    state.step = 'play';
    return;
  }

  if (action.type === 'pickup') {
    if (state.step !== 'draw') throw new Error("You've already drawn this turn.");
    const plan = pilePlan(state, player);
    const topMeld = plan.to >= 0 ? null : R.checkMeld([plan.top, ...plan.use]);
    if (plan.to < 0 && !topMeld) throw new Error("Those cards don't meld with the top card.");
    const { melds: extra } = buildGroups(state, player, action.groups, plan.use);
    if (topMeld && extra.some((m) => m.r === topMeld.r)) throw new Error(`The ${R.RANK_NAME[topMeld.r].toLowerCase()} from the pile already make that meld.`);
    if (extra.some((m) => m.r === 3)) throw new Error('Black threes only go down on the turn you go out.');
    if (!state.opened[k]) {
      const need = minimum(state, player);
      const worth = (topMeld ? R.meldValue(topMeld.cards) : 0) + extra.reduce((a, m) => a + R.meldValue(m.cards), 0);
      if (worth < need) throw new Error(`Your side's first meld needs ${need} points. The top card with your melds makes ${worth}.`);
    }
    const usedIds = new Set([...plan.use.map((c) => c.id), ...extra.flatMap((m) => m.cards.map((c) => c.id))]);
    {
      // You still need a card to discard afterwards, unless this takes you out.
      const taking = state.pile.slice(0, -1).filter((c) => !R.isRedThree(c)).length;
      const left = hand().length - usedIds.size + taking;
      const after = state.melds[k].map((m, i) => (i === plan.to ? R.addTo(m, [plan.top, ...plan.use]) : m));
      if (topMeld) after.push(topMeld);
      checkLeft(state, player, left, [...after, ...extra], false);
    }
    state.meldedBefore[player] = state.meldedEver[player];
    state.hands[player] = hand().filter((c) => !usedIds.has(c.id));
    if (plan.to >= 0) state.melds[k][plan.to].cards.push(plan.top, ...plan.use);
    else state.melds[k].push(topMeld);
    state.melds[k].push(...extra);
    const rest = state.pile.slice(0, -1);
    const reds = rest.filter(R.isRedThree);
    state.red3[k].push(...reds); // a red three that started the pile goes to whoever takes it, with no replacement
    const taken = rest.filter((c) => !R.isRedThree(c));
    state.hands[player].push(...taken);
    state.drawn = { player, ids: taken.map((c) => c.id) };
    state.pile = [];
    state.frozen = false;
    state.opened[k] = true;
    state.meldedEver[player] = true;
    state.step = 'play';
    state.log.push(`${player} took the discard pile (${rest.length + 1} card${rest.length ? 's' : ''}).`);
    if (!state.hands[player].length) endHand(state, player);
    return;
  }

  if (state.step !== 'play') throw new Error('Draw first: from the stock, or take the discard pile.');

  if (action.type === 'meld') {
    const { melds } = buildGroups(state, player, action.groups);
    if (!melds.length) throw new Error('Pick some cards to meld.');
    if (!state.opened[k]) {
      const need = minimum(state, player);
      const worth = melds.reduce((a, m) => a + R.meldValue(m.cards), 0);
      if (worth < need) throw new Error(`Your side's first meld needs ${need} points. These make ${worth}.`);
    }
    const ids = new Set(melds.flatMap((m) => m.cards.map((c) => c.id)));
    const left = hand().length - ids.size;
    checkLeft(state, player, left, [...state.melds[k], ...melds], melds.some((m) => m.r === 3));
    state.hands[player] = hand().filter((c) => !ids.has(c.id));
    state.melds[k].push(...melds);
    state.opened[k] = true;
    state.meldedEver[player] = true;
    state.log.push(`${player} melded ${melds.map((m) => R.RANK_NAME[m.r].toLowerCase()).join(', ')}.`);
    if (!state.hands[player].length) endHand(state, player);
    return;
  }

  if (action.type === 'add') {
    if (!state.opened[k]) throw new Error('Make your side\'s first meld before adding to melds.');
    const m = state.melds[k][action.meld];
    if (!m) throw new Error("That meld isn't there.");
    const ids = action.cardIds || [];
    const cards = ids.map((id) => hand().find((c) => c.id === id));
    if (!cards.length || cards.some((c) => !c) || new Set(ids).size !== ids.length) throw new Error('Pick cards from your hand to add.');
    const next = R.addTo(m, cards);
    if (!next) throw new Error(m.r === 3 ? "Black threes can't be added to." : `Those don't fit: the meld is ${R.RANK_NAME[m.r].toLowerCase()} and can hold at most ${R.MAX_WILDS} wild cards.`);
    const left = hand().length - cards.length;
    const after = state.melds[k].map((x, i) => (i === action.meld ? next : x));
    checkLeft(state, player, left, after, false);
    state.hands[player] = hand().filter((c) => !ids.includes(c.id));
    state.melds[k][action.meld] = next;
    state.meldedEver[player] = true;
    if (!state.hands[player].length) endHand(state, player);
    return;
  }

  if (action.type === 'discard') {
    const card = hand().find((c) => c.id === action.cardId);
    if (!card) throw new Error("That card isn't in your hand.");
    if (hand().length === 1 && !canGoOut(state, player)) throw new Error(`Your side needs ${state.need === 1 ? 'a canasta' : 'two canastas'} before you can go out.`);
    state.hands[player] = hand().filter((c) => c !== card);
    state.pile.push(card);
    if (R.isWild(card)) { state.frozen = true; state.log.push(`${player} froze the pile with ${describe(card)}.`); }
    else state.log.push(`${player} discarded ${describe(card)}.`);
    state.drawn = null;
    if (!state.hands[player].length) { endHand(state, player); return; }
    nextTurn(state);
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  const k = state.sideOf[player];
  const top = state.pile[state.pile.length - 1] || null;
  let pileOk = false;
  let pileWhy = '';
  if (state.status === 'active' && state.players[state.turn] === player && state.step === 'draw') {
    try { pilePlan(state, player); pileOk = true; } catch (e) { pileWhy = e.message; }
  }
  return {
    type: state.type,
    players: state.players,
    teams: state.teams || null,
    sideOf: state.sideOf,
    handNo: state.handNo,
    dealer: state.players[state.dealer],
    turn: currentPlayer(state),
    step: state.step,
    hand: state.hands[player] || [],
    drawn: state.drawn && state.drawn.player === player ? state.drawn.ids : [],
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    melds: state.melds,
    red3: state.red3,
    opened: Object.fromEntries(state.players.map((p) => [p, !!state.opened[state.sideOf[p]]])),
    minimum: k ? minimum(state, player) : 50,
    need: state.need,
    drawCount: state.drawCount,
    handSize: state.handSize,
    canastas: Object.fromEntries(sides(state).map((s) => [s, canastas(state.melds[s])])),
    discardTop: top,
    pileCount: state.pile.length,
    frozen: state.frozen,
    frozenForMe: state.frozen || (k ? !state.opened[k] : true),
    pileOk,
    pileWhy,
    stockCount: state.stock.length,
    target: state.target,
    decks: state.decks,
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
  return `Hand ${state.handNo + 1}, to ${state.target.toLocaleString('en-US')}. ${sides(state).map((k) => `${k} ${total(state, membersOf(state, k)[0])}`).join(', ')}`;
}
function turnMessage(state) {
  return `Your turn in Canasta, hand ${state.handNo + 1}.`;
}
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, total(state, p)])), lowWins: false });

module.exports = { name: 'Canasta', minPlayers: 2, maxPlayers: 6, sizes: SIZES, teamSizes: [4, 6], teamsFor, create, move, view, summary, turnMessage, currentPlayer, finalScores, buildDeck, SETUP };
