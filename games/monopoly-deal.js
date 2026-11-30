'use strict';
// Monopoly Deal rules engine, 2-5 players. First to three complete property sets of different colors wins.
// Your turn: draw 2 (5 if your hand is empty), play up to 3 cards, discard down to 7.
// Moves on your turn (card = a card id from your hand):
//   { type: 'bank', card }                         money, or an action card used as money
//   { type: 'property', card, color? }             a property; a wildcard needs a color
//   { type: 'move', card, color }                  move a wildcard on your table to another color (free)
//   { type: 'build', card, color }                 house or hotel onto a complete set
//   { type: 'passgo', card }                       draw 2
//   { type: 'birthday', card }                     everyone pays you 2M
//   { type: 'debt', card, target }                 one player pays you 5M
//   { type: 'rent', card, color, target?, doubles? }  two-color rent charges everyone; any-color rent one target
//   { type: 'sly', card, target, take }            steal a property (not from a complete set)
//   { type: 'forced', card, target, take, give }   swap properties (neither from a complete set)
//   { type: 'dealbreaker', card, target, color }   steal a complete set
//   { type: 'end' }  then  { type: 'discard', cards: [ids] } if you hold more than 7
// When an action hits you, the game waits for your answer:
//   { type: 'pay', cards: [ids] }  from your bank and table      { type: 'accept' }  let a steal happen
//   { type: 'sayno', card }        Just Say No (the player who played the action can answer with one too)
// A player with no Just Say No who has to give up everything, or has nothing to give, answers automatically.
const crypto = require('crypto');
const R = require('../public/games/monopoly-deal-rules');

const HAND_MAX = 7;
const PLAYS = 3;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const M = (n) => `${n}M`;
const colorName = (c) => R.COLORS[c].name;

function create(players) {
  if (players.length < 2 || players.length > 5) throw new Error('Monopoly Deal is for 2 to 5 players.');
  const deck = shuffle(R.buildDeck());
  const state = {
    type: 'monopoly-deal',
    players: [...players],
    turn: crypto.randomInt(players.length),
    deck,
    discard: [],
    hands: Object.fromEntries(players.map((p) => [p, deck.splice(0, 5)])),
    banks: Object.fromEntries(players.map((p) => [p, []])),
    sets: Object.fromEntries(players.map((p) => [p, []])),
    plays: 0,
    phase: 'play',
    pending: null,
    lastDrawn: {},
    recent: [], // the last few things that happened, for the screen: { by, text, cards?: [ids] }
    turns: 0,
    status: 'active',
    winners: [],
    scores: null,
    log: [],
  };
  startTurn(state);
  return state;
}

const currentPlayer = (state) => (state.status === 'active' ? state.players[state.turn] : null);

function waitingOn(state) {
  if (state.status !== 'active') return [];
  const p = state.pending;
  if (!p) return [currentPlayer(state)];
  const out = [];
  for (const [t, r] of Object.entries(p.targets)) if (r.stage === 'target') out.push(t);
  if (Object.values(p.targets).some((r) => r.stage === 'actor')) out.push(p.by);
  return out;
}

function note(state, by, text, cards) {
  state.log.push(text);
  state.recent.push({ by, text, cards: cards || [], at: state.log.length });
  if (state.recent.length > 8) state.recent.shift();
}

function drawCards(state, p, n) {
  const got = [];
  for (let k = 0; k < n; k++) {
    if (!state.deck.length) {
      if (!state.discard.length) break;
      state.deck = shuffle(state.discard);
      state.discard = [];
      note(state, null, 'The draw pile ran out; the discards were shuffled in.');
    }
    got.push(state.deck.pop());
  }
  state.hands[p].push(...got);
  state.lastDrawn[p] = got.map((c) => c.id);
  return got.length;
}

const TURN_LIMIT = 600; // a game that somehow stalls ends here: most complete sets wins
function startTurn(state) {
  if (state.turns >= TURN_LIMIT) {
    const n = (q) => R.completeColors(state.sets[q]).length;
    const best = Math.max(...state.players.map(n));
    state.status = 'finished';
    state.winners = state.players.filter((q) => n(q) === best);
    state.scores = Object.fromEntries(state.players.map((q) => [q, n(q)]));
    note(state, null, `That's ${TURN_LIMIT} turns. Most complete sets takes it: ${state.winners.join(' and ')}.`);
    return;
  }
  const p = currentPlayer(state);
  state.plays = 0;
  state.phase = 'play';
  state.turns++;
  drawCards(state, p, state.hands[p].length ? 2 : 5);
}

