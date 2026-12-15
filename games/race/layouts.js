'use strict';
// More race solitaires, each with its own layout: TriPeaks, Pyramid, Golf, Clock, Addiction, Black Hole,
// Elevens, Aces Up, Monte Carlo and Poker Squares. Everyone gets the same deal; best result wins.
// Each game lists its legal moves (legal), so a player who has nothing left to do is finished
// automatically, and Claude can look ahead with the same rules.
const { makeRace, shuffle, rngFrom } = require('./core');
const top = (a) => a[a.length - 1];
function deck() { const d = []; let id = 0; for (const s of ['S', 'H', 'D', 'C']) for (let r = 1; r <= 13; r++) d.push({ id: id++, r, s }); return d; }
const up = (c) => ({ ...c, up: true });
const hidden = (c) => ({ id: c.id, up: false });
const near = (a, b, wrap) => Math.abs(a - b) === 1 || (wrap && Math.abs(a - b) === 12);
const NAMES = { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' };
const rn = (r) => NAMES[r] || String(r);

// ---------- TriPeaks ----------
// Three peaks of 28 cards: rows of 3, 6, 9 and 10 (the bottom row face up). Coverers of each card:
const TP_COVER = (() => {
  const c = Array.from({ length: 28 }, () => []);
  for (let p = 0; p < 3; p++) { c[p] = [3 + p * 2, 4 + p * 2]; for (let q = 0; q < 2; q++) c[3 + p * 2 + q] = [9 + p * 3 + q, 10 + p * 3 + q]; }
  for (let j = 0; j < 9; j++) c[9 + j] = [18 + j, 19 + j];
  return c;
})();
const tripeaks = {
  type: 'tripeaks', name: 'TriPeaks', total: 28,
  rules: ['Three peaks of cards; the bottom row starts face up. A card turns over once nothing covers it.', 'Play any uncovered card that\'s one higher or lower than the waste card (king and ace connect). Chain as many as you can.', 'Stuck? Turn a card from the stock. Clear all three peaks to win; otherwise most cards cleared wins.'],
  init(rand) { const d = shuffle(deck(), rand); return { peaks: d.slice(0, 28), gone: Array(28).fill(false), stock: d.slice(29), waste: [d[28]], cleared: 0 }; },
  exposed: (b, i) => !b.gone[i] && TP_COVER[i].every((k) => b.gone[k]),
  legal(b) {
    const out = [];
    for (let i = 0; i < 28; i++) if (tripeaks.exposed(b, i) && b.peaks[i].r && near(b.peaks[i].r, top(b.waste).r, true)) out.push({ type: 'play', i });
    if (b.stock.length) out.push({ type: 'draw' });
    return out;
  },
  move(b, a) {
    if (a.type === 'draw') { if (!b.stock.length) throw new Error('The stock is empty.'); b.waste.push(b.stock.pop()); return; }
    if (a.type !== 'play') throw new Error('Play a card or draw.');
    const i = Number(a.i); if (!(i >= 0 && i < 28) || !tripeaks.exposed(b, i)) throw new Error('That card is still covered.');
    if (!near(b.peaks[i].r, top(b.waste).r, true)) throw new Error(`It has to be one higher or lower than the ${rn(top(b.waste).r)}.`);
    b.waste.push(b.peaks[i]); b.gone[i] = true; b.cleared++;
  },
  score: (b) => b.cleared,
  view: (b, _, all) => ({ peaks: b.peaks.map((c, i) => (b.gone[i] ? null : all || tripeaks.exposed(b, i) ? up(c) : hidden(c))), stock: b.stock.length, waste: b.waste.slice(-3).map(up) }),
};

// ---------- Pyramid ----------
const PY_ROW = (i) => Math.floor((Math.sqrt(8 * i + 1) - 1) / 2);
const pyCover = (i) => { const r = PY_ROW(i); if (r === 6) return []; const c = i - (r * (r + 1)) / 2; const n = ((r + 1) * (r + 2)) / 2 + c; return [n, n + 1]; };
const pyramid = {
  type: 'pyramid', name: 'Pyramid', total: 28,
  rules: ['A pyramid of 28 cards, all face up. A card is free once nothing overlaps it.', 'Remove two free cards that add up to 13 (jack 11, queen 12, king 13 on its own; ace 1). The top waste card counts as free.', 'Turn the stock onto the waste; you get three times through it. Clear the pyramid to win; otherwise most pyramid cards removed wins.'],
  init(rand) { const d = shuffle(deck(), rand); return { pyr: d.slice(0, 28), gone: Array(28).fill(false), stock: d.slice(28), waste: [], passes: 0, cleared: 0 }; },
  free: (b, i) => !b.gone[i] && pyCover(i).every((k) => b.gone[k]),
  cardAt(b, w) { if (w === 'w') return top(b.waste) || null; const i = Number(w.slice(1)); return pyramid.free(b, i) ? b.pyr[i] : null; },
  legal(b) {
    const out = []; const free = [];
    for (let i = 0; i < 28; i++) if (pyramid.free(b, i)) free.push(`p${i}`);
    if (b.waste.length) free.push('w');
    for (let x = 0; x < free.length; x++) {
      const cx = pyramid.cardAt(b, free[x]); if (cx.r === 13) { out.push({ type: 'remove', a: free[x] }); continue; }
      for (let y = x + 1; y < free.length; y++) if (cx.r + pyramid.cardAt(b, free[y]).r === 13) out.push({ type: 'remove', a: free[x], b: free[y] });
    }
    if (b.stock.length || (b.waste.length && b.passes < 2)) out.push({ type: 'draw' });
    return out;
  },
  move(b, a) {
    if (a.type === 'draw') {
      if (b.stock.length) { b.waste.push(b.stock.pop()); return; }
      if (!b.waste.length || b.passes >= 2) throw new Error('No more passes through the stock.');
      b.stock = b.waste.reverse(); b.waste = []; b.passes++; return;
    }
    if (a.type !== 'remove') throw new Error('Remove cards or draw.');
    const picks = [a.a, a.b].filter((x) => x !== undefined && x !== null).map(String);
    if (new Set(picks).size !== picks.length) throw new Error('Pick two different cards.');
    const cards = picks.map((w) => pyramid.cardAt(b, w));
    if (cards.some((c) => !c)) throw new Error('That card isn\'t free yet.');
    const sum = cards.reduce((s, c) => s + c.r, 0);
    if (sum !== 13 || (cards.length === 1 && cards[0].r !== 13)) throw new Error('Those don\'t add up to 13.');
    // The waste card comes off last so the other pick still points at the right card.
    for (const w of picks) if (w !== 'w') { b.gone[Number(w.slice(1))] = true; b.cleared++; }
    if (picks.includes('w')) b.waste.pop();
  },
  score: (b) => b.cleared,
  view: (b) => ({ pyr: b.pyr.map((c, i) => (b.gone[i] ? null : { ...up(c), free: pyramid.free(b, i) })), stock: b.stock.length, waste: b.waste.slice(-3).map(up), passesLeft: 2 - b.passes }),
};

// ---------- Golf ----------
const golf = {
  type: 'golf-solitaire', name: 'Golf Solitaire', total: 35,
  rules: ['Seven columns of five cards, all face up. One card starts the waste pile.', 'Play the top card of any column onto the waste if it\'s one higher or lower (no wrapping, and nothing goes on a king).', 'Stuck? Turn a card from the stock. Clear all 35 to win; otherwise most cards cleared wins.'],
  init(rand) { const d = shuffle(deck(), rand); return { cols: Array.from({ length: 7 }, (_, i) => d.slice(i * 5, i * 5 + 5)), stock: d.slice(36), waste: [d[35]], cleared: 0 }; },
  ok: (b, c) => top(b.waste).r !== 13 && near(c.r, top(b.waste).r, false),
  legal(b) { const out = []; b.cols.forEach((col, i) => { if (col.length && golf.ok(b, top(col))) out.push({ type: 'play', col: i }); }); if (b.stock.length) out.push({ type: 'draw' }); return out; },
  move(b, a) {
    if (a.type === 'draw') { if (!b.stock.length) throw new Error('The stock is empty.'); b.waste.push(b.stock.pop()); return; }
    const col = b.cols[Number(a.col)]; if (a.type !== 'play' || !col || !col.length) throw new Error('Pick a column.');
    if (!golf.ok(b, top(col))) throw new Error(top(b.waste).r === 13 ? 'Nothing goes on a king. Turn the stock.' : `It has to be one higher or lower than the ${rn(top(b.waste).r)}.`);
    b.waste.push(col.pop()); b.cleared++;
  },
  score: (b) => b.cleared,
  view: (b) => ({ cols: b.cols.map((c) => c.map(up)), stock: b.stock.length, waste: b.waste.slice(-3).map(up) }),
};

// ---------- Clock ----------
const clock = {
  type: 'clock-solitaire', name: 'Clock', total: 52, noChoice: true,
  rules: ['Thirteen piles of four, face down: twelve round a clock face (ace at one o\'clock up to queen at twelve) and the kings in the middle.', 'Turn the top card of the middle pile and tuck it face up under the pile its rank names; then turn the top card of that pile, and so on.', 'The game ends when the fourth king turns up. Win by turning every card. It\'s all luck — the race is who gets furthest.'],
  init(rand) { const d = shuffle(deck(), rand); return { piles: Array.from({ length: 13 }, (_, i) => ({ down: d.slice(i * 4, i * 4 + 4), up: [] })), at: 12, turned: 0, last: null }; },
  legal: (b) => (b.piles[b.at].down.length ? [{ type: 'flip' }] : []),
  move(b, a) {
    if (a.type !== 'flip') throw new Error('Turn the next card.');
    const p = b.piles[b.at]; if (!p.down.length) throw new Error('That was the last king.');
    const c = p.down.pop(); b.piles[c.r - 1].up.unshift(c); b.turned++; b.last = { from: b.at, card: c }; b.at = c.r - 1;
  },
  score: (b) => b.turned,
  view: (b) => ({ piles: b.piles.map((p) => ({ down: p.down.length, up: p.up.map(up) })), at: b.at, last: b.last && { from: b.last.from, card: up(b.last.card) } }),
};

// ---------- Addiction (Gaps) ----------
const addiction = {
  type: 'addiction', name: 'Addiction', total: 48,
  rules: ['Four rows of thirteen, aces taken out to leave four gaps. Goal: each row in one suit, 2 through king, from the left.', 'Fill a gap with the card one higher, same suit, than the card to its left. A gap at the far left takes any 2. Nothing fills a gap after a king.', 'Twice you can redeal: cards already in order from the left stay; the rest are shuffled and dealt back, with one gap after each row\'s run.', 'Score: cards in order from the left of each row (48 is a win).'],
  init(rand) { const d = shuffle(deck(), rand); return { grid: d.map((c) => (c.r === 1 ? null : c)), redeals: 2, seed: Math.floor(rand() * 2 ** 31) }; },
  prefix(b, row) { const g = b.grid; let n = 0; const first = g[row * 13]; if (!first || first.r !== 2) return 0; for (let c = 0; c < 13; c++) { const x = g[row * 13 + c]; if (x && x.s === first.s && x.r === c + 2) n++; else break; } return n; },
  legal(b) {
    const out = []; const g = b.grid;
    g.forEach((x, i) => {
      if (x) return; const c = i % 13;
      if (c === 0) { g.forEach((y, j) => { if (y && y.r === 2 && j % 13 !== 0) out.push({ type: 'move', from: j, to: i }); }); return; }
      const left = g[i - 1]; if (!left || left.r === 13) return;
      const j = g.findIndex((y) => y && y.s === left.s && y.r === left.r + 1); if (j >= 0) out.push({ type: 'move', from: j, to: i });
    });
    if (b.redeals && !addiction.won(b)) out.push({ type: 'redeal' });
    return out;
  },
  won: (b) => [0, 1, 2, 3].every((r) => addiction.prefix(b, r) === 12),
  move(b, a) {
    if (a.type === 'redeal') {
      if (!b.redeals) throw new Error('No redeals left.');
      b.redeals--; const keep = [0, 1, 2, 3].map((r) => addiction.prefix(b, r));
      const rest = []; b.grid.forEach((x, i) => { if (x && i % 13 >= keep[Math.floor(i / 13)]) rest.push(x); });
      shuffle(rest, rngFrom(b.seed + b.redeals)); const g = Array(52).fill(null); let k = 0;
      for (let r = 0; r < 4; r++) for (let c = keep[r] + 1; c < 13; c++) g[r * 13 + c] = rest[k++];
      for (let r = 0; r < 4; r++) for (let c = 0; c < keep[r]; c++) g[r * 13 + c] = b.grid[r * 13 + c];
      b.grid = g; return;
    }
    const from = Number(a.from); const to = Number(a.to);
    if (a.type !== 'move' || !addiction.legal(b).some((m) => m.from === from && m.to === to)) throw new Error('That card can\'t go in that gap.');
    b.grid[to] = b.grid[from]; b.grid[from] = null;
  },
  score: (b) => [0, 1, 2, 3].reduce((s, r) => s + addiction.prefix(b, r), 0),
  done: (b) => addiction.won(b),
  view: (b) => ({ grid: b.grid.map((c) => c && up(c)), redeals: b.redeals, inOrder: [0, 1, 2, 3].map((r) => addiction.prefix(b, r)) }),
};

// ---------- Black Hole ----------
const blackHole = {
  type: 'black-hole', name: 'Black Hole', total: 52,
  rules: ['The ace of spades sits in the black hole. The rest go face up in seventeen fans of three.', 'Move the top card of any fan into the hole if it\'s one higher or lower than the card on top there (king and ace connect).', 'Get all 52 cards into the hole to win; otherwise most cards in the hole wins.'],
  init(rand) { const d = deck(); const ace = d.find((c) => c.r === 1 && c.s === 'S'); const rest = shuffle(d.filter((c) => c !== ace), rand); return { fans: Array.from({ length: 17 }, (_, i) => rest.slice(i * 3, i * 3 + 3)), hole: [ace] }; },
  legal: (b) => b.fans.map((f, i) => (f.length && near(top(f).r, top(b.hole).r, true) ? { type: 'play', fan: i } : null)).filter(Boolean),
  move(b, a) {
    const f = b.fans[Number(a.fan)]; if (a.type !== 'play' || !f || !f.length) throw new Error('Pick a fan.');
    if (!near(top(f).r, top(b.hole).r, true)) throw new Error(`It has to be one higher or lower than the ${rn(top(b.hole).r)}.`);
    b.hole.push(f.pop());
  },
  score: (b) => b.hole.length,
  view: (b) => ({ fans: b.fans.map((f) => f.map(up)), hole: up(top(b.hole)), inHole: b.hole.length }),
};

// ---------- Elevens ----------
const elevens = {
  type: 'elevens', name: 'Elevens', total: 52,
  rules: ['Nine cards face up in a 3×3 grid.', 'Remove two cards that add up to 11 (ace is 1), or a jack, queen and king together. New cards from the stock fill the gaps.', 'Clear the whole deck to win; otherwise most cards removed wins.'],
  init(rand) { const d = shuffle(deck(), rand); return { grid: d.slice(0, 9), stock: d.slice(9), removed: 0 }; },
  legal(b) {
    const out = []; const g = b.grid;
    for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) if (g[i] && g[j] && g[i].r <= 10 && g[j].r <= 10 && g[i].r + g[j].r === 11) out.push({ type: 'remove', cells: [i, j] });
    const f = (r) => g.findIndex((c) => c && c.r === r); if (f(11) >= 0 && f(12) >= 0 && f(13) >= 0) out.push({ type: 'remove', cells: [f(11), f(12), f(13)] });
    return out;
  },
  move(b, a) {
    const cells = Array.isArray(a.cells) ? a.cells.map(Number) : [];
    if (a.type !== 'remove' || new Set(cells).size !== cells.length || cells.some((i) => !b.grid[i])) throw new Error('Pick cards to remove.');
    const rs = cells.map((i) => b.grid[i].r).sort((x, y) => x - y);
    const ok = (rs.length === 2 && rs[1] <= 10 && rs[0] + rs[1] === 11) || (rs.length === 3 && rs.join() === '11,12,13');
    if (!ok) throw new Error('Two cards that make 11, or a jack, queen and king.');
    for (const i of cells) { b.grid[i] = b.stock.length ? b.stock.pop() : null; b.removed++; }
  },
  score: (b) => b.removed,
  view: (b) => ({ grid: b.grid.map((c) => c && up(c)), stock: b.stock.length }),
};

