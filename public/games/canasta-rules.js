'use strict';
// Canasta rules shared by the server engine and the browser (classic Canasta, per pagat.com).
// Card: { id, r, s }. r is 1 (ace) to 13 (king), or 0 for a joker. Twos and jokers are wild.
(function (root) {
  const CANASTA = 7;
  const MAX_WILDS = 3;
  const isWild = (c) => c.r === 0 || c.r === 2;
  const isThree = (c) => c.r === 3;
  const isRed = (c) => c.s === 'H' || c.s === 'D';
  const isRedThree = (c) => isThree(c) && isRed(c);
  const isBlackThree = (c) => isThree(c) && !isRed(c);
  // Joker 50, twos and aces 20, eights to kings 10, fours to sevens and black threes 5.
  const cardValue = (c) => (c.r === 0 ? 50 : c.r === 2 || c.r === 1 ? 20 : c.r >= 8 ? 10 : 5);
  const meldValue = (cards) => cards.reduce((a, c) => a + cardValue(c), 0);
  // Points your side needs in its first meld of a hand, from its score going in.
  const minimumFor = (score) => (score < 0 ? 15 : score < 1500 ? 50 : score < 3000 ? 90 : 120);
  const RANK_NAME = { 1: 'Aces', 3: 'Black threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings' };

  // A meld: three or more cards of one rank (fours to aces), at least two of them natural, at most
  // three wild. No upper limit: a canasta keeps growing. Black threes only as 3 or 4 of them, no wilds,
  // and only when going out (the engine checks that part).
  function checkMeld(cards) {
    if (cards.length < 3 || cards.some(isRedThree)) return null;
    const nat = cards.filter((c) => !isWild(c));
    const wilds = cards.filter(isWild);
    if (nat.length < 2 || !nat.every((c) => c.r === nat[0].r) || wilds.length > MAX_WILDS) return null;
    if (nat[0].r === 3 && (wilds.length || cards.length > 4)) return null;
    return { r: nat[0].r, cards: [...nat, ...wilds] };
  }
  const isCanasta = (m) => m.cards.length >= CANASTA;
  const isNatural = (m) => !m.cards.some(isWild);
  function addTo(meld, cards) {
    if (!cards.length || meld.r === 3) return null;
    if (!cards.every((c) => isWild(c) || c.r === meld.r)) return null;
    return checkMeld([...meld.cards, ...cards]);
  }
  // Canasta bonus: natural 500, mixed 300.
  const canastaBonus = (m) => (isCanasta(m) ? (isNatural(m) ? 500 : 300) : 0);
  // Red threes: 100 each, 800 for all four with two packs. With three packs (six players): 100 each up to four, 1,000 for five, 1,200 for six.
  function redThreeValue(count, decks) {
    if (decks >= 3) return count >= 6 ? 1200 : count === 5 ? 1000 : count * 100;
    return count >= 4 ? 800 : count * 100;
  }
  function describeMeld(m) {
    const w = m.cards.filter(isWild).length;
    if (isCanasta(m)) return `${RANK_NAME[m.r]}, ${isNatural(m) ? 'natural' : 'mixed'} canasta of ${m.cards.length}`;
    return `${RANK_NAME[m.r]}, ${m.cards.length} card${m.cards.length === 1 ? '' : 's'}${w ? `, ${w} wild` : ''}`;
  }
  const api = { CANASTA, MAX_WILDS, isWild, isThree, isRed, isRedThree, isBlackThree, cardValue, meldValue, minimumFor, RANK_NAME, checkMeld, isCanasta, isNatural, addTo, canastaBonus, redThreeValue, describeMeld };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CanastaRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
