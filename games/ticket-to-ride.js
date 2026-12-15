'use strict';
// Ticket to Ride (USA), 2-5 players. On your turn: draw two train cards (a face-up locomotive counts as
// both), claim a route with a set of matching cards, or draw destination tickets. Complete tickets for
// their points (missed ones count against you). When someone is down to two trains or fewer, everyone
// gets one last turn. Longest continuous route: +10.
const crypto = require('crypto');
const ri = (n) => crypto.randomInt(n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'pink', 'white', 'black'];
const CITY = { Vancouver: [7, 8], Seattle: [7, 14], Portland: [5, 20], 'San Francisco': [4, 44], 'Los Angeles': [9, 57], Calgary: [18, 7], Helena: [27, 21], 'Salt Lake City': [20, 36], 'Las Vegas': [15, 50], Phoenix: [20, 60], 'El Paso': [32, 65], 'Santa Fe': [34, 51], Denver: [34, 40], Winnipeg: [41, 9], Duluth: [54, 20], Omaha: [52, 34], 'Kansas City': [55, 41], 'Oklahoma City': [52, 51], Dallas: [55, 63], Houston: [60, 69], 'Sault St. Marie': [66, 13], Chicago: [66, 30], 'Saint Louis': [63, 41], 'Little Rock': [61, 53], 'New Orleans': [68, 69], Toronto: [76, 16], Pittsburgh: [78, 29], Nashville: [72, 47], Atlanta: [78, 54], Miami: [88, 76], Charleston: [86, 54], Raleigh: [84, 44], Washington: [88, 35], 'New York': [88, 24], Boston: [93, 13], Montreal: [84, 7] };
const R = (a, b, len, ...colors) => colors.map((c) => ({ a, b, len, color: c }));
const ROUTES = [
  ...R('Vancouver', 'Seattle', 1, 'gray', 'gray'), ...R('Vancouver', 'Calgary', 3, 'gray'), ...R('Seattle', 'Calgary', 4, 'gray'), ...R('Seattle', 'Helena', 6, 'yellow'), ...R('Seattle', 'Portland', 1, 'gray', 'gray'),
  ...R('Portland', 'San Francisco', 5, 'green', 'pink'), ...R('Portland', 'Salt Lake City', 6, 'blue'), ...R('San Francisco', 'Salt Lake City', 5, 'orange', 'white'), ...R('San Francisco', 'Los Angeles', 3, 'yellow', 'pink'),
  ...R('Los Angeles', 'Las Vegas', 2, 'gray'), ...R('Los Angeles', 'Phoenix', 3, 'gray'), ...R('Los Angeles', 'El Paso', 6, 'black'), ...R('Las Vegas', 'Salt Lake City', 3, 'orange'), ...R('Phoenix', 'Denver', 5, 'white'),
  ...R('Phoenix', 'Santa Fe', 3, 'gray'), ...R('Phoenix', 'El Paso', 3, 'gray'), ...R('Calgary', 'Helena', 4, 'gray'), ...R('Calgary', 'Winnipeg', 6, 'white'), ...R('Helena', 'Winnipeg', 4, 'blue'), ...R('Helena', 'Duluth', 6, 'orange'),
  ...R('Helena', 'Omaha', 5, 'red'), ...R('Helena', 'Denver', 4, 'green'), ...R('Helena', 'Salt Lake City', 3, 'pink'), ...R('Salt Lake City', 'Denver', 3, 'red', 'yellow'), ...R('Denver', 'Santa Fe', 2, 'gray'),
  ...R('Denver', 'Kansas City', 4, 'black', 'orange'), ...R('Denver', 'Omaha', 4, 'pink'), ...R('Denver', 'Oklahoma City', 4, 'red'), ...R('Santa Fe', 'El Paso', 2, 'gray'), ...R('Santa Fe', 'Oklahoma City', 3, 'blue'),
  ...R('El Paso', 'Oklahoma City', 5, 'yellow'), ...R('El Paso', 'Dallas', 4, 'red'), ...R('El Paso', 'Houston', 6, 'green'), ...R('Winnipeg', 'Duluth', 4, 'black'), ...R('Winnipeg', 'Sault St. Marie', 6, 'gray'),
  ...R('Duluth', 'Sault St. Marie', 3, 'gray'), ...R('Duluth', 'Toronto', 6, 'pink'), ...R('Duluth', 'Chicago', 3, 'red'), ...R('Duluth', 'Omaha', 2, 'gray', 'gray'), ...R('Omaha', 'Chicago', 4, 'blue'), ...R('Omaha', 'Kansas City', 1, 'gray', 'gray'),
  ...R('Kansas City', 'Saint Louis', 2, 'blue', 'pink'), ...R('Kansas City', 'Oklahoma City', 2, 'gray', 'gray'), ...R('Oklahoma City', 'Little Rock', 2, 'gray'), ...R('Oklahoma City', 'Dallas', 2, 'gray', 'gray'), ...R('Dallas', 'Little Rock', 2, 'gray'),
  ...R('Dallas', 'Houston', 1, 'gray', 'gray'), ...R('Houston', 'New Orleans', 2, 'gray'), ...R('Little Rock', 'Saint Louis', 2, 'gray'), ...R('Little Rock', 'Nashville', 3, 'white'), ...R('Little Rock', 'New Orleans', 3, 'green'),
  ...R('New Orleans', 'Atlanta', 4, 'yellow', 'orange'), ...R('New Orleans', 'Miami', 6, 'red'), ...R('Saint Louis', 'Chicago', 2, 'green', 'white'), ...R('Saint Louis', 'Pittsburgh', 5, 'green'), ...R('Saint Louis', 'Nashville', 2, 'gray'),
  ...R('Chicago', 'Pittsburgh', 3, 'orange', 'black'), ...R('Chicago', 'Toronto', 4, 'white'), ...R('Sault St. Marie', 'Toronto', 2, 'gray'), ...R('Sault St. Marie', 'Montreal', 5, 'black'), ...R('Toronto', 'Montreal', 3, 'gray'),
  ...R('Toronto', 'Pittsburgh', 2, 'gray'), ...R('Montreal', 'Boston', 2, 'gray', 'gray'), ...R('Montreal', 'New York', 3, 'blue'), ...R('Boston', 'New York', 2, 'yellow', 'red'), ...R('New York', 'Pittsburgh', 2, 'white', 'green'),
  ...R('New York', 'Washington', 2, 'orange', 'black'), ...R('Pittsburgh', 'Washington', 2, 'gray'), ...R('Pittsburgh', 'Raleigh', 2, 'gray'), ...R('Pittsburgh', 'Nashville', 4, 'yellow'), ...R('Washington', 'Raleigh', 2, 'gray', 'gray'),
  ...R('Raleigh', 'Nashville', 3, 'black'), ...R('Raleigh', 'Atlanta', 2, 'gray', 'gray'), ...R('Raleigh', 'Charleston', 2, 'gray'), ...R('Nashville', 'Atlanta', 1, 'gray'), ...R('Atlanta', 'Charleston', 2, 'gray'), ...R('Atlanta', 'Miami', 5, 'blue'), ...R('Charleston', 'Miami', 4, 'pink'),
].map((r, i) => ({ ...r, id: i }));
const TICKETS = [['Denver', 'El Paso', 4], ['Kansas City', 'Houston', 5], ['New York', 'Atlanta', 6], ['Chicago', 'New Orleans', 7], ['Calgary', 'Salt Lake City', 7], ['Helena', 'Los Angeles', 8], ['Duluth', 'Houston', 8], ['Sault St. Marie', 'Nashville', 8], ['Montreal', 'Atlanta', 9], ['Sault St. Marie', 'Oklahoma City', 9], ['Seattle', 'Los Angeles', 9], ['Chicago', 'Santa Fe', 9], ['Duluth', 'El Paso', 10], ['Toronto', 'Miami', 10], ['Portland', 'Phoenix', 11], ['Dallas', 'New York', 11], ['Denver', 'Pittsburgh', 11], ['Winnipeg', 'Little Rock', 11], ['Winnipeg', 'Houston', 12], ['Boston', 'Miami', 12], ['Vancouver', 'Santa Fe', 13], ['Calgary', 'Phoenix', 13], ['Montreal', 'New Orleans', 13], ['Los Angeles', 'Chicago', 16], ['San Francisco', 'Atlanta', 17], ['Portland', 'Nashville', 17], ['Vancouver', 'Montreal', 20], ['Los Angeles', 'Miami', 20], ['Los Angeles', 'New York', 21], ['Seattle', 'New York', 22]].map(([a, b, pts], i) => ({ id: i, a, b, pts }));
const POINTS = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15 };

