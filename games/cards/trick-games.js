'use strict';
// Simple trick-taking games on one engine: Whist, German Whist, Briscola, Sueca and Pitch.
// Each spec supplies dealing, an optional bid, legal plays, how tricks are won and how hands score.
const L = require('../lib');

// Italian/Portuguese 40-card deck (no 8s, 9s or 10s) with card points (ace 11, 3 or 7 high, king 4,
// queen 3, jack 2).
const deck40 = (seven) => L.deck().filter((c) => c.r < 8 || c.r > 10).map((c, i) => ({ ...c, id: i }));
const BRISCOLA_ORDER = [14, 3, 13, 12, 11, 7, 6, 5, 4, 2];
const SUECA_ORDER = [14, 7, 13, 12, 11, 6, 5, 4, 3, 2];
const cardPts40 = (order) => (c) => ({ 0: 11, 1: 10, 2: 4, 3: 3, 4: 2 }[order.indexOf(c.r)] || 0);

function winnerOf(trick, trump, power) {
  const led = trick[0].card.s;
  let best = trick[0];
  for (const t of trick.slice(1)) {
    const c = t.card; const b = best.card;
    if ((c.s === b.s && power(c) > power(b)) || (c.s === trump && b.s !== trump)) best = t;
  }
  void led;
  return best.p;
}
const followSuit = (hand, trick) => { if (!trick.length) return hand; const same = hand.filter((c) => c.s === trick[0].card.s); return same.length ? same : hand; };

function make(spec) {
  const teamsFor = spec.teams ? (players) => [[players[0], players[2]], [players[1], players[3]]] : null;
  function create(players, opts = {}) {
    if (players.length < spec.min || players.length > spec.max || (spec.sizes && !spec.sizes.includes(players.length))) throw new Error(`${spec.name} is for ${spec.sizesText}.`);
    const rules = {};
    for (const o of spec.options || []) { const v = (opts.rules || {})[o.id]; rules[o.id] = o.choices ? (o.choices.includes(String(v)) ? String(v) : o.default) : v === undefined ? o.default : !!v; }
    const s = { type: spec.type, players: [...players], rules, teams: teamsFor && players.length === 4 ? teamsFor(players) : null, scores: Object.fromEntries(players.map((p) => [p, 0])), dealer: L.rand(players.length), handNo: 0, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
    spec.deal(s);
    return s;
  }
  const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
  const side = (s, p) => (s.teams ? s.teams.find((t) => t.includes(p)) : [p]);
  function finishHand(s) {
    const res = spec.score(s);
    for (const p of s.players) s.scores[p] += res.points[p] || 0;
    s.history.push({ hand: s.handNo, note: res.note, results: Object.fromEntries(s.players.map((p) => [p, { points: res.points[p] || 0, total: s.scores[p], took: s.won[p] }])) });
    s.log.push(res.note);
    const over = spec.over(s);
    if (over) { s.status = 'finished'; s.winners = over; s.log.push(`${over.join(' and ')} win${over.length > 1 ? '' : 's'} the game.`); return; }
    s.handNo++; s.dealer = (s.dealer + 1) % s.players.length; spec.deal(s);
  }
  function move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
    s.moveNo++;
    if (s.phase === 'bid') return spec.bid(s, p, a);
    if (a.type !== 'play') throw new Error('Play a card.');
    const hand = s.hands[p];
    const c = hand.find((x) => x.id === a.cardId);
    if (!c) throw new Error("That card isn't in your hand.");
    if (!spec.legal(s, p).includes(c)) throw new Error(spec.illegal || 'Follow suit.');
    s.hands[p] = hand.filter((x) => x !== c);
    s.trick.push({ p, card: c });
    if (spec.onPlay) spec.onPlay(s, p, c);
    if (s.trick.length < s.players.length) { s.turn = (s.turn + 1) % s.players.length; return; }
    const w = winnerOf(s.trick, s.trump, spec.power);
    const cards = s.trick.map((t) => t.card);
    s.won[w] = (s.won[w] || 0) + 1; s.taken[w].push(...cards);
    s.lastTrick = { cards: s.trick, winner: w };
    s.log.push(`${w} took the trick.`);
    s.trick = []; s.turn = s.players.indexOf(w);
    if (spec.afterTrick) spec.afterTrick(s, w);
    if (s.players.every((q) => !s.hands[q].length)) finishHand(s);
  }
  function view(s, p) {
    const mine = s.status === 'active' && s.players[s.turn] === p;
    const base = { type: s.type, players: s.players, rules: s.rules, teams: s.teams, partner: s.teams ? side(s, p).find((q) => q !== p) : null, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, dealer: s.players[s.dealer], hand: s.hands[p] || [], trump: s.trump, trick: s.trick, lastTrick: s.lastTrick, won: s.won, scores: s.scores, history: s.history, handNo: s.handNo, legal: mine && s.phase === 'play' ? spec.legal(s, p).map((c) => c.id) : [], handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
    return spec.view ? { ...base, ...spec.view(s, p) } : base;
  }
  return { name: spec.name, minPlayers: spec.min, maxPlayers: spec.max, sizes: spec.sizes, options: spec.options, teamSizes: spec.teams ? [4] : undefined, teamsFor: spec.teams ? teamsFor : undefined, create, move, view, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `${spec.name} hand ${s.handNo + 1}: ${(s.teams || s.players.map((p) => [p])).map((t) => `${t.join(' & ')} ${s.scores[t[0]]}`).join(', ')}`), turnMessage: (s) => (s.phase === 'bid' ? `Your bid in ${spec.name}.` : `Your turn in ${spec.name}.`), currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), trickSpec: spec };
}

