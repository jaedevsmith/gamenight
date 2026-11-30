'use strict';
// Scrabble bot. Finds every word it can make (classic anchor-and-extend search over the word list,
// with cross-checks so side words are real too), scores each with the shared rules, then picks by level:
//   hard   the top score, with a small nudge to keep blanks and S's for something worth it
//   medium a good play, usually well short of the best
//   easy   short, everyday-length words (5 letters at most) and a modest score
// With nothing playable it swaps its worst tiles (if the bag allows) or passes.
const R = require('../public/games/scrabble-rules');
const Words = require('../games/scrabble-words');

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const { N } = R;

function generate(board, rack, { maxLen = 15 } = {}) {
  const get = (i) => (i < 0 ? null : board[i]);
  const empty = !board.some(Boolean);
  const neighbor = (i) => { const [r, c] = R.rc(i); return [R.at(r - 1, c), R.at(r + 1, c), R.at(r, c - 1), R.at(r, c + 1)].some((j) => j >= 0 && board[j]); };
  const anchors = new Set();
  if (empty) anchors.add(R.CENTER);
  else for (let i = 0; i < N * N; i++) if (!board[i] && neighbor(i)) anchors.add(i);

  // cross[dir][i]: letters allowed on empty cell i when playing along dir (null = anything goes).
  const cross = { across: new Map(), down: new Map() };
  for (const dir of ['across', 'down']) {
    const [dr, dc] = dir === 'across' ? [1, 0] : [0, 1]; // the perpendicular
    for (let i = 0; i < N * N; i++) {
      if (board[i]) continue;
      const [r, c] = R.rc(i);
      let before = '';
      for (let rr = r - dr, cc = c - dc; get(R.at(rr, cc)); rr -= dr, cc -= dc) before = get(R.at(rr, cc)).l + before;
      let after = '';
      for (let rr = r + dr, cc = c + dc; get(R.at(rr, cc)); rr += dr, cc += dc) after += get(R.at(rr, cc)).l;
      if (!before && !after) continue;
      const ok = new Set();
      for (const l of LETTERS) if (Words.isWord(before + l + after)) ok.add(l);
      cross[dir].set(i, ok);
    }
  }

  const counts = {};
  for (const t of rack) counts[t.l] = (counts[t.l] || 0) + 1;
  const idsOf = {};
  for (const t of rack) (idsOf[t.l] = idsOf[t.l] || []).push(t.id);
  const found = new Map();

  for (const dir of ['across', 'down']) {
    const [dr, dc] = dir === 'across' ? [0, 1] : [1, 0];
    for (let s = 0; s < N * N; s++) {
      const [r0, c0] = R.rc(s);
      if (get(R.at(r0 - dr, c0 - dc))) continue; // can't start in the middle of a word
      // Only bother if an anchor is within reach (7 empty cells) along this line.
      let reach = false;
      for (let k = 0, r = r0, c = c0, free = 0; k < 15 && R.at(r, c) >= 0; k++, r += dr, c += dc) {
        const i = R.at(r, c);
        if (anchors.has(i)) { reach = true; break; }
        if (!board[i] && ++free > rack.length) break;
      }
      if (!reach) continue;
      const placed = [];
      const walk = (r, c, word, hit) => {
        const i = R.at(r, c);
        // A word can end here if the next cell is off the board or empty.
        if ((i < 0 || !board[i]) && placed.length && hit && word.length >= 2 && Words.isWord(word)) {
          const key = placed.map((p) => `${p.at}${p.b ? '*' : ''}${p.l}`).sort().join(',');
          if (!found.has(key)) found.set(key, placed.map((p) => ({ ...p })));
        }
        if (i < 0 || word.length >= maxLen) return;
        if (board[i]) {
          const w = word + board[i].l;
          if (Words.isPrefix(w) || Words.isWord(w)) walk(r + dr, c + dc, w, hit);
          return;
        }
        const allowed = cross[dir].get(i);
        const tryLetter = (l, b) => {
          if (allowed && !allowed.has(l)) return;
          const w = word + l;
          if (!Words.isPrefix(w) && !Words.isWord(w)) return;
          placed.push({ at: i, l, b });
          walk(r + dr, c + dc, w, hit || anchors.has(i));
          placed.pop();
        };
        for (const l of Object.keys(counts)) {
          if (!counts[l] || l === '?') continue;
          counts[l]--; tryLetter(l, false); counts[l]++;
        }
        if (counts['?']) { counts['?']--; for (const l of LETTERS) tryLetter(l, true); counts['?']++; }
      };
      walk(r0, c0, '', false);
    }
  }

  const plays = [];
  for (const placed of found.values()) {
    const res = R.evaluate(board, placed);
    if (!res.ok || !res.words.every((w) => Words.isWord(w.word))) continue;
    // Turn letters back into rack tile ids.
    const pool = Object.fromEntries(Object.entries(idsOf).map(([l, ids]) => [l, [...ids]]));
    const tiles = placed.map((p) => (p.b ? { id: pool['?'].pop(), at: p.at, letter: p.l } : { id: pool[p.l].pop(), at: p.at }));
    plays.push({ tiles, score: res.score, words: res.words.map((w) => w.word), blanks: placed.filter((p) => p.b).length, esses: placed.filter((p) => !p.b && p.l === 's').length, longest: Math.max(...res.words.map((w) => w.word.length)) });
  }
  return plays;
}

