'use strict';
// Hand and Foot rules shared by the server engine and the browser.
// Card: { id, r, s }. r is 1 (ace) to 13 (king), or 0 for a joker. Twos and jokers are wild.
(function (root) {
  const MINIMUMS = [50, 90, 120, 150]; // points needed for your first melds in rounds 1 to 4
  const BOOK = 7;
  const isWild = (c) => c.r === 0 || c.r === 2;
  const isThree = (c) => c.r === 3;
  const isRed = (c) => c.s === 'H' || c.s === 'D';
  const cardValue = (c) => (c.r === 0 ? 50 : c.r === 2 || c.r === 1 ? 20 : c.r >= 8 ? 10 : 5);
  // What a card costs you if you're still holding it when the round ends.
  const penalty = (c) => (isThree(c) && isRed(c) ? 500 : cardValue(c));
  const RANK_NAME = { 1: 'Aces', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings' };

  // A meld is 3 to 7 cards of one rank (4 through ace), with more real cards than wilds.
  function checkMeld(cards) {
    if (cards.length < 3 || cards.length > BOOK || cards.some(isThree)) return null;
    const nat = cards.filter((c) => !isWild(c));
    const wilds = cards.filter(isWild);
    if (!nat.length || !nat.every((c) => c.r === nat[0].r) || wilds.length >= nat.length) return null;
    return { r: nat[0].r, cards: [...nat, ...wilds] };
  }
  const isBook = (m) => m.cards.length === BOOK;
  const isClean = (m) => !m.cards.some(isWild);
  const meldValue = (cards) => cards.reduce((a, c) => a + cardValue(c), 0);
  function addTo(meld, cards) {
    if (!cards.length || isBook(meld)) return null;
    if (!cards.every((c) => isWild(c) || c.r === meld.r)) return null;
    return checkMeld([...meld.cards, ...cards]);
  }
  function describeMeld(m) {
    const w = m.cards.filter(isWild).length;
    return isBook(m) ? `${RANK_NAME[m.r]} book, ${isClean(m) ? 'clean' : 'dirty'}` : `${RANK_NAME[m.r]}, ${m.cards.length} card${m.cards.length === 1 ? '' : 's'}${w ? `, ${w} wild` : ''}`;
  }
  const api = { MINIMUMS, BOOK, isWild, isThree, isRed, cardValue, penalty, RANK_NAME, checkMeld, isBook, isClean, meldValue, addTo, describeMeld };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HandFootRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