function startPlay(s, leader) { s.phase = 'play'; s.trick = []; s.lastTrick = null; s.turn = leader; s.won = Object.fromEntries(s.players.map((p) => [p, 0])); s.taken = Object.fromEntries(s.players.map((p) => [p, []])); }
const teamTotal = (s, team, f) => team.reduce((a, p) => a + f(p), 0);

// ---------- Whist: four players, partners across, 13 cards each, the dealer's last card is trump.
// Each trick over six scores a point for your side. First side to 5 (or 7) wins.
const whist = make({
  type: 'whist', name: 'Whist', min: 4, max: 4, sizes: [4], sizesText: 'four players in two partnerships', teams: true,
  options: [{ id: 'target', label: 'Play to', choices: ['5', '7'], default: '5' }],
  power: (c) => c.r,
  deal(s) { const d = L.shuffle(L.deck()); s.hands = {}; s.players.forEach((p, i) => { s.hands[p] = d.slice(i * 13, i * 13 + 13); }); const dealerHand = s.hands[s.players[s.dealer]]; s.trumpCard = dealerHand[12]; s.trump = s.trumpCard.s; startPlay(s, (s.dealer + 1) % 4); s.log.push(`Hand ${s.handNo + 1}: trump is ${L.SUIT_NAME[s.trump]}.`); },
  legal: (s, p) => followSuit(s.hands[p], s.trick),
  score(s) { const pts = {}; let note = ''; for (const t of s.teams) { const tricks = teamTotal(s, t, (p) => s.won[p]); const over = Math.max(0, tricks - 6); for (const p of t) pts[p] = over; if (over) note = `${t.join(' & ')} took ${tricks} tricks: +${over}.`; } return { points: pts, note: note || 'Even hand.' }; },
  over(s) { const t = s.teams.find((tm) => s.scores[tm[0]] >= Number(s.rules.target)); return t ? [...t] : null; },
  view: (s) => ({ trumpCard: s.trick.length || s.lastTrick || s.won[s.players[s.dealer]] ? null : s.trumpCard, target: Number(s.rules.target) }),
});

