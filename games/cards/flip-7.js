'use strict';
// Flip 7, 2 to 8 players. Push your luck: everyone gets a card, then in turn you hit (take another) or
// stay (bank your row). Draw a number already in your row and you bust with nothing. Seven different
// numbers ends the round for everyone and scores 15 extra. First past 200 at the end of a round, with
// the most points, wins.
// Deck (94): number cards 0-12 with as many copies as the number (one 0, one 1, ... twelve 12s),
// +2/+4/+6/+8/+10 and x2 (one each), and three each of Freeze, Flip Three and Second Chance.
//   Freeze: pick a player still in (you can pick yourself): they bank their row and are done.
//   Flip Three: pick a player still in: they take the next three cards (stopping if they bust or hit 7).
//     Freeze or Flip Three cards turned up during it are played afterwards.
//   Second Chance: keep it. The next time you draw a repeat, both go away and you carry on. You can
//     only hold one; if you draw another, give it to someone still in who has none.
// Score: numbers added up, doubled with x2, then the + cards and any 15 bonus. A bust scores 0.
const L = require('../lib');

function buildDeck() {
  const d = []; let id = 0;
  d.push({ id: id++, k: 'num', n: 0 });
  for (let n = 1; n <= 12; n++) for (let i = 0; i < n; i++) d.push({ id: id++, k: 'num', n });
  for (const n of [2, 4, 6, 8, 10]) d.push({ id: id++, k: 'plus', n });
  d.push({ id: id++, k: 'x2' });
  for (const k of ['freeze', 'three', 'spare']) for (let i = 0; i < 3; i++) d.push({ id: id++, k });
  return d;
}
const NAME = { freeze: 'Freeze', three: 'Flip Three', spare: 'Second Chance', x2: 'x2' };
const label = (c) => (c.k === 'num' ? String(c.n) : c.k === 'plus' ? `+${c.n}` : NAME[c.k]);

