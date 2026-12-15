'use strict';
// Small helpers shared by the newer games: a fair shuffle, standard decks, and card names.
const crypto = require('crypto');

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const rand = (n) => crypto.randomInt(n);

const SUITS = ['S', 'H', 'C', 'D'];
const RANK_NAME = { 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' };
const SUIT_NAME = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };
const describe = (c) => `the ${RANK_NAME[c.r] || c.r} of ${SUIT_NAME[c.s]}`;

// A deck of { id, r, s }. lo..hi are ranks (14 is the ace).
function deck(lo = 2, hi = 14) {
  const cards = [];
  let id = 0;
  for (const s of SUITS) for (let r = lo; r <= hi; r++) cards.push({ id: id++, r, s });
  return cards;
}

module.exports = { shuffle, rand, SUITS, RANK_NAME, SUIT_NAME, describe, deck };
