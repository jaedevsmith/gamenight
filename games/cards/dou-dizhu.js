'use strict';
// Dou Dizhu (Fight the Landlord), 3 players, 54 cards with two jokers. 17 each, 3 left over.
// Bid 1, 2 or 3 to be the landlord (one round, each bid higher; 3 ends it; all pass: redeal). The
// landlord takes the 3 extra cards and plays alone against the two peasants.
// Ranks low to high: 3 4 5 6 7 8 9 10 J Q K A 2, small joker, big joker.
// Plays: single, pair, triple, triple + single, triple + pair, straight (5+ singles, no 2s or jokers),
// pair run (3+ pairs), airplane (2+ triples in a row, alone or with one single or one pair per triple),
// four + two singles or two pairs, bomb (four of a kind) and rocket (both jokers).
// Beat the last play with a higher one of the same kind and size; bombs beat anything but a higher bomb
// or the rocket. After two passes the last player to play leads anything.
// First to empty their hand wins for their side. Stake = bid, doubled for every bomb or rocket played.
// A winning landlord takes the stake from each peasant; a losing one pays each.
const L = require('../lib');
const VNAME = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', 'Small joker', 'Big joker'];

function deck() {
  const d = []; let id = 0;
  for (const s of ['S', 'H', 'C', 'D']) for (let v = 0; v <= 12; v++) d.push({ id: id++, v, s });
  d.push({ id: id++, v: 13, s: null }); d.push({ id: id++, v: 14, s: null });
  return L.shuffle(d);
}
function classify(cards) {
  const n = cards.length; if (!n) return null;
  const cnt = {}; for (const c of cards) cnt[c.v] = (cnt[c.v] || 0) + 1;
  const vs = Object.keys(cnt).map(Number).sort((a, b) => a - b);
  const of = (k) => vs.filter((v) => cnt[v] === k);
  const run = (arr) => arr.length > 0 && arr[arr.length - 1] <= 11 && arr.every((v, i) => i === 0 || v === arr[i - 1] + 1);
  if (n === 2 && cnt[13] && cnt[14]) return { kind: 'rocket', n, main: 99 };
  if (n === 4 && vs.length === 1) return { kind: 'bomb', n, main: vs[0] };
  if (n === 1) return { kind: 'single', n, main: vs[0] };
  if (n === 2 && vs.length === 1) return { kind: 'pair', n, main: vs[0] };
  if (n === 3 && vs.length === 1) return { kind: 'triple', n, main: vs[0] };
  if (n === 4 && of(3).length === 1) return { kind: 'triple1', n, main: of(3)[0] };
  if (n === 5 && of(3).length === 1 && of(2).length === 1) return { kind: 'triple2', n, main: of(3)[0] };
  if (n >= 5 && vs.length === n && run(vs)) return { kind: 'straight', n, main: vs[n - 1] };
  if (n >= 6 && n % 2 === 0 && vs.every((v) => cnt[v] === 2) && vs.length >= 3 && run(vs)) return { kind: 'pairs', n, main: vs[vs.length - 1] };
  if (n === 6 && of(4).length === 1) return { kind: 'four2', n, main: of(4)[0] };
  if (n === 8 && of(4).length === 1 && of(2).length === 2) return { kind: 'four22', n, main: of(4)[0] };
  // Airplanes.
  const trip = vs.filter((v) => cnt[v] >= 3 && v <= 11);
  for (let k = Math.floor(n / 3); k >= 2; k--) {
    for (let i = 0; i + k <= trip.length; i++) {
      const seq = trip.slice(i, i + k); if (!run(seq)) continue;
      const rest = { ...cnt }; for (const v of seq) rest[v] -= 3;
      const restN = Object.values(rest).reduce((a, x) => a + x, 0);
      if (n === 3 * k && restN === 0) return { kind: 'plane', n, main: seq[k - 1], k };
      if (n === 4 * k && restN === k) return { kind: 'plane1', n, main: seq[k - 1], k };
      if (n === 5 * k && Object.values(rest).every((x) => x === 0 || x === 2 || x === 4) && restN === 2 * k) return { kind: 'plane2', n, main: seq[k - 1], k };
    }
  }
  return null;
}
function beats(b, a) {
  if (!a) return true;
  if (b.kind === 'rocket') return true;
  if (a.kind === 'rocket') return false;
  if (b.kind === 'bomb') return a.kind !== 'bomb' || b.main > a.main;
  if (a.kind === 'bomb') return false;
  return b.kind === a.kind && b.n === a.n && b.main > a.main;
}
const options = [{ id: 'hands', label: 'Hands', choices: ['3', '6'], default: '3' }];
function create(players, opts = {}) {
  if (players.length !== 3) throw new Error('Dou Dizhu is for exactly three players.');
  const h = String((opts.rules || {}).hands || '3');
  const s = { type: 'dou-dizhu', players: [...players], rules: { hands: options[0].choices.includes(h) ? h : '3' }, scores: Object.fromEntries(players.map((p) => [p, 0])), handNo: 0, history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  const d = deck(); s.hands = {}; for (const p of s.players) s.hands[p] = d.splice(0, 17);
  s.kitty = d; s.phase = 'bid'; s.bids = {}; s.high = null; s.landlord = null; s.bombs = 0; s.trick = null; s.passes = 0;
  s.turn = L.rand(3); s.bidStart = s.turn; s.log.push(`Hand ${s.handNo + 1}: bidding for landlord.`);
}
function endHand(s, w) {
  const ll = s.landlord; const stake = s.high.bid * 2 ** s.bombs; const pts = {};
  const llWins = w === ll;
  for (const p of s.players) pts[p] = p === ll ? (llWins ? 2 * stake : -2 * stake) : (llWins ? -stake : stake);
  for (const p of s.players) s.scores[p] += pts[p];
  s.history.push({ hand: s.handNo, landlord: ll, winner: w, stake, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p], total: s.scores[p] }])) });
  s.log.push(`${w} went out: the ${llWins ? 'landlord wins' : 'peasants win'} (stake ${stake}).`);
  if (s.handNo + 1 >= Number(s.rules.hands)) { const top = Math.max(...Object.values(s.scores)); s.status = 'finished'; s.winners = s.players.filter((p) => s.scores[p] === top); return; }
  s.handNo++; deal(s);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (s.phase === 'bid') {
    if (a.type === 'pass') s.bids[p] = 0;
    else if (a.type === 'bid' && [1, 2, 3].includes(a.bid)) { if (s.high && a.bid <= s.high.bid) throw new Error(`Bid more than ${s.high.bid}, or pass.`); s.bids[p] = a.bid; s.high = { p, bid: a.bid }; }
    else throw new Error('Bid 1, 2 or 3, or pass.');
    s.log.push(`${p} ${s.bids[p] ? `bid ${s.bids[p]}` : 'passed'}.`);
    const done = (s.high && s.high.bid === 3) || Object.keys(s.bids).length === 3;
    if (!done) { s.turn = (s.turn + 1) % 3; return; }
    if (!s.high) { s.log.push('Nobody bid: redeal.'); return deal(s); }
    s.landlord = s.high.p; s.hands[s.landlord].push(...s.kitty); s.phase = 'play'; s.turn = s.players.indexOf(s.landlord);
    s.log.push(`${s.landlord} is the landlord for ${s.high.bid} and takes the three extra cards.`); return;
  }
  if (a.type === 'pass') {
    if (!s.trick) throw new Error("You're leading: play something.");
    s.passes++; s.last = { player: p, passed: true }; s.log.push(`${p} passed.`);
    if (s.passes >= 2) { s.turn = s.players.indexOf(s.trick.by); s.trick = null; s.passes = 0; } else s.turn = (s.turn + 1) % 3;
    return;
  }
  if (a.type !== 'play') throw new Error('Play or pass.');
  const ids = a.cardIds || []; const cards = ids.map((id) => s.hands[p].find((c) => c.id === id));
  if (!cards.length || cards.some((c) => !c) || new Set(ids).size !== ids.length) throw new Error('Pick cards from your hand.');
  const combo = classify(cards); if (!combo) throw new Error("That isn't a play in Dou Dizhu.");
  if (s.trick && !beats(combo, s.trick.combo)) throw new Error("That doesn't beat what's on the table.");
  s.hands[p] = s.hands[p].filter((c) => !cards.includes(c));
  if (combo.kind === 'bomb' || combo.kind === 'rocket') { s.bombs++; s.log.push(`${p} played a ${combo.kind}! The stake doubles.`); }
  s.trick = { combo, cards: [...cards].sort((x, y) => x.v - y.v), by: p }; s.passes = 0; s.last = { player: p, cards };
  if (!s.hands[p].length) return endHand(s, p);
  s.turn = (s.turn + 1) % 3;
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function view(s, p) {
  return { type: 'dou-dizhu', players: s.players, rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, hand: s.hands[p] || [], bids: s.bids, high: s.high, landlord: s.landlord, kitty: s.phase === 'play' ? s.kitty : null, trick: s.trick, passes: s.passes, bombs: s.bombs, stake: s.high ? s.high.bid * 2 ** s.bombs : 0, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), scores: s.scores, history: s.history, handNo: s.handNo, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Dou Dizhu', minPlayers: 3, maxPlayers: 3, options, create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Dou Dizhu hand ${s.handNo + 1}: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`), turnMessage: (s) => (s.phase === 'bid' ? 'Bid for landlord in Dou Dizhu.' : 'Your turn in Dou Dizhu.'), finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), classify, beats, VNAME };
