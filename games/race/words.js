'use strict';
// Word races: Wordle, Hangman, Bulls and Cows, Word Search and Connections. Everyone gets the same
// puzzle; best result wins, ties to fewer moves.
const { makeRace, shuffle } = require('./core');
const { isWord } = require('../scrabble-words');
const { WORDS: NOUNS } = require('../spy-duo');
const { WORDLE, CONNECTIONS, SEARCH_THEMES } = require('./word-data');
const ri = (rand, n) => Math.floor(rand() * n);

function wordleMarks(guess, answer) {
  const m = Array(5).fill('-'); const left = {};
  for (let i = 0; i < 5; i++) { if (guess[i] === answer[i]) m[i] = 'g'; else left[answer[i]] = (left[answer[i]] || 0) + 1; }
  for (let i = 0; i < 5; i++) if (m[i] !== 'g' && left[guess[i]]) { m[i] = 'y'; left[guess[i]]--; }
  return m.join('');
}
const wordle = {
  type: 'wordle', name: 'Wordle',
  rules: ['Guess the five-letter word in six tries. Every guess must be a real word.', 'Green: right letter, right spot. Yellow: in the word, wrong spot. Grey: not in the word.', 'Everyone gets the same word. Fewest guesses wins.'],
  init: (rand) => ({ answer: WORDLE[ri(rand, WORDLE.length)], guesses: [] }),
  move(b, a) {
    const w = String(a.word || '').toLowerCase().trim();
    if (a.type !== 'guess' || !/^[a-z]{5}$/.test(w)) throw new Error('Five letters, please.');
    if (!isWord(w) && !WORDLE.includes(w)) throw new Error(`${w.toUpperCase()} isn't in the word list.`);
    if (b.guesses.some((g) => g.w === w)) throw new Error('You already tried that one.');
    b.guesses.push({ w, m: wordleMarks(w, b.answer) });
  },
  solved: (b) => b.guesses.some((g) => g.w === b.answer),
  done: (b) => wordle.solved(b) || b.guesses.length >= 6, score: (b) => (wordle.solved(b) ? 7 - b.guesses.length : 0),
  scoreText: (b) => (wordle.solved(b) ? `got it in ${b.guesses.length}` : 'missed it'), progress: (b) => `${b.guesses.length}/6${wordle.solved(b) ? ' ✓' : ''}`,
  view: (b, r, over) => ({ guesses: b.guesses, answer: over || wordle.done(b) ? b.answer : null }),
};

const HANG_WORDS = NOUNS.filter((w) => w.length >= 5 && w.length <= 9);
const hangman = {
  type: 'hangman', name: 'Hangman',
  rules: ['Guess the hidden word one letter at a time. Six wrong letters and you\'re out.', 'Everyone gets the same word. A solve beats a miss; among solves, fewer wrong letters wins.'],
  init: (rand) => ({ word: HANG_WORDS[ri(rand, HANG_WORDS.length)], tried: [] }),
  move(b, a) { const l = String(a.letter || '').toLowerCase(); if (a.type !== 'letter' || !/^[a-z]$/.test(l)) throw new Error('Pick a letter.'); if (b.tried.includes(l)) throw new Error('Already tried.'); b.tried.push(l); },
  misses: (b) => b.tried.filter((l) => !b.word.includes(l)).length,
  solved: (b) => [...b.word].every((l) => b.tried.includes(l)),
  done: (b) => hangman.solved(b) || hangman.misses(b) >= 6, score: (b) => (hangman.solved(b) ? 10 - hangman.misses(b) : [...new Set(b.word)].filter((l) => b.tried.includes(l)).length / 10),
  scoreText: (b) => (hangman.solved(b) ? `solved with ${hangman.misses(b)} wrong` : 'hanged'), progress: (b) => `${hangman.misses(b)} wrong`,
  view: (b, r, over) => ({ pattern: [...b.word].map((l) => (b.tried.includes(l) || over || hangman.done(b) ? l : null)), tried: b.tried, misses: hangman.misses(b), word: over || hangman.done(b) ? b.word : null }),
};

const bulls = {
  type: 'bulls-and-cows', name: 'Bulls and Cows',
  rules: ['Crack a secret four-digit code; no digit repeats.', 'After each guess: a bull is a right digit in the right place, a cow a right digit in the wrong place.', 'Ten guesses. Everyone has the same code; fewest guesses wins.'],
  init: (rand) => ({ code: shuffle([...'0123456789'], rand).slice(0, 4).join(''), guesses: [] }),
  move(b, a) {
    const g = String(a.code || ''); if (a.type !== 'guess' || !/^\d{4}$/.test(g) || new Set(g).size !== 4) throw new Error('Four different digits.');
    if (b.guesses.some((x) => x.g === g)) throw new Error('Already tried that.'); b.guesses.push({ g, ...bullsScore(g, b.code) });
  },
  solved: (b) => b.guesses.some((x) => x.bulls === 4), done: (b) => bulls.solved(b) || b.guesses.length >= 10,
  score: (b) => (bulls.solved(b) ? 11 - b.guesses.length : 0), scoreText: (b) => (bulls.solved(b) ? `cracked it in ${b.guesses.length}` : 'didn\'t crack it'), progress: (b) => `${b.guesses.length}/10${bulls.solved(b) ? ' ✓' : ''}`,
  view: (b, r, over) => ({ guesses: b.guesses, code: over || bulls.done(b) ? b.code : null }),
};
function bullsScore(g, code) { let bl = 0; let cw = 0; for (let i = 0; i < 4; i++) { if (g[i] === code[i]) bl++; else if (code.includes(g[i])) cw++; } return { bulls: bl, cows: cw }; }

