'use strict';
// Thinking games: Mastermind, Guess Who?, Bingo, Boggle.
const L = require('../lib');
const Words = require('../scrabble-words');
const waitOne = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);

// ---------- Mastermind (2 players). Take turns: one sets a secret code of four pegs from six colors
// (repeats allowed), the other has ten tries to crack it. Each guess is marked: black for right color in
// the right spot, white for right color in the wrong spot. The code maker scores a point for every
// guess (plus one extra if the code is never cracked). After both have made codes (or 2 rounds each),
// highest score wins. ----------
const MM_COLORS = 6; const MM_LEN = 4;
function mark(code, guess) {
  let black = 0; const c = []; const g = [];
  for (let i = 0; i < MM_LEN; i++) if (code[i] === guess[i]) black++; else { c.push(code[i]); g.push(guess[i]); }
  let white = 0; for (const x of g) { const k = c.indexOf(x); if (k >= 0) { white++; c.splice(k, 1); } }
  return [black, white];
}
const mastermind = {
  name: 'Mastermind', minPlayers: 2, maxPlayers: 2,
  options: [{ id: 'rounds', label: 'Codes each', choices: ['1', '2', '3'], default: '2' }],
  create(players, opts = {}) { const r = ['1', '2', '3'].includes(String((opts.rules || {}).rounds)) ? String(opts.rules.rounds) : '2'; return { type: 'mastermind', players: [...players], rules: { rounds: r }, scores: Object.fromEntries(players.map((p) => [p, 0])), round: 0, maker: L.rand(2), code: null, guesses: [], phase: 'set', history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] }; },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    const maker = s.players[s.maker]; const breaker = s.players[1 - s.maker]; s.moveNo++;
    const valid = (c) => Array.isArray(c) && c.length === MM_LEN && c.every((x) => Number.isInteger(x) && x >= 0 && x < MM_COLORS);
    if (s.phase === 'set') {
      if (p !== maker) throw new Error(`Waiting on ${maker} to set a code.`);
      if (a.type !== 'set' || !valid(a.code)) throw new Error('Pick four colors.');
      s.code = a.code.slice(); s.guesses = []; s.phase = 'guess'; s.log.push(`${maker} set a code. ${breaker}, crack it!`); return;
    }
    if (p !== breaker) throw new Error(`Waiting on ${breaker} to guess.`);
    if (a.type !== 'guess' || !valid(a.code)) throw new Error('Pick four colors.');
    const m = mark(s.code, a.code); s.guesses.push({ code: a.code.slice(), mark: m }); s.scores[maker]++;
    s.last = { player: p, mark: m };
    const cracked = m[0] === MM_LEN;
    if (cracked || s.guesses.length >= 10) {
      if (!cracked) s.scores[maker]++;
      s.history.push({ round: s.round, maker, breaker, code: s.code, tries: s.guesses.length, cracked });
      s.log.push(cracked ? `${breaker} cracked it in ${s.guesses.length}.` : `${breaker} couldn't crack it.`);
      s.lastCode = s.code; s.round++;
      if (s.round >= Number(s.rules.rounds) * 2) { const [a1, b1] = s.players; s.status = 'finished'; s.winners = s.scores[a1] === s.scores[b1] ? [a1, b1] : [s.scores[a1] > s.scores[b1] ? a1 : b1]; return; }
      s.maker = 1 - s.maker; s.phase = 'set'; s.code = null;
    }
  },
  view(s, p) { const maker = s.players[s.maker]; return { type: s.type, players: s.players, rules: s.rules, maker, breaker: s.players[1 - s.maker], phase: s.phase, turn: waitOne2(s)[0] || null, waitingOn: waitOne2(s), code: p === maker || s.status !== 'active' ? s.code : null, guesses: s.guesses, lastCode: s.lastCode || null, scores: s.scores, round: s.round, history: s.history, colors: MM_COLORS, len: MM_LEN, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; },
  summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Mastermind: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`), turnMessage: (s) => (s.phase === 'set' ? 'Set a code in Mastermind.' : 'Your guess in Mastermind.'), finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), mark,
};
function waitOne2(s) { if (s.status !== 'active') return []; return [s.phase === 'set' ? s.players[s.maker] : s.players[1 - s.maker]]; }
mastermind.waitingOn = waitOne2; mastermind.currentPlayer = (s) => waitOne2(s)[0] || null;

// ---------- Guess Who? (2 players). Each of you has a secret person from the same 24. Take turns asking a
// yes-or-no question about their looks; faces that don't fit are flipped down for you. Or name the
// person: right wins, wrong loses. ----------
const PEOPLE = [
  ['Alex', 'm', 'black', 'brown', ['mustache']], ['Alfred', 'm', 'red', 'blue', ['mustache']], ['Anita', 'f', 'blonde', 'blue', []], ['Anne', 'f', 'black', 'brown', ['earrings']],
  ['Bernard', 'm', 'brown', 'brown', ['hat']], ['Bill', 'm', 'red', 'brown', ['bald', 'beard']], ['Charles', 'm', 'blonde', 'brown', ['mustache']], ['Claire', 'f', 'red', 'brown', ['hat', 'glasses']],
  ['David', 'm', 'blonde', 'brown', ['beard']], ['Eric', 'm', 'blonde', 'brown', ['hat']], ['Frans', 'm', 'red', 'brown', []], ['George', 'm', 'white', 'brown', ['hat']],
  ['Herman', 'm', 'red', 'brown', ['bald']], ['Joe', 'm', 'blonde', 'brown', ['glasses']], ['Maria', 'f', 'brown', 'brown', ['hat', 'earrings']], ['Max', 'm', 'black', 'brown', ['mustache']],
  ['Paul', 'm', 'white', 'brown', ['glasses']], ['Peter', 'm', 'white', 'blue', []], ['Philip', 'm', 'black', 'brown', ['beard']], ['Richard', 'm', 'brown', 'brown', ['bald', 'beard', 'mustache']],
  ['Robert', 'm', 'brown', 'blue', []], ['Sam', 'm', 'white', 'brown', ['bald', 'glasses']], ['Susan', 'f', 'white', 'brown', ['earrings']], ['Tom', 'm', 'black', 'blue', ['bald', 'glasses']],
].map(([name, g, hair, eyes, extra]) => ({ name, g, hair, eyes, extra }));
const QUESTIONS = {
  woman: ['Is it a woman?', (x) => x.g === 'f'], glasses: ['Do they wear glasses?', (x) => x.extra.includes('glasses')], hat: ['Are they wearing a hat?', (x) => x.extra.includes('hat')],
  beard: ['Do they have a beard?', (x) => x.extra.includes('beard')], mustache: ['Do they have a mustache?', (x) => x.extra.includes('mustache')], bald: ['Are they bald?', (x) => x.extra.includes('bald')],
  earrings: ['Do they wear earrings?', (x) => x.extra.includes('earrings')], blueEyes: ['Do they have blue eyes?', (x) => x.eyes === 'blue'],
  black: ['Is their hair black?', (x) => x.hair === 'black'], brown: ['Is their hair brown?', (x) => x.hair === 'brown'], blonde: ['Is their hair blonde?', (x) => x.hair === 'blonde'], red: ['Is their hair red?', (x) => x.hair === 'red'], white: ['Is their hair white?', (x) => x.hair === 'white'],
};
const guessWho = {
  name: 'Guess Who?', minPlayers: 2, maxPlayers: 2,
  create(players) { const pick = L.shuffle(PEOPLE.map((x) => x.name)); return { type: 'guess-who', players: [...players], secret: { [players[0]]: pick[0], [players[1]]: pick[1] }, up: Object.fromEntries(players.map((p) => [p, PEOPLE.map((x) => x.name)])), asked: [], turn: L.rand(2), moveNo: 0, last: null, status: 'active', winners: [], log: [] }; },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.'); if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`); s.moveNo++;
    const opp = s.players[1 - s.turn]; const target = PEOPLE.find((x) => x.name === s.secret[opp]);
    if (a.type === 'ask') {
      const q = QUESTIONS[a.q]; if (!q) throw new Error('Pick a question.');
      const yes = q[1](target); s.up[p] = s.up[p].filter((n) => q[1](PEOPLE.find((x) => x.name === n)) === yes);
      s.asked.push({ by: p, q: a.q, yes }); s.last = { player: p, q: q[0], yes }; s.log.push(`${p}: "${q[0]}" — ${yes ? 'yes' : 'no'}.`);
      s.turn = 1 - s.turn; return;
    }
    if (a.type !== 'guess' || !PEOPLE.some((x) => x.name === a.name)) throw new Error('Ask a question or name someone.');
    const right = a.name === s.secret[opp]; s.last = { player: p, guess: a.name, right };
    s.log.push(`${p} guessed ${a.name}: ${right ? 'right!' : `wrong — it was ${s.secret[opp]}.`}`);
    s.status = 'finished'; s.winners = [right ? p : opp];
  },
  view(s, p) { const opp = s.players.find((q) => q !== p); return { type: s.type, players: s.players, people: PEOPLE, questions: Object.fromEntries(Object.entries(QUESTIONS).map(([k, v]) => [k, v[0]])), mine: s.secret[p] || null, theirs: s.status !== 'active' ? s.secret[opp] : null, up: s.up[p] || [], theirUp: s.up[opp] ? s.up[opp].length : 0, asked: s.asked.filter((x) => x.by === p), turn: waitOne(s)[0] || null, waitingOn: waitOne(s), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; },
  waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `Guess Who?: ${s.players.map((p) => `${p} ${s.up[p].length} left`).join(', ')}`), turnMessage: () => 'Your turn in Guess Who?', finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.winners.includes(p) ? 1 : 0])), lowWins: false }), PEOPLE, QUESTIONS,
};