// Which tiles to swap: keep a balanced few, throw back clunky ones.
function swapPick(rack) {
  const vowels = new Set(['a', 'e', 'i', 'o', 'u']);
  const keep = [];
  const out = [];
  const seen = {};
  for (const t of [...rack].sort((a, b) => R.tileValue(a) - R.tileValue(b))) {
    seen[t.l] = (seen[t.l] || 0) + 1;
    const clunky = (t.l === 'q' && !rack.some((x) => x.l === 'u')) || R.tileValue(t) >= 8 || seen[t.l] > (vowels.has(t.l) ? 1 : 1) || (t.l === 'v' || t.l === 'w');
    if (t.l === '?' || t.l === 's' || (!clunky && keep.length < 4)) keep.push(t); else out.push(t);
  }
  return out.length ? out.map((t) => t.id) : rack.map((t) => t.id);
}

function choose(v, me, level = 'hard') {
  const rack = v.rack;
  const fallback = [];
  if (v.canSwap) fallback.push({ type: 'exchange', ids: swapPick(rack) });
  fallback.push({ type: 'pass' });
  let plays = generate(v.board, rack, { maxLen: 15 });
  if (!plays.length) return fallback;
  const toMove = (p) => ({ type: 'play', tiles: p.tiles });
  if (level === 'easy') {
    let short = plays.filter((p) => p.longest <= 5 && !p.blanks);
    if (!short.length) short = plays;
    short.sort((a, b) => a.score - b.score);
    const pick = short.slice(Math.floor(short.length * 0.3), Math.floor(short.length * 0.6) + 1);
    return [...pick.sort(() => Math.random() - 0.5), ...short].slice(0, 25).map(toMove).concat(fallback);
  }
  // Hard and medium: value a play by its score, less a little for spending a blank or an S on a small one.
  const worth = (p) => p.score - (p.blanks ? (p.score < 30 ? 12 : 4) : 0) - (p.esses ? (p.score < 20 ? 4 : 0) : 0);
  plays.sort((a, b) => worth(b) - worth(a));
  if (level === 'medium') {
    const best = plays[0].score;
    const fair = plays.filter((p) => p.score <= best * 0.65 && p.score >= best * 0.3);
    plays = [...fair.slice(0, 8).sort(() => Math.random() - 0.5), ...plays];
  } else if (v.canSwap && plays[0].score < 8 && rack.length === 7) {
    return [fallback[0], ...plays.slice(0, 20).map(toMove), ...fallback.slice(1)];
  }
  return plays.slice(0, 25).map(toMove).concat(fallback);
}

module.exports = { choose, generate };
