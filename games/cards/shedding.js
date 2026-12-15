'use strict';
// Shedding games with action cards: Switch and Dirty Sevens. Seven cards each. Match the top card by
// suit or rank. Or draw one card (you can play it if it fits). First to empty their hand wins the hand.
//   Switch: aces are wild (name a suit), 2s make the next player draw 2 unless they add another 2,
//           8s skip the next player, jacks reverse.
//   Dirty Sevens: 7s make the next player draw 4 and miss their turn unless they add another 7, jacks are
//           wild (not on a 7), aces skip the next player, and after a 3 you may play another card that
//           matches it or stop.
// Longer game: leftover cards count against you (ace 1, faces 10); reach 100 and you're out. Last left wins.
const L = require('../lib');
const LENGTH = ['One hand', 'Last one under 100'];
const val = (c) => (c.r === 14 ? 1 : c.r > 10 ? 10 : c.r);

const SPECS = {
  switch: { name: 'Switch', wild: 14, penalty: { r: 2, n: 2 }, skip: 8, reverse: 11 },
  'dirty-sevens': { name: 'Dirty Sevens', wild: 11, penalty: { r: 7, n: 4, missTurn: true }, skip: 14, again: 3 },
};

function make(type) {
  const S = SPECS[type];
  function create(players, opts = {}) {
    if (players.length < 2 || players.length > 6) throw new Error(`${S.name} is for 2 to 6 players.`);
    const length = LENGTH.includes((opts.rules || {}).length) ? opts.rules.length : LENGTH[0];
    const s = { type, players: [...players], rules: { length }, scores: Object.fromEntries(players.map((p) => [p, 0])), out: [], dealer: L.rand(players.length), handNo: 0, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
    deal(s); return s;
  }
  const live = (s) => s.players.filter((p) => !s.out.includes(p));
  function deal(s) {
    const d = L.shuffle(L.deck());
    s.hands = {}; for (const p of s.players) s.hands[p] = s.out.includes(p) ? [] : d.splice(0, 7);
    const top = d.pop(); s.discard = [top]; s.pile = d; s.suit = top.s; s.dir = 1; s.pending = 0; s.phase = 'play'; s.drawn = null;
    s.turn = s.players.indexOf(step(s, s.players[s.dealer], 1));
  }
  function step(s, from, k) { let i = s.players.indexOf(from); let n = 0; while (n < k) { i = (i + s.dir + s.players.length) % s.players.length; if (!s.out.includes(s.players[i])) n++; } return s.players[i]; }
  const top = (s) => s.discard[s.discard.length - 1];
  function drawOne(s, p) {
    if (!s.pile.length) { const keep = s.discard.pop(); s.pile = L.shuffle(s.discard); s.discard = [keep]; }
    if (!s.pile.length) return null;
    const c = s.pile.pop(); s.hands[p].push(c); return c;
  }
  function fits(s, c) {
    if (s.pending) return c.r === S.penalty.r;
    if (s.phase === 'again') return c.s === top(s).s || c.r === top(s).r;
    return c.r === S.wild || c.s === s.suit || c.r === top(s).r;
  }
  function endHand(s, w) {
    const pts = {}; for (const p of live(s)) { pts[p] = s.hands[p].reduce((a, c) => a + val(c), 0); s.scores[p] += pts[p]; }
    s.history.push({ hand: s.handNo, winner: w, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p] || 0, total: s.scores[p] }])) });
    s.log.push(`${w} went out!`);
    if (s.rules.length === LENGTH[0]) { s.status = 'finished'; s.winners = [w]; return; }
    for (const p of live(s)) if (s.scores[p] >= 100) { s.out.push(p); s.log.push(`${p} reached ${s.scores[p]} and is out.`); }
    const left = live(s);
    if (left.length <= 1) { s.status = 'finished'; s.winners = left.length ? left : [w]; s.log.push(`${s.winners[0]} wins!`); return; }
    s.handNo++; s.dealer = s.players.indexOf(step(s, s.players[s.dealer], 1)); deal(s);
  }
  function nextTurn(s, p, k = 1) { s.turn = s.players.indexOf(step(s, p, k)); s.phase = 'play'; s.drawn = null; }
  function move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
    s.moveNo++;
    if (a.type === 'draw') {
      if (s.phase !== 'play' || s.drawn !== null) throw new Error("You've already drawn.");
      if (s.pending) {
        let n = 0; for (let i = 0; i < s.pending; i++) if (drawOne(s, p)) n++;
        s.log.push(`${p} picked up ${n}.`); s.last = { player: p, drew: n }; s.pending = 0;
        if (S.penalty.missTurn) return nextTurn(s, p);
        return; // Switch: after picking up you carry on with your turn.
      }
      const c = drawOne(s, p); s.last = { player: p, drew: c ? 1 : 0 };
      s.log.push(`${p} drew a card.`);
      if (!c || !fits(s, c)) return nextTurn(s, p);
      s.drawn = c.id; return;
    }
    if (a.type === 'pass') {
      if (s.phase !== 'again' && s.drawn === null) throw new Error('Play a card or draw.');
      s.log.push(`${p} passed.`); return nextTurn(s, p);
    }
    if (a.type !== 'play') throw new Error('Play a card or draw.');
    const c = s.hands[p].find((x) => x.id === a.cardId); if (!c) throw new Error("That card isn't in your hand.");
    if (s.drawn !== null && c.id !== s.drawn) throw new Error('You can only play the card you just drew.');
    if (!fits(s, c)) throw new Error(s.pending ? `Play a ${L.RANK_NAME ? L.RANK_NAME[S.penalty.r] || S.penalty.r : S.penalty.r} or pick up ${s.pending}.` : "That card doesn't match.");
    s.hands[p] = s.hands[p].filter((x) => x !== c); s.discard.push(c); s.suit = c.s; s.last = { player: p, card: c };
    if (c.r === S.wild && s.phase !== 'again') { if (!['S', 'H', 'C', 'D'].includes(a.suit)) throw new Error('Name a suit.'); s.suit = a.suit; s.last.suit = a.suit; }
    s.log.push(`${p} played a card${c.r === S.wild && s.phase !== 'again' ? ` and named ${L.SUIT_NAME[s.suit]}` : ''}.`);
    if (!s.hands[p].length) return endHand(s, p);
    if (c.r === S.penalty.r) { s.pending += S.penalty.n; return nextTurn(s, p); }
    if (c.r === S.skip) return nextTurn(s, p, 2);
    if (S.reverse && c.r === S.reverse) { s.dir = -s.dir; return nextTurn(s, p, live(s).length === 2 ? 2 : 1); }
    if (S.again && c.r === S.again) { s.phase = 'again'; s.drawn = null; return; }
    return nextTurn(s, p);
  }
  const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
  function view(s, p) {
    const mine = s.status === 'active' && s.players[s.turn] === p;
    return { type, players: s.players, rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], top: top(s), suit: s.suit, dir: s.dir, pending: s.pending, phase: s.phase, drawn: mine ? s.drawn : null, playable: mine ? s.hands[p].filter((c) => fits(s, c) && (s.drawn === null || c.id === s.drawn)).map((c) => c.id) : [], wild: S.wild, pileCount: s.pile.length, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), out: s.out, scores: s.scores, history: s.history, handNo: s.handNo, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
  }
  return { name: S.name, minPlayers: 2, maxPlayers: 6, options: [{ id: 'length', label: 'Length', choices: LENGTH, default: LENGTH[0] }], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `${S.name}: ${s.players.map((p) => `${p} ${s.hands[p].length} cards`).join(', ')}`), turnMessage: (s) => (s.pending ? `Pick up ${s.pending} or pass it on in ${S.name}.` : `Your turn in ${S.name}.`), finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.rules.length === LENGTH[0] ? (s.winners.includes(p) ? 1 : 0) : -s.scores[p]])), lowWins: false }), handCount: (s, p) => s.hands[p].length, tapNoun: 'card', spec: S };
}
module.exports = { switch: make('switch'), 'dirty-sevens': make('dirty-sevens'), val };
