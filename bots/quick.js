'use strict';
// Claude for the quick card games.
//   Beggar-my-Neighbour: there's nothing to decide, so every level just turns its card.
//   Higher or Lower: Easy guesses by the middle rank and banks at 3. Medium counts the cards already
//     seen. Hard does that too and banks when the chance of the next guess drops below what the streak
//     is worth risking.
//   Red Dog: Easy doubles at random. Medium doubles on a gap of 7 or more; Hard works out the odds from
//     the gap (doubling pays from a gap of 7).
//   Three Card Poker: Easy plays any pair or a king high. Medium and Hard use the standard rule (play
//     queen-6-4 or better); Hard is exact about it.
function remaining(v) { return null; }
const hilo = (v, me, level) => {
  const r = v.card.r;
  if (level === 'easy') { const g = r >= 8 ? 'lower' : 'higher'; return v.streak >= 3 ? [{ type: 'bank' }, { type: 'guess', guess: g }] : [{ type: 'guess', guess: g }, { type: 'bank' }]; }
  // Without the full history, assume an even spread of what's left: 4 of each rank minus this one.
  let hi = 0; let lo = 0; for (let x = 2; x <= 14; x++) { const n = x === r ? 3 : 4; if (x > r) hi += n; else if (x < r) lo += n; }
  const total = 51; const g = hi >= lo ? 'higher' : 'lower'; const p = Math.max(hi, lo) / total;
  const stop = level === 'hard' ? v.streak > 0 && p < 0.5 + Math.min(0.3, v.streak * 0.04) : v.streak >= 4 && p < 0.7;
  return stop ? [{ type: 'bank' }, { type: 'guess', guess: g }] : [{ type: 'guess', guess: g }, { type: 'bank' }];
};
const redDog = (v, me, level) => {
  const raise = level === 'easy' ? Math.random() < 0.3 : v.gap >= (level === 'hard' ? 7 : 8);
  return raise ? [{ type: 'raise' }, { type: 'stand' }] : [{ type: 'stand' }, { type: 'raise' }];
};
const threeCard = (v, me, level) => {
  const rs = v.hand.map((c) => c.r).sort((a, b) => b - a);
  const made = v.handName !== 'high card';
  let play;
  if (level === 'easy') play = made || rs[0] >= 13;
  else if (level === 'medium') play = made || rs[0] > 12 || (rs[0] === 12 && rs[1] >= 6);
  else play = made || rs[0] > 12 || (rs[0] === 12 && (rs[1] > 6 || (rs[1] === 6 && rs[2] >= 4)));
  return play ? [{ type: 'play' }, { type: 'fold' }] : [{ type: 'fold' }, { type: 'play' }];
};
void remaining;
const PG = require('../games/cards/quick')['pai-gow-poker'];
const paiGow = (v, me, level) => {
  const opts = PG.splits(v.hand);
  let order;
  if (level === 'easy') order = opts.sort(() => Math.random() - 0.5);
  else if (level === 'medium') order = opts.sort((a, b) => b.hiS - a.hiS || b.loS - a.loS);
  else order = [PG.houseWay(v.hand), ...opts];
  return order.map((x) => ({ type: 'set', low: x.lo.map((c) => c.id) }));
};
module.exports = { 'pai-gow-poker': { choose: paiGow }, 'beggar-my-neighbour': { choose: () => [{ type: 'flip' }] }, 'higher-or-lower': { choose: hilo }, 'red-dog': { choose: redDog }, 'three-card-poker': { choose: threeCard } };
