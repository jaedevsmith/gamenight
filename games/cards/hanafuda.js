'use strict';
// Hanafuda: Koi-Koi, 2 players. 48 cards, twelve months of four. Eight in each hand and eight face up.
// On your turn play a card: if a table card of the same month is there, take the pair (pick one if two
// match; take all four if three match); otherwise it stays on the table. Then flip the top of the deck
// and do the same with it. Captured cards make sets (yaku). When your sets score more than before, stop
// and bank the points, or call Koi-Koi and play on for more — but if your opponent then scores first,
// their points double. 7 or more also doubles. If the hands run out with nobody banking, nobody scores.
//   Brights: three (not the rain man) 5; four 8 (7 with the rain man); all five 10.
//   Boar, deer and butterflies 5. Poem ribbons 5. Blue ribbons 5.
//   Sake cup with the moon 5; sake cup with the cherry curtain 5.
//   Five animals 1, five ribbons 1, ten plains 1, plus 1 for each extra card of that kind.
const L = require('../lib');
// Month by month: [type, name, ribbon kind?]
const MONTHS = [
  null,
  [['bright', 'Crane'], ['ribbon', 'Poem ribbon', 'poem'], ['plain'], ['plain']],
  [['animal', 'Bush warbler'], ['ribbon', 'Poem ribbon', 'poem'], ['plain'], ['plain']],
  [['bright', 'Cherry curtain'], ['ribbon', 'Poem ribbon', 'poem'], ['plain'], ['plain']],
  [['animal', 'Cuckoo'], ['ribbon', 'Red ribbon', 'red'], ['plain'], ['plain']],
  [['animal', 'Bridge'], ['ribbon', 'Red ribbon', 'red'], ['plain'], ['plain']],
  [['animal', 'Butterflies'], ['ribbon', 'Blue ribbon', 'blue'], ['plain'], ['plain']],
  [['animal', 'Boar'], ['ribbon', 'Red ribbon', 'red'], ['plain'], ['plain']],
  [['bright', 'Moon'], ['animal', 'Geese'], ['plain'], ['plain']],
  [['animal', 'Sake cup'], ['ribbon', 'Blue ribbon', 'blue'], ['plain'], ['plain']],
  [['animal', 'Deer'], ['ribbon', 'Blue ribbon', 'blue'], ['plain'], ['plain']],
  [['bright', 'Rain man'], ['animal', 'Swallow'], ['ribbon', 'Red ribbon', 'red'], ['plain', 'Lightning']],
  [['bright', 'Phoenix'], ['plain'], ['plain'], ['plain']],
];
const MONTH_NAMES = ['', 'January · pine', 'February · plum', 'March · cherry', 'April · wisteria', 'May · iris', 'June · peony', 'July · clover', 'August · pampas', 'September · chrysanthemum', 'October · maple', 'November · willow', 'December · paulownia'];
function deck() { const d = []; let id = 0; for (let m = 1; m <= 12; m++) for (const [t, name, rib] of MONTHS[m]) d.push({ id: id++, m, t, name: name || 'Plain', rib: rib || null }); return d; }
const VALUE = { bright: 20, animal: 10, ribbon: 5, plain: 1 };

function yaku(cards) {
  const out = [];
  const has = (n) => cards.some((c) => c.name === n);
  const brights = cards.filter((c) => c.t === 'bright'); const rain = has('Rain man');
  if (brights.length === 5) out.push(['Five brights', 10]);
  else if (brights.length === 4) out.push([rain ? 'Rainy four brights' : 'Four brights', rain ? 7 : 8]);
  else if (brights.length === 3 && !rain) out.push(['Three brights', 5]);
  if (has('Boar') && has('Deer') && has('Butterflies')) out.push(['Boar, deer, butterflies', 5]);
  if (cards.filter((c) => c.rib === 'poem').length === 3) out.push(['Poem ribbons', 5]);
  if (cards.filter((c) => c.rib === 'blue').length === 3) out.push(['Blue ribbons', 5]);
  if (has('Sake cup') && has('Moon')) out.push(['Moon viewing', 5]);
  if (has('Sake cup') && has('Cherry curtain')) out.push(['Flower viewing', 5]);
  const an = cards.filter((c) => c.t === 'animal').length; if (an >= 5) out.push([`${an} animals`, an - 4]);
  const rb = cards.filter((c) => c.t === 'ribbon').length; if (rb >= 5) out.push([`${rb} ribbons`, rb - 4]);
  const pl = cards.filter((c) => c.t === 'plain').length; if (pl >= 10) out.push([`${pl} plains`, pl - 9]);
  return out;
}
const yakuScore = (cards) => yaku(cards).reduce((a, y) => a + y[1], 0);

