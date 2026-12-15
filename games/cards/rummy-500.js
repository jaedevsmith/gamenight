'use strict';
// Rummy 500, 2 to 4 players. Draw from the stock, or take any card in the face-up discard pile along
// with every card on top of it (then you have to meld that card this turn). Lay down sets and runs,
// add to anyone's melds, and discard to end your turn. When someone goes out (or the stock runs dry)
// everyone scores the cards they've melded and loses what's left in hand. First to 500 wins.
const L = require('../lib');
const val = (c) => (c.r === 14 ? 15 : c.r >= 10 ? 10 : 5);

function isMeld(cards) {
  if (cards.length < 3) return false;
  if (cards.length <= 4 && cards.every((c) => c.r === cards[0].r)) return true;
  if (!cards.every((c) => c.s === cards[0].s)) return false;
  for (const aceLow of [false, true]) {
    const rs = cards.map((c) => (c.r === 14 && aceLow ? 1 : c.r)).sort((a, b) => a - b);
    if (rs.every((r, i) => i === 0 || r === rs[i - 1] + 1)) return true;
  }
  return false;
}
const sortMeld = (cards) => {
  if (cards.every((c) => c.r === cards[0].r)) return cards;
  const low = cards.some((c) => c.r === 2) && cards.some((c) => c.r === 14);
  return [...cards].sort((a, b) => (a.r === 14 && low ? 1 : a.r) - (b.r === 14 && low ? 1 : b.r));
};

