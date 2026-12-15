'use strict';
// Claude for the two-player board games: Backgammon and Battleship.
const BG = require('../public/games/backgammon-rules');

// ---------- Backgammon ----------
// Scores a finished position from the mover's side: race, safety, made points, primes, hits.
function bgEval(mine, theirs) {
  let s = (BG.pip(theirs) - BG.pip(mine)) * 1.0;
  s += mine[0] * 4 + theirs[25] * 7 - mine[25] * 7;
  const contact = (() => { // still in contact if any of their checkers are behind any of mine
    let myBack = 0;
    for (let i = 25; i >= 1; i--) if (mine[i]) { myBack = i; break; }
    let theirBack = 0;
    for (let i = 25; i >= 1; i--) if (theirs[i]) { theirBack = i; break; }
    return myBack + theirBack > 25;
  })();
  for (let i = 1; i <= 24; i++) {
    if (mine[i] >= 2) s += i <= 6 ? 3 : i <= 9 ? 2 : 1;
    if (contact && mine[i] === 1) {
      // A blot: how many of their checkers sit within direct range (their point 25 - i is where mine is).
      let shooters = 0;
      for (let d = 1; d <= 11; d++) { const q = 25 - i + d; if (q <= 25 && theirs[q]) shooters += d <= 6 ? 2 : 1; }
      s -= shooters * (1 + (25 - i) / 18);
    }
  }
  // Primes: runs of made points.
  let run = 0;
  for (let i = 1; i <= 24; i++) { if (mine[i] >= 2) { run++; if (run >= 3) s += run; } else run = 0; }
  return s;
}
function backgammon(v, me, level) {
  const foe = v.players.find((p) => p !== me);
  const seqs = BG.sequences(v.pos[me], v.pos[foe], v.left);
  let best = seqs[0];
  if (level === 'easy') best = seqs[Math.floor(Math.random() * seqs.length)];
  else {
    let bestScore = -Infinity;
    for (const s of seqs) {
      let sc = bgEval(s.mine, s.theirs);
      if (level === 'medium') sc += Math.random() * 6;
      if (sc > bestScore) { bestScore = sc; best = s; }
    }
  }
  const out = [];
  if (best && best.steps.length) out.push({ type: 'step', from: best.steps[0].from, d: best.steps[0].d });
  for (const st of v.steps) out.push({ type: 'step', from: st.from, d: st.d });
  return out;
}

// ---------- Battleship ----------
// Hunts on a checkerboard pattern weighted by where the remaining ships could still fit; once it hits,
// it finishes the ship off along the line.
function salvo(v, me, level) {
  if (v.phase === 'setup') return [{ type: 'random' }];
  const N = 10;
  const shots = v.shots[me]; // { "x,y": 'hit' | 'miss' | 'sunk' }
  const open = (x, y) => x >= 0 && y >= 0 && x < N && y < N && !shots[`${x},${y}`];
  const cells = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (open(x, y)) cells.push([x, y]);
  if (level === 'easy') return cells.sort(() => Math.random() - 0.5).slice(0, 5).map(([x, y]) => ({ type: 'fire', x, y }));
  const weight = new Map();
  const add = (x, y, w) => { const k = `${x},${y}`; weight.set(k, (weight.get(k) || 0) + w); };
  const hits = Object.entries(shots).filter(([, r]) => r === 'hit').map(([k]) => k.split(',').map(Number));
  for (const len of v.afloat[v.players.find((p) => p !== me)]) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const run = Array.from({ length: len }, (_, i) => [x + dx * i, y + dy * i]);
      if (!run.every(([a, b]) => a < N && b < N && (open(a, b) || shots[`${a},${b}`] === 'hit'))) continue;
      const through = run.filter(([a, b]) => shots[`${a},${b}`] === 'hit').length;
      const w = hits.length ? (through ? 1 + through * 20 : 1) : 1;
      for (const [a, b] of run) if (open(a, b)) add(a, b, w);
    }
  }
  const ranked = cells.map(([x, y]) => ({ x, y, w: (weight.get(`${x},${y}`) || 0) + (level === 'hard' && !hits.length && (x + y) % 2 ? 0 : 0.5) + (level === 'medium' ? Math.random() * 4 : 0) }))
    .sort((a, b) => b.w - a.w);
  return ranked.slice(0, 5).map((c) => ({ type: 'fire', x: c.x, y: c.y }));
}

module.exports = { backgammon: { choose: backgammon }, salvo: { choose: salvo } };