function create(players) {
  if (players.length < 2 || players.length > 5) throw new Error('Ticket to Ride is for 2 to 5 players.');
  const deck = shuffle([...COLORS.flatMap((c) => Array(12).fill(c)), ...Array(14).fill('loco')]);
  const tix = shuffle(TICKETS.map((t) => t.id));
  const ps = Object.fromEntries(players.map((p) => [p, { cards: deck.splice(0, 4), tickets: [], offer: tix.splice(0, 3), trains: 45, routes: [] }]));
  const s = { type: 'ticket-to-ride', players: [...players], ps, deck, discard: [], market: [], tix, claimed: {}, turn: 0, phase: 'setup', drew: 0, lastRound: null, status: 'active', winners: [], moveNo: 0, log: ['Everyone keeps at least two of their three destination tickets.'] };
  refill(s); return s;
}
function draw1(s) { if (!s.deck.length) { s.deck = shuffle(s.discard); s.discard = []; } return s.deck.pop(); }
function refill(s) {
  for (let tries = 0; tries < 5; tries++) {
    while (s.market.length < 5 && (s.deck.length || s.discard.length)) s.market.push(draw1(s));
    if (s.market.filter((c) => c === 'loco').length < 3) return;
    s.discard.push(...s.market); s.market = [];
  }
}
const cur = (s) => s.players[s.turn];
function waitingOn(s) { if (s.status !== 'active') return []; if (s.phase === 'setup') return s.players.filter((p) => s.ps[p].offer.length); return [cur(s)]; }
const currentPlayer = (s) => waitingOn(s)[0] || null;
const say = (s, t) => { s.log.push(t); if (s.log.length > 30) s.log.shift(); };
const doubleBlocked = (s, r, p) => { const twin = ROUTES.find((x) => x.id !== r.id && x.a === r.a && x.b === r.b); if (!twin || s.claimed[twin.id] === undefined) return false; return s.claimed[twin.id] === p || s.players.length <= 3; };
function connectedPair(s, p, a, b) { const adj = {}; for (const id of s.ps[p].routes) { const r = ROUTES[id]; (adj[r.a] = adj[r.a] || []).push(r.b); (adj[r.b] = adj[r.b] || []).push(r.a); } const seen = new Set([a]); const q = [a]; while (q.length) { const x = q.shift(); if (x === b) return true; for (const y of adj[x] || []) if (!seen.has(y)) { seen.add(y); q.push(y); } } return false; }
function longest(s, p) {
  const edges = s.ps[p].routes.map((id) => ROUTES[id]); let best = 0; const used = new Set();
  const dfs = (city, len) => { best = Math.max(best, len); edges.forEach((e, k) => { if (used.has(k) || (e.a !== city && e.b !== city)) return; used.add(k); dfs(e.a === city ? e.b : e.a, len + e.len); used.delete(k); }); };
  for (const c of new Set(edges.flatMap((e) => [e.a, e.b]))) dfs(c, 0);
  return best;
}
function scoreOf(s, p, final) {
  const pl = s.ps[p]; let pts = pl.routes.reduce((n, id) => n + POINTS[ROUTES[id].len], 0);
  for (const t of pl.tickets.map((i) => TICKETS[i])) pts += connectedPair(s, p, t.a, t.b) ? t.pts : final ? -t.pts : 0;
  return pts;
}
function endTurn(s) {
  const p = cur(s);
  if (s.remaining !== undefined) { s.remaining--; if (s.remaining <= 0) return finish(s); }
  else if (s.ps[p].trains <= 2) { s.lastRound = s.turn; s.remaining = s.players.length; say(s, `${p} is down to ${s.ps[p].trains} trains — everyone gets one last turn.`); }
  s.turn = (s.turn + 1) % s.players.length; s.phase = 'turn'; s.drew = 0;
}
function finish(s) {
  s.status = 'finished'; const lens = Object.fromEntries(s.players.map((p) => [p, longest(s, p)])); const top = Math.max(...Object.values(lens));
  s.final = Object.fromEntries(s.players.map((p) => [p, scoreOf(s, p, true) + (lens[p] === top && top > 0 ? 10 : 0)])); s.longest = s.players.filter((p) => lens[p] === top);
  const best = Math.max(...Object.values(s.final)); s.winners = s.players.filter((p) => s.final[p] === best);
  say(s, `Final: ${s.players.map((p) => `${p} ${s.final[p]}`).join(', ')}. Longest route: ${s.longest.join(' and ')}.`);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (!waitingOn(s).includes(p)) throw new Error('Not your move.');
  const pl = s.ps[p]; s.moveNo++;
  if (s.phase === 'setup' || s.phase === 'tickets') {
    if (a.type !== 'keep') throw new Error('Choose which tickets to keep.');
    const keep = (a.ids || []).map(Number).filter((id) => pl.offer.includes(id)); const min = s.phase === 'setup' ? 2 : 1;
    if (keep.length < Math.min(min, pl.offer.length)) throw new Error(`Keep at least ${min}.`);
    pl.tickets.push(...keep); s.tix.push(...pl.offer.filter((id) => !keep.includes(id))); pl.offer = [];
    if (s.phase === 'setup') { if (s.players.every((q) => !s.ps[q].offer.length)) { s.phase = 'turn'; say(s, `${s.players[0]} goes first.`); } return; }
    say(s, `${p} keeps ${keep.length} new ticket${keep.length > 1 ? 's' : ''}.`); return endTurn(s);
  }
  if (a.type === 'draw') {
    if (s.phase !== 'turn' && s.phase !== 'draw2') throw new Error('Not now.');
    let c;
    if (a.from === 'deck') { if (!s.deck.length && !s.discard.length) throw new Error('The deck is empty.'); c = draw1(s); }
    else { const i = Number(a.from); c = s.market[i]; if (!c) throw new Error('Pick a card.'); if (c === 'loco' && s.phase === 'draw2') throw new Error('A face-up locomotive has to be your only draw.'); s.market.splice(i, 1); refill(s); }
    pl.cards.push(c);
    if (s.phase === 'turn' && !(c === 'loco' && a.from !== 'deck')) { s.phase = 'draw2'; if (!s.deck.length && !s.discard.length && !s.market.length) endTurn(s); return; }
    say(s, `${p} draws train cards.`); return endTurn(s);
  }
  if (s.phase !== 'turn') throw new Error('Draw your second card.');
  if (a.type === 'tickets') { if (s.tix.length === 0) throw new Error('No tickets left.'); pl.offer = s.tix.splice(0, 3); s.phase = 'tickets'; return; }
  if (a.type === 'claim') {
    const r = ROUTES[Number(a.route)]; if (!r || s.claimed[r.id] !== undefined) throw new Error('That route is taken.');
    if (doubleBlocked(s, r, p)) throw new Error(s.players.length <= 3 ? 'With 2 or 3 players only one of a double route can be used.' : 'You can\'t take both sides of a double route.');
    if (pl.trains < r.len) throw new Error('Not enough trains.');
    const color = r.color === 'gray' ? a.color : r.color; if (!COLORS.includes(color)) throw new Error('Pick a color to pay with.');
    const have = pl.cards.filter((c) => c === color).length; const locos = pl.cards.filter((c) => c === 'loco').length;
    const useC = Math.min(have, r.len); const useL = r.len - useC; if (useL > locos) throw new Error(`You need ${r.len} ${color} cards (locomotives are wild).`);
    for (let k = 0; k < useC; k++) pl.cards.splice(pl.cards.indexOf(color), 1); for (let k = 0; k < useL; k++) pl.cards.splice(pl.cards.indexOf('loco'), 1);
    s.discard.push(...Array(useC).fill(color), ...Array(useL).fill('loco'));
    s.claimed[r.id] = p; pl.routes.push(r.id); pl.trains -= r.len; say(s, `${p} claims ${r.a}–${r.b} (${r.len}).`); return endTurn(s);
  }
  throw new Error('Draw cards, claim a route or take tickets.');
}
function view(s, p) {
  const me = s.players.includes(p) ? p : null; const over = s.status !== 'active';
  return {
    type: 'ticket-to-ride', players: s.players, turn: currentPlayer(s), current: cur(s), phase: s.phase, status: s.status, winners: s.winners, moveNo: s.moveNo, lastRound: s.lastRound !== null,
    cities: CITY, routes: ROUTES.map((r) => ({ ...r, owner: s.claimed[r.id] ?? null, blocked: me && s.claimed[r.id] === undefined ? doubleBlocked(s, r, me) : false })),
    market: s.market, deck: s.deck.length + s.discard.length, ticketsLeft: s.tix.length,
    cards: me ? s.ps[me].cards.slice().sort() : [], tickets: me ? s.ps[me].tickets.map((i) => ({ ...TICKETS[i], done: connectedPair(s, me, TICKETS[i].a, TICKETS[i].b) })) : [], offer: me ? s.ps[me].offer.map((i) => TICKETS[i]) : [],
    seats: Object.fromEntries(s.players.map((q) => [q, { trains: s.ps[q].trains, cards: s.ps[q].cards.length, tickets: s.ps[q].tickets.length, score: over ? s.final[q] : scoreOf(s, q, false), longest: over && s.longest.includes(q), done: over ? s.ps[q].tickets.map((i) => ({ ...TICKETS[i], done: connectedPair(s, q, TICKETS[i].a, TICKETS[i].b) })) : null }])),
    log: s.log.slice(-10),
  };
}
module.exports = {
  name: 'Ticket to Ride', minPlayers: 2, maxPlayers: 5, create, move, view, waitingOn, currentPlayer,
  summary: (s) => (s.status === 'finished' ? `${s.winners.join(' and ')} won.` : `${cur(s)}'s turn.`),
  turnMessage: () => 'Your turn in Ticket to Ride.',
  finalScores: (s) => ({ scores: s.final || Object.fromEntries(s.players.map((q) => [q, scoreOf(s, q, false)])), lowWins: false }),
  ROUTES, TICKETS, CITY, COLORS, POINTS, connectedPair,
};
