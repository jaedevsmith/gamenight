'use strict';
// Bot against bot, every game with a bot, start to finish. Each bot must always have a move the
// rules engine accepts, and every game must end. GAMES=N plays more of each (default 6).
const assert = require('assert');
const GAMES = require('../games');
const { BOTS, playTurn, waitingOn } = require('../bots');

const N = Number(process.env.GAMES || 6);
const only = process.env.ONLY;
const players = ['Player1', 'Claude'];
for (const type of Object.keys(BOTS)) {
  if (only && only !== type) continue;
  const engine = GAMES[type];
  const wins = { Player1: 0, Claude: 0, tie: 0 };
  const t0 = Date.now();
  let worst = 0;
  for (let g = 0; g < N; g++) {
    let state = engine.create(players, { creator: 'Player1' });
    let turns = 0;
    while (state.status === 'active') {
      const who = waitingOn(engine, state);
      assert(who.length, `${type}: active game waiting on nobody`);
      const s0 = Date.now();
      const res = playTurn(type, engine, state, who[0]);
      worst = Math.max(worst, Date.now() - s0);
      assert(!res.error, `${type}: ${who[0]} got stuck: ${res.error}`);
      assert(res.steps > 0, `${type}: no progress`);
      state = res.state;
      assert(++turns < 20000, `${type}: game never ended`);
    }
    if (state.winners.length === 1) wins[state.winners[0]]++;
    else wins.tie++;
  }
  console.log(`${engine.name.padEnd(14)} ${N} games ok in ${((Date.now() - t0) / 1000).toFixed(1)}s (slowest turn ${worst} ms). Wins ${JSON.stringify(wins)}`);
}
console.log('bots ok');
