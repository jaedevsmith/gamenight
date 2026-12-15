'use strict';
// Splendor, 2 to 4 players. Gems in five colors (white, blue, green, red, black)
// plus gold, which is wild. Three rows of four cards (cheap, middle, costly) are face up.
// On your turn do one thing:
//   take three gems of different colors; or take two of one color (only if that pile has 4+);
//   reserve a card (face up or the top of a deck) and take a gold, keeping up to three reserved;
//   or buy a card from the table or your reserve.
// Every card you own is a permanent gem of its color, a discount on everything after it. Many cards
// are worth points. Patrons (3 points each) come to whoever first owns enough cards in their colors.
// You can hold 10 gems; give back extras. Reach 15 points and the round finishes; most points wins,
// fewest cards breaks a tie. The cards are our own set.
const L = require('./lib');

const COLORS = 5; // 0 white, 1 blue, 2 green, 3 red, 4 black; 5 = gold
const NAMES = ['white', 'blue', 'green', 'red', 'black', 'gold'];
const GOAL = 15;
const TIER1 = [[{ 1: 1, 2: 1, 3: 1, 4: 1 }, 0], [{ 1: 1, 2: 2, 3: 1, 4: 1 }, 0], [{ 1: 2, 2: 2, 4: 1 }, 0], [{ 0: 1, 2: 3, 3: 1 }, 0], [{ 3: 2, 4: 1 }, 0], [{ 1: 2, 4: 2 }, 0], [{ 2: 3 }, 0], [{ 3: 4 }, 1]];
const TIER2 = [[{ 0: 2, 1: 3, 3: 2 }, 1], [{ 2: 3, 3: 2, 4: 3 }, 1], [{ 1: 1, 2: 4, 4: 2 }, 2], [{ 3: 5 }, 2], [{ 0: 3, 2: 5 }, 2], [{ 0: 6 }, 3]];
const TIER3 = [[{ 1: 3, 2: 3, 3: 5, 4: 3 }, 3], [{ 4: 7 }, 4], [{ 0: 3, 3: 6, 4: 3 }, 4], [{ 0: 3, 4: 7 }, 5]];
const PATRONS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]].map(([a, b]) => ({ [a]: 4, [b]: 4 }))
  .concat([[0, 1, 2], [1, 2, 3], [2, 3, 4], [3, 4, 0], [4, 0, 1]].map(([a, b, c]) => ({ [a]: 3, [b]: 3, [c]: 3 })));

function cards() {
  let id = 0;
  const make = (tier, list) => {
    const out = [];
    for (let c = 0; c < COLORS; c++) for (const [pattern, points] of list) {
      const cost = [0, 0, 0, 0, 0];
      for (const [off, n] of Object.entries(pattern)) cost[(c + Number(off)) % COLORS] += n;
      out.push({ id: id++, tier, color: c, points, cost });
    }
    return L.shuffle(out);
  };
  return [make(1, TIER1), make(2, TIER2), make(3, TIER3)];
}

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Splendor is for 2 to 4 players.');
  const n = players.length === 2 ? 4 : players.length === 3 ? 5 : 7;
  const decks = cards();
  const state = {
    type: 'gem-trader', players: [...players], bank: [n, n, n, n, n, 5], decks,
    table: decks.map((d) => d.splice(0, 4)),
    patrons: L.shuffle(PATRONS.map((need, i) => ({ id: i, need }))).slice(0, players.length + 1),
    me: Object.fromEntries(players.map((p) => [p, { gems: [0, 0, 0, 0, 0, 0], cards: [], reserved: [], patrons: [] }])),
    turn: L.rand(players.length), phase: 'play', lastRound: false, last: null, moveNo: 0,
    status: 'active', winners: [], log: [],
  };
  state.first = state.turn;
  state.log.push(`${state.players[state.turn]} goes first.`);
  return state;
}
const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;
const bonus = (m) => { const b = [0, 0, 0, 0, 0]; for (const c of m.cards) b[c.color]++; return b; };
const points = (m) => m.cards.reduce((a, c) => a + c.points, 0) + m.patrons.length * 3;
const held = (m) => m.gems.reduce((a, n) => a + n, 0);
// What a card costs this player: [colored gems to pay..., gold needed], or null if they can't afford it.
function price(m, card) {
  const b = bonus(m);
  const pay = [0, 0, 0, 0, 0, 0];
  let short = 0;
  for (let c = 0; c < COLORS; c++) {
    const need = Math.max(0, card.cost[c] - b[c]);
    pay[c] = Math.min(need, m.gems[c]);
    short += need - pay[c];
  }
  if (short > m.gems[5]) return null;
  pay[5] = short;
  return pay;
}