function nextTurn(state) {
  state.turn = (state.turn + 1) % state.players.length;
  startTurn(state);
}

function checkWin(state, first) {
  const order = [first, ...state.players.filter((p) => p !== first)].filter(Boolean);
  for (const p of order) {
    if (R.completeColors(state.sets[p]).length >= 3) {
      state.status = 'finished';
      state.pending = null;
      state.winners = [p];
      state.scores = Object.fromEntries(state.players.map((q) => [q, R.completeColors(state.sets[q]).length]));
      note(state, p, `${p} has three complete sets and wins!`);
      return true;
    }
  }
  return false;
}

// After a play: maybe the game is over, maybe the turn is.
function afterPlay(state) {
  const me = currentPlayer(state);
  if (checkWin(state, me)) return;
  if (state.pending) return;
  if (state.plays >= PLAYS) endTurn(state);
}
function endTurn(state) {
  const me = currentPlayer(state);
  if (state.hands[me].length > HAND_MAX) { state.phase = 'discard'; return; }
  nextTurn(state);
}

const takeFromHand = (state, p, id) => {
  const i = state.hands[p].findIndex((c) => c.id === id);
  if (i < 0) throw new Error("That card isn't in your hand.");
  return state.hands[p].splice(i, 1)[0];
};
const inHand = (state, p, id) => state.hands[p].find((c) => c.id === id);
const hasNo = (state, p) => state.hands[p].some((c) => c.action === 'justsayno');

// Put a property (or wildcard) on p's table in color c: the first unfinished set of that color, else a new set.
function addProperty(state, p, card, color) {
  if (!card.colors.includes(color)) throw new Error(`That card can't go in ${colorName(color)}.`);
  const sets = state.sets[p];
  let set = sets.find((s) => s.color === color && s.cards.length < R.COLORS[color].size);
  if (!set) { set = { color, cards: [], house: null, hotel: null }; sets.push(set); }
  set.cards.push(card);
}
// Take a card off p's table (from its set). Buildings on a set that's no longer complete go to p's bank.
function removeFromTable(state, p, id) {
  for (const set of state.sets[p]) {
    const i = set.cards.findIndex((c) => c.id === id);
    if (i >= 0) {
      const [card] = set.cards.splice(i, 1);
      tidy(state, p);
      return card;
    }
    if (set.house && set.house.id === id) { const card = set.house; set.house = null; if (set.hotel) { state.banks[p].push(set.hotel); set.hotel = null; } tidy(state, p); return card; }
    if (set.hotel && set.hotel.id === id) { const card = set.hotel; set.hotel = null; tidy(state, p); return card; }
  }
  throw new Error("That card isn't on the table.");
}
function tidy(state, p) {
  for (const set of state.sets[p]) {
    if (!R.isComplete(set) || !set.cards.length) {
      for (const b of ['hotel', 'house']) if (set[b]) { state.banks[p].push(set[b]); set[b] = null; }
    }
  }
  state.sets[p] = state.sets[p].filter((s) => s.cards.length);
}
const findSetOf = (state, p, id) => state.sets[p].find((s) => s.cards.some((c) => c.id === id));
const tableCards = (state, p) => [...state.sets[p].flatMap((s) => [...s.cards, s.house, s.hotel].filter(Boolean))];

function others(state, p) { return state.players.filter((q) => q !== p); }
function checkTarget(state, me, t) {
  if (!state.players.includes(t) || t === me) throw new Error('Pick another player.');
}

// Start an action that other players answer.
function begin(state, me, kind, targets, info) {
  state.pending = { kind, by: me, targets: Object.fromEntries(targets.map((t) => [t, { stage: 'target', nos: 0 }])), ...info };
  for (const t of targets) autoAnswer(state, t);
  settle(state);
}