const ROUNDS = ['3', '6', '12'];
function create(players, opts = {}) {
  if (players.length !== 2) throw new Error('Koi-Koi is for two players.');
  const r = String((opts.rules || {}).rounds || '6');
  const s = { type: 'hanafuda', players: [...players], rules: { rounds: ROUNDS.includes(r) ? r : '6' }, scores: Object.fromEntries(players.map((p) => [p, 0])), round: 0, first: L.rand(2), history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  for (;;) {
    const d = L.shuffle(deck()); s.hands = { [s.players[0]]: d.splice(0, 8), [s.players[1]]: d.splice(0, 8) }; s.field = d.splice(0, 8); s.deck = d;
    const months = {}; for (const c of s.field) months[c.m] = (months[c.m] || 0) + 1;
    if (!Object.values(months).some((n) => n === 4)) break;
  }
  s.taken = Object.fromEntries(s.players.map((p) => [p, []])); s.koi = {}; s.base = Object.fromEntries(s.players.map((p) => [p, 0]));
  s.turn = s.first; s.phase = 'play'; s.pending = null;
  s.log.push(`Round ${s.round + 1}. ${s.players[s.turn]} plays first.`);
}
// Capture with card c. Returns null if done, or the list of choices if two table cards match.
function capture(s, p, c, pick) {
  const same = s.field.filter((x) => x.m === c.m);
  if (!same.length) { s.field.push(c); return { laid: c }; }
  if (same.length === 2) {
    if (pick === undefined) return { choose: same };
    const t = same.find((x) => x.id === pick); if (!t) throw new Error('Pick one of the matching cards.');
    s.field = s.field.filter((x) => x !== t); s.taken[p].push(c, t); return { took: [c, t] };
  }
  s.field = s.field.filter((x) => !same.includes(x)); s.taken[p].push(c, ...same); return { took: [c, ...same] };
}
function endRound(s, winner) {
  const pts = Object.fromEntries(s.players.map((p) => [p, 0]));
  let note = 'Nobody banked: no points this round.';
  if (winner) {
    const other = s.players.find((q) => q !== winner);
    let v = yakuScore(s.taken[winner]); const why = [];
    if (s.koi[other]) { v *= 2; why.push('doubled: the other player called Koi-Koi'); }
    if (v >= 7) { v *= 2; why.push('doubled: 7 or more'); }
    pts[winner] = v; note = `${winner} banks ${v}: ${yaku(s.taken[winner]).map((y) => `${y[0]} ${y[1]}`).join(', ')}${why.length ? ` (${why.join('; ')})` : ''}.`;
  }
  for (const p of s.players) s.scores[p] += pts[p];
  s.history.push({ round: s.round, winner, note, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p], total: s.scores[p] }])) });
  s.log.push(note);
  if (s.round + 1 >= Number(s.rules.rounds)) { const top = Math.max(...Object.values(s.scores)); s.status = 'finished'; s.winners = s.players.filter((p) => s.scores[p] === top); return; }
  s.round++; s.first = 1 - s.first; deal(s);
}
function afterCaptures(s, p) {
  const now = yakuScore(s.taken[p]);
  const lastTurn = s.players.every((q) => !s.hands[q].length);
  if (now > s.base[p]) {
    if (lastTurn || !s.hands[p].length) return endRound(s, p);
    s.phase = 'koi'; s.log.push(`${p} has new sets worth ${now}.`); return;
  }
  if (lastTurn) return endRound(s, null);
  s.turn = 1 - s.turn; s.phase = 'play';
}
function flip(s, p, pick) {
  const c = s.pending && s.pending.card ? s.pending.card : s.deck.pop();
  const r = capture(s, p, c, pick);
  if (r.choose) { s.pending = { card: c, choose: r.choose.map((x) => x.id), drawn: true }; s.phase = 'choose'; s.lastFlip = c; return; }
  s.pending = null; s.lastFlip = c; s.last = { ...s.last, flipped: c, flipTook: r.took || [] };
  afterCaptures(s, p);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (s.phase === 'koi') {
    if (a.type === 'stop') return endRound(s, p);
    if (a.type !== 'koi') throw new Error('Stop and bank, or call Koi-Koi.');
    s.koi[p] = true; s.base[p] = yakuScore(s.taken[p]); s.log.push(`${p} calls Koi-Koi!`); s.last = { player: p, koi: true };
    s.turn = 1 - s.turn; s.phase = 'play'; return;
  }
  if (s.phase === 'choose') {
    if (a.type !== 'pick') throw new Error('Pick which matching card to take.');
    if (s.pending.drawn) return flip(s, p, a.pick);
    const c = s.pending.card; capture(s, p, c, a.pick); s.pending = null; s.phase = 'play';
    return flip(s, p);
  }
  if (a.type !== 'play') throw new Error('Play a card.');
  const c = s.hands[p].find((x) => x.id === a.cardId); if (!c) throw new Error("That card isn't in your hand.");
  s.hands[p] = s.hands[p].filter((x) => x !== c);
  s.last = { player: p, played: c };
  const r = capture(s, p, c, a.pick);
  if (r.choose) { s.pending = { card: c, choose: r.choose.map((x) => x.id), drawn: false }; s.phase = 'choose'; return; }
  s.last.took = r.took || [];
  flip(s, p);
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function view(s, p) {
  const other = s.players.find((q) => q !== p);
  return { type: 'hanafuda', players: s.players, rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, hand: s.hands[p] || [], otherCount: s.hands[other] ? s.hands[other].length : 0, field: s.field, deckCount: s.deck.length, taken: s.taken, koi: s.koi, pending: s.players[s.turn] === p ? s.pending : null, yaku: Object.fromEntries(s.players.map((q) => [q, yaku(s.taken[q])])), points: Object.fromEntries(s.players.map((q) => [q, yakuScore(s.taken[q])])), scores: s.scores, round: s.round, history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Hanafuda', minPlayers: 2, maxPlayers: 2, options: [{ id: 'rounds', label: 'Rounds', choices: ROUNDS, default: '6' }], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Koi-Koi round ${s.round + 1}: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`), turnMessage: (s) => (s.phase === 'koi' ? 'Stop or Koi-Koi?' : 'Your turn in Hanafuda.'), finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), yaku, yakuScore, VALUE, MONTH_NAMES };