// ---------- Aces Up ----------
const AV = (r) => (r === 1 ? 14 : r);
const acesUp = {
  type: 'aces-up', name: 'Aces Up', total: 48,
  rules: ['Four piles, one card each to start.', 'Discard the top card of a pile if a higher card of the same suit is on top of another pile (aces are high). Any top card can move into an empty pile.', 'When you\'re ready, deal four more cards, one onto each pile. Win by discarding everything but the four aces; otherwise most cards discarded wins.'],
  init(rand) { const d = shuffle(deck(), rand); return { piles: [[d[0]], [d[1]], [d[2]], [d[3]]], stock: d.slice(4), discarded: 0 }; },
  canDiscard: (b, i) => { const c = top(b.piles[i]); return !!c && b.piles.some((p, j) => j !== i && p.length && top(p).s === c.s && AV(top(p).r) > AV(c.r)); },
  legal(b) {
    const out = []; b.piles.forEach((p, i) => { if (acesUp.canDiscard(b, i)) out.push({ type: 'discard', pile: i }); });
    const empty = b.piles.findIndex((p) => !p.length);
    if (empty >= 0) b.piles.forEach((p, i) => { if (p.length > 1) out.push({ type: 'move', pile: i, to: empty }); });
    if (b.stock.length) out.push({ type: 'deal' });
    return out;
  },
  move(b, a) {
    if (a.type === 'deal') { if (!b.stock.length) throw new Error('The stock is empty.'); for (const p of b.piles) if (b.stock.length) p.push(b.stock.pop()); return; }
    const i = Number(a.pile); if (!b.piles[i] || !b.piles[i].length) throw new Error('Pick a pile.');
    if (a.type === 'discard') { if (!acesUp.canDiscard(b, i)) throw new Error('Only when a higher card of that suit is showing.'); b.piles[i].pop(); b.discarded++; return; }
    if (a.type === 'move') { const t = b.piles[Number(a.to)]; if (!t || t.length) throw new Error('Move cards into an empty pile.'); t.push(b.piles[i].pop()); return; }
    throw new Error('Discard, move or deal.');
  },
  score: (b) => b.discarded,
  view: (b) => ({ piles: b.piles.map((p) => p.map(up)), stock: b.stock.length }),
};