// ---------- German Whist: two players, 13 cards each. The top of the stock is face up. For the first
// 13 tricks, the winner takes the face-up card and the loser the next (unseen) one. Then the last 13
// tricks count: more of them wins the hand. First to 3 hands.
const germanWhist = make({
  type: 'german-whist', name: 'German Whist', min: 2, max: 2, sizesText: 'two players',
  power: (c) => c.r,
  deal(s) { const d = L.shuffle(L.deck()); s.hands = { [s.players[0]]: d.splice(0, 13), [s.players[1]]: d.splice(0, 13) }; s.stock = d; s.trump = d[d.length - 1].s; startPlay(s, (s.dealer + 1) % 2); s.log.push(`Hand ${s.handNo + 1}: trump is ${L.SUIT_NAME[s.trump]}.`); s.late = Object.fromEntries(s.players.map((p) => [p, 0])); },
  legal: (s, p) => followSuit(s.hands[p], s.trick),
  afterTrick(s, w) {
    if (s.stock.length) { const loser = s.players.find((p) => p !== w); s.hands[w].push(s.stock.pop()); s.hands[loser].push(s.stock.pop()); s.drew = { winner: w }; }
    else s.late[w]++;
  },
  score(s) { const [a, b] = s.players; const w = s.late[a] > s.late[b] ? a : b; return { points: { [w]: 1 }, note: `${w} took ${s.late[w]} of the last 13 tricks and wins the hand.` }; },
  over(s) { const w = s.players.find((p) => s.scores[p] >= 3); return w ? [w] : null; },
  view: (s) => ({ upcard: s.stock && s.stock.length ? s.stock[s.stock.length - 1] : null, stockCount: s.stock ? s.stock.length : 0, late: s.late, target: 3 }),
});

// ---------- Briscola: 2 or 4 players (partners at four), 40 cards, three in hand. The card under the
// stock sets trump. You don't have to follow suit. Highest trump wins the trick, else the highest card of
// the suit led (ace, 3, king, queen, jack, 7 ... 2). Draw after each trick, winner first. Card points:
// ace 11, three 10, king 4, queen 3, jack 2: more than 60 of the 120 wins the hand. First to 2 hands.
const bPts = cardPts40(BRISCOLA_ORDER);
const briscola = make({
  type: 'briscola', name: 'Briscola', min: 2, max: 4, sizes: [2, 4], sizesText: '2 players, or 4 in partnerships', teams: true,
  power: (c) => 10 - BRISCOLA_ORDER.indexOf(c.r),
  deal(s) { const d = L.shuffle(deck40()); s.hands = {}; for (const p of s.players) s.hands[p] = d.splice(0, 3); s.trumpCard = d[0]; s.trump = d[0].s; s.stock = d; startPlay(s, (s.dealer + 1) % s.players.length); s.log.push(`Hand ${s.handNo + 1}: briscola is ${L.SUIT_NAME[s.trump]}.`); },
  legal: (s, p) => s.hands[p],
  afterTrick(s, w) { const n = s.players.length; let i = s.players.indexOf(w); for (let k = 0; k < n && s.stock.length; k++) { s.hands[s.players[(i + k) % n]].push(s.stock.pop()); } void i; },
  score(s) { const groups = s.teams || s.players.map((p) => [p]); const pts = {}; let best = null; for (const t of groups) { const v = teamTotal(s, t, (p) => s.taken[p].reduce((a, c) => a + bPts(c), 0)); if (v > 60) best = { t, v }; } if (best) for (const p of best.t) pts[p] = 1; return { points: pts, note: best ? `${best.t.join(' & ')} took ${best.v} points.` : 'A 60-60 tie: nobody scores.' }; },
  over(s) { const groups = s.teams || s.players.map((p) => [p]); const t = groups.find((g) => s.scores[g[0]] >= 2); return t ? [...t] : null; },
  view: (s) => ({ trumpCard: s.stock && s.stock.length ? s.trumpCard : null, stockCount: s.stock ? s.stock.length : 0, cardPoints: Object.fromEntries(s.players.map((p) => [p, s.taken[p].reduce((a, c) => a + bPts(c), 0)])), target: 2 }),
});