// ---------- Bingo (2-8). Everyone gets a 5 × 5 card (B 1-15, I 16-30, N 31-45 with a free middle,
// G 46-60, O 61-75). Players take turns calling the next ball; matching numbers are marked automatically.
// First to complete a row, column or diagonal wins. ----------
function bingoCard() { const cols = [0, 1, 2, 3, 4].map((c) => L.shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1)).slice(0, 5)); const card = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) card.push(r === 2 && c === 2 ? 0 : cols[c][r]); return card; }
const lines = []; for (let i = 0; i < 5; i++) { lines.push([0, 1, 2, 3, 4].map((k) => i * 5 + k)); lines.push([0, 1, 2, 3, 4].map((k) => k * 5 + i)); } lines.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
const bingo = {
  name: 'Bingo', minPlayers: 2, maxPlayers: 8,
  create(players) { return { type: 'bingo', players: [...players], cards: Object.fromEntries(players.map((p) => [p, bingoCard()])), balls: L.shuffle(Array.from({ length: 75 }, (_, i) => i + 1)), called: [], turn: 0, moveNo: 0, last: null, status: 'active', winners: [], log: [] }; },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.'); if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn to call.`); if (a.type !== 'call') throw new Error('Call the next ball.');
    s.moveNo++; const b = s.balls.pop(); s.called.push(b); s.last = { player: p, ball: b }; s.log.push(`${p} called ${'BINGO'[Math.floor((b - 1) / 15)]}-${b}.`);
    const marked = (q) => new Set([0, ...s.called]); const win = s.players.filter((q) => { const m = marked(q); return lines.some((ln) => ln.every((i) => m.has(s.cards[q][i]))); });
    if (win.length) { s.status = 'finished'; s.winners = win; s.log.push(`BINGO! ${win.join(' and ')}.`); return; }
    s.turn = (s.turn + 1) % s.players.length;
  },
  view(s, p) { return { type: s.type, players: s.players, card: s.cards[p] || null, cards: s.status !== 'active' ? s.cards : null, called: s.called, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), near: Object.fromEntries(s.players.map((q) => { const m = new Set([0, ...s.called]); return [q, Math.min(...lines.map((ln) => ln.filter((i) => !m.has(s.cards[q][i])).length))]; })), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; },
  waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Bingo: ${s.called.length} balls called`), turnMessage: () => 'Your call in Bingo.', finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.winners.includes(p) ? 1 : 0])), lowWins: false }),
};

// ---------- Boggle (1-6). Everyone gets the same 4 × 4 grid. Find words of three or more letters by
// chaining neighboring dice (across, down or diagonally, each die once per word). Enter your list and
// tap Done. Words found by more than one player cancel out; the rest score 3-4 letters 1, 5: 2, 6: 3,
// 7: 5, 8+: 11. Play 3 boards; most points wins. "Qu" is one die. ----------
const DICE = ['AAEEGN', 'ABBJOO', 'ACHOPS', 'AFFKPS', 'AOOTTW', 'CIMOTU', 'DEILRX', 'DELRVY', 'DISTTY', 'EEGHNW', 'EEINSU', 'EHRTVW', 'EIOSST', 'ELRTTY', 'HIMNUQ', 'HLNNRZ'];
const PTS = (n) => (n <= 4 ? 1 : n === 5 ? 2 : n === 6 ? 3 : n === 7 ? 5 : 11);
function rollGrid() { return L.shuffle(DICE.slice()).map((d) => { const f = d[Math.floor(Math.random() * 6)]; return f === 'Q' ? 'QU' : f; }); }
function onGrid(grid, word) {
  const w = word.toUpperCase(); const n = 4;
  const dfs = (i, k, used) => { const t = grid[i]; if (!w.startsWith(t, k)) return false; const nk = k + t.length; if (nk === w.length) return true; used.add(i); const x = i % n; const y = (i / n) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; const yy = y + dy; if ((dx || dy) && xx >= 0 && yy >= 0 && xx < n && yy < n && !used.has(yy * n + xx) && dfs(yy * n + xx, nk, used)) { used.delete(i); return true; } } used.delete(i); return false; };
  for (let i = 0; i < 16; i++) if (dfs(i, 0, new Set())) return true;
  return false;
}
function allWords(grid) {
  const found = new Set(); const n = 4;
  const dfs = (i, pre, used) => { const w = pre + grid[i].toLowerCase(); if (!Words.isPrefix(w) && !Words.isWord(w)) return; if (w.length >= 3 && Words.isWord(w)) found.add(w); used.add(i); const x = i % n; const y = (i / n) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; const yy = y + dy; if ((dx || dy) && xx >= 0 && yy >= 0 && xx < n && yy < n && !used.has(yy * n + xx)) dfs(yy * n + xx, w, used); } used.delete(i); };
  for (let i = 0; i < 16; i++) dfs(i, '', new Set());
  return [...found];
}
const boggle = {
  name: 'Boggle', minPlayers: 1, maxPlayers: 6,
  options: [{ id: 'boards', label: 'Boards', choices: ['1', '3', '5'], default: '3' }],
  create(players, opts = {}) { const b = ['1', '3', '5'].includes(String((opts.rules || {}).boards)) ? String(opts.rules.boards) : '3'; return { type: 'boggle', players: [...players], rules: { boards: b }, grid: rollGrid(), board: 0, lists: {}, scores: Object.fromEntries(players.map((p) => [p, 0])), history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] }; },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.'); if (p in s.lists) throw new Error('You already sent your words. Waiting on the others.');
    if (a.type !== 'words') throw new Error('Send your word list.');
    const raw = (Array.isArray(a.words) ? a.words : String(a.words || '').split(/[\s,]+/)).map((w) => String(w).toLowerCase().replace(/[^a-z]/g, '')).filter((w) => w.length >= 3);
    const uniq = [...new Set(raw)]; const good = uniq.filter((w) => Words.isWord(w) && onGrid(s.grid, w)); const bad = uniq.filter((w) => !good.includes(w));
    s.lists[p] = { good, bad }; s.moveNo++;
    if (Object.keys(s.lists).length < s.players.length) return;
    const count = {}; for (const q of s.players) for (const w of s.lists[q].good) count[w] = (count[w] || 0) + 1;
    const res = {};
    for (const q of s.players) { const mine = s.lists[q].good.filter((w) => s.players.length === 1 || count[w] === 1); const pts = mine.reduce((x, w) => x + PTS(w.length), 0); s.scores[q] += pts; res[q] = { pts, words: s.lists[q].good, scored: mine, bad: s.lists[q].bad }; }
    const every = allWords(s.grid).sort((x, y) => y.length - x.length);
    s.history.push({ board: s.board, grid: s.grid, results: res, longest: every.slice(0, 8), total: every.length });
    s.log.push(`Board ${s.board + 1}: ${s.players.map((q) => `${q} +${res[q].pts}`).join(', ')}.`);
    s.board++; s.lists = {};
    if (s.board >= Number(s.rules.boards)) { const top = Math.max(...Object.values(s.scores)); s.status = 'finished'; s.winners = s.players.filter((q) => s.scores[q] === top); return; }
    s.grid = rollGrid();
  },
  view(s, p) { return { type: s.type, players: s.players, rules: s.rules, grid: s.grid, board: s.board, sent: p in s.lists, turn: null, waitingOn: waitAll(s), scores: s.scores, history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; },
  summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Boggle board ${s.board + 1}: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`), turnMessage: () => 'A new Boggle board is waiting.', finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), allWords, onGrid,
};
function waitAll(s) { return s.status === 'active' ? s.players.filter((p) => !(p in s.lists)) : []; }
boggle.waitingOn = waitAll; boggle.currentPlayer = () => null;
module.exports = { mastermind, 'guess-who': guessWho, bingo, boggle };
