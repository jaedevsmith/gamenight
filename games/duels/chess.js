'use strict';
// Chess with the full rules: castling, en passant, promotion (choose the piece), check, checkmate,
// stalemate, the 50-move rule, threefold repetition and too little material to mate.
const { makeDuel } = require('../duel');

// Board: 64 squares, index = rank * 8 + file with rank 0 = the 8th rank (top, black's side).
// Pieces: 'P','N','B','R','Q','K' for white (side 0), lower case for black (side 1), '' empty.
const START = 'rnbqkbnrpppppppp' + ''.padEnd(32, '.') + 'PPPPPPPPRNBQKBNR';
const sideOf = (c) => (!c ? -1 : c === c.toUpperCase() ? 0 : 1);
const fileOf = (i) => i % 8;
const rankOf = (i) => Math.floor(i / 8);
const sq = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
const name = (i) => `${'abcdefgh'[fileOf(i)]}${8 - rankOf(i)}`;
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const KG = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISH = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

function attacked(b, i, by) {
  const f = fileOf(i); const r = rankOf(i);
  const is = (j, set) => j >= 0 && b[j] && sideOf(b[j]) === by && set.includes(b[j].toUpperCase());
  const pr = by === 0 ? 1 : -1; // white pawns attack upward (toward lower rank index)
  if (is(sq(f - 1, r + pr), 'P') || is(sq(f + 1, r + pr), 'P')) return true;
  for (const [df, dr] of KN) if (is(sq(f + df, r + dr), 'N')) return true;
  for (const [df, dr] of KG) if (is(sq(f + df, r + dr), 'K')) return true;
  for (const [dirs, set] of [[ROOK, 'RQ'], [BISH, 'BQ']]) for (const [df, dr] of dirs) {
    let x = f + df; let y = r + dr;
    while (sq(x, y) >= 0) { const j = sq(x, y); if (b[j]) { if (sideOf(b[j]) === by && set.includes(b[j].toUpperCase())) return true; break; } x += df; y += dr; }
  }
  return false;
}
const kingAt = (b, s) => b.indexOf(s === 0 ? 'K' : 'k');
const inCheck = (p, s = p.side) => attacked(p.board, kingAt(p.board, s), 1 - s);