// ---------- Sequence ----------
// Rates each open space by the five-in-a-row windows through it: windows it could finish for us count
// a lot (4^chips), windows the other side is building count for blocking (3^chips). Jacks are saved
// for big moments.
const CL = require('../games/chip-line');
function clValue(v, side, i, mode) {
  const N = CL.N;
  const x0 = i % N;
  const y0 = Math.floor(i / N);
  let val = 0;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    for (let s = -4; s <= 0; s++) {
      const cells = [];
      for (let k = 0; k < 5; k++) { const x = x0 + (s + k) * dx; const y = y0 + (s + k) * dy; if (x < 0 || y < 0 || x >= N || y >= N) { cells.length = 0; break; } cells.push(y * N + x); }
      if (cells.length !== 5) continue;
      let mine = 0;
      let theirs = 0;
      for (const c of cells) {
        if (c === i) continue;
        if (CL.isCorner(c % N, Math.floor(c / N))) mine++;
        else if (v.chips[c] === side) mine++;
        else if (v.chips[c] !== null) theirs++;
      }
      if (mode === 'place') {
        if (!theirs) val += mine >= 4 ? 1000 : 4 ** mine;
        if (!mine) val += theirs >= 4 ? 600 : theirs >= 3 ? 60 : 3 ** theirs * 0.6;
      } else if (!mine) { // removing their chip at i: how much does it break up?
        val += theirs >= 3 ? 50 * theirs : theirs;
      }
    }
  }
  return val;
}
function chipLine(v, me, level) {
  const side = v.side;
  const moves = [];
  for (const c of v.hand) {
    if (CL.remover(c)) {
      v.chips.forEach((o, i) => { if (o !== null && o !== side && !v.lines.some((l) => l.cells.includes(i))) moves.push({ val: clValue(v, o, i, 'remove') - 40, m: { type: 'play', cardId: c.id, cell: i } }); });
    } else {
      const cells = CL.wild(c) ? v.chips.map((o, i) => (o === null && !CL.isCorner(i % CL.N, Math.floor(i / CL.N)) ? i : -1)).filter((i) => i >= 0) : CL.cellsFor(c).filter((i) => v.chips[i] === null);
      if (!CL.wild(c) && !cells.length && !v.traded) moves.push({ val: 5000, m: { type: 'trade', cardId: c.id } });
      for (const i of cells) moves.push({ val: clValue(v, side, i, 'place') - (CL.wild(c) ? 30 : 0), m: { type: 'play', cardId: c.id, cell: i } });
    }
  }
  if (level === 'easy') moves.forEach((x) => { x.val = Math.random() * 10 + (x.m.type === 'trade' ? 100 : 0); });
  if (level === 'medium') moves.forEach((x) => { x.val *= 0.6 + Math.random() * 0.8; });
  moves.sort((a, b) => b.val - a.val);
  return moves.slice(0, 20).map((x) => x.m);
}
module.exports['chip-line'] = { choose: chipLine };

// ---------- Sorry! ----------
// Scores where every pawn would end up: progress for ours, minus progress for theirs, extra for
// pawns home or in the safety zone.
const SH = require('../games/slide-home');
function shWorth(prog) {
  if (prog === SH.START) return 0;
  if (prog === SH.HOME) return 100;
  if (prog > 100) return 70 + (prog - 100) * 3;
  return 8 + prog;
}
function slideHome(v, me, level) {
  if (!v.options.length) return [{ type: 'pass' }];
  const rate = (pawns) => v.players.reduce((a, p) => a + (p === me ? 1 : -0.8) * pawns[p].reduce((s, x) => s + shWorth(x), 0), 0);
  const ranked = v.options.map((o, i) => ({ i, val: level === 'easy' ? Math.random() : rate(o.pawns) + (level === 'medium' ? Math.random() * 10 : 0) })).sort((a, b) => b.val - a.val);
  return ranked.map((r) => ({ type: 'option', i: r.i }));
}
module.exports['slide-home'] = { choose: slideHome };

