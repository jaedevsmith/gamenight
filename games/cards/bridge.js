'use strict';
// Contract Bridge, four players, partners sit across (seats 0 & 2 against 1 & 3). Chicago scoring:
// four deals (or eight), vulnerability goes none, dealer's side, dealer's side, both.
// Auction: bid a level (1-7) and a strain (♣ ♦ ♥ ♠ NT), pass, double an opponent's bid, or redouble a
// double of your side's bid. Three passes after a bid end it; four opening passes throw the deal in.
// The first player of the winning side to name the strain declares; the player on their left leads,
// then the declarer's partner (dummy) lays their hand down and the declarer plays both hands.
// Follow suit if you can. Score is duplicate-style per deal.
const L = require('../lib');
const STRAINS = ['C', 'D', 'H', 'S', 'N'];
const SNAME = { C: '♣', D: '♦', H: '♥', S: '♠', N: 'NT' };
const VUL = [[false, false], null, null, [true, true]]; // per deal in a cycle of 4; null = dealer's side only

function create(players, opts = {}) {
  if (players.length !== 4) throw new Error('Bridge is for four players in two partnerships.');
  const d = String((opts.rules || {}).deals || '4');
  const s = { type: 'bridge', players: [...players], teams: [[players[0], players[2]], [players[1], players[3]]], rules: { deals: ['4', '8'].includes(d) ? d : '4' }, scores: Object.fromEntries(players.map((p) => [p, 0])), dealNo: 0, dealer: L.rand(4), history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
const side = (i) => i % 2;
function vulnerable(s, seat) {
  const v = VUL[s.dealNo % 4];
  if (v) return v[side(seat)];
  return side(seat) === side(s.dealer);
}
function deal(s) {
  const d = L.shuffle(L.deck()); s.hands = {}; s.players.forEach((p, i) => { s.hands[p] = d.slice(i * 13, i * 13 + 13); });
  s.calls = []; s.contract = null; s.phase = 'auction'; s.turn = s.dealer; s.trick = []; s.tricks = [0, 0]; s.lastTrick = null; s.dummyShown = false;
  s.log.push(`Deal ${s.dealNo + 1}. ${s.players[s.dealer]} deals.`);
}
const lastBid = (s) => { for (let i = s.calls.length - 1; i >= 0; i--) if (s.calls[i].type === 'bid') return { ...s.calls[i], idx: i }; return null; };
const bidRank = (b) => (b.level - 1) * 5 + STRAINS.indexOf(b.strain);
function doubledState(s) {
  const lb = lastBid(s); if (!lb) return 0;
  let st = 0; for (let i = lb.idx + 1; i < s.calls.length; i++) { if (s.calls[i].type === 'double') st = 1; if (s.calls[i].type === 'redouble') st = 2; }
  return st;
}
function legalCalls(s, seat) {
  const out = [{ type: 'pass' }]; const lb = lastBid(s);
  for (let level = 1; level <= 7; level++) for (const strain of STRAINS) { const b = { type: 'bid', level, strain }; if (!lb || bidRank(b) > bidRank(lb)) out.push(b); }
  if (lb) {
    const ds = doubledState(s);
    if (ds === 0 && side(lb.seat) !== side(seat)) out.push({ type: 'double' });
    if (ds === 1 && side(lb.seat) === side(seat)) out.push({ type: 'redouble' });
  }
  return out;
}
function endAuction(s) {
  const lb = lastBid(s);
  if (!lb) { s.log.push('Passed out. Next deal.'); s.history.push({ deal: s.dealNo, passedOut: true, results: Object.fromEntries(s.players.map((p) => [p, { points: 0, total: s.scores[p] }])) }); return nextDeal(s); }
  const sd = side(lb.seat);
  const decl = s.calls.find((c) => c.type === 'bid' && side(c.seat) === sd && c.strain === lb.strain).seat;
  s.contract = { level: lb.level, strain: lb.strain, declarer: decl, dummy: (decl + 2) % 4, doubled: doubledState(s), vul: vulnerable(s, decl) };
  s.phase = 'play'; s.turn = (decl + 1) % 4; s.trump = lb.strain === 'N' ? null : lb.strain;
  s.log.push(`${s.players[decl]} declares ${lb.level}${SNAME[lb.strain]}${['', ' doubled', ' redoubled'][s.contract.doubled]}.`);
}
function score(c, made) {
  // made = tricks over book (can be negative).
  const { level, strain, doubled, vul } = c; const mult = [1, 2, 4][doubled];
  if (made >= level) {
    const per = strain === 'C' || strain === 'D' ? 20 : 30;
    const tp = (strain === 'N' ? 40 + (level - 1) * 30 : level * per) * mult;
    let sc = tp + (tp >= 100 ? (vul ? 500 : 300) : 50);
    if (level === 6) sc += vul ? 750 : 500; if (level === 7) sc += vul ? 1500 : 1000;
    if (doubled) sc += doubled === 1 ? 50 : 100;
    const over = made - level;
    sc += over * (doubled ? (vul ? 200 : 100) * (doubled === 2 ? 2 : 1) : per);
    return sc;
  }
  const down = level - made;
  if (!doubled) return -down * (vul ? 100 : 50);
  let pen = 0;
  for (let i = 1; i <= down; i++) pen += vul ? (i === 1 ? 200 : 300) : (i === 1 ? 100 : i <= 3 ? 200 : 300);
  return -pen * (doubled === 2 ? 2 : 1);
}
function finishDeal(s) {
  const c = s.contract; const ds = side(c.declarer); const tricks = s.tricks[ds];
  const sc = score(c, tricks - 6); const pts = {};
  s.players.forEach((p, i) => { pts[p] = side(i) === ds ? Math.max(0, sc) : Math.max(0, -sc); s.scores[p] += pts[p]; });
  const note = `${c.level}${SNAME[c.strain]}${['', 'x', 'xx'][c.doubled]} by ${s.players[c.declarer]}: ${tricks} tricks, ${tricks - 6 >= c.level ? `made${tricks - 6 > c.level ? ` +${tricks - 6 - c.level}` : ''}` : `down ${c.level - (tricks - 6)}`}. ${sc >= 0 ? `+${sc}` : `${-sc} to the defenders`}.`;
  s.history.push({ deal: s.dealNo, note, contract: c, tricks, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p], total: s.scores[p] }])) });
  s.log.push(note); nextDeal(s);
}
function nextDeal(s) {
  s.dealNo++;
  if (s.dealNo >= Number(s.rules.deals)) { const t = s.teams.map((tm) => s.scores[tm[0]]); s.status = 'finished'; s.winners = t[0] === t[1] ? [...s.teams[0], ...s.teams[1]] : [...s.teams[t[0] > t[1] ? 0 : 1]]; s.log.push('Game over.'); return; }
  s.dealer = (s.dealer + 1) % 4; deal(s);
}
function legalCards(s, seat) {
  const h = s.hands[s.players[seat]]; if (!s.trick.length) return h;
  const same = h.filter((c) => c.s === s.trick[0].card.s); return same.length ? same : h;
}
// Who acts for the seat whose turn it is (the declarer plays for dummy).
const actorFor = (s, seat) => (s.phase === 'play' && s.contract && seat === s.contract.dummy ? s.contract.declarer : seat);
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  const seat = s.turn; const actor = actorFor(s, seat);
  if (s.players[actor] !== p) throw new Error(`It's ${s.players[actor]}'s turn.`);
  s.moveNo++;
  if (s.phase === 'auction') {
    const ok = legalCalls(s, seat).some((c) => c.type === a.type && (a.type !== 'bid' || (c.level === a.level && c.strain === a.strain)));
    if (!ok) throw new Error(a.type === 'bid' ? 'Bid higher than the last bid.' : `You can't ${a.type} now.`);
    s.calls.push({ type: a.type, level: a.level, strain: a.strain, seat });
    s.last = { player: p, call: s.calls[s.calls.length - 1] };
    const n = s.calls.length; const lb = lastBid(s);
    if ((lb && n - lb.idx >= 4 && s.calls.slice(-3).every((c) => c.type === 'pass')) || (!lb && n === 4)) return endAuction(s);
    s.turn = (s.turn + 1) % 4; return;
  }
  if (a.type !== 'play') throw new Error('Play a card.');
  const hand = s.hands[s.players[seat]]; const c = hand.find((x) => x.id === a.cardId);
  if (!c) throw new Error(seat !== actor ? "That card isn't in dummy." : "That card isn't in your hand.");
  if (!legalCards(s, seat).includes(c)) throw new Error('Follow suit.');
  s.hands[s.players[seat]] = hand.filter((x) => x !== c); s.trick.push({ seat, card: c }); s.dummyShown = true;
  s.last = { player: s.players[seat], card: c };
  if (s.trick.length < 4) { s.turn = (seat + 1) % 4; return; }
  const led = s.trick[0].card.s; let best = s.trick[0];
  for (const t of s.trick.slice(1)) { const x = t.card; const b = best.card; if ((x.s === b.s && x.r > b.r) || (s.trump && x.s === s.trump && b.s !== s.trump)) best = t; }
  void led;
  s.tricks[side(best.seat)]++; s.lastTrick = { cards: s.trick, winner: best.seat }; s.trick = []; s.turn = best.seat;
  if (s.tricks[0] + s.tricks[1] === 13) finishDeal(s);
}
function waitingOn(s) { return s.status === 'active' ? [s.players[actorFor(s, s.turn)]] : []; }
function view(s, p) {
  const me = s.players.indexOf(p); const c = s.contract;
  const showDummy = s.phase === 'play' && c && s.dummyShown;
  const seatTurn = s.turn; const myAct = s.status === 'active' && s.players[actorFor(s, seatTurn)] === p;
  return {
    type: 'bridge', players: s.players, teams: s.teams, seat: me, partner: s.players[(me + 2) % 4], rules: s.rules,
    turn: s.players[actorFor(s, s.turn)], seatTurn: s.players[seatTurn], waitingOn: waitingOn(s), phase: s.phase, dealer: s.players[s.dealer],
    hand: s.hands[p] || [], dummy: showDummy ? { seat: s.players[c.dummy], cards: s.hands[s.players[c.dummy]] } : null,
    calls: s.calls.map((x) => ({ ...x, player: s.players[x.seat] })), legalCalls: myAct && s.phase === 'auction' ? legalCalls(s, seatTurn) : [],
    contract: c ? { ...c, declarer: s.players[c.declarer], dummy: s.players[c.dummy] } : null, trump: s.trump || null,
    trick: s.trick.map((t) => ({ p: s.players[t.seat], card: t.card })), lastTrick: s.lastTrick ? { cards: s.lastTrick.cards.map((t) => ({ p: s.players[t.seat], card: t.card })), winner: s.players[s.lastTrick.winner] } : null,
    tricks: s.tricks, legal: myAct && s.phase === 'play' ? legalCards(s, seatTurn).map((x) => x.id) : [], playingDummy: myAct && c && seatTurn === c.dummy,
    vul: [vulnerable(s, 0), vulnerable(s, 1)], dealNo: s.dealNo, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])),
    scores: s.scores, history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8),
  };
}
module.exports = { name: 'Bridge', minPlayers: 4, maxPlayers: 4, sizes: [4], teamSizes: [4], teamsFor: (pl) => [[pl[0], pl[2]], [pl[1], pl[3]]], options: [{ id: 'deals', label: 'Deals', choices: ['4', '8'], default: '4' }], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' & ')} won.` : `Bridge deal ${s.dealNo + 1}: ${s.teams.map((t) => `${t.join(' & ')} ${s.scores[t[0]]}`).join(', ')}`), turnMessage: (s) => (s.phase === 'auction' ? 'Your call in Bridge.' : 'Your play in Bridge.'), finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), score, STRAINS, SNAME };