// Answer for a player who has no real choice: no Just Say No, and either a steal (nothing to decide)
// or a debt where everything they have goes (or they have nothing).
function autoAnswer(state, t) {
  const p = state.pending;
  const r = p.targets[t];
  if (!r || r.stage !== 'target' || hasNo(state, t)) return;
  if (p.kind === 'pay') {
    const payable = [...state.banks[t], ...tableCards(state, t)].filter(R.canPay);
    if (R.cardsValue(payable) <= p.amount) { resolveFor(state, t, payable.map((c) => c.id)); }
  } else resolveFor(state, t, null);
}

function settle(state) {
  const p = state.pending;
  if (!p) return;
  if (Object.values(p.targets).every((r) => r.stage === 'done')) {
    state.pending = null;
    afterPlay(state);
  }
}

function resolveFor(state, t, payIds) {
  const p = state.pending;
  const me = p.by;
  const r = p.targets[t];
  r.stage = 'done';
  if (p.kind === 'pay') {
    const ids = payIds || [];
    const got = [];
    for (const id of ids) {
      const bi = state.banks[t].findIndex((c) => c.id === id);
      const card = bi >= 0 ? state.banks[t].splice(bi, 1)[0] : removeFromTable(state, t, id);
      got.push(card);
      if (card.kind === 'property' || card.kind === 'wild') {
        const color = card.kind === 'property' ? card.color : card.colors.includes(card.placed) ? card.placed : card.colors[0];
        addProperty(state, me, card, color);
      } else state.banks[me].push(card);
    }
    const total = R.cardsValue(got);
    r.paid = total;
    note(state, t, got.length ? `${t} paid ${me} ${M(total)}${got.some((c) => c.kind === 'property' || c.kind === 'wild') ? ` (with ${got.filter((c) => c.kind === 'property' || c.kind === 'wild').map((c) => c.name).join(', ')})` : ''}.` : `${t} had nothing to pay ${me} with.`, got.map((c) => c.id));
  } else if (p.kind === 'sly') {
    const card = removeFromTable(state, t, p.take);
    addProperty(state, me, card, card.kind === 'property' ? card.color : p.color);
    note(state, me, `${me} stole ${card.name} from ${t}.`, [card.id]);
  } else if (p.kind === 'forced') {
    const theirs = removeFromTable(state, t, p.take);
    const mine = removeFromTable(state, me, p.give);
    addProperty(state, me, theirs, theirs.kind === 'property' ? theirs.color : p.takeColor);
    addProperty(state, t, mine, mine.kind === 'property' ? mine.color : p.giveColor);
    note(state, me, `${me} swapped ${mine.name} for ${t}'s ${theirs.name}.`, [theirs.id, mine.id]);
  } else if (p.kind === 'dealbreaker') {
    const i = state.sets[t].findIndex((s) => s.color === p.color && R.isComplete(s));
    const [set] = state.sets[t].splice(i, 1);
    state.sets[me].push(set);
    note(state, me, `${me} took ${t}'s whole ${colorName(set.color)} set!`, [...set.cards, set.house, set.hotel].filter(Boolean).map((c) => c.id));
  }
}