// ---------- Monte Carlo ----------
const adj = (i, j) => i !== j && Math.abs((i % 5) - (j % 5)) <= 1 && Math.abs(Math.floor(i / 5) - Math.floor(j / 5)) <= 1;
const monteCarlo = {
  type: 'monte-carlo', name: 'Monte Carlo', total: 52,
  rules: ['Twenty-five cards in a 5×5 grid.', 'Remove two cards of the same rank that touch — side by side, above and below, or corner to corner.', 'The rest close up toward the top left, keeping their order, and the stock fills the gaps at the end. Clear the deck to win; otherwise most cards removed wins.'],
  init(rand) { const d = shuffle(deck(), rand); return { grid: d.slice(0, 25), stock: d.slice(25), removed: 0 }; },
  legal(b) { const out = []; const g = b.grid; for (let i = 0; i < 25; i++) for (let j = i + 1; j < 25; j++) if (g[i] && g[j] && adj(i, j) && g[i].r === g[j].r) out.push({ type: 'pair', a: i, b: j }); return out; },
  move(b, a) {
    const i = Number(a.a); const j = Number(a.b); const g = b.grid;
    if (a.type !== 'pair' || !g[i] || !g[j] || i === j) throw new Error('Pick two cards.');
    if (g[i].r !== g[j].r) throw new Error('They have to be the same rank.');
    if (!adj(i, j)) throw new Error('They have to touch.');
    g[i] = null; g[j] = null; b.removed += 2;
    const rest = g.filter(Boolean); while (rest.length < 25 && b.stock.length) rest.push(b.stock.pop());
    b.grid = Array.from({ length: 25 }, (_, k) => rest[k] || null);
  },
  score: (b) => b.removed,
  view: (b) => ({ grid: b.grid.map((c) => c && up(c)), stock: b.stock.length }),
};