// ---------- Splendor ----------
// Buys the best card it can afford (points first, then discounts it still needs); otherwise takes gems
// toward the card it's closest to; Hard also reserves a big card when it's nearly there.
const GT = require('../games/gem-trader');
function gemTrader(v, me, level) {
  const m = v.me[me];
  if (v.phase === 'return') {
    const give = [0, 0, 0, 0, 0, 0];
    let over = m.gems.reduce((a, n) => a + n, 0) - 10;
    const order = [0, 1, 2, 3, 4].sort((a, b) => (m.gems[b] - m.gems[a]));
    while (over > 0) { for (const c of order) if (over > 0 && m.gems[c] - give[c] > 0) { give[c]++; over--; } }
    return [{ type: 'return', gems: give }];
  }
  const me2 = { gems: m.gems, cards: m.cards };
  const cards = [];
  v.table.forEach((row, t) => row.forEach((c, s) => { if (c) cards.push({ c, where: { tier: t + 1, slot: s } }); }));
  m.reserved.forEach((c, i) => cards.push({ c, where: { reserved: i } }));
  const b = m.bonus;
  // How many gems short (after discounts and gems in hand) a card is.
  const short = (c) => c.cost.reduce((a, n, col) => a + Math.max(0, n - b[col] - m.gems[col]), 0) - m.gems[5];
  const patronHelp = (col) => v.patrons.reduce((a, p) => a + (p.need[col] && b[col] < p.need[col] ? 1 : 0), 0);
  const worth = (c) => c.points * 3 + 1 + patronHelp(c.color) * 0.8 + (level === 'easy' ? Math.random() * 3 : 0);
  const buys = cards.filter(({ c }) => GT.price(me2, c)).sort((x, y) => worth(y.c) - worth(x.c));
  const out = [];
  if (buys.length && (level !== 'hard' || worth(buys[0].c) >= 1.5 || m.gems.reduce((a, n) => a + n, 0) >= 8)) out.push(...buys.map(({ where }) => ({ type: 'buy', ...where })));
  // Target: the best card per gem still needed.
  const target = cards.filter(({ c }) => short(c) > 0).sort((x, y) => worth(y.c) / (1 + short(y.c)) - worth(x.c) / (1 + short(x.c)))[0];
  const need = target ? target.c.cost.map((n, col) => Math.max(0, n - b[col] - m.gems[col])) : [1, 1, 1, 1, 1];
  const avail = [0, 1, 2, 3, 4].filter((c) => v.bank[c] > 0);
  const wanted = avail.slice().sort((x, y) => need[y] - need[x] || v.bank[y] - v.bank[x]);
  const two = wanted.find((c) => need[c] >= 2 && v.bank[c] >= 4);
  if (level === 'hard' && target && short(target.c) <= 2 && target.c.points >= 3 && m.reserved.length < 3 && target.where.reserved === undefined && v.bank[5] > 0) out.push({ type: 'reserve', ...target.where });
  if (two !== undefined) out.push({ type: 'take', colors: [two, two] });
  if (avail.length) out.push({ type: 'take', colors: wanted.slice(0, Math.min(3, avail.length)) });
  for (const c of avail) if (v.bank[c] >= 4) out.push({ type: 'take', colors: [c, c] });
  out.push(...buys.map(({ where }) => ({ type: 'buy', ...where })));
  if (m.reserved.length < 3) { const t = cards.find(({ where }) => where.tier); if (t) out.push({ type: 'reserve', ...t.where }); for (let tier = 1; tier <= 3; tier++) out.push({ type: 'reserve', tier, slot: 'deck' }); }
  return out;
}
module.exports['gem-trader'] = { choose: gemTrader };

// ---------- Kingdomino ----------
// Builds where its score grows most (with a nudge for keeping lands together), and picks the tile
// with the most crowns that matches lands it already has.
const LK = require('../games/little-kingdoms');
function lkPickValue(v, me, tile) {
  const land = v.lands[me];
  const have = new Set(Object.values(land).map((s) => s.t));
  const half = (h) => h.c * 3 + (have.has(h.t) ? 1.5 : 0.3);
  return half(tile.a) + half(tile.b) + LK.placements(land, tile).length * 0.02;
}
function littleKingdoms(v, me, level) {
  const open = v.next.map((s, i) => (s.owner ? -1 : i)).filter((i) => i >= 0);
  const rankPicks = () => {
    const r = open.map((i) => ({ i, val: level === 'easy' ? Math.random() : lkPickValue(v, me, v.next[i].tile) + (level === 'medium' ? Math.random() * 2 : 0) }));
    return r.sort((a, b) => b.val - a.val).map((x) => x.i);
  };
  if (v.phase === 'first') return rankPicks().map((i) => ({ type: 'pick', pick: i }));
  const picks = v.next.length ? rankPicks() : [undefined];
  const land = v.lands[me];
  const base = LK.score(land).total;
  const moves = [];
  for (const p of v.canPlace) {
    const next = { ...land };
    for (const s of LK.squares(v.current, p.x, p.y, p.dir)) next[`${s.x},${s.y}`] = { t: s.t, c: s.c };
    let val = LK.score(next).total - base;
    // Neighbors of the same land are good even without crowns yet.
    for (const s of LK.squares(v.current, p.x, p.y, p.dir)) for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const o = land[`${s.x + dx},${s.y + dy}`]; if (o && o.t === s.t) val += 0.4; }
    if (level === 'easy') val = Math.random();
    moves.push({ val, p });
  }
  moves.sort((a, b) => b.val - a.val);
  const out = [];
  for (const m of moves.slice(0, 5)) for (const pick of picks.slice(0, 2)) out.push({ type: 'place', ...m.p, pick });
  for (const pick of picks) out.push({ type: 'discard', pick });
  return out;
}
module.exports['little-kingdoms'] = { choose: littleKingdoms };
