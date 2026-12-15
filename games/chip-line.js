'use strict';
// Sequence for 2 or 3 players, or teams at 4 (two teams) and 6 (three teams).
// The 10 x 10 board shows every card except jacks twice (our own layout), and the four corners are free
// spaces that count for everyone. Two decks are shuffled together. On your turn play a card and put a
// chip on one of its two spaces, then draw. Two-eyed jacks (diamonds, clubs) are wild: chip anywhere
// open. One-eyed jacks (hearts, spades) take one of an opponent's chips off, unless it's part of a
// finished line. Holding a card whose spaces are both taken? Trade it in (once a turn).
// Five in a row (across, down or diagonal) is a line. Two sides need two lines; three sides need one.
// Two lines can share one chip.
const L = require('./lib');

const N = 10;
const HAND = { 2: 7, 3: 6, 4: 6, 6: 5 };
const teamsFor = (players) => (players.length === 4 ? [[players[0], players[2]], [players[1], players[3]]] : players.length === 6 ? [[players[0], players[3]], [players[1], players[4]], [players[2], players[5]]] : null);
const isCorner = (x, y) => (x === 0 || x === N - 1) && (y === 0 || y === N - 1);
const wild = (c) => c.r === 11 && (c.s === 'D' || c.s === 'C');
const remover = (c) => c.r === 11 && (c.s === 'H' || c.s === 'S');

// The board: a fixed layout (same every game), every non-jack card twice.
const BOARD = (() => {
  let seed = 20261213;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const cards = [];
  for (let k = 0; k < 2; k++) for (const s of L.SUITS) for (let r = 2; r <= 14; r++) if (r !== 11) cards.push(`${r}${s}`);
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  const out = [];
  let k = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out.push(isCorner(x, y) ? null : cards[k++]);
  return out;
})();
const cellsFor = (c) => BOARD.map((b, i) => (b === `${c.r}${c.s}` ? i : -1)).filter((i) => i >= 0);

function deck() {
  const cards = [];
  let id = 0;
  for (let k = 0; k < 2; k++) for (const s of L.SUITS) for (let r = 2; r <= 14; r++) cards.push({ id: id++, r, s });
  return L.shuffle(cards);
}

function create(players) {
  if (![2, 3, 4, 6].includes(players.length)) throw new Error('Sequence is for 2, 3, 4 or 6 players.');
  const teams = teamsFor(players) || players.map((p) => [p]);
  const state = {
    type: 'chip-line', players: [...players], teams: teamsFor(players), sides: teams,
    chips: Array(N * N).fill(null), // side index per cell
    lines: [], // [{ side, cells: [5 indexes] }]
    need: teams.length === 3 ? 1 : 2,
    pile: deck(), hands: {}, traded: false, turn: L.rand(players.length),
    last: null, moveNo: 0, status: 'active', winners: [], log: [],
  };
  for (const p of players) state.hands[p] = state.pile.splice(0, HAND[players.length]);
  state.log.push(`${state.players[state.turn]} goes first.`);
  return state;
}
const sideIdx = (state, p) => state.sides.findIndex((t) => t.includes(p));
const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;
const locked = (state, i) => state.lines.some((l) => l.cells.includes(i));
const owns = (state, side, i) => { const [x, y] = [i % N, Math.floor(i / N)]; return isCorner(x, y) || state.chips[i] === side; };