// ---------- Poker Squares ----------
function handScore(cards) {
  if (cards.some((c) => !c)) return 0;
  const rs = cards.map((c) => c.r).sort((a, b) => a - b); const flush = cards.every((c) => c.s === cards[0].s);
  const cnt = {}; for (const r of rs) cnt[r] = (cnt[r] || 0) + 1; const groups = Object.values(cnt).sort((a, b) => b - a);
  const uniq = groups.length === 5; const straight = uniq && (rs[4] - rs[0] === 4 || rs.join() === '1,10,11,12,13');
  if (straight && flush) return rs[0] === 1 && rs[4] === 13 ? 100 : 75;
  if (groups[0] === 4) return 50; if (groups[0] === 3 && groups[1] === 2) return 25; if (flush) return 20; if (straight) return 15;
  if (groups[0] === 3) return 10; if (groups[0] === 2 && groups[1] === 2) return 5; if (groups[0] === 2) return 2; return 0;
}
const LINES = [...[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => r * 5 + c)), ...[0, 1, 2, 3, 4].map((c) => [0, 1, 2, 3, 4].map((r) => r * 5 + c))];
const pokerSquares = {
  type: 'poker-squares', name: 'Poker Squares', total: 25,
  rules: ['Cards come one at a time — the same order for everyone. Place each in an empty square of a 5×5 grid; once placed it stays.', 'When the grid is full, each row and each column is scored as a poker hand: royal flush 100, straight flush 75, four of a kind 50, full house 25, flush 20, straight 15, three of a kind 10, two pair 5, pair 2.', 'Highest total wins.'],
  init(rand) { const d = shuffle(deck(), rand); return { grid: Array(25).fill(null), deck: d.slice(0, 25), placed: 0 }; },
  legal: (b) => (b.placed < 25 ? b.grid.map((c, i) => (c ? null : { type: 'place', cell: i })).filter(Boolean) : []),
  move(b, a) {
    const i = Number(a.cell); if (a.type !== 'place' || !(i >= 0 && i < 25)) throw new Error('Pick a square.');
    if (b.grid[i]) throw new Error('That square is taken.'); if (b.placed >= 25) throw new Error('The grid is full.');
    b.grid[i] = b.deck[b.placed++];
  },
  lines: (b) => LINES.map((l) => handScore(l.map((i) => b.grid[i]))),
  score: (b) => pokerSquares.lines(b).reduce((s, x) => s + x, 0),
  done: (b) => b.placed === 25,
  scoreText: (b) => `${pokerSquares.score(b)} points`,
  progress: (b) => (b.placed < 25 ? `${b.placed}/25 placed` : `${pokerSquares.score(b)} points`),
  view: (b) => ({ grid: b.grid.map((c) => c && up(c)), next: b.placed < 25 ? up(b.deck[b.placed]) : null, placed: b.placed, lines: pokerSquares.lines(b) }),
};

const ALL = [tripeaks, pyramid, golf, clock, addiction, blackHole, elevens, acesUp, monteCarlo, pokerSquares];
function wrap(g) {
  const doneOf = g.done ? (b) => g.done(b) || !g.legal(b).length : (b) => g.score(b) === g.total || !g.legal(b).length;
  return makeRace({
    type: g.type, name: g.name, noun: 'deal', giveUpWord: 'stopped',
    init: (rand) => g.init(rand), move: (b, a) => g.move(b, a), done: doneOf, score: g.score,
    scoreText: g.scoreText || ((b) => (g.score(b) === g.total ? 'cleared it all' : `${g.score(b)} of ${g.total}`)),
    progress: g.progress || ((b) => `${g.score(b)}/${g.total}`),
    view: (b, rules, over) => ({ game: g.type, rules: g.rules, total: g.total, score: g.score(b), stuck: !g.legal(b).length, noChoice: !!g.noChoice, ...g.view(b, rules, over) }),
  });
}
module.exports = Object.fromEntries(ALL.map((g) => [g.type, wrap(g)]));
module.exports._specs = Object.fromEntries(ALL.map((g) => [g.type, g]));
module.exports._internals = { handScore, LINES, TP_COVER, pyCover, adj };
