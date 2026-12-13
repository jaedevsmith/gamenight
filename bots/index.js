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
  poker: require('./poker'),
  'office-trivia': require('./office-trivia'),
};

// Skill levels. Each bot plays a simpler game on easy (see its own file), and on easy and medium it
// also slips now and then: one of its other options gets tried first.
const LEVELS = ['easy', 'medium', 'hard'];
const SLIP = { easy: 0.2, medium: 0.07, hard: 0 };

const waitingOn = (engine, state) => (engine.waitingOn ? engine.waitingOn(state) : [engine.currentPlayer(state)].filter(Boolean));

// Plays every move the bot owes right now: the rest of its turn, a second turn after a double,
// all its draft picks, and so on. Returns { state, steps, error }. The state passed in is untouched.
function playTurn(type, engine, state, bot, level = 'hard', maxSteps = 300) {
  if (!LEVELS.includes(level)) level = 'hard';
  const brain = BOTS[type];
  let s = state;
  let steps = 0;
  let error = null;
  while (s.status === 'active' && waitingOn(engine, s).includes(bot) && steps < maxSteps) {
    let options;
    try {
      options = brain.choose(engine.view(s, bot), bot, level);
      if (options && options.length > 1 && Math.random() < SLIP[level]) {
        const i = 1 + Math.floor(Math.random() * (options.length - 1));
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