// New lines through cell i for side, given the lines already made (sharing at most one chip with each).
function newLines(state, side, i) {
  const x0 = i % N;
  const y0 = Math.floor(i / N);
  const found = [];
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    let sx = x0;
    let sy = y0;
    while (sx - dx >= 0 && sx - dx < N && sy - dy >= 0 && sy - dy < N && owns(state, side, (sy - dy) * N + (sx - dx))) { sx -= dx; sy -= dy; }
    const run = [];
    let cx = sx;
    let cy = sy;
    while (cx >= 0 && cx < N && cy >= 0 && cy < N && owns(state, side, cy * N + cx)) { run.push(cy * N + cx); cx += dx; cy += dy; }
    for (let s = 0; s + 5 <= run.length; s++) {
      const win = run.slice(s, s + 5);
      if (!win.includes(i)) continue;
      const mine = [...state.lines.filter((l) => l.side === side), ...found];
      if (mine.every((l) => l.cells.filter((c) => win.includes(c)).length <= 1)) found.push({ side, cells: win });
    }
  }
  return found;
}
function draw(state, p) {
  if (!state.pile.length) return;
  state.hands[p].push(state.pile.pop());
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const hand = state.hands[player];
  const card = hand.find((c) => c.id === action.cardId);
  if (!card) throw new Error("That card isn't in your hand.");
  const side = sideIdx(state, player);
  if (action.type === 'trade') {
    if (state.traded) throw new Error('One trade a turn.');
    if (card.r === 11 || cellsFor(card).some((i) => state.chips[i] === null)) throw new Error("That card isn't dead: it still has an open space.");
    state.hands[player] = hand.filter((c) => c !== card);
    draw(state, player);
    state.traded = true;
    state.log.push(`${player} traded in a dead card.`);
    return;
  }
  if (action.type !== 'play') throw new Error('Play a card.');
  const i = action.cell;
  if (!Number.isInteger(i) || i < 0 || i >= N * N || isCorner(i % N, Math.floor(i / N))) throw new Error('Pick a space on the board.');
  if (remover(card)) {
    if (state.chips[i] === null || state.chips[i] === side) throw new Error("A one-eyed jack takes off someone else's chip.");
    if (locked(state, i)) throw new Error("That chip is part of a finished line. It stays.");
    state.chips[i] = null;
    state.last = { player, cell: i, removed: true, card };
    state.log.push(`${player} used a one-eyed jack to take a chip off.`);
  } else {
    if (state.chips[i] !== null) throw new Error('That space is taken.');
    if (!wild(card) && BOARD[i] !== `${card.r}${card.s}`) throw new Error("That card doesn't go there.");
    state.chips[i] = side;
    const made = newLines(state, side, i);
    state.lines.push(...made);
    state.last = { player, cell: i, card, lines: made.length };
    state.log.push(`${player} played ${L.describe(card)}${made.length ? ` and made a line${made.length > 1 ? ' (two!)' : ''}` : ''}.`);
    if (state.lines.filter((l) => l.side === side).length >= state.need) {
      state.status = 'finished';
      state.winners = [...state.sides[side]];
      state.log.push(`${state.sides[side].join(' & ')} win${state.sides[side].length > 1 ? '' : 's'}!`);
    }
  }
  state.hands[player] = state.hands[player].filter((c) => c !== card);
  draw(state, player);
  state.traded = false;
  state.moveNo++;
  if (state.status !== 'active') return;
  // Out of cards everywhere: the game ends with the most lines (or a tie).
  if (state.players.every((p) => !state.hands[p].length)) {
    const counts = state.sides.map((_, s) => state.lines.filter((l) => l.side === s).length);
    const best = Math.max(...counts);
    state.status = 'finished';
    state.winners = state.sides.filter((_, s) => counts[s] === best).flat();
    state.log.push('Out of cards.');
    return;
  }
  do { state.turn = (state.turn + 1) % state.players.length; } while (!state.hands[state.players[state.turn]].length);
}

function view(state, player) {
  return {
    type: state.type, players: state.players, teams: state.teams, sides: state.sides, side: sideIdx(state, player),
    partner: (state.teams && (state.teams.find((t) => t.includes(player)) || []).find((p) => p !== player)) || null,
    turn: currentPlayer(state), waitingOn: waitingOn(state), board: BOARD, chips: state.chips, lines: state.lines, need: state.need,
    hand: state.hands[player] || [], traded: state.traded, pileCount: state.pile.length,
    handCounts: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    lineCounts: state.sides.map((_, s) => state.lines.filter((l) => l.side === s).length),
    last: state.last, moveNo: state.moveNo, status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `Lines: ${state.sides.map((t, s) => `${t.join(' & ')} ${state.lines.filter((l) => l.side === s).length}`).join(', ')} (need ${state.need})`);
const turnMessage = () => 'Your turn in Sequence.';
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, state.lines.filter((l) => l.side === sideIdx(state, p)).length])), lowWins: false });

module.exports = { name: 'Sequence', minPlayers: 2, maxPlayers: 6, sizes: [2, 3, 4, 6], teamSizes: [4, 6], teamsFor, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, BOARD, cellsFor, isCorner, wild, remover, N };
