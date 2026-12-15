'use strict';
// Double Solitaire: two players, each with their own Klondike layout (their own deck), building on eight
// shared foundations. Take turns: make any moves you like; turning a card from your stock ends your turn
// (so does passing). You can go back through your stock three times. The game ends when someone gets all
// 52 cards home, or when both players pass in a row. Most cards on the foundations wins.
const crypto = require('crypto');
const { rngFrom } = require('./core');
const K = require('./patience').klondike.race;
const KEEP = ['tableau', 'stock', 'waste', 'passes', 'stuckPasses', 'last', 'cells', 'reserve'];
const owner = (s, c) => s.players[c.id >= 100 ? 1 : 0];
const homeOf = (s, p) => s.found.reduce((n, f) => n + f.filter((c) => owner(s, c) === p).length, 0);

function create(players) {
  if (players.length !== 2) throw new Error('Double Solitaire is for 2 players.');
  const boards = {}; let found = null;
  players.forEach((p, k) => {
    const b = K.init(rngFrom(crypto.randomInt(2 ** 31)), {});
    const bump = (c) => { c.id += k * 100; };
    b.tableau.forEach((col) => col.forEach(bump)); b.stock.forEach(bump); b.waste.forEach(bump);
    found = Array.from({ length: 8 }, () => []); delete b.found; b.recycles = 0; boards[p] = b;
  });
  return { type: 'double-solitaire', players: [...players], boards, found, turn: 0, passes: 0, moveNo: 0, moves: Object.fromEntries(players.map((p) => [p, 0])), status: 'active', winners: [], last: null, log: [`${players[0]} goes first.`] };
}
const currentPlayer = (s) => (s.status === 'active' ? s.players[s.turn] : null);
function endTurn(s, why) { s.turn = 1 - s.turn; s.log.push(why); if (s.log.length > 30) s.log.shift(); }
function finish(s) {
  s.status = 'finished'; const [a, b] = s.players.map((p) => homeOf(s, p));
  s.winners = a === b ? [...s.players] : [a > b ? s.players[0] : s.players[1]];
  s.log.push(a === b ? `Tie at ${a} cards home.` : `${s.winners[0]} wins, ${Math.max(a, b)} to ${Math.min(a, b)}.`);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (p !== currentPlayer(s)) throw new Error(`It's ${currentPlayer(s)}'s turn.`);
  const mine = s.boards[p];
  if (a.type === 'pass' || a.type === 'finish') {
    s.passes++; s.moveNo++; s.moves[p]++; s.last = { player: p, pass: true };
    if (s.passes >= 2) { s.log.push(`${p} passes too.`); return finish(s); }
    return endTurn(s, `${p} passes.`);
  }
  if (a.type === 'draw' && !mine.stock.length) {
    if (!mine.waste.length) throw new Error('Nothing left to turn. Pass instead.');
    if (mine.recycles >= 3) throw new Error('You\'ve been through your stock three times. Pass instead.');
  }
  const recycle = a.type === 'draw' && !mine.stock.length;
  const b = { ...mine, found: s.found };
  K.move(b, a);
  for (const k of KEEP) mine[k] = b[k]; s.found = b.found;
  s.moveNo++; s.moves[p]++; s.passes = 0; s.last = { player: p, action: a.type };
  if (homeOf(s, p) === 52) return finish(s);
  if (a.type === 'draw') {
    if (recycle) { mine.recycles++; return; } // turned the waste back over: still your turn
    endTurn(s, `${p} turned a card from the stock.`);
  }
}
function view(s, p) {
  const me = s.players.includes(p) ? p : s.players[0];
  const b = { ...s.boards[me], found: s.found };
  const v = K.view(b, {}, false);
  const opp = s.players.find((q) => q !== me);
  return {
    type: 'double-solitaire', race: false, turnBased: true, players: s.players, turn: currentPlayer(s), waitingOn: s.status === 'active' ? [currentPlayer(s)] : [],
    mine: { ...v, variant: 'klondike', home: homeOf(s, me), total: 52, recyclesLeft: 3 - (s.boards[me].recycles || 0), passesLeft: 3 - (s.boards[me].recycles || 0) },
    theirs: { tableau: s.boards[opp].tableau.map((col) => col.map((c) => (c.up ? c : { id: c.id, up: false }))), waste: s.boards[opp].waste.slice(-1), stock: s.boards[opp].stock.length },
    myDone: false, myMoves: s.moves[me] || 0,
    progress: Object.fromEntries(s.players.map((q) => [q, { text: `${homeOf(s, q)}/52 home`, done: s.status !== 'active', moves: s.moves[q], score: homeOf(s, q), result: null }])),
    last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8),
  };
}
module.exports = {
  name: 'Double Solitaire', minPlayers: 2, maxPlayers: 2, create, move, view, currentPlayer,
  summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `${s.players.map((q) => `${q} ${homeOf(s, q)}`).join(', ')} cards home`),
  turnMessage: () => 'Your turn in Double Solitaire.',
  finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((q) => [q, homeOf(s, q)])), lowWins: false }),
};
