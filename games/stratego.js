'use strict';
// Stratego for two. Both players set up their 40 pieces at the same time without seeing the other's,
// then take turns moving one piece. Ranks stay hidden from the opponent until a battle reveals them.
// Coordinates are [row, col] on a 10x10 board. The first player's army starts on rows 6-9,
// the second player's on rows 0-3. Lakes sit in rows 4-5.
const crypto = require('crypto');
const R = require('../public/games/stratego-rules');

const describe = R.titled;

function create(players) {
  if (players.length !== 2) throw new Error('Stratego is for two players.');
  return {
    type: 'stratego',
    players: [...players],
    phase: 'setup',
    ready: Object.fromEntries(players.map((p) => [p, false])),
    board: Array.from({ length: R.SIZE }, () => Array(R.SIZE).fill(null)),
    nextId: 0,
    turn: 0,
    moves: 0,
    recent: Object.fromEntries(players.map((p) => [p, []])), // last few moves, for the two-square rule
    captured: Object.fromEntries(players.map((p) => [p, []])), // ranks each player has lost
    last: null,
    status: 'active',
    winners: [],
    endReason: null,
    log: [],
  };
}

// A player's layout is 40 ranks, front row first, each row left to right as that player sees it.
function square(state, player, k) {
  const row = Math.floor(k / 10);
  const col = k % 10;
  return state.players.indexOf(player) === 0 ? [6 + row, col] : [3 - row, 9 - col];
}

function pieces(state, player) {
  const out = [];
  for (let r = 0; r < R.SIZE; r++) for (let c = 0; c < R.SIZE; c++) {
    const cell = state.board[r][c];
    if (cell && cell.owner === player) out.push([r, c, cell]);
  }
  return out;
}
function legalMoves(state, player) {
  const out = [];
  for (const [r, c, cell] of pieces(state, player)) for (const to of R.targets(state.board, r, c, cell.rank, player)) out.push({ from: [r, c], to });
  return out;
}

const waitingOn = (state) => (state.status !== 'active' ? [] : state.phase === 'setup' ? state.players.filter((p) => !state.ready[p]) : [state.players[state.turn]]);
const currentPlayer = (state) => waitingOn(state)[0] || null;

