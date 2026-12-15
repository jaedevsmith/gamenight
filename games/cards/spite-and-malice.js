'use strict';
// Spite and Malice for two. Each player has a 20-card pay-off pile (top card face up), a hand of five
// and four discard piles of their own. In the middle, up to four shared building piles run ace to queen;
// kings are wild. On your turn fill your hand to five, then play onto the building piles from your hand,
// the top of your pay-off pile or the tops of your discard piles. A finished pile (up to queen) is
// cleared. End your turn by putting a hand card on one of your discard piles. Empty your pay-off pile to win.
const L = require('../lib');
function create(players) {
  if (players.length !== 2) throw new Error('Spite and Malice is for two players.');
  const d = L.shuffle([...L.deck(), ...L.deck()].map((c, i) => ({ ...c, id: i, r: c.r === 14 ? 1 : c.r })));
  const s = { type: 'spite-and-malice', players: [...players], payoff: {}, hands: {}, discards: {}, builds: [[], [], [], []], stock: d, used: [], turn: 0, last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  for (const p of players) { s.payoff[p] = d.splice(0, 20); s.hands[p] = []; s.discards[p] = [[], [], [], []]; }
  // Higher pay-off card goes first.
  const [a, b] = players; s.turn = s.payoff[a][19].r >= s.payoff[b][19].r ? 0 : 1;
  fill(s); s.log.push(`${s.players[s.turn]} goes first.`); return s;
}
// A game can lock up when every useful card is buried. After 150 turns each, the smaller pay-off pile wins.
function nextTurn(s) {
  s.turns = (s.turns || 0) + 1; s.turn = 1 - s.turn;
  if (s.turns >= 300) {
    const [a, b] = s.players; const ca = s.payoff[a].length; const cb = s.payoff[b].length;
    s.status = 'finished'; s.winners = ca === cb ? [a, b] : [ca < cb ? a : b];
    s.log.push(ca === cb ? 'The game stalled with equal pay-off piles: a tie.' : `The game stalled. ${s.winners[0]} has the smaller pay-off pile and wins.`);
    return;
  }
  fill(s);
}
function fill(s) { const p = s.players[s.turn]; while (s.hands[p].length < 5) { if (!s.stock.length) { s.stock = L.shuffle(s.used); s.used = []; } if (!s.stock.length) break; s.hands[p].push(s.stock.pop()); } }
const need = (pile) => pile.length + 1; // the next rank needed (1 = ace)
const fits = (c, pile) => c.r === 13 || c.r === need(pile);
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function source(s, p, from) {
  if (from.hand !== undefined) { const c = s.hands[p].find((x) => x.id === from.hand); return c && { c, take: () => { s.hands[p] = s.hands[p].filter((x) => x !== c); } }; }
  if (from.payoff) { const pile = s.payoff[p]; const c = pile[pile.length - 1]; return c && { c, take: () => pile.pop() }; }
  if (from.discard !== undefined) { const pile = s.discards[p][from.discard]; const c = pile && pile[pile.length - 1]; return c && { c, take: () => pile.pop() }; }
  return null;
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (a.type === 'build') {
    const src = source(s, p, a.from || {}); if (!src) throw new Error('Pick a card to play.');
    const pile = s.builds[a.to]; if (!pile) throw new Error('Pick a building pile.');
    if (!fits(src.c, pile)) throw new Error(`That pile needs a ${['', 'ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen'][need(pile)]} (or a king).`);
    src.take(); pile.push(src.c); s.last = { player: p, card: src.c, to: a.to, fromPayoff: !!(a.from || {}).payoff };
    if (pile.length === 12) { s.used.push(...pile); s.builds[a.to] = []; s.log.push('A pile reached the queen and was cleared.'); }
    if (!s.payoff[p].length) { s.status = 'finished'; s.winners = [p]; s.log.push(`${p} emptied their pay-off pile and wins!`); return; }
    if (!s.hands[p].length) fill(s);
    return;
  }
  if (a.type === 'end') {
    if (s.hands[p].length) throw new Error('End your turn by putting a card on a discard pile.');
    s.log.push(`${p} ended their turn.`); nextTurn(s); return;
  }
  if (a.type === 'discard') {
    const c = s.hands[p].find((x) => x.id === a.cardId); if (!c) throw new Error('Pick a card from your hand.');
    if (!(a.to >= 0 && a.to < 4)) throw new Error('Pick one of your discard piles.');
    s.hands[p] = s.hands[p].filter((x) => x !== c); s.discards[p][a.to].push(c);
    s.last = { player: p, discarded: c }; s.log.push(`${p} ended their turn.`);
    nextTurn(s); return;
  }
  throw new Error('Build, or end your turn with a discard.');
}
function view(s, p) {
  const top = (pile) => pile[pile.length - 1] || null;
  return { type: s.type, players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], builds: s.builds.map((b) => ({ top: top(b), count: b.length, need: need(b) })),
    payoff: Object.fromEntries(s.players.map((q) => [q, { top: top(s.payoff[q]), count: s.payoff[q].length }])), discards: s.discards, stockCount: s.stock.length,
    handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Spite and Malice', minPlayers: 2, maxPlayers: 2, create, move, view, summary: (s) => `Pay-off left: ${s.players.map((p) => `${p} ${s.payoff[p].length}`).join(', ')}`, turnMessage: () => 'Your turn in Spite and Malice.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, -s.payoff[p].length])), lowWins: false }), fits, need };