function afterAction(state, player) {
  const m = state.me[player];
  // Patrons visit (one per turn).
  const b = bonus(m);
  const pat = state.patrons.find((x) => Object.entries(x.need).every(([c, n]) => b[c] >= n));
  if (pat) {
    state.patrons = state.patrons.filter((x) => x !== pat);
    m.patrons.push(pat);
    state.log.push(`A patron visits ${player} (+3).`);
  }
  if (held(m) > 10) { state.phase = 'return'; return; }
  endTurn(state, player);
}
function endTurn(state, player) {
  state.phase = 'play';
  state.moveNo++;
  if (points(state.me[player]) >= GOAL && !state.lastRound) { state.lastRound = true; state.log.push(`${player} reached ${GOAL}. The round finishes.`); }
  state.turn = (state.turn + 1) % state.players.length;
  if (state.lastRound && state.turn === state.first) {
    const score = (p) => points(state.me[p]);
    const best = Math.max(...state.players.map(score));
    let top = state.players.filter((p) => score(p) === best);
    const fewest = Math.min(...top.map((p) => state.me[p].cards.length));
    top = top.filter((p) => state.me[p].cards.length === fewest);
    state.status = 'finished';
    state.winners = top;
    state.log.push(`Game over. ${top.join(' and ')} ${top.length > 1 ? 'tie' : 'wins'} with ${best}.`);
  }
}
function refill(state, tier, slot) {
  const d = state.decks[tier - 1];
  if (d.length) state.table[tier - 1][slot] = d.pop();
  else state.table[tier - 1][slot] = null;
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const m = state.me[player];
  if (state.phase === 'return') {
    if (action.type !== 'return') throw new Error('Give back gems until you have 10.');
    const give = action.gems || [];
    if (give.length !== 6 || give.some((n, c) => !Number.isInteger(n) || n < 0 || n > m.gems[c])) throw new Error('Pick gems you have.');
    if (held(m) - give.reduce((a, n) => a + n, 0) !== 10) throw new Error('Give back exactly enough to get down to 10.');
    give.forEach((n, c) => { m.gems[c] -= n; state.bank[c] += n; });
    return endTurn(state, player);
  }
  if (action.type === 'take') {
    const colors = action.colors || [];
    if (!colors.every((c) => Number.isInteger(c) && c >= 0 && c < COLORS)) throw new Error('Pick gem colors.');
    if (colors.length === 2 && colors[0] === colors[1]) {
      if (state.bank[colors[0]] < 4) throw new Error('You can take two of a color only when the pile has at least 4.');
    } else {
      if (new Set(colors).size !== colors.length) throw new Error('Three different colors, or two of the same.');
      const avail = [0, 1, 2, 3, 4].filter((c) => state.bank[c] > 0).length;
      if (colors.length !== Math.min(3, avail)) throw new Error(avail >= 3 ? 'Take three different colors.' : `Take ${Math.min(3, avail)} different colors.`);
      if (colors.some((c) => state.bank[c] < 1)) throw new Error('That pile is empty.');
    }
    for (const c of colors) { state.bank[c]--; m.gems[c]++; }
    state.last = { player, took: colors };
    state.log.push(`${player} took ${colors.map((c) => NAMES[c]).join(', ')}.`);
    return afterAction(state, player);
  }
  if (action.type === 'reserve') {
    if (m.reserved.length >= 3) throw new Error('You can only hold three reserved cards.');
    let card;
    if (action.slot === 'deck') {
      const d = state.decks[action.tier - 1];
      if (!d || !d.length) throw new Error('That deck is empty.');
      card = d.pop();
    } else {
      card = (state.table[action.tier - 1] || [])[action.slot];
      if (!card) throw new Error('Pick a card on the table.');
      refill(state, action.tier, action.slot);
    }
    m.reserved.push(card);
    if (state.bank[5] > 0) { state.bank[5]--; m.gems[5]++; }
    state.last = { player, reserved: action.slot === 'deck' ? { tier: action.tier } : card };
    state.log.push(`${player} reserved a ${['', 'cheap', 'middle', 'costly'][card.tier]} card.`);
    return afterAction(state, player);
  }
  if (action.type === 'buy') {
    let card;
    let from;
    if (action.reserved !== undefined) { card = m.reserved[action.reserved]; from = 'reserve'; }
    else { card = (state.table[action.tier - 1] || [])[action.slot]; from = 'table'; }
    if (!card) throw new Error('Pick a card.');
    const pay = price(m, card);
    if (!pay) throw new Error("You can't afford that one yet.");
    pay.forEach((n, c) => { m.gems[c] -= n; state.bank[c] += n; });
    if (from === 'reserve') m.reserved.splice(action.reserved, 1);
    else refill(state, action.tier, action.slot);
    m.cards.push(card);
    state.last = { player, bought: card };
    state.log.push(`${player} bought a ${NAMES[card.color]} card${card.points ? ` (${card.points} point${card.points > 1 ? 's' : ''})` : ''}.`);
    return afterAction(state, player);
  }
  throw new Error('Take gems, reserve or buy.');
}

function view(state, player) {
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state), phase: state.phase,
    bank: state.bank, table: state.table, deckCounts: state.decks.map((d) => d.length), patrons: state.patrons,
    me: Object.fromEntries(state.players.map((p) => [p, { ...state.me[p], reserved: p === player ? state.me[p].reserved : state.me[p].reserved.map((c) => ({ tier: c.tier, hidden: true })), bonus: bonus(state.me[p]), points: points(state.me[p]) }])),
    prices: state.status === 'active' ? {
      table: state.table.map((row) => row.map((c) => (c ? price(state.me[player], c) : null))),
      reserved: state.me[player].reserved.map((c) => price(state.me[player], c)),
    } : null,
    goal: GOAL, lastRound: state.lastRound, last: state.last, moveNo: state.moveNo,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : state.players.map((p) => `${p} ${points(state.me[p])}`).join(', '));
const turnMessage = () => 'Your turn in Splendor.';
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, points(state.me[p])])), lowWins: false });

module.exports = { name: 'Splendor', minPlayers: 2, maxPlayers: 4, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, price, bonus, points, NAMES };
