'use strict';
// Claude for the family dice and luck games.
//   Pig: Easy holds around 12, Medium at 20 (the classic rule), Hard at 20 adjusted for the race (pushes
//     when behind, banks early when a hold would win).
//   Shut the Box: Easy picks any combination; Medium shuts the biggest tiles; Hard picks the combination
//     that leaves the most ways to roll later.
//   Ship, Captain and Crew: stops on good cargo (Easy 6+, Medium 8+, Hard depends on rolls left).
//   Left Center Right and Bunco: nothing to decide, every level just rolls.
//   Coin Flip: a coin has no memory, so every level calls at random.
//   Rock Paper Scissors: Easy throws at random; Medium avoids repeating itself; Hard looks for patterns
//     in the other player's throws and counters what they've favored.
//   Roulette: the house edge is the same on every bet, so levels differ in style only: Easy plays numbers,
//     Medium and Hard stick to even-money bets with sensible stakes.
const { 'shut-the-box': STB, 'rock-paper-scissors': RPS } = require('../games/family/dice');
const pig = (v, me, level) => {
  const target = v.target; const mine = v.scores[me]; const lead = Math.max(...v.players.filter((p) => p !== me).map((p) => v.scores[p]));
  let stop = level === 'easy' ? 10 + Math.floor(Math.random() * 6) : 20;
  if (level === 'hard') { if (lead >= target - 15) stop = 30; if (mine + v.pot >= target) stop = 0; if (lead < mine - 20) stop = 16; }
  return v.pot >= stop || mine + v.pot >= target ? [{ type: 'hold' }, { type: 'roll' }] : [{ type: 'roll' }, { type: 'hold' }];
};
// Ways to make each total with two dice.
const WAYS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
const stb = (v, me, level) => {
  if (!v.roll) return [{ type: 'roll', one: v.canOne && level !== 'easy' && v.tiles.reduce((a, b) => a + b, 0) <= 6 }, { type: 'roll' }];
  let opts = v.options.slice();
  if (level === 'easy') opts.sort(() => Math.random() - 0.5);
  else if (level === 'medium') opts.sort((a, b) => Math.max(...b) - Math.max(...a) || a.length - b.length);
  else opts.sort((a, b) => { const score = (pick) => { const left = v.tiles.filter((t) => !pick.includes(t)); let w = 0; for (let n = 2; n <= 12; n++) if (STB.subsetsTo(left, n).length) w += WAYS[n]; return w - left.reduce((x, y) => x + y, 0) * 0.05; }; return score(b) - score(a); });
  return opts.map((t) => ({ type: 'shut', tiles: t }));
};
const scc = (v, me, level) => {
  if (!v.rolled) return [{ type: 'roll' }];
  const keep = level === 'easy' ? v.cargo >= 6 : level === 'medium' ? v.cargo >= 8 : v.cargo >= (v.rollsLeft >= 2 ? 10 : 7);
  return v.have.crew && (keep || !v.rollsLeft) ? [{ type: 'stop' }, { type: 'roll' }] : [{ type: 'roll' }, { type: 'stop' }];
};
const rps = (v, me, level) => {
  const hands = ['rock', 'paper', 'scissors'];
  const opp = v.players.find((p) => p !== me);
  const theirs = v.history.map((h) => h[opp]); const mine = v.history.map((h) => h[me]);
  const counter = (h) => hands.find((x) => RPS.BEATS[x] === h);
  let pick;
  if (level === 'easy' || theirs.length < 2) pick = hands[Math.floor(Math.random() * 3)];
  else if (level === 'medium') { const opts = hands.filter((h) => h !== mine[mine.length - 1]); pick = opts[Math.floor(Math.random() * 2)]; }
  else {
    // Predict: what did they throw after their last throw before? Fall back to their favorite.
    const lastT = theirs[theirs.length - 1]; const follow = {}; for (let i = 0; i + 1 < theirs.length; i++) if (theirs[i] === lastT) follow[theirs[i + 1]] = (follow[theirs[i + 1]] || 0) + 1;
    const freq = {}; for (const h of theirs) freq[h] = (freq[h] || 0) + 1;
    const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
    const guess = (top(follow) && top(follow)[1] >= 2 ? top(follow) : top(freq))[0];
    pick = Math.random() < 0.8 ? counter(guess) : hands[Math.floor(Math.random() * 3)];
  }
  return [{ type: 'throw', hand: pick }];
};
const roulette = (v, me, level) => {
  const chips = v.chips[me]; const amt = [100, 50, 25, 10].find((a) => a <= chips * (level === 'easy' ? 0.3 : 0.1)) || 10;
  if (level === 'easy') return [{ type: 'bet', kind: 'number', n: Math.floor(Math.random() * 37), amount: amt }, { type: 'bet', kind: 'red', amount: 10 }];
  const kinds = ['red', 'black', 'odd', 'even', 'low', 'high'];
  return [{ type: 'bet', kind: kinds[Math.floor(Math.random() * kinds.length)], amount: amt }, { type: 'bet', kind: 'red', amount: 10 }];
};
const roll = () => [{ type: 'roll' }];
module.exports = { pig: { choose: pig }, 'shut-the-box': { choose: stb }, 'ship-captain-crew': { choose: scc }, 'left-center-right': { choose: roll }, bunco: { choose: roll }, 'coin-flip': { choose: () => [{ type: 'call', call: Math.random() < 0.5 ? 'H' : 'T' }] }, 'rock-paper-scissors': { choose: rps }, roulette: { choose: roulette } };
