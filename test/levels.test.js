'use strict';
// Skill levels, measured: for every game, the stronger level plays the weaker one with seats swapped
// each game. Prints win rates; fails only if a bot gets stuck or a game never ends.
// GAMES=N per matchup (default 10), ONLY=type for one game.
const assert = require('assert');
const GAMES = require('../games');
const { BOTS, playTurn, waitingOn } = require('../bots');

const N = Number(process.env.GAMES || 10);
const only = process.env.ONLY;
const MATCHUPS = [['hard', 'easy'], ['medium', 'easy'], ['hard', 'medium']];
for (const type of Object.keys(BOTS)) {
  if (only && only !== type) continue;
  const engine = GAMES[type];
  const line = [];
  for (const [strong, weak] of MATCHUPS) {
    let w = 0, l = 0, t = 0;
    for (let g = 0; g < N; g++) {
      const players = g % 2 ? ['A', 'B'] : ['B', 'A']; // A is the stronger level; seats alternate
      const level = { A: strong, B: weak };
      let state = engine.create(players, { creator: players[0] });
      let turns = 0;
      while (state.status === 'active') {
        const who = waitingOn(engine, state)[0];
        const res = playTurn(type, engine, state, who, level[who]);
        assert(!res.error, `${type} ${level[who]}: ${res.error}`);
        state = res.state;
        assert(++turns < 20000, `${type}: game never ended`);
      }
      if (state.winners.length !== 1) t++;
      else if (state.winners[0] === 'A') w++;
      else l++;
    }
    line.push(`${strong} beat ${weak} ${w}-${l}${t ? `-${t}` : ''}`);
  }
  console.log(`${engine.name.padEnd(14)} ${line.join('   ')}`);
}
console.log('levels ok');