function respond(state, player, action) {
  const p = state.pending;
  const me = p.by;
  if (player === me && action.type !== 'pay') {
    // The player who played the action answers a Just Say No: play one back, or accept it.
    const t = action.target || Object.keys(p.targets).find((x) => p.targets[x].stage === 'actor');
    const r = p.targets[t];
    if (!r || r.stage !== 'actor') throw new Error('Nothing to answer right now.');
    if (action.type === 'sayno') {
      const card = inHand(state, me, action.card);
      if (!card || card.action !== 'justsayno') throw new Error("You don't have that Just Say No.");
      state.discard.push(takeFromHand(state, me, card.id));
      r.stage = 'target';
      r.nos++;
      note(state, me, `${me} said "Just Say No!" right back to ${t}.`, [card.id]);
      autoAnswer(state, t);
    } else if (action.type === 'accept') {
      r.stage = 'done';
      r.blocked = true;
      note(state, me, `${t}'s Just Say No stands.`);
    } else throw new Error('Play a Just Say No or accept it.');
    return settle(state);
  }
  const r = p.targets[player];
  if (!r || r.stage !== 'target') throw new Error(`It's not your move. Waiting on ${waitingOn(state).join(' and ')}.`);
  if (action.type === 'sayno') {
    const card = inHand(state, player, action.card);
    if (!card || card.action !== 'justsayno') throw new Error("You don't have that Just Say No.");
    state.discard.push(takeFromHand(state, player, card.id));
    r.nos++;
    note(state, player, `${player} said "Just Say No!"`, [card.id]);
    if (hasNo(state, me)) r.stage = 'actor';
    else { r.stage = 'done'; r.blocked = true; }
    return settle(state);
  }
  if (p.kind === 'pay') {
    if (action.type !== 'pay') throw new Error(`Pay ${me} ${M(p.amount)}${hasNo(state, player) ? ', or say no' : ''}.`);
    const ids = Array.isArray(action.cards) ? [...new Set(action.cards)] : [];
    const mine = new Map([...state.banks[player], ...tableCards(state, player)].map((c) => [c.id, c]));
    const cards = ids.map((id) => mine.get(id));
    if (cards.some((c) => !c)) throw new Error('You can only pay with cards in your bank or on your table.');
    if (cards.some((c) => !R.canPay(c))) throw new Error("The any-color wildcard is worth nothing and can't pay a debt.");
    const all = [...mine.values()].filter(R.canPay);
    const total = R.cardsValue(cards);
    if (total < p.amount && total < R.cardsValue(all)) throw new Error(`That's ${M(total)}. You owe ${M(p.amount)}${R.cardsValue(all) < p.amount ? ', so everything you have has to go' : ''}.`);
    // A house can't go out from under its hotel.
    for (const s of state.sets[player]) if (s.house && s.hotel && ids.includes(s.house.id) && !ids.includes(s.hotel.id)) throw new Error('Pay the hotel before the house under it.');
    resolveFor(state, player, ids);
    return settle(state);
  }
  if (action.type !== 'accept') throw new Error('Accept it, or say no.');
  resolveFor(state, player, null);
  settle(state);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (!action || typeof action !== 'object') throw new Error('Bad move.');
  if (state.pending) {
    if (!waitingOn(state).includes(player)) throw new Error(`Waiting on ${waitingOn(state).join(' and ')}.`);
    return respond(state, player, action);
  }
  const me = currentPlayer(state);
  if (player !== me) throw new Error(`It's ${me}'s turn.`);

  if (state.phase === 'discard') {
    if (action.type !== 'discard') throw new Error(`Discard down to ${HAND_MAX} first.`);
    const ids = Array.isArray(action.cards) ? [...new Set(action.cards)] : [];
    const need = state.hands[me].length - HAND_MAX;
    if (ids.length !== need) throw new Error(`Pick ${need} card${need === 1 ? '' : 's'} to discard.`);
    for (const id of ids) state.discard.push(takeFromHand(state, me, id));
    note(state, me, `${me} discarded ${ids.length}.`);
    return nextTurn(state);
  }
  if (action.type === 'end') { note(state, me, `${me} ended the turn${state.plays < PLAYS ? ` after ${state.plays} play${state.plays === 1 ? '' : 's'}` : ''}.`); return endTurn(state); }
  if (action.type === 'move') {
    const set = findSetOf(state, me, action.card);
    const card = set && set.cards.find((c) => c.id === action.card);
    if (!card || card.kind !== 'wild') throw new Error('Only wildcards on your table can be moved.');
    if (!card.colors.includes(action.color)) throw new Error(`That wildcard can't be ${colorName(action.color)}.`);
    if (action.color === set.color) return;
    if (R.isComplete(set) && (set.house || set.hotel)) throw new Error('That set has buildings on it. Leave it complete.');
    set.cards.splice(set.cards.indexOf(card), 1);
    tidy(state, me);
    card.placed = action.color;
    addProperty(state, me, card, action.color);
    if (checkWin(state, me)) return;
    return;
  }
  if (state.plays >= PLAYS) throw new Error(`You've used your ${PLAYS} plays. End your turn.`);
  const card = inHand(state, me, action.card);
  if (!card) throw new Error("That card isn't in your hand.");

  const spend = (extra = []) => {
    takeFromHand(state, me, card.id);
    for (const c of extra) takeFromHand(state, me, c.id);
    state.plays += 1 + extra.length;
  };

  switch (action.type) {
    case 'bank': {
      if (card.kind === 'property' || card.kind === 'wild') throw new Error("Properties can't go in the bank.");
      spend();
      state.banks[me].push(card);
      note(state, me, `${me} banked ${card.kind === 'money' ? M(card.value) : `${card.name} (${M(card.value)})`}.`, [card.id]);
      return afterPlay(state);
    }
    case 'property': {
      if (card.kind !== 'property' && card.kind !== 'wild') throw new Error("That's not a property.");
      const color = card.kind === 'property' ? card.color : action.color;
      if (!color || !card.colors.includes(color)) throw new Error('Pick a color for the wildcard.');
      spend();
      if (card.kind === 'wild') card.placed = color;
      addProperty(state, me, card, color);
      note(state, me, `${me} put down ${card.kind === 'wild' ? `a wildcard as ${colorName(color)}` : card.name}.`, [card.id]);
      return afterPlay(state);
    }
    case 'build': {
      if (card.action !== 'house' && card.action !== 'hotel') throw new Error("That's not a house or hotel.");
      if (R.noBuildings(action.color)) throw new Error("Railroads and utilities can't have buildings.");
      const set = state.sets[me].find((s) => s.color === action.color && R.isComplete(s) && (card.action === 'house' ? !s.house : s.house && !s.hotel));
      if (!set) throw new Error(card.action === 'house' ? `You need a complete ${colorName(action.color)} set without a house.` : `You need a complete ${colorName(action.color)} set with a house and no hotel.`);
      spend();
      set[card.action] = card;
      note(state, me, `${me} built a ${card.action} on ${colorName(action.color)}.`, [card.id]);
      return afterPlay(state);
    }
  }
  if (card.kind !== 'action' && card.kind !== 'rent') throw new Error("That card can't be played that way.");

  if (action.type === 'passgo') {
    if (card.action !== 'passgo') throw new Error("That's not Pass Go.");
    spend();
    state.discard.push(card);
    const n = drawCards(state, me, 2);
    note(state, me, `${me} passed Go and drew ${n}.`, [card.id]);
    return afterPlay(state);
  }
  if (action.type === 'birthday') {
    if (card.action !== 'birthday') throw new Error("That's not It's My Birthday.");
    spend();
    state.discard.push(card);
    note(state, me, `It's ${me}'s birthday! Everyone pays ${M(2)}.`, [card.id]);
    return begin(state, me, 'pay', others(state, me), { amount: 2, label: "It's My Birthday", card: card.id });
  }
  if (action.type === 'debt') {
    if (card.action !== 'debtcollector') throw new Error("That's not Debt Collector.");
    checkTarget(state, me, action.target);
    spend();
    state.discard.push(card);
    note(state, me, `${me} sent the Debt Collector after ${action.target}: ${M(5)}.`, [card.id]);
    return begin(state, me, 'pay', [action.target], { amount: 5, label: 'Debt Collector', card: card.id });
  }
  if (action.type === 'rent') {
    if (card.kind !== 'rent') throw new Error("That's not a rent card.");
    if (!card.colors.includes(action.color)) throw new Error(`That rent card doesn't cover ${colorName(action.color)}.`);
    const mySets = state.sets[me].filter((s) => s.color === action.color);
    if (!mySets.length) throw new Error(`You don't have any ${colorName(action.color)} properties to charge rent on.`);
    const wild = card.colors.length > 2;
    if (wild) checkTarget(state, me, action.target);
    const doubles = (Array.isArray(action.doubles) ? [...new Set(action.doubles)] : []).map((id) => inHand(state, me, id));
    if (doubles.some((d) => !d || d.action !== 'doublerent')) throw new Error("Those aren't Double the Rent cards from your hand.");
    if (state.plays + 1 + doubles.length > PLAYS) throw new Error(`That's more than your ${PLAYS} plays.`);
    const base = Math.max(...mySets.map(R.rentFor));
    const amount = base * 2 ** doubles.length;
    spend(doubles);
    state.discard.push(card, ...doubles);
    const targets = wild ? [action.target] : others(state, me);
    note(state, me, `${me} charged ${wild ? action.target : 'everyone'} ${M(amount)} rent on ${colorName(action.color)}${doubles.length ? ` (doubled${doubles.length > 1 ? ' twice' : ''})` : ''}.`, [card.id, ...doubles.map((d) => d.id)]);
    return begin(state, me, 'pay', targets, { amount, label: `Rent on ${colorName(action.color)}`, card: card.id });
  }
  if (action.type === 'sly' || action.type === 'forced') {
    const want = action.type === 'sly' ? 'slydeal' : 'forceddeal';
    if (card.action !== want) throw new Error(`That's not ${R.ACTIONS[want].name}.`);
    checkTarget(state, me, action.target);
    const tset = findSetOf(state, action.target, action.take);
    if (!tset) throw new Error(`Pick one of ${action.target}'s properties.`);
    if (R.isComplete(tset)) throw new Error("You can't take a property out of a complete set.");
    const takeCard = tset.cards.find((c) => c.id === action.take);
    let info = { take: action.take, color: tset.color };
    if (action.type === 'forced') {
      const gset = findSetOf(state, me, action.give);
      if (!gset) throw new Error('Pick one of your properties to give.');
      if (R.isComplete(gset)) throw new Error("You can't give a property out of a complete set.");
      info = { take: action.take, takeColor: tset.color, give: action.give, giveColor: gset.color };
    }
    spend();
    state.discard.push(card);
    note(state, me, action.type === 'sly' ? `${me} played Sly Deal on ${action.target}'s ${takeCard.name}.` : `${me} played Forced Deal on ${action.target}'s ${takeCard.name}.`, [card.id]);
    return begin(state, me, action.type, [action.target], { label: R.ACTIONS[want].name, card: card.id, ...info });
  }
  if (action.type === 'dealbreaker') {
    if (card.action !== 'dealbreaker') throw new Error("That's not Deal Breaker.");
    checkTarget(state, me, action.target);
    if (!state.sets[action.target].some((s) => s.color === action.color && R.isComplete(s))) throw new Error(`${action.target} doesn't have a complete ${colorName(action.color)} set.`);
    spend();
    state.discard.push(card);
    note(state, me, `${me} played Deal Breaker on ${action.target}'s ${colorName(action.color)} set!`, [card.id]);
    return begin(state, me, 'dealbreaker', [action.target], { label: 'Deal Breaker', card: card.id, color: action.color });
  }
  throw new Error('Unknown move.');
}