const WS = 12; const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];
const wordSearch = {
  type: 'word-search', name: 'Word Search', options: [{ id: 'theme', label: 'Theme', choices: Object.keys(SEARCH_THEMES), default: 'Animals' }],
  rules: ['Find the hidden words: across, down, diagonal and backwards.', 'Tap the first letter of a word, then its last letter.', 'Everyone gets the same grid. Most words found wins; ties go to fewer taps.'],
  init(rand, r) {
    const all = shuffle(SEARCH_THEMES[r.theme].split(' '), rand); const g = Array(WS * WS).fill(null); const placed = [];
    for (const w of all) {
      if (placed.length >= 9) break;
      for (let t = 0; t < 200; t++) {
        const [dx, dy] = DIRS[ri(rand, 8)]; const x = ri(rand, WS); const y = ri(rand, WS); const ex = x + dx * (w.length - 1); const ey = y + dy * (w.length - 1);
        if (ex < 0 || ey < 0 || ex >= WS || ey >= WS) continue;
        let ok = true; for (let k = 0; k < w.length; k++) { const c = g[(y + dy * k) * WS + x + dx * k]; if (c && c !== w[k]) { ok = false; break; } } if (!ok) continue;
        for (let k = 0; k < w.length; k++) g[(y + dy * k) * WS + x + dx * k] = w[k];
        placed.push({ w, from: y * WS + x, to: ey * WS + ex }); break;
      }
    }
    const A = 'ABCDEFGHIJKLMNOPRSTUWY'; for (let i = 0; i < g.length; i++) if (!g[i]) g[i] = A[ri(rand, A.length)];
    return { g, words: placed, found: [] };
  },
  move(b, a) {
    const f = Number(a.from); const t = Number(a.to); if (a.type !== 'select') throw new Error('Pick a word.');
    const hit = b.words.find((w) => (w.from === f && w.to === t) || (w.from === t && w.to === f));
    if (!hit) throw new Error('No word there.'); if (b.found.includes(hit.w)) throw new Error('Already found.'); b.found.push(hit.w);
  },
  done: (b) => b.found.length === b.words.length, score: (b) => b.found.length,
  scoreText: (b) => `${b.found.length} of ${b.words.length} words`, progress: (b) => `${b.found.length}/${b.words.length}`,
  view: (b, r, over) => ({ n: WS, g: b.g, words: b.words.map((w) => w.w), found: b.found, lines: b.words.filter((w) => over || b.found.includes(w.w)).map((w) => ({ w: w.w, from: w.from, to: w.to })) }),
};

const connections = {
  type: 'connections', name: 'Connections',
  rules: ['Sixteen words make four groups of four that share something. Pick four you think belong together and submit.', 'Four mistakes and you\'re out. Everyone gets the same grid.', 'Most groups found wins; then fewest mistakes.'],
  init(rand) {
    const groups = []; const used = new Set();
    for (const g of shuffle(CONNECTIONS.map((x) => x.slice()), rand)) { if (g.slice(1).some((w) => used.has(w))) continue; groups.push({ name: g[0], words: g.slice(1) }); g.slice(1).forEach((w) => used.add(w)); if (groups.length === 4) break; }
    return { groups, order: shuffle(groups.flatMap((g) => g.words), rand), found: [], mistakes: 0, tries: [] };
  },
  move(b, a) {
    const ws = Array.isArray(a.words) ? [...new Set(a.words.map(String))] : []; if (a.type !== 'submit' || ws.length !== 4 || ws.some((w) => !b.order.includes(w))) throw new Error('Pick four words.');
    const key = [...ws].sort().join(','); if (b.tries.includes(key)) throw new Error('You already tried those four.'); b.tries.push(key);
    const g = b.groups.find((x) => ws.every((w) => x.words.includes(w)));
    if (g && !b.found.includes(g.name)) { b.found.push(g.name); return; }
    b.mistakes++; const close = b.groups.some((x) => ws.filter((w) => x.words.includes(w)).length === 3); b.last = close ? 'one away' : 'miss';
  },
  done: (b) => b.found.length === 4 || b.mistakes >= 4, score: (b) => b.found.length * 10 + (4 - b.mistakes),
  scoreText: (b) => `${b.found.length} of 4 groups, ${b.mistakes} mistake${b.mistakes === 1 ? '' : 's'}`, progress: (b) => `${b.found.length}/4 · ${b.mistakes}✗`,
  view: (b, r, over) => { const showAll = over || connections.done(b); return { found: b.groups.filter((g) => b.found.includes(g.name) || showAll).map((g) => ({ ...g, got: b.found.includes(g.name) })), left: b.order.filter((w) => !b.groups.some((g) => b.found.includes(g.name) && g.words.includes(w))), mistakes: b.mistakes, last: b.last || null, tries: b.tries }; },
};

const ALL = [wordle, hangman, bulls, wordSearch, connections];
module.exports = Object.fromEntries(ALL.map((g) => [g.type, makeRace({
  type: g.type, name: g.name, noun: 'puzzle', options: g.options || [], giveUpWord: 'stopped',
  init: g.init, move: g.move, done: g.done, score: g.score, scoreText: g.scoreText, progress: g.progress,
  view: (b, r, over) => ({ game: g.type, rules: g.rules, ...g.view(b, r, over) }),
})]));
module.exports._internals = { wordleMarks, bullsScore, WORDLE, CONNECTIONS };
