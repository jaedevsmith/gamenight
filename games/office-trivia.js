'use strict';
// Office Trivia: The Office (US) quiz. Everyone gets the same question and locks in an answer
// whenever they like; once the whole table has answered, it's revealed, Schrute Bucks are paid out
// and the next question comes up. Whoever has the most Schrute Bucks after the last question wins,
// and everybody goes home with a Dundie.
//
// The answers never leave the server until a question is over: the view for a question still open
// only says who has locked in, not what they picked.
const crypto = require('crypto');
const { BANK, TIERS, BUCKS } = require('./office-trivia-questions');

const LENGTHS = [10, 20, 30, 50];
const DEFAULT_LENGTH = 20;
// Difficulty decides the mix of tiers (1 Casual Viewer, 2 Regular, 3 Hardcore, 4 Superfan).
const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Superfan'];
const DEFAULT_DIFFICULTY = 'Medium';
const MIX = {
  Easy: { 1: 0.6, 2: 0.3, 3: 0.1, 4: 0 },
  Medium: { 1: 0.15, 2: 0.45, 3: 0.3, 4: 0.1 },
  Hard: { 1: 0, 2: 0.2, 3: 0.5, 4: 0.3 },
  Superfan: { 1: 0, 2: 0, 3: 0.35, 4: 0.65 },
};
const STREAK_AT = 3; // third right answer in a row and on: +50 each
const STREAK_BONUS = 50;
// Computer seats are named after the characters. The real seat name (Claude, Claude 2...) stays the key
// everywhere; this is only what the table shows.
const CAST = ['Michael Scott', 'Dwight Schrute', 'Jim Halpert', 'Pam Beesly', 'Ryan Howard', 'Andy Bernard', 'Kelly Kapoor', 'Angela Martin', 'Oscar Martinez', 'Kevin Malone', 'Phyllis Vance', 'Stanley Hudson', 'Meredith Palmer', 'Creed Bratton', 'Darryl Philbin', 'Erin Hannon', 'Toby Flenderson'];

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// A mix of tiers for the difficulty, ordered so it ramps up: easier early, the deep cuts toward the end.
function pickQuestions(n, difficulty = DEFAULT_DIFFICULTY) {
  const mix = MIX[difficulty] || MIX[DEFAULT_DIFFICULTY];
  const tiers = [1, 2, 3, 4];
  const want = Object.fromEntries(tiers.map((d) => [d, Math.floor(n * mix[d])]));
  // Hand out what rounding left over to the tiers with the biggest share.
  const byShare = [...tiers].sort((a, b) => mix[b] - mix[a]);
  for (let i = 0, left = n - tiers.reduce((a, d) => a + want[d], 0); left > 0; i++, left--) want[byShare[i % byShare.length]]++;
  const picked = [];
  for (const d of tiers) picked.push(...shuffle(BANK.filter((x) => x.diff === d)).slice(0, want[d]));
  // A tier ran short: top up from the nearest tiers, harder first when the mix leans hard.
  if (picked.length < n) {
    const centre = tiers.reduce((a, d) => a + d * mix[d], 0);
    const spare = shuffle(BANK.filter((x) => !picked.includes(x))).sort((a, b) => Math.abs(a.diff - centre) - Math.abs(b.diff - centre));
    picked.push(...spare.slice(0, n - picked.length));
  }
  const keyed = picked.map((x) => ({ x, k: x.diff + Math.random() * 1.6 }));
  keyed.sort((a, b) => a.k - b.k);
  return keyed.map(({ x }) => {
    const order = shuffle([0, 1, 2, 3]);
    return { q: x.q, cat: x.cat, diff: x.diff, choices: order.map((i) => x.a[i]), answer: order.indexOf(0) };
  });
}

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 8) throw new Error('Office Trivia is for 2 to 8 players.');
  const rules = opts.rules || {};
  const length = LENGTHS.includes(Number(rules.length)) ? Number(rules.length) : DEFAULT_LENGTH;
  const difficulty = DIFFICULTIES.includes(rules.difficulty) ? rules.difficulty : DEFAULT_DIFFICULTY;
  const questions = pickQuestions(length, difficulty);
  // "That's what she said!" bonus questions pay double: about one in seven, never the first, at least one.
  const bonus = questions.map((_, i) => i > 0 && crypto.randomInt(7) === 0);
  if (!bonus.some(Boolean)) bonus[1 + crypto.randomInt(questions.length - 1)] = true;
  const bots = (opts.bots || []).filter((b) => players.includes(b));
  const castPick = shuffle(CAST);
  const zero = () => Object.fromEntries(players.map((p) => [p, 0]));
  return {
    type: 'office-trivia',
    players: [...players],
    cast: Object.fromEntries(bots.map((b, i) => [b, castPick[i % castPick.length]])),
    length,
    difficulty,
    questions,
    bonus,
    index: 0,
    answers: {}, // for the open question: { player: choice }
    scores: zero(),
    streak: zero(),
    best: zero(), // longest streak
    stats: Object.fromEntries(players.map((p) => [p, { right: 0, wrong: 0, hardRight: 0, easyWrong: 0, bonusRight: 0 }])),
    asked: [], // finished questions: { n, answers, right, gained }
    status: 'active',
    winners: [],
    dundies: {},
    log: [],
  };
}

