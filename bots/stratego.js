'use strict';
// Stratego bot. Setup: flag in the back row walled in by bombs, a few scouts up front, the rest mixed.
// Play: it only knows what its own seat can see. It takes pieces it knows it beats, runs from pieces it
// knows beat it, probes unknown pieces with scouts and miners, and otherwise pushes forward.
const crypto = require('crypto');
const R = require('../public/games/stratego-rules');

const WORTH = { 10: 100, 9: 80, 8: 60, 7: 45, 6: 30, 5: 20, 4: 14, 3: 24, 2: 7, 1: 50, B: 6, F: 1000 };

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 40 ranks, front row first, each row left to right from the bot's side.
function layout() {
  const slots = Array(40).fill(null);
  const col = crypto.randomInt(10);
  slots[30 + col] = 'F';
  const guards = [col > 0 ? 29 + col : null, col < 9 ? 31 + col : null, 20 + col].filter((k) => k !== null);
  for (const k of guards) slots[k] = 'B';
  const pool = [];
  for (const [rank, n] of R.ARMY) for (let i = 0; i < n; i++) pool.push(rank);
  const remove = (rank) => pool.splice(pool.indexOf(rank), 1);
  remove('F');
  guards.forEach(() => remove('B'));
  const free = (from, to) => shuffle([...Array(to - from).keys()].map((i) => i + from).filter((k) => slots[k] === null));
  // Remaining bombs go in the back two rows.
  for (const k of free(20, 40).slice(0, pool.filter((r) => r === 'B').length)) { slots[k] = 'B'; remove('B'); }
  // Three scouts in the front row.
  for (const k of free(0, 10).slice(0, 3)) { slots[k] = 2; remove(2); }
  const rest = shuffle(pool);
  for (const k of free(0, 40)) slots[k] = rest.pop();
  return slots;
}

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// Easy plays loosely: straight-line distances, no bomb odds, lots of randomness. Medium adds the
// smarter scoring with some randomness; hard keeps the randomness small.
function choose(v, me, level = 'hard') {
  const noise = level === 'easy' ? 25 : level === 'medium' ? 6 : 1.5;
  if (v.phase === 'setup') {
    const l = layout();
    return [{ type: 'setup', layout: l }, { type: 'setup', layout: shuffle([...l]) }];
  }
  const board = v.board;
  const fwd = v.flip ? 1 : -1; // second seat starts on rows 0-3 and moves toward row 9
  const at = (r, c) => (R.inside(r, c) ? board[r][c] : null);
  const enemyNear = (r, c) => DIRS.map(([dr, dc]) => at(r + dr, c + dc)).filter((x) => x && !x.mine);
  const enemies = [];
  for (let r = 0; r < R.SIZE; r++) for (let c = 0; c < R.SIZE; c++) if (board[r][c] && !board[r][c].mine) enemies.push([r, c, board[r][c]]);
  // Walking distance (around lakes and our own pieces) to the nearest enemy this rank wants to meet:
  // one it beats, or any unknown one.
  const maps = {};
  const distMap = (rank) => {
    if (maps[rank]) return maps[rank];
    const d = Array.from({ length: R.SIZE }, () => Array(R.SIZE).fill(99));
    const q = [];
    for (const [er, ec, e] of enemies) if (e.rank == null || R.battle(rank, e.rank) === 'attacker') { d[er][ec] = 0; q.push([er, ec]); }
    for (let i = 0; i < q.length; i++) {
      const [qr, qc] = q[i];
      for (const [dr, dc] of DIRS) {
        const nr = qr + dr, nc = qc + dc;
        if (!R.inside(nr, nc) || R.isLake(nr, nc) || d[nr][nc] <= d[qr][qc] + 1) continue;
        const cell = board[nr][nc];
        if (cell && !(cell.mine && cell.rank === rank)) { if (!cell.mine) continue; if (!R.movable(cell.rank)) continue; }
        d[nr][nc] = d[qr][qc] + 1;
        q.push([nr, nc]);
      }
    }
    return (maps[rank] = d);
  };
  const nearest = (r, c, rank) => (level === 'easy' ? Math.min(99, ...enemies.map(([er, ec]) => Math.abs(er - r) + Math.abs(ec - c))) : distMap(rank)[r][c]);
  // Nothing but plain moves lately: get bolder so the game doesn't stall.
  let quiet = 0;
  for (let i = v.log.length - 1; i >= 0 && / moved\.$/.test(v.log[i]); i--) quiet++;
  const bold = quiet >= 8 ? 25 + Math.random() * 60 : 0;
  // Odds that an enemy piece that has never moved is a bomb or the flag.
  const opp = v.players.find((p) => p !== me);
  const still = enemies.filter(([, , e]) => e.rank == null && !e.moved).length || 1;
  const bombsLeft = 6 - v.captured[opp].filter((x) => x === 'B').length - enemies.filter(([, , e]) => e.rank === 'B').length;
  const pBomb = Math.max(0, bombsLeft) / still;
  const pFlag = 1 / still;
  const moves = [];
  for (let r = 0; r < R.SIZE; r++) for (let c = 0; c < R.SIZE; c++) {
    const p = board[r][c];
    if (!p || !p.mine || !R.movable(p.rank)) continue;
    const threatened = enemyNear(r, c).some((e) => e.rank != null && R.battle(e.rank, p.rank) === 'attacker');
    for (const [tr, tc] of R.targets(board, r, c, p.rank, me)) {
      const t = board[tr][tc];
      let s = Math.random() * noise;
      if (t) {
        if (t.rank != null) {
          const out = R.battle(p.rank, t.rank);
          s += out === 'attacker' ? WORTH[t.rank] + 10 : out === 'defender' ? -WORTH[p.rank] - 10 : WORTH[t.rank] - WORTH[p.rank];
        } else if (!t.moved) {
          // Could be a bomb or the flag. Worth more the fewer unmoved pieces are left.
          const loss = p.rank === 3 ? 0 : WORTH[p.rank];
          if (level === 'easy') { s += p.rank <= 4 ? 4 : 0; moves.push({ s, from: [r, c], to: [tr, tc] }); continue; }
          s += pFlag * 300 - pBomb * loss + (p.rank === 3 ? 10 * pBomb + 4 : 0) + (p.rank === 2 ? 4 : 0) - (1 - pBomb - pFlag) * WORTH[p.rank] * 0.3 + bold;
        } else {
          s += (p.rank === 10 ? 18 : p.rank === 9 ? 12 : p.rank === 2 ? 4 : p.rank >= 5 ? 6 : 1) + bold;
        }
      } else {
        s += (tr - r) * fwd > 0 ? 2 : (tr - r) * fwd < 0 ? -1 : 0;
        s += (nearest(r, c, p.rank) - nearest(tr, tc, p.rank)) * 1.5; // close in on something worth hitting
        if (p.rank === 2 && Math.abs(tr - r) + Math.abs(tc - c) > 1) s -= 1; // long scout runs give it away
        if (p.rank >= 9) s -= 1;
        if (threatened) s += WORTH[p.rank] * 0.5;
        for (const e of enemyNear(tr, tc)) {
          if (e.rank != null) s += R.battle(e.rank, p.rank) === 'attacker' ? -WORTH[p.rank] * 0.8 : R.battle(p.rank, e.rank) === 'attacker' ? 3 : 0;
          else if (e.moved && p.rank === 10) s -= 4; // could be the spy
        }
      }
      moves.push({ s, from: [r, c], to: [tr, tc] });
    }
  }
  moves.sort((a, b) => b.s - a.s);
  // Last resort: the only moves left break the back-and-forth rule, and a player who can't move loses.
  return [...moves.map(({ from, to }) => ({ type: 'move', from, to })), { type: 'resign' }];
}

module.exports = { choose, layout };