// ---------- Sueca: four players in partnerships, 40 cards, ten each. The dealer's last card is trump
// (everyone sees it). Follow suit if you can. Card order and points: ace 11, 7 10, king 4, queen 3,
// jack 2. More than 60 wins the hand: 1 game (91+ is 2, all 120 is 4). First to 4 games.
const sPts = cardPts40(SUECA_ORDER);
const sueca = make({
  type: 'sueca', name: 'Sueca', min: 4, max: 4, sizes: [4], sizesText: 'four players in two partnerships', teams: true,
  power: (c) => 10 - SUECA_ORDER.indexOf(c.r),
  deal(s) { const d = L.shuffle(deck40()); s.hands = {}; s.players.forEach((p, i) => { s.hands[p] = d.slice(i * 10, i * 10 + 10); }); s.trumpCard = s.hands[s.players[s.dealer]][9]; s.trump = s.trumpCard.s; startPlay(s, (s.dealer + 1) % 4); s.log.push(`Hand ${s.handNo + 1}: trump is ${L.SUIT_NAME[s.trump]}.`); },
  legal: (s, p) => followSuit(s.hands[p], s.trick),
  score(s) { const pts = {}; let note = 'A 60-60 tie.'; for (const t of s.teams) { const v = teamTotal(s, t, (p) => s.taken[p].reduce((a, c) => a + sPts(c), 0)); if (v > 60) { const g = v === 120 ? 4 : v >= 91 ? 2 : 1; for (const p of t) pts[p] = g; note = `${t.join(' & ')} took ${v} points: ${g} game${g > 1 ? 's' : ''}.`; } } return { points: pts, note }; },
  over(s) { const t = s.teams.find((tm) => s.scores[tm[0]] >= 4); return t ? [...t] : null; },
  view: (s) => ({ trumpCard: s.trumpCard, cardPoints: Object.fromEntries(s.players.map((p) => [p, s.taken[p].reduce((a, c) => a + sPts(c), 0)])), target: 4 }),
});

// ---------- Pitch (four-point, also called Setback), 2 to 4 players. Six cards each. Bid 2, 3 or 4
// (or pass; the dealer has to bid if everyone passes). The high bidder leads, and that first card is
// trump. Follow suit or play a trump. Points: High (top trump played), Low (lowest trump played, to
// whoever took it), Jack (of trump, to whoever took it) and Game (most card points taken: 10 = 10,
// ace 4, king 3, queen 2, jack 1). Make your bid or lose that many. First to 11.
const gamePts = (c) => ({ 10: 10, 14: 4, 13: 3, 12: 2, 11: 1 }[c.r] || 0);
const pitch = make({
  type: 'pitch', name: 'Pitch', min: 2, max: 4, sizesText: '2 to 4 players',
  power: (c) => c.r,
  deal(s) { const d = L.shuffle(L.deck()); s.hands = {}; for (const p of s.players) s.hands[p] = d.splice(0, 6); s.trump = null; s.bids = {}; s.high = null; s.phase = 'bid'; s.turn = (s.dealer + 1) % s.players.length; s.trick = []; s.lastTrick = null; s.won = Object.fromEntries(s.players.map((p) => [p, 0])); s.taken = Object.fromEntries(s.players.map((p) => [p, []])); s.played = []; s.log.push(`Hand ${s.handNo + 1}. Bidding starts.`); },
  bid(s, p, a) {
    const isDealer = s.players.indexOf(p) === s.dealer;
    if (a.type === 'pass') { if (isDealer && !s.high) throw new Error('Everyone passed: the dealer has to bid.'); s.bids[p] = 0; }
    else if (a.type === 'bid' && [2, 3, 4].includes(a.bid)) { if (s.high && a.bid <= s.high.bid) throw new Error(`Bid more than ${s.high.bid}, or pass.`); s.bids[p] = a.bid; s.high = { p, bid: a.bid }; }
    else throw new Error('Bid 2, 3 or 4, or pass.');
    s.log.push(`${p} ${s.bids[p] ? `bid ${s.bids[p]}` : 'passed'}.`);
    if (isDealer || (s.high && s.high.bid === 4)) { startPlay(s, s.players.indexOf(s.high.p)); s.log.push(`${s.high.p} won the bid with ${s.high.bid}.`); return; }
    s.turn = (s.turn + 1) % s.players.length;
  },
  onPlay(s, p, c) { if (!s.trump) { s.trump = c.s; s.log.push(`Trump is ${L.SUIT_NAME[c.s]}.`); } if (c.s === s.trump) s.played.push({ p, card: c }); },
  legal(s, p) { const h = s.hands[p]; if (!s.trick.length) return h; const led = s.trick[0].card.s; const same = h.filter((c) => c.s === led); return same.length ? h.filter((c) => c.s === led || c.s === s.trump) : h; },
  illegal: 'Follow suit, or play a trump.',
  score(s) {
    const trumps = s.played; const pts = Object.fromEntries(s.players.map((p) => [p, 0])); const notes = [];
    if (trumps.length) {
      const hi = trumps.reduce((a, b) => (b.card.r > a.card.r ? b : a)); pts[hi.p]++; notes.push(`High: ${hi.p}`);
      const loCard = trumps.reduce((a, b) => (b.card.r < a.card.r ? b : a)).card; const loTaker = s.players.find((p) => s.taken[p].includes(loCard)); pts[loTaker]++; notes.push(`Low: ${loTaker}`);
      const jack = trumps.find((t) => t.card.r === 11); if (jack) { const jt = s.players.find((p) => s.taken[p].includes(jack.card)); pts[jt]++; notes.push(`Jack: ${jt}`); }
    }
    const gp = s.players.map((p) => [p, s.taken[p].reduce((a, c) => a + gamePts(c), 0)]).sort((a, b) => b[1] - a[1]);
    if (gp[0][1] > (gp[1] ? gp[1][1] : -1)) { pts[gp[0][0]]++; notes.push(`Game: ${gp[0][0]}`); }
    const b = s.high; if (pts[b.p] < b.bid) { notes.push(`${b.p} was set (bid ${b.bid})`); pts[b.p] = -b.bid; }
    return { points: pts, note: notes.join(', ') + '.' };
  },
  over(s) { const top = Math.max(...Object.values(s.scores)); if (top < 11) return null; const lead = s.players.filter((p) => s.scores[p] === top); return lead.includes(s.high.p) ? [s.high.p] : lead; },
  view: (s) => ({ bids: s.bids, high: s.high, target: 11 }),
});