function pseudo(p) {
  const b = p.board; const s = p.side; const out = [];
  const add = (from, to, extra = {}) => out.push({ from, to, ...extra });
  for (let i = 0; i < 64; i++) {
    const c = b[i]; if (!c || sideOf(c) !== s) continue;
    const t = c.toUpperCase(); const f = fileOf(i); const r = rankOf(i);
    if (t === 'P') {
      const dir = s === 0 ? -1 : 1; const startRank = s === 0 ? 6 : 1; const lastRank = s === 0 ? 0 : 7;
      const pushes = (to) => (rankOf(to) === lastRank ? ['Q', 'R', 'B', 'N'].forEach((pr) => add(i, to, { promo: pr })) : add(i, to));
      const one = sq(f, r + dir);
      if (one >= 0 && !b[one]) { pushes(one); const two = sq(f, r + 2 * dir); if (r === startRank && !b[two]) add(i, two); }
      for (const df of [-1, 1]) { const to = sq(f + df, r + dir); if (to < 0) continue; if (b[to] && sideOf(b[to]) !== s) pushes(to); else if (to === p.ep) add(i, to, { ep: true }); }
    } else if (t === 'N' || t === 'K') {
      for (const [df, dr] of t === 'N' ? KN : KG) { const to = sq(f + df, r + dr); if (to >= 0 && sideOf(b[to]) !== s) add(i, to); }
      if (t === 'K') {
        const home = s === 0 ? 60 : 4; const rights = p.castle;
        if (i === home && !attacked(b, i, 1 - s)) {
          const k = s === 0 ? 'K' : 'k'; const q = s === 0 ? 'Q' : 'q';
          if (rights.includes(k) && !b[i + 1] && !b[i + 2] && !attacked(b, i + 1, 1 - s)) add(i, i + 2, { castle: 'k' });
          if (rights.includes(q) && !b[i - 1] && !b[i - 2] && !b[i - 3] && !attacked(b, i - 1, 1 - s)) add(i, i - 2, { castle: 'q' });
        }
      }
    } else {
      const dirs = t === 'R' ? ROOK : t === 'B' ? BISH : [...ROOK, ...BISH];
      for (const [df, dr] of dirs) { let x = f + df; let y = r + dr; while (sq(x, y) >= 0) { const to = sq(x, y); if (b[to]) { if (sideOf(b[to]) !== s) add(i, to); break; } add(i, to); x += df; y += dr; } }
    }
  }
  return out;
}
function apply(p, m) {
  const b = p.board.slice(); const c = b[m.from]; const s = p.side; const captured = m.ep ? b[m.to + (s === 0 ? 8 : -8)] : b[m.to];
  b[m.to] = m.promo ? (s === 0 ? m.promo : m.promo.toLowerCase()) : c; b[m.from] = '';
  if (m.ep) b[m.to + (s === 0 ? 8 : -8)] = '';
  if (m.castle === 'k') { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = ''; }
  if (m.castle === 'q') { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = ''; }
  let castle = p.castle;
  const strip = (chars) => { for (const ch of chars) castle = castle.replace(ch, ''); };
  if (c === 'K') strip('KQ'); if (c === 'k') strip('kq');
  for (const [i, ch] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === i || m.to === i) strip(ch);
  const ep = c.toUpperCase() === 'P' && Math.abs(m.to - m.from) === 16 ? (m.to + m.from) / 2 : -1;
  const half = c.toUpperCase() === 'P' || captured ? 0 : p.half + 1;
  const next = { side: 1 - s, board: b, castle, ep, half, last: { from: m.from, to: m.to } };
  const key = b.join(',') + next.side + castle + ep;
  next.seen = [...(half ? p.seen || [] : []), key].slice(-110);
  return next;
}
function legal(p) { return pseudo(p).filter((m) => !inCheck({ ...apply(p, m), side: p.side }, p.side)); }
function material(b) { return b.filter((c) => c && c.toUpperCase() !== 'K'); }
function insufficient(b) { const m = material(b); if (!m.length) return true; if (m.length === 1 && 'NBnb'.includes(m[0])) return true; return false; }
const VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
const PST_P = [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0];
const PST_N = [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50];
const CENTER = Array.from({ length: 64 }, (_, i) => 14 - (Math.abs(fileOf(i) - 3.5) + Math.abs(rankOf(i) - 3.5)) * 2);
function evaluate(p, side) {
  let s = 0;
  p.board.forEach((c, i) => {
    if (!c) return; const t = c.toUpperCase(); const own = sideOf(c); const mi = own === 0 ? i : 63 - i;
    let v = VAL[t] + (t === 'P' ? PST_P[mi] : t === 'N' ? PST_N[mi] : t === 'B' || t === 'Q' ? CENTER[i] / 2 : 0);
    if (t === 'K') v += material(p.board).length > 10 ? (rankOf(mi) === 7 && [1, 2, 6].includes(fileOf(mi)) ? 25 : -CENTER[i]) : CENTER[i];
    s += own === side ? v : -v;
  });
  return s;
}
function san(p, m) {
  const c = p.board[m.from]; const t = c.toUpperCase();
  if (m.castle) return m.castle === 'k' ? 'O-O' : 'O-O-O';
  const cap = p.board[m.to] || m.ep;
  let s = t === 'P' ? (cap ? `${'abcdefgh'[fileOf(m.from)]}x` : '') : t + (cap ? 'x' : '');
  s += name(m.to) + (m.promo ? `=${m.promo}` : '');
  const n = apply(p, m);
  if (inCheck(n)) s += legal(n).length ? '+' : '#';
  return s;
}
module.exports = makeDuel({
  type: 'chess', name: 'Chess', firstWord: 'plays white and goes first',
  init: () => ({ side: 0, board: [...START].map((c) => (c === '.' ? '' : c)), castle: 'KQkq', ep: -1, half: 0, seen: [] }),
  moves: legal,
  play: apply,
  result: (p) => {
    if (!legal(p).length) return inCheck(p) ? 1 - p.side : 'draw';
    if (p.half >= 100 || insufficient(p.board)) return 'draw';
    const key = p.seen && p.seen[p.seen.length - 1];
    if (key && p.seen.filter((k) => k === key).length >= 3) return 'draw';
    return null;
  },
  key: (m) => `${m.from}-${m.to}${m.promo || ''}`,
  describe: san,
  evaluate,
  orderMoves: (p, ms) => ms.map((m) => ({ m, s: (p.board[m.to] ? VAL[p.board[m.to].toUpperCase()] * 10 - VAL[p.board[m.from].toUpperCase()] : 0) + (m.promo === 'Q' ? 800 : 0) })).sort((a, b) => b.s - a.s).map((x) => x.m),
  viewExtra: (p) => ({ check: inCheck(p) }),
  winText: () => 'by checkmate',
  drawText: 'Draw.',
  depth: { easy: 1, medium: 2, hard: 3 }, budget: { easy: 2000, medium: 15000, hard: 60000 }, easyRandom: 0.3,
});
module.exports.inCheck = inCheck;