function create(players) {
  if (players.length < 2 || players.length > 8) throw new Error('Flip 7 is for 2 to 8 players.');
  const s = { type: 'flip-7', players: [...players], scores: Object.fromEntries(players.map((p) => [p, 0])), deck: L.shuffle(buildDeck()), discard: [], dealer: L.rand(players.length), round: 0, history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  startRound(s); return s;
}
function startRound(s) {
  s.rows = Object.fromEntries(s.players.map((p) => [p, { nums: [], mods: [], x2: false, spare: null }]));
  s.state = Object.fromEntries(s.players.map((p) => [p, 'in']));
  s.pending = null; s.queue = []; s.sevens = null; s.advance = false;
  const n = s.players.length; s.dealQueue = Array.from({ length: n }, (_, k) => s.players[(s.dealer + 1 + k) % n]);
  s.turn = (s.dealer + 1) % n;
  s.log.push(`Round ${s.round + 1}.`);
  pump(s);
}
function draw(s) {
  if (!s.deck.length) { s.deck = L.shuffle(s.discard); s.discard = []; }
  return s.deck.pop();
}
const inPlayers = (s) => s.players.filter((p) => s.state[p] === 'in');
function rowScore(r, sevens) { const sum = r.nums.reduce((a, c) => a + c.n, 0); return sum * (r.x2 ? 2 : 1) + r.mods.reduce((a, c) => a + c.n, 0) + (sevens ? 15 : 0); }
// One card for p. Returns 'bust' | 'seven' | 'action' | 'ok'.
function give(s, p, c, during) {
  const r = s.rows[p];
  s.lastCard = { player: p, card: c };
  if (c.k === 'num') {
    if (r.nums.some((x) => x.n === c.n)) {
      if (r.spare) { s.discard.push(c, r.spare); r.spare = null; s.log.push(`${p} drew a repeat ${c.n} but used their Second Chance.`); return 'ok'; }
      r.nums.push(c); s.state[p] = 'bust'; s.log.push(`${p} drew a second ${c.n} and busted!`); return 'bust';
    }
    r.nums.push(c);
    if (r.nums.length === 7) { s.sevens = p; s.log.push(`${p} has seven different numbers! +15.`); return 'seven'; }
    return 'ok';
  }
  if (c.k === 'plus') { r.mods.push(c); return 'ok'; }
  if (c.k === 'x2') { r.x2 = true; r.x2card = c; return 'ok'; }
  if (c.k === 'spare' && !r.spare) { r.spare = c; s.log.push(`${p} keeps a Second Chance.`); return 'ok'; }
  // Freeze, Flip Three, or a second Second Chance: a choice to make.
  if (during) { s.queue.push({ by: p, card: c }); return 'ok'; }
  setPending(s, p, c); return 'action';
}
function setPending(s, p, c) {
  const options = c.k === 'spare' ? inPlayers(s).filter((q) => q !== p && !s.rows[q].spare) : inPlayers(s);
  if (!options.length || s.state[p] !== 'in') { s.discard.push(c); s.log.push(`${p}'s ${NAME[c.k]} has nowhere to go.`); return; }
  s.pending = { by: p, card: c, options };
}
function endRound(s) {
  const pts = {};
  for (const p of s.players) { pts[p] = s.state[p] === 'bust' ? 0 : rowScore(s.rows[p], s.sevens === p); s.scores[p] += pts[p]; }
  s.history.push({ round: s.round, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p], total: s.scores[p], bust: s.state[p] === 'bust', row: s.rows[p].nums.map((c) => c.n) }])) });
  s.log.push(`Round ${s.round + 1}: ${s.players.map((p) => `${p} +${pts[p]}`).join(', ')}.`);
  for (const p of s.players) { const r = s.rows[p]; s.discard.push(...r.nums, ...r.mods); if (r.x2card) s.discard.push(r.x2card); if (r.spare) s.discard.push(r.spare); }
  const top = Math.max(...Object.values(s.scores));
  if (top >= 200) { const w = s.players.filter((p) => s.scores[p] === top); if (w.length === 1) { s.status = 'finished'; s.winners = w; s.log.push(`${w[0]} wins with ${top}!`); return; } }
  s.round++; s.dealer = (s.dealer + 1) % s.players.length; startRound(s);
}
// Keep things moving until someone has a decision to make.
function pump(s) {
  for (let guard = 0; guard < 200; guard++) {
    if (s.status !== 'active' || s.pending) return;
    if (s.sevens || !inPlayers(s).length) return endRound(s);
    if (s.queue.length) { const q = s.queue.shift(); setPending(s, q.by, q.card); continue; }
    if (s.dealQueue.length) { const p = s.dealQueue.shift(); if (s.state[p] === 'in') give(s, p, draw(s), false); continue; }
    if (s.advance) { s.advance = false; for (let k = 1; k <= s.players.length; k++) { const j = (s.turn + k) % s.players.length; if (s.state[s.players[j]] === 'in') { s.turn = j; break; } } }
    if (s.state[s.players[s.turn]] !== 'in') { s.advance = true; continue; }
    return;
  }
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  s.moveNo++;
  if (s.pending) {
    if (s.pending.by !== p) throw new Error(`Waiting on ${s.pending.by}.`);
    if (a.type !== 'target' || !s.pending.options.includes(a.player)) throw new Error(`Pick who gets the ${NAME[s.pending.card.k]}.`);
    const { card } = s.pending; const t = a.player; s.pending = null;
    s.last = { player: p, action: card.k, target: t };
    if (card.k === 'freeze') { s.state[t] = 'stayed'; s.discard.push(card); s.log.push(`${p} froze ${t === p ? 'themselves' : t}.`); }
    else if (card.k === 'spare') { s.rows[t].spare = card; s.log.push(`${p} gave a Second Chance to ${t}.`); }
    else {
      s.discard.push(card); s.log.push(`${p} made ${t === p ? 'themselves' : t} flip three.`);
      for (let i = 0; i < 3; i++) { const res = give(s, t, draw(s), true); if (res === 'bust' || res === 'seven') break; }
      if (s.state[t] !== 'in') s.queue = s.queue.filter((q) => { if (q.by === t) { s.discard.push(q.card); return false; } return true; });
    }
    return pump(s);
  }
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  if (a.type === 'stay') { s.state[p] = 'stayed'; s.log.push(`${p} stayed with ${rowScore(s.rows[p], false)}.`); s.last = { player: p, stayed: true }; s.advance = true; return pump(s); }
  if (a.type !== 'hit') throw new Error('Hit or stay.');
  const c = draw(s); s.last = { player: p, hit: c };
  give(s, p, c, false); s.advance = true; pump(s);
}
const waitingOn = (s) => (s.status !== 'active' ? [] : s.pending ? [s.pending.by] : [s.players[s.turn]]);
function view(s, p) {
  return { type: 'flip-7', players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), pending: s.pending ? { by: s.pending.by, card: s.pending.card, options: s.pending.options } : null, rows: s.rows, state: s.state, live: Object.fromEntries(s.players.map((q) => [q, s.state[q] === 'bust' ? 0 : rowScore(s.rows[q], s.sevens === q)])), deckCount: s.deck.length, scores: s.scores, round: s.round, dealer: s.players[s.dealer], lastCard: s.lastCard || null, seenNums: [...s.discard, ...s.players.flatMap((q) => s.rows[q].nums)].filter((c) => c.k === 'num').map((c) => c.n), history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Flip 7', minPlayers: 2, maxPlayers: 8, create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `Flip 7 round ${s.round + 1}: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`), turnMessage: (s) => (s.pending ? `Pick a target in Flip 7.` : 'Hit or stay in Flip 7.'), finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), label, rowScore, buildDeck };
