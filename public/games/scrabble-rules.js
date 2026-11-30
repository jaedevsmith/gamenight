'use strict';
// Scrabble board rules, shared by the server engine, Claude and the browser so all three agree on
// where a play may go, which words it makes and what it scores. (Whether a word is in the dictionary
// is the server's call: the word list is too big to send to phones.)
// Board: 225 cells, row-major (index = row * 15 + col). A cell is null or { id, l, b } where l is the
// letter (lowercase) and b is true for a blank standing in for that letter.
(function (root) {
  const N = 15;
  const CENTER = 112;
  const RACK = 7;
  const BINGO = 50;
  // English set: count and points. '?' is the blank.
  const TILES = {
    a: [9, 1], b: [2, 3], c: [2, 3], d: [4, 2], e: [12, 1], f: [2, 4], g: [3, 2], h: [2, 4], i: [9, 1], j: [1, 8], k: [1, 5], l: [4, 1], m: [2, 3],
    n: [6, 1], o: [8, 1], p: [2, 3], q: [1, 10], r: [6, 1], s: [4, 1], t: [6, 1], u: [4, 1], v: [2, 4], w: [2, 4], x: [1, 8], y: [2, 4], z: [1, 10], '?': [2, 0],
  };
  const value = (l) => (TILES[l] ? TILES[l][1] : 0);
  const tileValue = (t) => (t.l === '?' || t.b ? 0 : value(t.l));

  // Premium squares: TW triple word, DW double word, TL triple letter, DL double letter. Symmetric in all four quarters.
  const PREMIUM = new Array(N * N).fill('');
  const mark = (kind, cells) => { for (const [r, c] of cells) for (const [rr, cc] of [[r, c], [r, 14 - c], [14 - r, c], [14 - r, 14 - c]]) PREMIUM[rr * N + cc] = kind; };
  mark('TW', [[0, 0], [0, 7], [7, 0]]);
  mark('DW', [[1, 1], [2, 2], [3, 3], [4, 4], [7, 7]]);
  mark('TL', [[1, 5], [5, 1], [5, 5]]);
  mark('DL', [[0, 3], [2, 6], [3, 0], [3, 7], [6, 2], [6, 6], [7, 3]]);

  const rc = (i) => [Math.floor(i / N), i % N];
  const at = (r, c) => (r < 0 || c < 0 || r >= N || c >= N ? -1 : r * N + c);
  const STEP = { across: [0, 1], down: [1, 0] };

  // The whole word through cell i along a direction, given a lookup of what's on each cell.
  function wordThrough(get, i, dir) {
    const [dr, dc] = STEP[dir];
    let [r, c] = rc(i);
    while (get(at(r - dr, c - dc))) { r -= dr; c -= dc; }
    const cells = [];
    for (let j = at(r, c); j >= 0 && get(j); j = at(rc(j)[0] + dr, rc(j)[1] + dc)) cells.push(j);
    return cells;
  }

  // Check a play and work out its words and score. `placed` is [{ at, l, b }] (l = the letter shown,
  // b = it's a blank). Returns { ok: true, dir, words: [{ word, cells, score }], score, bingo }
  // or { ok: false, error }.
  function evaluate(board, placed) {
    if (!placed.length) return { ok: false, error: 'Put at least one tile on the board.' };
    const mine = new Map();
    for (const p of placed) {
      if (!Number.isInteger(p.at) || p.at < 0 || p.at >= N * N) return { ok: false, error: 'A tile is off the board.' };
      if (board[p.at]) return { ok: false, error: 'That square is already taken.' };
      if (mine.has(p.at)) return { ok: false, error: 'Two tiles on one square.' };
      if (typeof p.l !== 'string' || !/^[a-z]$/.test(p.l)) return { ok: false, error: 'Pick a letter for your blank.' };
      mine.set(p.at, p);
    }
    const get = (i) => (i < 0 ? null : board[i] || mine.get(i) || null);
    const rows = new Set(placed.map((p) => rc(p.at)[0]));
    const cols = new Set(placed.map((p) => rc(p.at)[1]));
    let dir;
    if (placed.length === 1) {
      const i = placed[0].at;
      dir = wordThrough(get, i, 'across').length > 1 ? 'across' : 'down';
    } else if (rows.size === 1) dir = 'across';
    else if (cols.size === 1) dir = 'down';
    else return { ok: false, error: 'Tiles have to go in one row or one column.' };
    // No gaps: the word through the first tile has to cover every tile placed.
    const main = wordThrough(get, placed[0].at, dir);
    if (!placed.every((p) => main.includes(p.at))) return { ok: false, error: "Your tiles have to make one word with no gaps." };
    const empty = !board.some(Boolean);
    if (empty) {
      if (!mine.has(CENTER)) return { ok: false, error: 'The first word has to cover the star in the middle.' };
      if (main.length < 2) return { ok: false, error: 'The first word needs at least two letters.' };
    } else {
      const touches = main.some((i) => board[i]) || placed.some((p) => { const [r, c] = rc(p.at); return [at(r - 1, c), at(r + 1, c), at(r, c - 1), at(r, c + 1)].some((j) => j >= 0 && board[j]); });
      if (!touches) return { ok: false, error: 'Your word has to join up with tiles already on the board.' };
    }
    const other = dir === 'across' ? 'down' : 'across';
    const wordCells = [];
    if (main.length > 1) wordCells.push(main);
    for (const p of placed) { const cross = wordThrough(get, p.at, other); if (cross.length > 1) wordCells.push(cross); }
    if (!wordCells.length) return { ok: false, error: 'A word needs at least two letters.' };
    const words = wordCells.map((cells) => {
      let sum = 0;
      let mult = 1;
      for (const i of cells) {
        const t = get(i);
        let v = t.b ? 0 : value(t.l);
        if (mine.has(i)) {
          const pr = PREMIUM[i];
          if (pr === 'DL') v *= 2; else if (pr === 'TL') v *= 3; else if (pr === 'DW') mult *= 2; else if (pr === 'TW') mult *= 3;
        }
        sum += v;
      }
      return { word: cells.map((i) => get(i).l).join(''), cells, score: sum * mult };
    });
    const bingo = placed.length === RACK;
    const score = words.reduce((a, w) => a + w.score, 0) + (bingo ? BINGO : 0);
    return { ok: true, dir, words, score, bingo };
  }

  const rackValue = (rack) => rack.reduce((a, t) => a + tileValue(t), 0);

  const api = { N, CENTER, RACK, BINGO, TILES, PREMIUM, value, tileValue, rackValue, evaluate, wordThrough, rc, at };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ScrabbleRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
