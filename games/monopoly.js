'use strict';
// Monopoly, 2-6 players, the classic US board. House rules for playing apart: a property you don't buy
// stays with the bank (no auction), and an optional round limit ends the game on net worth.
// Turn: roll (doubles roll again; three doubles is jail), buy or pay what you land on, build or mortgage
// whenever it's your turn, then end it. Trades: offer properties and cash to one player; they accept or not.
const crypto = require('crypto');
const ri = (n) => crypto.randomInt(n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// [name, kind, price, group, houseCost, rents...]
const P = (name, price, group, hc, ...rent) => ({ name, kind: 'street', price, group, hc, rent });
const BOARD = [
  { name: 'GO', kind: 'go' }, P('Mediterranean Avenue', 60, 'brown', 50, 2, 10, 30, 90, 160, 250), { name: 'Community Chest', kind: 'chest' }, P('Baltic Avenue', 60, 'brown', 50, 4, 20, 60, 180, 320, 450),
  { name: 'Income Tax', kind: 'tax', amount: 200 }, { name: 'Reading Railroad', kind: 'rail', price: 200 }, P('Oriental Avenue', 100, 'light-blue', 50, 6, 30, 90, 270, 400, 550), { name: 'Chance', kind: 'chance' },
  P('Vermont Avenue', 100, 'light-blue', 50, 6, 30, 90, 270, 400, 550), P('Connecticut Avenue', 120, 'light-blue', 50, 8, 40, 100, 300, 450, 600), { name: 'Jail / Just Visiting', kind: 'jail' },
  P('St. Charles Place', 140, 'pink', 100, 10, 50, 150, 450, 625, 750), { name: 'Electric Company', kind: 'util', price: 150 }, P('States Avenue', 140, 'pink', 100, 10, 50, 150, 450, 625, 750),
  P('Virginia Avenue', 160, 'pink', 100, 12, 60, 180, 500, 700, 900), { name: 'Pennsylvania Railroad', kind: 'rail', price: 200 }, P('St. James Place', 180, 'orange', 100, 14, 70, 200, 550, 750, 950),
  { name: 'Community Chest', kind: 'chest' }, P('Tennessee Avenue', 180, 'orange', 100, 14, 70, 200, 550, 750, 950), P('New York Avenue', 200, 'orange', 100, 16, 80, 220, 600, 800, 1000),
  { name: 'Free Parking', kind: 'free' }, P('Kentucky Avenue', 220, 'red', 150, 18, 90, 250, 700, 875, 1050), { name: 'Chance', kind: 'chance' }, P('Indiana Avenue', 220, 'red', 150, 18, 90, 250, 700, 875, 1050),
  P('Illinois Avenue', 240, 'red', 150, 20, 100, 300, 750, 925, 1100), { name: 'B. & O. Railroad', kind: 'rail', price: 200 }, P('Atlantic Avenue', 260, 'yellow', 150, 22, 110, 330, 800, 975, 1150),
  P('Ventnor Avenue', 260, 'yellow', 150, 22, 110, 330, 800, 975, 1150), { name: 'Water Works', kind: 'util', price: 150 }, P('Marvin Gardens', 280, 'yellow', 150, 24, 120, 360, 850, 1025, 1200),
  { name: 'Go To Jail', kind: 'gotojail' }, P('Pacific Avenue', 300, 'green', 200, 26, 130, 390, 900, 1100, 1275), P('North Carolina Avenue', 300, 'green', 200, 26, 130, 390, 900, 1100, 1275),
  { name: 'Community Chest', kind: 'chest' }, P('Pennsylvania Avenue', 320, 'green', 200, 28, 150, 450, 1000, 1200, 1400), { name: 'Short Line', kind: 'rail', price: 200 }, { name: 'Chance', kind: 'chance' },
  P('Park Place', 350, 'dark-blue', 200, 35, 175, 500, 1100, 1300, 1500), { name: 'Luxury Tax', kind: 'tax', amount: 100 }, P('Boardwalk', 400, 'dark-blue', 200, 50, 200, 600, 1400, 1700, 2000),
];
const GROUPS = {}; BOARD.forEach((sq, i) => { if (sq.kind === 'street') (GROUPS[sq.group] = GROUPS[sq.group] || []).push(i); });
const OWNABLE = BOARD.map((sq, i) => (sq.price ? i : -1)).filter((i) => i >= 0);
const CHANCE = [['Advance to Boardwalk', 'to', 39], ['Advance to GO (collect $200)', 'to', 0], ['Advance to Illinois Avenue', 'to', 24], ['Advance to St. Charles Place', 'to', 11], ['Advance to the nearest Railroad; pay double rent', 'rail'], ['Advance to the nearest Railroad; pay double rent', 'rail'], ['Advance to the nearest Utility; pay 10× dice', 'util'], ['Bank pays you a dividend of $50', 'cash', 50], ['Get Out of Jail Free', 'free'], ['Go back 3 spaces', 'back'], ['Go to Jail', 'jail'], ['Make general repairs: $25 per house, $100 per hotel', 'repairs', 25, 100], ['Speeding fine $15', 'cash', -15], ['Take a trip to Reading Railroad', 'to', 5], ['You have been elected Chairman of the Board: pay each player $50', 'each', -50], ['Your building loan matures: collect $150', 'cash', 150]];
const CHEST = [['Advance to GO (collect $200)', 'to', 0], ['Bank error in your favor: collect $200', 'cash', 200], ["Doctor's fee: pay $50", 'cash', -50], ['From sale of stock you get $50', 'cash', 50], ['Get Out of Jail Free', 'free'], ['Go to Jail', 'jail'], ['Holiday fund matures: receive $100', 'cash', 100], ['Income tax refund: collect $20', 'cash', 20], ["It's your birthday: collect $10 from every player", 'each', 10], ['Life insurance matures: collect $100', 'cash', 100], ['Pay hospital fees of $100', 'cash', -100], ['Pay school fees of $50', 'cash', -50], ['Receive $25 consultancy fee', 'cash', 25], ['Street repairs: $40 per house, $115 per hotel', 'repairs', 40, 115], ['You won second prize in a beauty contest: collect $10', 'cash', 10], ['You inherit $100', 'cash', 100]];
const ROUNDS = ['No limit', '20 rounds', '40 rounds'];
const options = [{ id: 'rounds', label: 'Game length', choices: ROUNDS, default: '40 rounds' }];

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 6) throw new Error('Monopoly is for 2 to 6 players.');
  const rounds = ROUNDS.includes((opts.rules || {}).rounds) ? opts.rules.rounds : '40 rounds';
  return {
    type: 'monopoly', players: [...players], rules: { rounds }, round: 1,
    ps: Object.fromEntries(players.map((p) => [p, { cash: 1500, at: 0, jail: 0, free: 0, out: false }])),
    own: {}, houses: {}, mort: {}, // by square index
    chance: shuffle([...CHANCE.keys()]), chest: shuffle([...CHEST.keys()]),
    turn: 0, phase: 'roll', dice: null, doubles: 0, debt: null, trade: null, card: null,
    status: 'active', winners: [], moveNo: 0, log: [`${players[0]} goes first. Everyone has $1,500.`],
  };
}
const cur = (s) => s.players[s.turn];
const currentPlayer = (s) => (s.status !== 'active' ? null : s.phase === 'trade' ? s.trade.to : cur(s));
const waitingOn = (s) => [currentPlayer(s)].filter(Boolean);
const say = (s, t) => { s.log.push(t); if (s.log.length > 40) s.log.shift(); };
const fullSet = (s, g, p) => GROUPS[g].every((i) => s.own[i] === p);
function rentOf(s, i, diceSum, mult = 1) {
  const sq = BOARD[i]; const o = s.own[i];
  if (sq.kind === 'rail') { const n = [5, 15, 25, 35].filter((k) => s.own[k] === o).length; return 25 * 2 ** (n - 1) * mult; }
  if (sq.kind === 'util') { const both = s.own[12] === o && s.own[28] === o; return diceSum * (mult > 1 ? 10 : both ? 10 : 4); }
  const h = s.houses[i] || 0; if (h) return sq.rent[h];
  return sq.rent[0] * (fullSet(s, sq.group, o) && GROUPS[sq.group].every((k) => !s.mort[k]) ? 2 : 1);
}
function worth(s, p) {
  let w = s.ps[p].cash;
  for (const i of OWNABLE) if (s.own[i] === p) { const sq = BOARD[i]; w += s.mort[i] ? sq.price / 2 : sq.price; w += (s.houses[i] || 0) * (sq.hc || 0); }
  return w;
}
const liquid = (s, p) => { let w = s.ps[p].cash; for (const i of OWNABLE) if (s.own[i] === p) { if (!s.mort[i]) w += BOARD[i].price / 2; w += (s.houses[i] || 0) * (BOARD[i].hc || 0) / 2; } return w; };