// ---------- Manni: three players, 48 cards (no 2s), 12 each and 12 face down as the Manni. Trump goes
// clubs, diamonds, hearts, spades, then no trump, hand by hand. Starting left of the dealer, each player
// may swap their whole hand for the Manni, sight unseen (only one can). Follow suit. Every trick over
// four scores a point. First to 10.
const MANNI_TRUMPS = ['C', 'D', 'H', 'S', null];
const manni = make({
  type: 'manni', name: 'Manni', min: 3, max: 3, sizes: [3], sizesText: 'three players',
  power: (c) => c.r,
  deal(s) {
    const d = L.shuffle(L.deck().filter((c) => c.r !== 2)); s.hands = {}; for (const p of s.players) s.hands[p] = d.splice(0, 12);
    s.manni = d; s.trump = MANNI_TRUMPS[s.handNo % 5]; s.swapped = null; s.decided = 0;
    s.phase = 'bid'; s.turn = (s.dealer + 1) % 3; s.trick = []; s.lastTrick = null;
    s.won = Object.fromEntries(s.players.map((p) => [p, 0])); s.taken = Object.fromEntries(s.players.map((p) => [p, []]));
    s.log.push(`Hand ${s.handNo + 1}: ${s.trump ? `trump is ${L.SUIT_NAME[s.trump]}` : 'no trump'}.`);
  },
  bid(s, p, a) {
    if (a.type === 'swap') { const old = s.hands[p]; s.hands[p] = s.manni; s.manni = old; s.swapped = p; s.log.push(`${p} swapped for the Manni.`); return startPlay(s, (s.dealer + 1) % 3); }
    if (a.type !== 'keep') throw new Error('Swap for the Manni or keep your hand.');
    s.log.push(`${p} kept their hand.`);
    if (++s.decided === 3) return startPlay(s, (s.dealer + 1) % 3);
    s.turn = (s.turn + 1) % 3;
  },
  legal: (s, p) => followSuit(s.hands[p], s.trick),
  score(s) { const pts = {}; const notes = []; for (const p of s.players) { pts[p] = Math.max(0, s.won[p] - 4); notes.push(`${p} ${s.won[p]} tricks${pts[p] ? ` (+${pts[p]})` : ''}`); } return { points: pts, note: notes.join(', ') + '.' }; },
  over(s) { const top = Math.max(...Object.values(s.scores)); if (top < 10) return null; const w = s.players.filter((p) => s.scores[p] === top); return w.length === 1 ? w : null; },
  view: (s) => ({ swapped: s.swapped, target: 10 }),
});