const nameOf = (state, p) => (state.cast && state.cast[p]) || p;
const waitingOn = (state) => (state.status === 'active' ? state.players.filter((p) => state.answers[p] === undefined) : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

function worth(state, i) {
  return BUCKS[state.questions[i].diff] * (state.bonus[i] ? 2 : 1);
}

function resolve(state) {
  const i = state.index;
  const Q = state.questions[i];
  const right = state.players.filter((p) => state.answers[p] === Q.answer);
  const gained = {};
  for (const p of state.players) {
    const st = state.stats[p];
    if (right.includes(p)) {
      state.streak[p]++;
      state.best[p] = Math.max(state.best[p], state.streak[p]);
      gained[p] = worth(state, i) + (state.streak[p] >= STREAK_AT ? STREAK_BONUS : 0);
      state.scores[p] += gained[p];
      st.right++;
      if (Q.diff >= 3) st.hardRight++;
      if (state.bonus[i]) st.bonusRight++;
    } else {
      state.streak[p] = 0;
      gained[p] = 0;
      st.wrong++;
      if (Q.diff === 1) st.easyWrong++;
    }
  }
  state.asked.push({ n: i, answers: { ...state.answers }, right, gained });
  const names = right.map((p) => nameOf(state, p));
  state.log.push(`Q${i + 1}: ${Q.choices[Q.answer]}. ${names.length ? `${names.join(', ')} got it.` : 'Nobody got it.'}`);
  state.answers = {};
  state.index++;
  if (state.index >= state.questions.length) finish(state);
}

// Everybody goes home with a Dundie. The winner gets the big one, last place gets the Whitest
// Sneakers, and everyone in between gets the one that fits how they played.
function awardDundies(state) {
  const P = state.players;
  const order = [...P].sort((a, b) => state.scores[b] - state.scores[a]);
  const top = state.scores[order[0]];
  const bottom = state.scores[order[order.length - 1]];
  const out = {};
  for (const p of P) if (state.scores[p] === top) out[p] = { title: 'Hottest in the Office', why: 'Most Schrute Bucks at the table.' };
  if (bottom !== top) for (const p of P) if (state.scores[p] === bottom) out[p] = { title: 'Whitest Sneakers', why: 'Last place. But those shoes are spotless.' };
  const rest = () => P.filter((p) => !out[p]);
  const by = (fn) => [...rest()].sort((a, b) => fn(b) - fn(a))[0];
  // The first four go to whoever earned them (and only if somebody did); the rest are just for fun.
  const pool = [
    { stat: true, title: 'Busiest Beaver', why: (p) => `Longest streak: ${state.best[p]} in a row.`, score: (p) => state.best[p] },
    { stat: true, title: 'Show Me the Money', why: (p) => `Nailed ${state.stats[p].hardRight} of the hard ones.`, score: (p) => state.stats[p].hardRight },
    { stat: true, title: "That's What She Said", why: (p) => `Cashed in ${state.stats[p].bonusRight} double-bucks question${state.stats[p].bonusRight === 1 ? '' : 's'}.`, score: (p) => state.stats[p].bonusRight },
    { stat: true, title: "Don't Go in There After Me", why: (p) => `Missed ${state.stats[p].easyWrong} of the easy ones. Yikes.`, score: (p) => state.stats[p].easyWrong },
    { title: 'Spicy Curry', why: () => 'Brought the heat, at least some of the time.', score: () => 0 },
    { title: 'Tight-Ass', why: () => "Didn't give an inch.", score: () => 0 },
    { title: 'Kind of a Big Deal', why: () => 'Showed up, sat down, answered things.', score: () => 0 },
  ];
  for (const award of pool) {
    if (!rest().length) break;
    const p = by(award.score);
    if (award.stat && award.score(p) <= 0) continue;
    out[p] = { title: award.title, why: award.why(p) };
  }
  for (const p of rest()) out[p] = { title: 'Fine Work', why: 'Solid, dependable, beige. Like a good ream of paper.' };
  return out;
}

function finish(state) {
  const best = Math.max(...state.players.map((p) => state.scores[p]));
  state.status = 'finished';
  state.winners = state.players.filter((p) => state.scores[p] === best);
  state.dundies = awardDundies(state);
  const names = state.winners.map((p) => nameOf(state, p));
  state.log.push(`Game over. ${names.join(' and ')} ${names.length > 1 ? 'tie' : 'wins'} with ${best} Schrute Bucks.`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (!state.players.includes(player)) throw new Error("You're not at this table.");
  if (action.type !== 'answer') throw new Error('Unknown move.');
  if (state.answers[player] !== undefined) throw new Error("You've already locked in. Waiting on the others.");
  const c = Number(action.choice);
  if (!Number.isInteger(c) || c < 0 || c >= state.questions[state.index].choices.length) throw new Error('Pick one of the answers.');
  state.answers[player] = c;
  if (!waitingOn(state).length) resolve(state);
}

function view(state, viewer) {
  const open = state.status === 'active' ? state.questions[state.index] : null;
  const last = state.asked[state.asked.length - 1];
  const lastQ = last && state.questions[last.n];
  return {
    type: state.type,
    players: state.players,
    cast: state.cast,
    length: state.length,
    difficulty: state.difficulty || DEFAULT_DIFFICULTY,
    number: Math.min(state.index + 1, state.length),
    question: open && { n: state.index, q: open.q, cat: open.cat, diff: open.diff, tier: TIERS[open.diff], choices: open.choices, worth: worth(state, state.index), bonus: !!state.bonus[state.index] },
    locked: Object.fromEntries(state.players.map((p) => [p, state.answers[p] !== undefined])),
    mine: state.answers[viewer] !== undefined ? state.answers[viewer] : null,
    waitingOn: waitingOn(state),
    turn: currentPlayer(state),
    last: last && { n: last.n, q: lastQ.q, cat: lastQ.cat, tier: TIERS[lastQ.diff], choices: lastQ.choices, answer: lastQ.answer, bonus: !!state.bonus[last.n], answers: last.answers, right: last.right, gained: last.gained },
    scores: state.scores,
    streak: state.streak,
    status: state.status,
    winners: state.winners,
    dundies: state.status === 'finished' ? state.dundies : {},
    stats: state.status === 'finished' ? state.stats : undefined,
    log: state.log.slice(-8),
  };
}

function summary(state) {
  const board = state.players.map((p) => `${nameOf(state, p)} ${state.scores[p]}`).join(', ');
  if (state.status === 'finished') return `Finished. ${state.winners.map((p) => nameOf(state, p)).join(' and ')} won. ${board}`;
  return `Question ${state.index + 1} of ${state.length}. ${board}`;
}
function turnMessage(state) {
  const last = state.asked[state.asked.length - 1];
  const head = last ? `The answer was ${state.questions[last.n].choices[state.questions[last.n].answer]}. ` : '';
  return `${head}Question ${state.index + 1} of ${state.length} is up in Office Trivia.`;
}
const finalScores = (state) => ({ scores: { ...state.scores }, lowWins: false });

module.exports = {
  name: 'Office Trivia',
  minPlayers: 2,
  maxPlayers: 8,
  options: [
    { id: 'difficulty', label: 'Difficulty', choices: DIFFICULTIES, default: DEFAULT_DIFFICULTY },
    { id: 'length', label: 'Questions', choices: LENGTHS, default: DEFAULT_LENGTH },
  ],
  create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores,
  LENGTHS, DIFFICULTIES, MIX, CAST, STREAK_AT, STREAK_BONUS,
};