function charge(s, p, amount, to, why) {
  // Pay now if you can; otherwise the debt waits while you sell or mortgage (or go bankrupt).
  if (amount <= 0) return;
  if (s.ps[p].cash >= amount) { s.ps[p].cash -= amount; if (to) s.ps[to].cash += amount; say(s, `${p} pays $${amount}${to ? ` to ${to}` : ''}${why ? ` (${why})` : ''}.`); return; }
  s.debt = { from: p, to, amount, why, resume: s.phase }; s.phase = 'debt'; say(s, `${p} owes $${amount}${to ? ` to ${to}` : ''} and needs to raise cash.`);
}
function goJail(s, p) { s.ps[p].at = 10; s.ps[p].jail = 1; s.doubles = 0; say(s, `${p} goes to jail.`); s.phase = 'post'; s.dice = s.dice ? { ...s.dice, d: false } : null; }
function moveTo(s, p, to, passGo = true) { const pl = s.ps[p]; if (passGo && to < pl.at) { pl.cash += 200; say(s, `${p} passes GO and collects $200.`); } pl.at = to; }
function land(s, p, sum, mult = 1) {
  const pl = s.ps[p]; const i = pl.at; const sq = BOARD[i];
  if (sq.kind === 'gotojail') return goJail(s, p);
  if (sq.kind === 'tax') return charge(s, p, sq.amount, null, sq.name);
  if (sq.kind === 'chance' || sq.kind === 'chest') return draw(s, p, sq.kind, sum);
  if (!sq.price) return;
  const o = s.own[i];
  if (o === undefined) { if (pl.cash >= sq.price) { s.phase = 'buy'; } else say(s, `${p} can't afford ${sq.name}.`); return; }
  if (o === p || s.mort[i] || s.ps[o].out) return;
  return charge(s, p, rentOf(s, i, sum, mult), o, `rent on ${sq.name}`);
}
function draw(s, p, deck, sum) {
  const list = deck === 'chance' ? CHANCE : CHEST; const k = s[deck].shift(); const c = list[k];
  if (c[1] !== 'free') s[deck].push(k); s.card = { deck, text: c[0], by: p }; say(s, `${p} draws: ${c[0]}`);
  const pl = s.ps[p];
  switch (c[1]) {
    case 'to': moveTo(s, p, c[2]); return land(s, p, sum);
    case 'rail': { let t = pl.at; do { t = (t + 1) % 40; } while (BOARD[t].kind !== 'rail'); moveTo(s, p, t); return land(s, p, sum, 2); }
    case 'util': { let t = pl.at; do { t = (t + 1) % 40; } while (BOARD[t].kind !== 'util'); moveTo(s, p, t); const r = 2 + ri(6) + ri(6); return land(s, p, r, 2); }
    case 'cash': return c[2] > 0 ? void (pl.cash += c[2]) : charge(s, p, -c[2], null, 'card');
    case 'free': pl.free++; s.freeCards = s.freeCards || []; s.freeCards.push({ p, deck, k }); return;
    case 'back': pl.at = (pl.at + 37) % 40; return land(s, p, sum);
    case 'jail': return goJail(s, p);
    case 'repairs': { let h = 0; let ht = 0; for (const i of OWNABLE) if (s.own[i] === p) { const n = s.houses[i] || 0; if (n === 5) ht++; else h += n; } return charge(s, p, h * c[2] + ht * c[3], null, 'repairs'); }
    case 'each': {
      const others = s.players.filter((q) => q !== p && !s.ps[q].out);
      if (c[2] < 0) return charge(s, p, -c[2] * others.length, null, 'paying each player') || others.forEach((q) => { s.ps[q].cash += -c[2]; });
      for (const q of others) { const amt = Math.min(c[2], s.ps[q].cash); s.ps[q].cash -= amt; pl.cash += amt; } return;
    }
    default:
  }
}
function afterRoll(s, p) { if (s.phase === 'debt' || s.phase === 'buy') return; s.phase = s.dice && s.dice.d && !s.ps[p].jail ? 'roll' : 'post'; }
function bankrupt(s, p) {
  const d = s.debt; const to = d && d.to;
  for (const i of OWNABLE) if (s.own[i] === p) { if (to) { s.own[i] = to; s.houses[i] = 0; } else { delete s.own[i]; delete s.mort[i]; s.houses[i] = 0; } }
  if (to) s.ps[to].cash += s.ps[p].cash; s.ps[p].cash = 0; s.ps[p].out = true; s.debt = null;
  say(s, `${p} is bankrupt${to ? `; everything goes to ${to}` : ''}.`);
  const live = s.players.filter((q) => !s.ps[q].out);
  if (live.length === 1) return end(s);
  if (cur(s) === p) return nextTurn(s);
  s.phase = 'post';
}
function end(s) {
  s.status = 'finished'; const live = s.players.filter((q) => !s.ps[q].out);
  const best = Math.max(...live.map((q) => worth(s, q))); s.winners = live.filter((q) => worth(s, q) === best);
  say(s, live.length === 1 ? `${live[0]} wins Monopoly!` : `Time! ${s.winners.join(' and ')} win${s.winners.length > 1 ? '' : 's'} with $${best} net worth.`);
}
function nextTurn(s) {
  do { s.turn = (s.turn + 1) % s.players.length; if (s.turn === 0) s.round++; } while (s.ps[cur(s)].out);
  const lim = { '20 rounds': 20, '40 rounds': 40 }[s.rules.rounds];
  if (lim && s.round > lim) return end(s);
  s.phase = 'roll'; s.doubles = 0; s.dice = null; s.card = null;
}
const canBuild = (s, p, i) => { const sq = BOARD[i]; if (sq.kind !== 'street' || s.own[i] !== p || !fullSet(s, sq.group, p) || GROUPS[sq.group].some((k) => s.mort[k])) return false; const h = s.houses[i] || 0; return h < 5 && GROUPS[sq.group].every((k) => (s.houses[k] || 0) >= h) && s.ps[p].cash >= sq.hc; };
const canSell = (s, p, i) => { const h = s.houses[i] || 0; return s.own[i] === p && h > 0 && GROUPS[BOARD[i].group].every((k) => (s.houses[k] || 0) <= h); };