// ---------- Tarneeb: four players in partnerships, 13 cards each. Bid 7 to 13 tricks or pass (a pass is
// final for that hand); all four pass and it's redealt. The top bidder names trump and leads. Make the bid
// and score every trick you took; fall short and lose the bid while the defenders score their tricks.
// First team to 31 (or 41).
const tarneeb = make({
  type: 'tarneeb', name: 'Tarneeb', min: 4, max: 4, sizes: [4], sizesText: 'four players in two partnerships', teams: true,
  options: [{ id: 'target', label: 'Play to', choices: ['31', '41'], default: '31' }],
  power: (c) => c.r,
  deal(s) {
    const d = L.shuffle(L.deck()); s.hands = {}; s.players.forEach((p, i) => { s.hands[p] = d.slice(i * 13, i * 13 + 13); });
    s.trump = null; s.bids = {}; s.high = null; s.passed = {}; s.awaitTrump = false; s.phase = 'bid'; s.turn = (s.dealer + 1) % 4; s.trick = []; s.lastTrick = null;
    s.won = Object.fromEntries(s.players.map((p) => [p, 0])); s.taken = Object.fromEntries(s.players.map((p) => [p, []]));
    s.log.push(`Hand ${s.handNo + 1}. Bidding starts.`);
  },
  bid(s, p, a) {
    if (s.high && s.high.p === p && a.type === 'trump') {
      if (!['S', 'H', 'D', 'C'].includes(a.suit)) throw new Error('Name a suit.');
      s.trump = a.suit; s.log.push(`${p} names ${L.SUIT_NAME[a.suit]} trump.`); return startPlay(s, s.players.indexOf(p));
    }
    if (s.awaitTrump) throw new Error(`Waiting on ${s.high.p} to name trump.`);
    if (a.type === 'pass') { s.passed[p] = true; s.bids[p] = 0; }
    else if (a.type === 'bid' && a.bid >= 7 && a.bid <= 13) { if (s.high && a.bid <= s.high.bid) throw new Error(`Bid more than ${s.high.bid}, or pass.`); s.bids[p] = a.bid; s.high = { p, bid: a.bid }; }
    else throw new Error('Bid 7 to 13, or pass.');
    s.log.push(`${p} ${s.bids[p] ? `bid ${s.bids[p]}` : 'passed'}.`);
    const still = s.players.filter((q) => !s.passed[q]);
    if (!s.high && still.length === 0) { s.log.push('Everyone passed: redeal.'); return this.deal(s); }
    if (s.high && (still.length === 1 && still[0] === s.high.p || s.high.bid === 13)) { s.awaitTrump = true; s.turn = s.players.indexOf(s.high.p); s.log.push(`${s.high.p} won the bid with ${s.high.bid}.`); return; }
    let i = s.turn; do { i = (i + 1) % 4; } while (s.passed[s.players[i]]); s.turn = i;
  },
  legal: (s, p) => followSuit(s.hands[p], s.trick),
  score(s) {
    const bidT = s.teams.find((t) => t.includes(s.high.p)); const defT = s.teams.find((t) => t !== bidT);
    const tb = teamTotal(s, bidT, (p) => s.won[p]); const td = teamTotal(s, defT, (p) => s.won[p]);
    const pts = {}; s.awaitTrump = false;
    if (tb >= s.high.bid) { for (const p of bidT) pts[p] = tb; return { points: pts, note: `${bidT.join(' & ')} bid ${s.high.bid} and took ${tb}: +${tb}.` }; }
    for (const p of bidT) pts[p] = -s.high.bid; for (const p of defT) pts[p] = td;
    return { points: pts, note: `${bidT.join(' & ')} bid ${s.high.bid} but took ${tb}: -${s.high.bid}. ${defT.join(' & ')} +${td}.` };
  },
  over(s) { const t = s.teams.filter((tm) => s.scores[tm[0]] >= Number(s.rules.target)); if (!t.length) return null; const top = t.sort((a, b) => s.scores[b[0]] - s.scores[a[0]]); return s.scores[top[0][0]] === (top[1] ? s.scores[top[1][0]] : -1e9) ? null : [...top[0]]; },
  view: (s) => ({ bids: s.bids, high: s.high, passed: s.passed, awaitTrump: !!s.awaitTrump, target: Number(s.rules.target) }),
});

module.exports = { tarneeb, manni, whist, 'german-whist': germanWhist, briscola, sueca, pitch, winnerOf, BRISCOLA_ORDER, SUECA_ORDER, followSuit };