const options = [{ id: 'target', label: 'Play to', choices: ['250', '500'], default: '500' }];

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 4) throw new Error('Rummy 500 is for 2 to 4 players.');
  const t = String((opts.rules || {}).target || '500');
  const s = { type: 'rummy-500', players: [...players], rules: { target: options[0].choices.includes(t) ? t : '500' }, scores: Object.fromEntries(players.map((p) => [p, 0])), dealer: L.rand(players.length), handNo: 0, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  const d = L.shuffle(L.deck()); const n = s.players.length === 2 ? 13 : 7;
  s.hands = {}; for (const p of s.players) s.hands[p] = d.splice(0, n);
  s.discard = [d.pop()]; s.stock = d; s.melds = []; s.melded = Object.fromEntries(s.players.map((p) => [p, []]));
  s.turn = (s.dealer + 1) % s.players.length; s.phase = 'draw'; s.mustUse = null; s.took = null;
  s.log.push(`Hand ${s.handNo + 1} dealt.`);
}
function endHand(s, why) {
  const pts = {}; s.handDraws = 0;
  for (const p of s.players) { const plus = s.melded[p].reduce((a, c) => a + val(c), 0); const minus = s.hands[p].reduce((a, c) => a + val(c), 0); pts[p] = plus - minus; s.scores[p] += pts[p]; }
  s.history.push({ hand: s.handNo, why, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p], total: s.scores[p], melded: s.melded[p].length, left: s.hands[p].length }])) });
  s.log.push(`${why} ${s.players.map((p) => `${p} ${pts[p] >= 0 ? '+' : ''}${pts[p]}`).join(', ')}.`);
  const target = Number(s.rules.target); const top = Math.max(...Object.values(s.scores));
  if (top >= target) { const w = s.players.filter((p) => s.scores[p] === top); if (w.length === 1) { s.status = 'finished'; s.winners = w; s.log.push(`${w[0]} wins with ${top}!`); return; } }
  s.handNo++; s.dealer = (s.dealer + 1) % s.players.length; deal(s);
}
function take(s, p, ids) {
  const cards = ids.map((id) => s.hands[p].find((c) => c.id === id));
  if (cards.some((c) => !c) || new Set(ids).size !== ids.length) throw new Error('Pick cards from your hand.');
  return cards;
}
function afterPlay(s, p) {
  if (s.mustUse !== null && !s.hands[p].some((c) => c.id === s.mustUse)) s.mustUse = null;
  if (!s.hands[p].length) endHand(s, `${p} went out.`);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  const handNo = s.handNo;
  if (s.phase === 'draw') {
    if (a.type !== 'draw') throw new Error('Draw first: from the stock or the discard pile.');
    if (a.from === 'discard') {
      const i = Number(a.index ?? s.discard.length - 1);
      if (!(i >= 0 && i < s.discard.length)) throw new Error('Pick a card in the discard pile.');
      const got = s.discard.splice(i);
      s.hands[p].push(...got); s.mustUse = got.length > 1 ? got[0].id : null; s.took = got[0].id;
      s.log.push(`${p} took ${got.length} card${got.length > 1 ? 's' : ''} from the discard pile.`);
      s.last = { player: p, took: got };
    } else {
      if (!s.stock.length) return endHand(s, 'The stock ran out.');
      s.hands[p].push(s.stock.pop()); s.mustUse = null; s.took = null; s.log.push(`${p} drew from the stock.`); s.last = { player: p, drew: true };
    }
    // A hand where cards only go round the discard pile could go on forever: cap it.
    s.handDraws = (s.handDraws || 0) + 1;
    if (s.handDraws > 120 * s.players.length) { s.handDraws = 0; return endHand(s, 'The hand went on too long.'); }
    s.phase = 'play'; s.moveNo++; return;
  }
  s.moveNo++;
  if (a.type === 'meld') {
    const cards = take(s, p, a.cardIds || []);
    if (!isMeld(cards)) throw new Error('A meld is 3 or 4 of a rank, or 3+ in a row in one suit.');
    s.hands[p] = s.hands[p].filter((c) => !cards.includes(c)); s.melds.push({ cards: sortMeld(cards), by: Object.fromEntries(cards.map((c) => [c.id, p])) }); s.melded[p].push(...cards);
    s.log.push(`${p} melded ${cards.length} cards.`); s.last = { player: p, meld: cards };
    return afterPlay(s, p);
  }
  if (a.type === 'layoff') {
    const [c] = take(s, p, [a.cardId]); const m = s.melds[a.meld];
    if (!m) throw new Error('Pick a meld on the table.');
    if (!isMeld([...m.cards, c])) throw new Error("That card doesn't fit there.");
    s.hands[p] = s.hands[p].filter((x) => x !== c); m.cards = sortMeld([...m.cards, c]); m.by[c.id] = p; s.melded[p].push(c);
    s.log.push(`${p} added a card to a meld.`); s.last = { player: p, layoff: c };
    return afterPlay(s, p);
  }
  if (a.type === 'discard') {
    if (s.mustUse !== null) throw new Error('First meld the bottom card you took from the discard pile.');
    const [c] = take(s, p, [a.cardId]);
    if (c.id === s.took && s.hands[p].length > 1) throw new Error("You can't throw back the card you just picked up.");
    s.hands[p] = s.hands[p].filter((x) => x !== c); s.discard.push(c); s.last = { player: p, discarded: c };
    s.log.push(`${p} discarded.`);
    if (!s.hands[p].length) return endHand(s, `${p} went out.`);
    if (handNo === s.handNo) { s.turn = (s.turn + 1) % s.players.length; s.phase = 'draw'; s.took = null; }
    return;
  }
  throw new Error('Meld, add to a meld, or discard.');
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function view(s, p) {
  return { type: s.type, players: s.players, rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, dealer: s.players[s.dealer], hand: s.hands[p] || [], discard: s.discard, stockCount: s.stock.length, melds: s.melds, mustUse: s.players[s.turn] === p ? s.mustUse : null, took: s.players[s.turn] === p ? s.took : null, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), meldPoints: Object.fromEntries(s.players.map((q) => [q, s.melded[q].reduce((a, c) => a + val(c), 0)])), scores: s.scores, target: Number(s.rules.target), history: s.history, handNo: s.handNo, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Rummy 500', minPlayers: 2, maxPlayers: 4, options, create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `Rummy 500, hand ${s.handNo + 1}: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`), turnMessage: () => 'Your turn in Rummy 500.', finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), isMeld, val };
