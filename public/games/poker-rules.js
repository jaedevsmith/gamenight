'use strict';
// Texas Hold'em rules shared by the server engine, Claude and the browser.
// Card: { id, r, s }. r is 2 to 14 (14 is the ace), s is S, H, C or D.
(function (root) {
  const CATS = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
  const WORD = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' };
  const PLURAL = (r) => (r === 6 ? 'sixes' : `${WORD[r]}s`);

  // A score that compares as a plain number: category first, then up to five tie-breaking ranks.
  const pack = (cat, ranks) => ranks.slice(0, 5).reduce((a, r) => a * 16 + r, cat) * 16 ** (5 - Math.min(5, ranks.length));

  // Highest straight in a set of distinct ranks (ace can play low), or 0.
  function straightTop(rankSet) {
    for (let top = 14; top >= 5; top--) {
      let ok = true;
      for (let k = 0; k < 5; k++) {
        const r = top - k === 1 ? 14 : top - k;
        if (!rankSet.has(r)) { ok = false; break; }
      }
      if (ok) return top;
    }
    return 0;
  }

  // Best five-card hand out of 5 to 7 cards. Returns { score, cat, ranks }.
  function evaluate(cards) {
    const bySuit = {};
    const count = new Array(15).fill(0);
    for (const c of cards) { (bySuit[c.s] = bySuit[c.s] || []).push(c.r); count[c.r]++; }
    const flushSuit = Object.keys(bySuit).find((s) => bySuit[s].length >= 5);
    if (flushSuit) {
      const fr = bySuit[flushSuit].slice().sort((a, b) => b - a);
      const sf = straightTop(new Set(fr));
      if (sf) return { score: pack(8, [sf]), cat: 8, ranks: [sf] };
    }
    const quads = [], trips = [], pairs = [], singles = [];
    for (let r = 14; r >= 2; r--) {
      if (count[r] === 4) quads.push(r);
      else if (count[r] === 3) trips.push(r);
      else if (count[r] === 2) pairs.push(r);
      else if (count[r] === 1) singles.push(r);
    }
    const kickers = (skip, n) => {
      const out = [];
      for (let r = 14; r >= 2 && out.length < n; r--) if (count[r] && !skip.includes(r)) out.push(r);
      return out;
    };
    if (quads.length) { const ranks = [quads[0], ...kickers([quads[0]], 1)]; return { score: pack(7, ranks), cat: 7, ranks }; }
    if (trips.length && (trips.length > 1 || pairs.length)) {
      const t = trips[0];
      const p = Math.max(trips[1] || 0, pairs[0] || 0);
      return { score: pack(6, [t, p]), cat: 6, ranks: [t, p] };
    }
    if (flushSuit) {
      const ranks = bySuit[flushSuit].slice().sort((a, b) => b - a).slice(0, 5);
      return { score: pack(5, ranks), cat: 5, ranks };
    }
    const st = straightTop(new Set(cards.map((c) => c.r)));
    if (st) return { score: pack(4, [st]), cat: 4, ranks: [st] };
    if (trips.length) { const ranks = [trips[0], ...kickers([trips[0]], 2)]; return { score: pack(3, ranks), cat: 3, ranks }; }
    if (pairs.length >= 2) { const ranks = [pairs[0], pairs[1], ...kickers([pairs[0], pairs[1]], 1)]; return { score: pack(2, ranks), cat: 2, ranks }; }
    if (pairs.length) { const ranks = [pairs[0], ...kickers([pairs[0]], 3)]; return { score: pack(1, ranks), cat: 1, ranks }; }
    const ranks = kickers([], 5);
    return { score: pack(0, ranks), cat: 0, ranks };
  }

  // "Two pair, kings and fives", "Flush, ace high", "Royal flush"...
  function describe(h) {
    const [a, b] = h.ranks;
    switch (h.cat) {
      case 8: return a === 14 ? 'Royal flush' : `Straight flush, ${WORD[a]} high`;
      case 7: return `Four ${PLURAL(a)}`;
      case 6: return `Full house, ${PLURAL(a)} full of ${PLURAL(b)}`;
      case 5: return `Flush, ${WORD[a]} high`;
      case 4: return `Straight, ${WORD[a]} high`;
      case 3: return `Three ${PLURAL(a)}`;
      case 2: return `Two pair, ${PLURAL(a)} and ${PLURAL(b)}`;
      case 1: return `Pair of ${PLURAL(a)}`;
      default: return `${WORD[a][0].toUpperCase()}${WORD[a].slice(1)} high`;
    }
  }

  // The five cards that make the best hand, for highlighting at showdown.
  function bestFive(cards) {
    if (cards.length <= 5) return cards.slice();
    let best = null;
    let bestScore = -1;
    const pick = (start, chosen) => {
      if (chosen.length === 5) {
        const sc = evaluate(chosen).score;
        if (sc > bestScore) { bestScore = sc; best = chosen.slice(); }
        return;
      }
      for (let i = start; i <= cards.length - (5 - chosen.length); i++) { chosen.push(cards[i]); pick(i + 1, chosen); chosen.pop(); }
    };
    pick(0, []);
    return best;
  }

  // Omaha: exactly two of your four hole cards and exactly three from the board.
  function omahaBest(hole, board) {
    let best = null; let bestScore = -1;
    for (let a = 0; a < hole.length; a++) for (let b = a + 1; b < hole.length; b++)
      for (let i = 0; i < board.length; i++) for (let j = i + 1; j < board.length; j++) for (let k = j + 1; k < board.length; k++) {
        const five = [hole[a], hole[b], board[i], board[j], board[k]];
        const h = evaluate(five);
        if (h.score > bestScore) { bestScore = h.score; best = { h, five }; }
      }
    return best;
  }
  const omaha = (hole, board) => (board.length >= 3 ? omahaBest(hole, board).h : evaluate(hole.slice(0, 2)));

  // Blind levels as multiples of the opening big blind (the big blind starts at 1/50 of the starting stack).
  const LEVEL_MULT = [1, 1.5, 2.5, 5, 7.5, 10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500];
  function blindsFor(start, level) {
    const bb0 = start / 50;
    const mult = level < LEVEL_MULT.length ? LEVEL_MULT[level] : LEVEL_MULT[LEVEL_MULT.length - 1] * 2 ** (level - LEVEL_MULT.length + 1);
    const bb = Math.round(bb0 * mult);
    return { sb: Math.max(1, Math.round(bb / 2)), bb };
  }

  const api = { CATS, evaluate, describe, bestFive, blindsFor, WORD, omaha, omahaBest };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PokerRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
