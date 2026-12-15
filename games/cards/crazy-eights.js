'use strict';
// Crazy Eights, 2 to 7. Seven cards each with two players, five with more. Match the top card by suit
// or rank; eights are wild (name a suit). Can't play? Draw until you can, or until the deck runs out and
// you pass. First out wins the hand. Scoring (to 100, if you play more than one hand): eights 50,
// faces 10, aces 1, others face value, collected from the other hands.
const L = require('../lib');
const LENGTH = ['One hand', 'First to 100'];
const value = (c) => (c.r === 8 ? 50 : c.r === 14 ? 1 : c.r > 10 ? 10 : c.r);
function deal(state) {
  const deck = L.shuffle(L.deck());
  const n = state.players.length === 2 ? 7 : 5;
  state.hands = {}; for (const p of state.players) state.hands[p] = deck.splice(0, n);
  let top = deck.pop(); while (top.r === 8) { deck.unshift(top); top = deck.pop(); }
  state.pile = deck; state.discard = [top]; state.suit = top.s; state.passes = 0;
  state.turn = (state.dealer + 1) % state.players.length;
}
function create(players, opts = {}) {
  if (players.length < 2 || players.length > 7) throw new Error('Crazy Eights is for 2 to 7 players.');
  const length = LENGTH.includes((opts.rules || {}).length) ? opts.rules.length : LENGTH[0];
  const s = { type: 'crazy-eights', players: [...players], rules: { length }, scores: Object.fromEntries(players.map((p) => [p, 0])), dealer: L.rand(players.length), handNo: 0, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
const top = (s) => s.discard[s.discard.length - 1];
const fits = (s, c) => c.r === 8 || c.s === s.suit || c.r === top(s).r;
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
const currentPlayer = (s) => waitingOn(s)[0] || null;
function endHand(s, w) {
  const pts = s.players.filter((p) => p !== w).reduce((a, p) => a + s.hands[p].reduce((x, c) => x + value(c), 0), 0);
  s.scores[w] += pts;
  s.history.push({ hand: s.handNo, winner: w, results: Object.fromEntries(s.players.map((p) => [p, { points: p === w ? pts : 0, total: s.scores[p] }])) });
  s.log.push(`${w} went out (+${pts}).`);
  if (s.rules.length === LENGTH[0] || s.scores[w] >= 100) { s.status = 'finished'; s.winners = [w]; return; }
  s.handNo++; s.dealer = (s.dealer + 1) % s.players.length; deal(s);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  const hand = s.hands[p];
  if (a.type === 'draw') {
    if (hand.some((c) => fits(s, c))) throw new Error('You have a card you can play.');
    if (!s.pile.length) { const t = s.discard.pop(); s.pile = L.shuffle(s.discard); s.discard = [t]; }
    if (!s.pile.length) { s.log.push(`${p} passed.`); s.passes++; s.last = { player: p, passed: true }; s.moveNo++; if (s.passes >= s.players.length) { const lo = Math.min(...s.players.map((q) => s.hands[q].reduce((x, c) => x + value(c), 0))); return endHand(s, s.players.find((q) => s.hands[q].reduce((x, c) => x + value(c), 0) === lo)); } s.turn = (s.turn + 1) % s.players.length; return; }
    const c = s.pile.pop(); hand.push(c); s.drawn = c.id; return;
  }
  if (a.type !== 'play') throw new Error('Play a card or draw.');
  const c = hand.find((x) => x.id === a.cardId);
  if (!c) throw new Error("That card isn't in your hand.");
  if (!fits(s, c)) throw new Error(`Match the ${L.SUIT_NAME[s.suit]} or the ${L.RANK_NAME[top(s).r] || top(s).r}, or play an eight.`);
  if (c.r === 8 && !L.SUITS.includes(a.suit)) throw new Error('Name a suit for your eight.');
  s.hands[p] = hand.filter((x) => x !== c); s.discard.push(c); s.suit = c.r === 8 ? a.suit : c.s; s.passes = 0; s.drawn = null;
  s.last = { player: p, card: c, suit: s.suit }; s.moveNo++;
  s.log.push(`${p} played ${L.describe(c)}${c.r === 8 ? ` and named ${L.SUIT_NAME[s.suit]}` : ''}.`);
  if (!s.hands[p].length) return endHand(s, p);
  s.turn = (s.turn + 1) % s.players.length;
}
function view(s, p) {
  const mine = s.players[s.turn] === p && s.status === 'active';
  return { type: s.type, players: s.players, rules: s.rules, turn: currentPlayer(s), waitingOn: waitingOn(s), top: top(s), suit: s.suit, hand: s.hands[p] || [], playable: mine ? (s.hands[p] || []).filter((c) => fits(s, c)).map((c) => c.id) : [], drawn: mine ? s.drawn : null, pileCount: s.pile.length, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), scores: s.scores, history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Crazy Eights', minPlayers: 2, maxPlayers: 7, options: [{ id: 'length', label: 'Length', choices: LENGTH, default: LENGTH[0] }], create, move, view, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `Cards left: ${s.players.map((p) => `${p} ${s.hands[p].length}`).join(', ')}`), turnMessage: () => 'Your turn in Crazy Eights.', currentPlayer, waitingOn, finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), handCount: (s, p) => s.hands[p].length, tapNoun: 'card' };
