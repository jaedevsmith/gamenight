'use strict';
// Spelling Bee, 1 to 8 players on the same puzzle at the same time.
// Seven letters, one in the middle. Make words of four or more letters using only those letters
// (repeats are fine) and always the middle one. 4-letter words score 1; longer words score their
// length; a word that uses all seven letters is a pangram, worth 7 more. Everyone plays at once and
// sees each other's scores, not words. Tap "I'm done" when you are; when everyone's done, all the
// words come out and the high score wins. Words come from the same list as Scrabble (no S puzzles).
const L = require('./lib');
const Words = require('./scrabble-words');

let index = null; // { masks: [[word, mask]], pangrams: [word] }
const maskOf = (w) => { let m = 0; for (const ch of w) m |= 1 << (ch.charCodeAt(0) - 97); return m; };
const bits = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
function load() {
  if (index) return index;
  const masks = [];
  const pangrams = [];
  for (const w of Words.all()) {
    if (w.length < 4 || w.includes('s') || !/^[a-z]+$/.test(w)) continue;
    const m = maskOf(w);
    if (bits(m) > 7) continue;
    masks.push([w, m]);
    if (bits(m) === 7 && w.length <= 10) pangrams.push(w);
  }
  index = { masks, pangrams };
  return index;
}
function answersFor(letters, center) {
  const set = maskOf(letters.join(''));
  const c = maskOf(center);
  return load().masks.filter(([, m]) => (m & ~set) === 0 && (m & c)).map(([w]) => w).sort();
}
const points = (w, letters) => (w.length === 4 ? 1 : w.length) + (letters.every((l) => w.includes(l)) ? 7 : 0);
// The list is generous (it has plenty of rare words), so the ranks come early.
const RANKS = [['Beginner', 0], ['Good start', 0.02], ['Moving up', 0.05], ['Good', 0.08], ['Solid', 0.12], ['Nice', 0.18], ['Great', 0.28], ['Amazing', 0.38], ['Genius', 0.5]];
const rankOf = (score, max) => RANKS.filter(([, f]) => score >= Math.ceil(f * max)).pop()[0];

function puzzle() {
  const { pangrams } = load();
  for (let t = 0; t < 400; t++) {
    const p = pangrams[L.rand(pangrams.length)];
    const letters = [...new Set(p)];
    const center = letters[L.rand(7)];
    const answers = answersFor(letters, center);
    if (answers.length >= 20 && answers.length <= 70) return { letters: letters.filter((x) => x !== center).sort(), center, answers };
  }
  const p = pangrams[0];
  const letters = [...new Set(p)];
  return { letters: letters.slice(1).sort(), center: letters[0], answers: answersFor(letters, letters[0]) };
}

function create(players) {
  if (players.length < 1 || players.length > 8) throw new Error('Spelling Bee is for 1 to 8 players.');
  const pz = puzzle();
  const all = [pz.center, ...pz.letters];
  return {
    type: 'word-hive', players: [...players], center: pz.center, letters: pz.letters, answers: pz.answers,
    max: pz.answers.reduce((a, w) => a + points(w, all), 0),
    found: Object.fromEntries(players.map((p) => [p, []])), done: Object.fromEntries(players.map((p) => [p, false])),
    scores: Object.fromEntries(players.map((p) => [p, 0])), last: null, status: 'active', winners: [], log: ['A new hive.'],
  };
}
const waitingOn = (state) => (state.status === 'active' ? state.players.filter((p) => !state.done[p]) : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (!state.players.includes(player)) throw new Error("You're not in this game.");
  if (state.done[player]) throw new Error("You've said you're done.");
  const all = [state.center, ...state.letters];
  if (action.type === 'word') {
    const w = String(action.word || '').toLowerCase().trim();
    if (w.length < 4) throw new Error('Too short. Four letters at least.');
    if (![...w].every((ch) => all.includes(ch))) throw new Error('Only the seven letters, please.');
    if (!w.includes(state.center)) throw new Error(`Every word needs the middle letter, ${state.center.toUpperCase()}.`);
    if (state.found[player].includes(w)) throw new Error('Already found.');
    if (!state.answers.includes(w)) throw new Error("That's not in the word list.");
    state.found[player].push(w);
    const pts = points(w, all);
    state.scores[player] += pts;
    state.last = { player, pts, pangram: all.every((l) => w.includes(l)) };
    return;
  }
  if (action.type === 'done') {
    state.done[player] = true;
    state.log.push(`${player} is done with ${state.scores[player]} points.`);
    if (state.players.every((p) => state.done[p])) {
      const best = Math.max(...Object.values(state.scores));
      state.status = 'finished';
      state.winners = state.players.filter((p) => state.scores[p] === best);
      state.log.push(state.players.length > 1 ? `Game over. ${state.winners.join(' and ')} ${state.winners.length > 1 ? 'tie' : 'wins'} with ${best}.` : `Finished with ${best} of ${state.max}.`);
    }
    return;
  }
  throw new Error('Unknown move.');
}

function view(state, player) {
  const over = state.status !== 'active';
  const all = [state.center, ...state.letters];
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state),
    center: state.center, letters: state.letters, max: state.max, total: state.answers.length,
    pangrams: state.answers.filter((w) => all.every((l) => w.includes(l))).length,
    found: over ? state.found : { [player]: state.found[player] || [] },
    counts: Object.fromEntries(state.players.map((p) => [p, state.found[p].length])),
    scores: state.scores, done: state.done,
    ranks: Object.fromEntries(state.players.map((p) => [p, rankOf(state.scores[p], state.max)])),
    answers: over ? state.answers : null,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : state.players.map((p) => `${p} ${state.scores[p]}${state.done[p] ? ' (done)' : ''}`).join(', '));
const turnMessage = () => 'A new Spelling Bee is waiting.';
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = { name: 'Spelling Bee', minPlayers: 1, maxPlayers: 8, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, answersFor, points, rankOf };
