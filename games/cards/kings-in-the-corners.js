'use strict';
// Kings in the Corners, 2 to 4. Seven cards each; four cards face up at the sides of the deck, and the
// corners start empty. Each turn draw a card, then play as many as you like: build down in alternating
// colors on any of the eight piles (red 7 on a black 8), put a king in an empty corner, put any card on
// an empty side, or move a whole pile onto another where it fits. End your turn when you're done.
// First out of cards wins.
const L = require('../lib');
const red = (c) => c.s === 'H' || c.s === 'D';
function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Kings in the Corners is for 2 to 4 players.');
  const d = L.shuffle(L.deck().map((c) => ({ ...c, r: c.r === 14 ? 1 : c.r }))); // ace is low here
  const s = { type: 'kings-in-the-corners', players: [...players], hands: {}, piles: Array.from({ length: 8 }, () => []), stock: d, turn: L.rand(players.length), drew: false, last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  for (const p of players) s.hands[p] = d.splice(0, 7);
  for (let i = 0; i < 4; i++) { const c = d.pop(); if (c.r === 13) s.piles[4 + i].push(c); else s.piles[i].push(c); }
  startTurn(s); return s;
}
function startTurn(s) { const p = s.players[s.turn]; if (s.stock.length) { const c = s.stock.pop(); s.hands[p].push(c); s.drawnId = c.id; } else s.drawnId = null; s.played = 0; }
const top = (pile) => pile[pile.length - 1];
function canPlace(s, c, i) { const pile = s.piles[i]; if (!pile.length) return i >= 4 ? c.r === 13 : true; const t = top(pile); return c.r === t.r - 1 && red(c) !== red(t); }
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (a.type === 'play') {
    const c = s.hands[p].find((x) => x.id === a.cardId);
    if (!c) throw new Error("That card isn't in your hand.");
    if (!(a.to >= 0 && a.to < 8) || !canPlace(s, c, a.to)) throw new Error(a.to >= 4 && !s.piles[a.to].length ? 'Only a king starts a corner.' : 'It has to be one lower and the other color.');
    s.hands[p] = s.hands[p].filter((x) => x !== c); s.piles[a.to].push(c); s.played++;
    s.last = { player: p, card: c, to: a.to };
    if (!s.hands[p].length) { s.status = 'finished'; s.winners = [p]; s.log.push(`${p} played their last card and wins!`); }
    return;
  }
  if (a.type === 'shift') {
    const from = s.piles[a.from]; const to = s.piles[a.to];
    if (!from || !to || a.from === a.to || !from.length) throw new Error('Pick a pile to move.');
    if (a.from >= 4) throw new Error('Corner piles stay put.');
    const bottom = from[0];
    const ok = to.length ? (bottom.r === top(to).r - 1 && red(bottom) !== red(top(to))) : (a.to >= 4 ? bottom.r === 13 : true);
    if (!ok) throw new Error("That pile doesn't fit there.");
    s.piles[a.to] = to.concat(from); s.piles[a.from] = [];
    s.last = { player: p, shifted: [a.from, a.to] }; s.log.push(`${p} moved a pile.`);
    return;
  }
  if (a.type === 'end') {
    s.log.push(`${p} played ${s.played} card${s.played === 1 ? '' : 's'}.`);
    if (!s.stock.length && s.players.every((q) => !s.hands[q].some((c) => [0, 1, 2, 3, 4, 5, 6, 7].some((i) => canPlace(s, c, i))))) {
      const lo = Math.min(...s.players.map((q) => s.hands[q].length)); s.status = 'finished'; s.winners = s.players.filter((q) => s.hands[q].length === lo); s.log.push('Nobody can play and the deck is gone: fewest cards wins.'); return;
    }
    s.turn = (s.turn + 1) % s.players.length; startTurn(s); return;
  }
  throw new Error('Play a card, move a pile, or end your turn.');
}
function view(s, p) {
  const mine = s.players[s.turn] === p && s.status === 'active';
  const hand = s.hands[p] || [];
  return { type: s.type, players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand, piles: s.piles, stockCount: s.stock.length, drawnId: mine ? s.drawnId : null,
    targets: mine ? Object.fromEntries(hand.map((c) => [c.id, [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => canPlace(s, c, i))])) : {},
    handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Kings in the Corners', minPlayers: 2, maxPlayers: 4, create, move, view, summary: (s) => `Cards: ${s.players.map((p) => `${p} ${s.hands[p].length}`).join(', ')}`, turnMessage: () => 'Your turn in Kings in the Corners.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, -s.hands[p].length])), lowWins: false }), handCount: (s, p) => s.hands[p].length, tapNoun: 'card', canPlace };
