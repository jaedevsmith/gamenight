'use strict';
// Computer opponents. Each bot looks only at what its own seat would see (engine.view), and returns
// a list of moves in order of preference. The runner tries them in turn and keeps the first one the
// rules engine accepts, so a bot that misjudges a rule just falls back to a plainer move instead of
// jamming the game.
const BOTS = {
  'five-crowns': require('./five-crowns'),
  'phase-10': require('./phase-10'),
  'mexican-train': require('./mexican-train'),
  rummikub: require('./rummikub'),
  scrabble: require('./scrabble'),
  'monopoly-deal': require('./monopoly-deal'),
  cribbage: require('./cribbage'),
  'hand-and-foot': require('./hand-and-foot'),
  canasta: require('./canasta'),
  'five-dice': require('./five-dice'),
  stratego: require('./stratego'),
  spades: require('./spades'),
  ...require('./tricks'),
  ...require('./tiles'),
  ...require('./board'),
  ...require('./dice'),
  ...require('./team'),
  ...require('./duels'),
  ...require('./cards'),
  ...require('./trick-games'),
  ...require('./fishing'),
  ...require('./rummy-500'),
  ...require('./climbing'),
  ...require('./shedding'),
  ...require('./getaway'),
  ...require('./idiot'),
  ...require('./quick'),
  ...require('./flip-7'),
  ...require('./sushi-go'),
  ...require('./love-letter'),
  ...require('./coup'),
  ...require('./exploding-kittens'),
  ...require('./dou-dizhu'),
  ...require('./hanafuda'),
  ...require('./lowball'),
  ...require('./bridge'),
  ...require('./pinochle'),
  ...require('./skat'),
  ...require('./tichu'),
  ...require('./blokus'),
  ...require('./family-dice'),
  ...require('./race'),
  ...require('./minds'),
  ...require('./king-of-tokyo'),
  ...require('./tock'),
  ...(({ klondike, ...rest }) => rest)(require('./patience')),
  ...require('./layouts'),
  ...require('./puzzles'),
  ...require('./words'),
  ...require('./dungeon'),
  ...require('./sudoku-race'),
  ...require('./double-solitaire'),
  ...require('./mahjong'),
  ...require('./clue'),
  ...require('./game-of-life'),
  ...require('./monopoly'),
  ...require('./risk'),
  ...require('./sichuan'),
  ...require('./ticket-to-ride'),
  ...require('./catan'),
  ...require('./riichi'),
  ...require('./clank'),
  solitaire: require('./patience').klondike,
  poker: require('./poker'),
  omaha: require('./poker'),
  'office-trivia': require('./office-trivia'),
};

// Skill levels. Each bot plays a simpler game on easy (see its own file), and on easy and medium it
// also slips now and then: one of its other options gets tried first.
const LEVELS = ['easy', 'medium', 'hard'];
const SLIP = { easy: 0.2, medium: 0.07, hard: 0 };

const waitingOn = (engine, state) => (engine.waitingOn ? engine.waitingOn(state) : [engine.currentPlayer(state)].filter(Boolean));

// Plays every move the bot owes right now: the rest of its turn, a second turn after a double,
// all its draft picks, and so on. Returns { state, steps, error }. The state passed in is untouched.
const QUIT = new Set(['finish', 'pass', 'resign', 'letgo']);
function playTurn(type, engine, state, bot, level = 'hard', maxSteps = 300) {
  if (!LEVELS.includes(level)) level = 'hard';
  const brain = BOTS[type];
  let s = state;
  let steps = 0;
  let error = null;
  const t0 = Date.now();
  while (s.status === 'active' && waitingOn(engine, s).includes(bot) && steps < maxSteps) {
    // Races (everyone playing their own deal) go a slice at a time so the server stays responsive;
    // the bot is called again while it still has moves to make.
    if (s.race && steps && Date.now() - t0 > 250) break;
    let options;
    try {
      options = brain.choose(engine.view(s, bot), bot, level);
      // A slip plays a lesser option, but never quits, passes or resigns by accident.
      const slips = (options || []).map((o, k) => (k && o && !QUIT.has(o.type) ? k : 0)).filter(Boolean);
      if (slips.length && Math.random() < SLIP[level]) {
        const i = slips[Math.floor(Math.random() * slips.length)];
        options = [options[i], ...options.slice(0, i), ...options.slice(i + 1)];
      }
    } catch (e) {
      error = `bot crashed: ${e.stack || e.message}`;
      break;
    }
    let applied = false;
    const reasons = [];
    for (const action of options || []) {
      const draft = structuredClone(s);
      try {
        engine.move(draft, bot, action);
      } catch (e) {
        reasons.push(`${JSON.stringify(action)}: ${e.message}`);
        continue;
      }
      s = draft;
      applied = true;
      break;
    }
    if (!applied) {
      error = `no move was accepted (${reasons.join(' | ') || 'no options'})`;
      break;
    }
    steps++;
  }
  return { state: s, steps, error };
}

module.exports = { BOTS, LEVELS, playTurn, waitingOn };
