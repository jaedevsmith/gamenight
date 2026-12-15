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
  // Board games with deep search are slow to play 30 times; check them with ONLY=<type>.
  if (engine.duel && !only) continue;
  const line = [];
  for (const [strong, weak] of MATCHUPS) {
    let w = 0, l = 0, t = 0;
    for (let g = 0; g < N; g++) {
      // A is the stronger level; seats alternate. Games for 3+ fill in C (strong, A's partner at four) and D (weak).
      const n = Math.max(2, engine.minPlayers || 2);
      const players = (g % 2 ? ['A', 'B', 'C', 'D'] : ['B', 'A', 'D', 'C']).slice(0, n);
      const level = { A: strong, B: weak, C: strong, D: weak };
      let state = engine.create(players, { creator: players[0] });
      let turns = 0;
      while (state.status === 'active') {
        const who = waitingOn(engine, state)[0];
        const res = playTurn(type, engine, state, who, level[who]);
        assert(!res.error, `${type} ${level[who]}: ${res.error}`);
        state = res.state;
        assert(++turns < 20000, `${type}: game never ended`);
      }
      if (state.winners.includes('A') && state.winners.includes('B')) t++;
      else if (state.winners.length !== 1 && !engine.teamsFor) t++;
      else if (state.winners[0] === 'A') w++;
      else l++;
    }
    line.push(`${strong} beat ${weak} ${w}-${l}${t ? `-${t}` : ''}`);
  }
  console.log(`${engine.name.padEnd(14)} ${line.join('   ')}`);
}
console.log('levels ok');
