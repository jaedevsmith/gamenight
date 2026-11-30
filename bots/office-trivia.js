'use strict';
// Office Trivia bot. It knows the bank, so it always knows the answer; its skill level decides how
// often it admits to knowing it. The deep cuts trip it up more than the easy ones.
const { BANK } = require('../games/office-trivia-questions');

const ACCURACY = {
  easy: { 1: 0.6, 2: 0.4, 3: 0.25, 4: 0.15 },
  medium: { 1: 0.85, 2: 0.65, 3: 0.45, 4: 0.3 },
  hard: { 1: 0.97, 2: 0.88, 3: 0.72, 4: 0.55 },
};
const byQuestion = new Map(BANK.map((x) => [x.q, x.a[0]]));

function choose(view, me, level = 'hard') {
  const Q = view.question;
  if (!Q || view.mine !== null) return [];
  const all = Q.choices.map((_, i) => ({ type: 'answer', choice: i }));
  const right = Q.choices.indexOf(byQuestion.get(Q.q));
  if (right < 0) return all.sort(() => Math.random() - 0.5); // a question that's since left the bank: guess
  const odds = (ACCURACY[level] || ACCURACY.hard)[Q.diff] ?? 0.7;
  const wrong = all.filter((a) => a.choice !== right).sort(() => Math.random() - 0.5);
  return Math.random() < odds ? [all[right], ...wrong] : [...wrong, all[right]];
}

module.exports = { choose, ACCURACY };