const pub = (c) => (c ? { ...c } : null);
function view(state, player) {
  const seated = state.players.includes(player);
  const p = state.pending;
  return {
    type: state.type,
    players: state.players,
    turn: currentPlayer(state),
    waitingOn: waitingOn(state),
    phase: state.phase,
    playsLeft: PLAYS - state.plays,
    hand: seated ? state.hands[player] : [],
    handCounts: Object.fromEntries(state.players.map((q) => [q, state.hands[q].length])),
    banks: state.banks,
    sets: Object.fromEntries(state.players.map((q) => [q, state.sets[q].map((s) => ({ color: s.color, cards: s.cards.map(pub), house: pub(s.house), hotel: pub(s.hotel), complete: R.isComplete(s), rent: R.rentFor(s) }))])),
    complete: Object.fromEntries(state.players.map((q) => [q, R.completeColors(state.sets[q])])),
    deckCount: state.deck.length,
    discardTop: state.discard[state.discard.length - 1] || null,
    pending: p ? { kind: p.kind, by: p.by, label: p.label, amount: p.amount, color: p.color, take: p.take, give: p.give, card: p.card, targets: p.targets } : null,
    lastDrawn: (seated && state.lastDrawn[player]) || [],
    recent: state.recent,
    handMax: HAND_MAX,
    status: state.status,
    winners: state.winners,
    scores: state.scores,
    log: state.log.slice(-10),
  };
}

function summary(state) {
  if (state.status === 'finished') return `Finished. ${state.winners[0]} won.`;
  return state.players.map((p) => `${p} ${R.completeColors(state.sets[p]).length} set${R.completeColors(state.sets[p]).length === 1 ? '' : 's'}`).join(', ') + '.';
}
function turnMessage(state) {
  const last = state.log[state.log.length - 1];
  return `${last ? `${last} ` : ''}Your move in Monopoly Deal.`;
}
const finalScores = (state) => ({ scores: state.scores, lowWins: false });

module.exports = { name: 'Monopoly Deal', minPlayers: 2, maxPlayers: 5, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, HAND_MAX, PLAYS };