function finish(state, winners, reason) {
  state.status = 'finished';
  state.winners = winners;
  state.endReason = reason;
  state.log.push(winners.length === 1 ? `Game over. ${winners[0]} wins: ${reason}.` : `Game over. It's a draw: ${reason}.`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (!state.players.includes(player)) throw new Error("You're not in this game.");
  const opp = state.players.find((p) => p !== player);

  if (action.type === 'resign') {
    state.log.push(`${player} surrendered.`);
    return finish(state, [opp], `${player} surrendered`);
  }

  if (state.phase === 'setup') {
    if (action.type === 'unready') {
      if (!state.ready[player]) throw new Error("You haven't finished your setup yet.");
      for (const [r, c] of pieces(state, player)) state.board[r][c] = null;
      state.ready[player] = false;
      state.log.push(`${player} is rearranging their army.`);
      return;
    }
    if (action.type !== 'setup') throw new Error('Set up your army first.');
    if (state.ready[player]) throw new Error("You've already set up. Change your setup to rearrange.");
    const layout = action.layout;
    if (!Array.isArray(layout) || layout.length !== 40) throw new Error('Place all 40 pieces.');
    const want = Object.fromEntries(R.ARMY.map(([rank, n]) => [rank, n]));
    for (const rank of layout) {
      if (!(rank in want)) throw new Error("That layout has a piece that doesn't exist.");
      want[rank]--;
    }
    if (Object.values(want).some((n) => n !== 0)) throw new Error("That layout doesn't have the right pieces. Use Shuffle to start from a full army.");
    layout.forEach((rank, k) => {
      const [r, c] = square(state, player, k);
      state.board[r][c] = { id: state.nextId++, owner: player, rank: typeof rank === 'string' ? rank : Number(rank), moved: false, known: false };
    });
    state.ready[player] = true;
    state.log.push(`${player} has set up their army.`);
    if (state.players.every((p) => state.ready[p])) {
      state.phase = 'play';
      state.turn = crypto.randomInt(2);
      state.log.push(`Both armies are in place. ${state.players[state.turn]} moves first.`);
    }
    return;
  }

  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  if (action.type !== 'move') throw new Error('Unknown move.');
  const [fr, fc] = Array.isArray(action.from) ? action.from : [];
  const [tr, tc] = Array.isArray(action.to) ? action.to : [];
  if (![fr, fc, tr, tc].every(Number.isInteger) || !R.inside(fr, fc) || !R.inside(tr, tc)) throw new Error('Bad move.');
  const piece = state.board[fr][fc];
  if (!piece || piece.owner !== player) throw new Error("That isn't one of your pieces.");
  if (!R.movable(piece.rank)) throw new Error(`${R.NAME[piece.rank]}s can't move.`);
  if (!R.targets(state.board, fr, fc, piece.rank, player).some(([r, c]) => r === tr && c === tc)) {
    throw new Error(R.isLake(tr, tc) ? "Pieces can't go into the lakes." : piece.rank === 2 ? 'Scouts move in a straight line through empty squares.' : 'Pieces move one square up, down, left or right.');
  }
  // Two-square rule: no more than three moves in a row back and forth between the same two squares.
  const key = (a, b) => [`${a}`, `${b}`].sort().join('|');
  const span = key([fr, fc], [tr, tc]);
  const recent = state.recent[player];
  if (recent.length >= 3 && recent.slice(-3).every((m) => m.id === piece.id && m.span === span)) {
    throw new Error("You can't move the same piece back and forth between the same two squares more than three times in a row.");
  }
  recent.push({ id: piece.id, span });
  if (recent.length > 3) recent.shift();

  const target = state.board[tr][tc];
  const distance = Math.abs(tr - fr) + Math.abs(tc - fc);
  piece.moved = true;
  if (distance > 1) piece.known = true; // only a Scout can do that, and everyone saw it
  state.moves++;
  state.board[fr][fc] = null;
  const last = { by: player, from: [fr, fc], to: [tr, tc], battle: null };

  if (!target) {
    state.board[tr][tc] = piece;
    state.log.push(`${player} moved.`);
  } else {
    const outcome = R.battle(piece.rank, target.rank);
    last.battle = { attacker: piece.rank, defender: target.rank, defenderOwner: opp, outcome };
    if (outcome === 'attacker') {
      state.captured[opp].push(target.rank);
      piece.known = true;
      state.board[tr][tc] = piece;
    } else if (outcome === 'defender') {
      state.captured[player].push(piece.rank);
      target.known = true;
      state.board[tr][tc] = target;
    } else {
      state.captured[player].push(piece.rank);
      state.captured[opp].push(target.rank);
      state.board[tr][tc] = null;
    }
    const verdict = { attacker: `${describe(piece.rank)} won`, defender: `${describe(target.rank)} held`, neither: 'both were lost' }[outcome];
    state.log.push(`${player}'s ${describe(piece.rank)} attacked ${opp}'s ${describe(target.rank)}: ${verdict}.`);
  }
  state.last = last;

  if (target && target.rank === 'F' && last.battle.outcome === 'attacker') return finish(state, [player], `${player} captured the flag`);
  const theyCan = legalMoves(state, opp).length > 0;
  const iCan = legalMoves(state, player).length > 0;
  if (!theyCan && !iCan) return finish(state, [...state.players], 'neither army has a piece that can move');
  if (!theyCan) return finish(state, [player], `${opp} has no pieces left that can move`);
  state.turn = state.players.indexOf(opp);
}

function view(state, player) {
  const done = state.status === 'finished';
  const board = state.board.map((row) => row.map((cell) => {
    if (!cell) return null;
    const mine = cell.owner === player;
    // During setup the other army stays off the board entirely.
    if (!mine && state.phase === 'setup') return null;
    return { id: cell.id, owner: cell.owner, mine, rank: mine || cell.known || done ? cell.rank : null, moved: cell.moved, known: cell.known };
  }));
  return {
    type: state.type,
    players: state.players,
    flip: state.players.indexOf(player) === 1,
    phase: state.phase,
    ready: state.ready,
    turn: currentPlayer(state),
    waitingOn: waitingOn(state),
    board,
    captured: state.captured,
    last: state.last,
    moves: state.moves,
    status: state.status,
    winners: state.winners,
    endReason: state.endReason,
    log: state.log.slice(-8),
  };
}

function summary(state) {
  if (state.status === 'finished') return state.winners.length === 1 ? `Finished. ${state.winners[0]} won.` : 'Finished in a draw.';
  if (state.phase === 'setup') return state.players.map((p) => `${p} ${state.ready[p] ? 'is ready' : 'is setting up'}`).join(', ') + '.';
  return state.players.map((p) => `${p} has ${pieces(state, p).length} pieces`).join(', ') + '.';
}
function turnMessage(state) {
  if (state.phase === 'setup') return 'Set up your army in Stratego.';
  const last = state.last;
  if (last && last.battle) {
    const b = last.battle;
    const verdict = { attacker: `took your ${describe(b.defender)}`, defender: `lost to your ${describe(b.defender)}`, neither: `traded with your ${describe(b.defender)}` }[b.outcome];
    return `${last.by}'s ${describe(b.attacker)} ${verdict}. Your move in Stratego.`;
  }
  return 'Your move in Stratego.';
}
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, state.winners.length === 1 && state.winners[0] === p ? 1 : 0])), lowWins: false });

module.exports = { name: 'Stratego', minPlayers: 2, maxPlayers: 2, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, legalMoves, square };
