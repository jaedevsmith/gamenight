'use strict';
// Race board games: Ludo, Trouble, Snakes and Ladders, Candy Land.
const L = require('../lib');
const d6 = () => 1 + Math.floor(Math.random() * 6);
const waitOne = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
const own = (s, p) => { if (s.status !== 'active') throw new Error('This game is over.'); if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`); s.moveNo++; };

// ---------- Ludo and Trouble: one engine, different tracks.
//   Ludo (2-4): 52-square track; roll a 6 to bring a token out; a 6 rolls again. Land on a lone opposing
//     token (not on a safe square ★) to send it home. Tokens of the same color can share a square. After
//     51 squares you turn up your home column (5 squares) and need the exact roll to reach home.
//   Trouble (2-4): 28-space track; a 6 brings a peg out and rolls again; land on an opponent to send it
//     back; you can't land on your own peg. After one lap, the exact roll moves you into your 4 finish holes.
const CFG = {
  ludo: { name: 'Ludo', T: 52, main: 51, home: 6, safe: [0, 8, 13, 21, 26, 34, 39, 47], blockOwn: false, finishSlots: false },
  trouble: { name: 'Trouble', T: 28, main: 28, home: 4, safe: [], blockOwn: true, finishSlots: true },
};
function makeRace(type) {
  const C = CFG[type]; const FIN = C.main + C.home - 1;
  const startOf = (s, i) => (s.seats[i] * C.T) / 4;
  const abs = (s, i, r) => (startOf(s, i) + r) % C.T;
  function create(players) {
    if (players.length < 2 || players.length > 4) throw new Error(`${C.name} is for 2 to 4 players.`);
    const seats = players.length === 2 ? [0, 2] : players.length === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    return { type, players: [...players], seats, tokens: players.map(() => [-1, -1, -1, -1]), turn: 0, phase: 'roll', roll: 0, moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  }
  function legal(s, i, roll) {
    const out = []; const toks = s.tokens[i]; const seen = new Set();
    toks.forEach((r, t) => {
      if (r === FIN && !C.finishSlots) return;
      let to;
      if (r === -1) { if (roll !== 6) return; to = 0; } else { to = r + roll; if (to > FIN) return; }
      if (C.finishSlots && r >= C.main) return; // pegs in finish holes stay put
      const key = `${r}>${to}`; if (seen.has(key) && !C.blockOwn) return; seen.add(key);
      if (C.blockOwn && toks.some((x, k) => k !== t && x === to && (to < C.main || C.finishSlots))) return;
      out.push({ token: t, from: r, to });
    });
    return out;
  }
  function move(s, p, a) {
    own(s, p); const i = s.turn;
    if (s.phase === 'roll') {
      if (a.type !== 'roll') throw new Error('Roll the die.');
      s.roll = d6(); s.last = { player: p, roll: s.roll };
      const ms = legal(s, i, s.roll);
      if (!ms.length) { s.log.push(`${p} rolled ${s.roll}: no move.`); if (s.roll !== 6) s.turn = (s.turn + 1) % s.players.length; return; }
      s.phase = 'move'; return;
    }
    if (a.type !== 'move') throw new Error('Move a token.');
    const m = legal(s, i, s.roll).find((x) => x.token === Number(a.token)); if (!m) throw new Error("That token can't move that far.");
    s.tokens[i][m.token] = m.to; let hit = null;
    if (m.to < C.main) {
      const sq = abs(s, i, m.to);
      if (!C.safe.includes(sq)) s.players.forEach((q, j) => { if (j === i) return; s.tokens[j].forEach((r, t) => { if (r >= 0 && r < C.main && abs(s, j, r) === sq) { s.tokens[j][t] = -1; hit = q; } }); });
    }
    s.last = { player: p, roll: s.roll, token: m.token, to: m.to, hit };
    s.log.push(`${p} moved ${s.roll}${hit ? ` and sent ${hit} home` : ''}${m.to === FIN ? ' — home!' : ''}.`);
    const done = C.finishSlots ? s.tokens[i].every((r) => r >= C.main) : s.tokens[i].every((r) => r === FIN);
    if (done) { s.status = 'finished'; s.winners = [p]; return; }
    s.phase = 'roll'; if (s.roll !== 6) s.turn = (s.turn + 1) % s.players.length;
  }
  function view(s) {
    const i = s.turn;
    return { type, players: s.players, seats: s.seats, cfg: { T: C.T, main: C.main, home: C.home, safe: C.safe, fin: FIN, finishSlots: C.finishSlots }, tokens: s.tokens, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), phase: s.phase, roll: s.roll, legal: s.phase === 'move' ? legal(s, i, s.roll) : [], last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
  }
  return { name: C.name, minPlayers: 2, maxPlayers: 4, create, move, view, waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `${C.name}: ${s.players.map((p, i) => `${p} ${s.tokens[i].filter((r) => r >= C.main).length} home`).join(', ')}`), turnMessage: () => `Your turn in ${C.name}.`, finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p, i) => [p, s.tokens[i].reduce((a, r) => a + Math.max(0, r + 1), 0)])), lowWins: false }), cfg: C, abs: (s, i, r) => abs(s, i, r) };
}

// ---------- Snakes and Ladders, 2-6. Roll and move; ladders take you up, snakes take you down. You need
// the exact roll to land on 100. ----------
const JUMPS = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100, 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
const snakes = {
  name: 'Snakes and Ladders', minPlayers: 2, maxPlayers: 6,
  create(players) { return { type: 'snakes-and-ladders', players: [...players], pos: Object.fromEntries(players.map((p) => [p, 0])), turn: 0, moveNo: 0, last: null, status: 'active', winners: [], log: [] }; },
  move(s, p, a) {
    own(s, p); if (a.type !== 'roll') throw new Error('Roll.');
    const r = d6(); const from = s.pos[p]; let to = from + r; let jump = null;
    if (to > 100) to = from; else if (JUMPS[to]) { jump = { from: to, to: JUMPS[to] }; to = JUMPS[to]; }
    s.pos[p] = to; s.last = { player: p, roll: r, from, to, jump };
    s.log.push(`${p} rolled ${r}${jump ? (jump.to > jump.from ? ' and climbed a ladder' : ' and slid down a snake') : ''} to ${to}.`);
    if (to === 100) { s.status = 'finished'; s.winners = [p]; return; }
    if (r !== 6) s.turn = (s.turn + 1) % s.players.length;
  },
  view: (s) => ({ type: s.type, players: s.players, pos: s.pos, jumps: JUMPS, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `Snakes and Ladders: ${s.players.map((p) => `${p} ${s.pos[p]}`).join(', ')}`), turnMessage: () => 'Your roll in Snakes and Ladders.', finalScores: (s) => ({ scores: { ...s.pos }, lowWins: false }),
};

// ---------- Candy Land, 2-4. Draw a card and move to the next square of that color (two squares for a
// double). Picture cards send you straight to that spot, forward or back. Licorice squares make you miss
// a turn. Two shortcuts jump ahead if you land exactly on their start. First to the castle wins. ----------
const COLORS = ['red', 'purple', 'yellow', 'blue', 'orange', 'green'];
const PICS = { 'Gingerbread Man': 9, 'Candy Cane': 20, Gumdrop: 42, Peanut: 69, Lollipop: 92, 'Ice Cream': 102 };
const BOARD = Array.from({ length: 134 }, (_, i) => (Object.values(PICS).includes(i) ? 'pic' : COLORS[i % 6]));
const LICORICE = new Set([48, 86, 117]); const SHORTCUTS = { 5: 59, 34: 47 };
function candyDeck() { const d = []; for (const c of COLORS) { for (let i = 0; i < 8; i++) d.push({ c }); for (let i = 0; i < 2; i++) d.push({ c, double: true }); } for (const k of Object.keys(PICS)) d.push({ pic: k }); return L.shuffle(d); }
const candy = {
  name: 'Candy Land', minPlayers: 2, maxPlayers: 4,
  create(players) { return { type: 'candy-land', players: [...players], pos: Object.fromEntries(players.map((p) => [p, -1])), stuck: {}, deck: candyDeck(), turn: 0, moveNo: 0, last: null, status: 'active', winners: [], log: [] }; },
  move(s, p, a) {
    own(s, p); if (a.type !== 'draw') throw new Error('Draw a card.');
    if (!s.deck.length) s.deck = candyDeck();
    const card = s.deck.pop(); const from = s.pos[p]; let to = from; let note = '';
    if (card.pic) to = PICS[card.pic];
    else { let need = card.double ? 2 : 1; for (let i = from + 1; i < 134; i++) { if (BOARD[i] === card.c) { need--; if (!need) { to = i; break; } } } if (need) to = 133; }
    if (SHORTCUTS[to]) { note = ' and took a shortcut'; to = SHORTCUTS[to]; }
    if (LICORICE.has(to)) { s.stuck[p] = true; note += ' — stuck in licorice!'; }
    s.pos[p] = to; s.last = { player: p, card, from, to }; s.log.push(`${p} drew ${card.pic ? `the ${card.pic}` : `${card.double ? 'double ' : ''}${card.c}`}${note}.`);
    if (to >= 133) { s.status = 'finished'; s.winners = [p]; s.log.push(`${p} reached the Candy Castle!`); return; }
    for (let k = 1; k <= s.players.length; k++) { const j = (s.turn + k) % s.players.length; const q = s.players[j]; if (s.stuck[q] && j !== s.turn) { s.stuck[q] = false; s.log.push(`${q} misses a turn.`); continue; } s.turn = j; break; }
  },
  view: (s) => ({ type: s.type, players: s.players, pos: s.pos, stuck: s.stuck, board: BOARD, pics: PICS, licorice: [...LICORICE], shortcuts: SHORTCUTS, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `Candy Land: ${s.players.map((p) => `${p} ${s.pos[p] + 1}`).join(', ')}`), turnMessage: () => 'Your turn in Candy Land.', finalScores: (s) => ({ scores: { ...s.pos }, lowWins: false }),
};
module.exports = { ludo: makeRace('ludo'), trouble: makeRace('trouble'), 'snakes-and-ladders': snakes, 'candy-land': candy };
