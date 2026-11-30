'use strict';
// Five Dice scoring (the classic thirteen-box dice game), shared by server and browser.
(function (root) {
  const UPPER = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'];
  const LOWER = ['three-kind', 'four-kind', 'full-house', 'small-straight', 'large-straight', 'five-kind', 'chance'];
  const CATEGORIES = [...UPPER, ...LOWER];
  const LABEL = { ones: 'Ones', twos: 'Twos', threes: 'Threes', fours: 'Fours', fives: 'Fives', sixes: 'Sixes', 'three-kind': 'Three of a kind', 'four-kind': 'Four of a kind', 'full-house': 'Full house', 'small-straight': 'Small straight', 'large-straight': 'Large straight', 'five-kind': 'Five of a kind', chance: 'Chance' };
  const UPPER_BONUS_AT = 63;
  const UPPER_BONUS = 35;
  const EXTRA_FIVE_KIND = 100;

  // What these dice would score in a box. `card` is the player's card so far (needed for the joker rule).
  function score(category, dice, card) {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const d of dice) counts[d]++;
    const sum = dice.reduce((a, b) => a + b, 0);
    const max = Math.max(...counts);
    const has = (...faces) => faces.every((f) => counts[f] > 0);
    const up = UPPER.indexOf(category);
    if (up >= 0) return counts[up + 1] * (up + 1);
    // Joker: five of a kind, with that box and the matching upper box already used, fills any lower box at full value.
    const joker = max === 5 && card && card['five-kind'] != null && card[UPPER[dice[0] - 1]] != null;
    switch (category) {
      case 'three-kind': return max >= 3 ? sum : 0;
      case 'four-kind': return max >= 4 ? sum : 0;
      case 'full-house': return joker || (counts.includes(3) && counts.includes(2)) ? 25 : 0;
      case 'small-straight': return joker || has(1, 2, 3, 4) || has(2, 3, 4, 5) || has(3, 4, 5, 6) ? 30 : 0;
      case 'large-straight': return joker || has(1, 2, 3, 4, 5) || has(2, 3, 4, 5, 6) ? 40 : 0;
      case 'five-kind': return max === 5 ? 50 : 0;
      case 'chance': return sum;
      default: return 0;
    }
  }
  function totals(card, extra) {
    const upper = UPPER.reduce((a, c) => a + (card[c] || 0), 0);
    const bonus = upper >= UPPER_BONUS_AT ? UPPER_BONUS : 0;
    const lower = LOWER.reduce((a, c) => a + (card[c] || 0), 0);
    return { upper, bonus, lower, extra: extra || 0, total: upper + bonus + lower + (extra || 0) };
  }
  const api = { UPPER, LOWER, CATEGORIES, LABEL, UPPER_BONUS_AT, UPPER_BONUS, EXTRA_FIVE_KIND, score, totals };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DiceRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