function manage(s, p, a) {
  // Build, sell, mortgage, unmortgage: allowed on your turn (and while raising money).
  const i = Number(a.sq); const sq = BOARD[i];
  if (!sq || s.own[i] !== p) throw new Error('That isn\'t yours.');
  if (a.type === 'build') { if (!canBuild(s, p, i)) throw new Error('Build evenly, on a full set with no mortgages, if you can afford it.'); s.houses[i] = (s.houses[i] || 0) + 1; s.ps[p].cash -= sq.hc; say(s, `${p} builds on ${sq.name} (${s.houses[i] === 5 ? 'hotel' : `${s.houses[i]} house${s.houses[i] > 1 ? 's' : ''}`}).`); return; }
  if (a.type === 'sell') { if (!canSell(s, p, i)) throw new Error('Sell evenly, from the most built-up first.'); s.houses[i]--; s.ps[p].cash += sq.hc / 2; say(s, `${p} sells a building on ${sq.name}.`); return; }
  if (a.type === 'mortgage') { if (s.mort[i]) throw new Error('Already mortgaged.'); if (sq.group && GROUPS[sq.group].some((k) => s.houses[k])) throw new Error('Sell the buildings in that set first.'); s.mort[i] = true; s.ps[p].cash += sq.price / 2; say(s, `${p} mortgages ${sq.name}.`); return; }
  if (a.type === 'unmortgage') { const cost = Math.ceil(sq.price * 0.55); if (!s.mort[i]) throw new Error('It isn\'t mortgaged.'); if (s.ps[p].cash < cost) throw new Error(`That takes $${cost}.`); s.mort[i] = false; s.ps[p].cash -= cost; say(s, `${p} pays off the mortgage on ${sq.name}.`); }
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (p !== currentPlayer(s)) throw new Error(`Waiting on ${currentPlayer(s)}.`);
  s.moveNo++; const pl = s.ps[p];
  if (s.phase === 'trade') {
    if (a.type !== 'answer') throw new Error('Accept or decline the trade.');
    const t = s.trade; s.trade = null; s.phase = t.resume;
    if (!a.accept) { say(s, `${p} declines ${t.from}'s trade.`); return; }
    const okOwn = t.give.every((i) => s.own[i] === t.from) && t.get.every((i) => s.own[i] === p) && s.ps[t.from].cash >= t.cash && s.ps[p].cash >= t.ask;
    if (!okOwn) { say(s, 'The trade no longer works.'); return; }
    for (const i of t.give) s.own[i] = p; for (const i of t.get) s.own[i] = t.from;
    s.ps[t.from].cash += t.ask - t.cash; s.ps[p].cash += t.cash - t.ask;
    say(s, `${p} accepts ${t.from}'s trade.`); return;
  }
  if (['build', 'sell', 'mortgage', 'unmortgage'].includes(a.type)) { if (s.phase === 'buy') throw new Error('Buy it or pass first.'); manage(s, p, a); if (s.phase === 'debt' && s.ps[p].cash >= s.debt.amount) { const d = s.debt; s.debt = null; s.phase = 'post'; charge(s, p, d.amount, d.to, d.why); afterRoll(s, p); } return; }
  if (a.type === 'offer') {
    if (s.phase === 'debt' || s.phase === 'buy') throw new Error('Not now.');
    const to = a.to; if (!s.players.includes(to) || to === p || s.ps[to].out) throw new Error('Pick another player.');
    const give = (a.give || []).map(Number); const get = (a.get || []).map(Number); const cash = Math.max(0, Number(a.cash) || 0); const ask = Math.max(0, Number(a.ask) || 0);
    if (give.some((i) => s.own[i] !== p) || get.some((i) => s.own[to] === undefined && s.own[i] !== to) || get.some((i) => s.own[i] !== to)) throw new Error('You can only trade properties you each own.');
    if ([...give, ...get].some((i) => BOARD[i].group && GROUPS[BOARD[i].group].some((k) => s.houses[k]))) throw new Error('Sell buildings before trading those.');
    if (!give.length && !get.length && !cash && !ask) throw new Error('Offer something.'); if (cash > pl.cash) throw new Error('You don\'t have that much.');
    s.trade = { from: p, to, give, get, cash, ask, resume: s.phase }; s.phase = 'trade'; say(s, `${p} offers ${to} a trade.`); return;
  }
  if (s.phase === 'debt') {
    if (a.type !== 'bankrupt') throw new Error(`Raise $${s.debt.amount} by selling or mortgaging, or declare bankruptcy.`);
    if (liquid(s, p) >= s.debt.amount) throw new Error('You can still raise the money — sell or mortgage.');
    return bankrupt(s, p);
  }
  if (s.phase === 'buy') {
    const i = pl.at; const sq = BOARD[i];
    if (a.type === 'buy') { pl.cash -= sq.price; s.own[i] = p; say(s, `${p} buys ${sq.name} for $${sq.price}.`); }
    else if (a.type === 'pass') say(s, `${p} passes on ${sq.name}.`);
    else throw new Error('Buy it or pass.');
    s.phase = 'x'; return afterRoll(s, p);
  }
  if (s.phase === 'roll') {
    if (pl.jail && a.type === 'pay-jail') { if (pl.cash < 50) throw new Error('You need $50.'); pl.cash -= 50; pl.jail = 0; say(s, `${p} pays $50 to leave jail.`); return; }
    if (pl.jail && a.type === 'card-jail') { if (!pl.free) throw new Error('No card.'); pl.free--; const fc = (s.freeCards || []).findIndex((x) => x.p === p); if (fc >= 0) { const c = s.freeCards.splice(fc, 1)[0]; s[c.deck].push(c.k); } pl.jail = 0; say(s, `${p} uses a Get Out of Jail Free card.`); return; }
    if (a.type !== 'roll') throw new Error('Roll the dice.');
    const d1 = 1 + ri(6); const d2 = 1 + ri(6); const dbl = d1 === d2; s.dice = { a: d1, b: d2, d: dbl }; s.card = null;
    if (pl.jail) {
      if (dbl) { pl.jail = 0; say(s, `${p} rolls doubles and walks out of jail.`); s.dice.d = false; }
      else if (pl.jail >= 3) { pl.jail = 0; say(s, `${p} pays $50 after three tries.`); charge(s, p, 50, null, 'jail'); if (s.phase === 'debt') { s.debt.resume = 'post'; return; } }
      else { pl.jail++; say(s, `${p} rolls ${d1}+${d2} and stays in jail.`); s.phase = 'post'; return; }
    } else if (dbl) { s.doubles++; if (s.doubles === 3) return goJail(s, p); }
    moveTo(s, p, (pl.at + d1 + d2) % 40); say(s, `${p} rolls ${d1}+${d2} to ${BOARD[pl.at].name}.`);
    s.phase = 'x'; land(s, p, d1 + d2); return afterRoll(s, p);
  }
  if (s.phase === 'post') { if (a.type !== 'end') throw new Error('End your turn when you\'re ready.'); return nextTurn(s); }
  throw new Error('Not now.');
}
function view(s, p) {
  return {
    type: 'monopoly', players: s.players, turn: currentPlayer(s), current: cur(s), phase: s.phase, dice: s.dice, round: s.round, rules: s.rules, status: s.status, winners: s.winners, moveNo: s.moveNo,
    board: BOARD.map((sq, i) => ({ name: sq.name, kind: sq.kind, price: sq.price || null, group: sq.group || null, hc: sq.hc || null, rent: sq.rent || null, owner: s.own[i] ?? null, houses: s.houses[i] || 0, mort: !!s.mort[i], rentNow: s.own[i] !== undefined ? rentOf(s, i, 7) : null })),
    ps: Object.fromEntries(s.players.map((q) => [q, { ...s.ps[q], worth: worth(s, q), liquid: liquid(s, q) }])),
    canBuild: p ? OWNABLE.filter((i) => canBuild(s, p, i)) : [], canSell: p ? OWNABLE.filter((i) => canSell(s, p, i)) : [],
    debt: s.debt, trade: s.trade, card: s.card, groups: GROUPS, log: s.log.slice(-12),
  };
}
module.exports = {
  name: 'Monopoly', minPlayers: 2, maxPlayers: 6, options, create, move, view, currentPlayer, waitingOn,
  summary: (s) => (s.status === 'finished' ? `${s.winners.join(' and ')} won.` : `Round ${s.round}: ${cur(s)}'s turn.`),
  turnMessage: (s) => (s.phase === 'trade' ? `${s.trade.from} offered you a trade in Monopoly.` : 'Your turn in Monopoly.'),
  finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((q) => [q, s.ps[q].out ? 0 : worth(s, q)])), lowWins: false }),
  BOARD, GROUPS, OWNABLE, rentOf,
};
