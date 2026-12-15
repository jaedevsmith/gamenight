'use strict';
// Trick-taking rules shared by Hearts, Euchre and Oh Hell! (server engines, bots and the browser).
// Card: { id, r, s }. r is 2 to 14 (14 is the ace).
(function (root) {
  const RED = { H: true, D: true, S: false, C: false };
  const partnerSuit = (s) => ({ H: 'D', D: 'H', S: 'C', C: 'S' }[s]);

  // Euchre: the jack of trump (right bower) and the other jack of the same color (left bower) are the
  // top two trumps, and the left bower counts as a trump, not its printed suit.
  const euchreSuit = (c, trump) => (trump && c.r === 11 && c.s === partnerSuit(trump) ? trump : c.s);
  const euchrePower = (c, trump) => (trump && c.r === 11 ? (c.s === trump ? 30 : c.s === partnerSuit(trump) ? 29 : c.r) : c.r);

  // How a game sees its cards: { suit(c), power(c) } with trump folded in.
  function lens(game, trump) {
    if (game === 'euchre') return { suit: (c) => euchreSuit(c, trump), power: (c) => euchrePower(c, trump), trump };
    if (game === 'briscola') return { suit: (c) => c.s, power: (c) => 10 - [14, 3, 13, 12, 11, 7, 6, 5, 4, 2].indexOf(c.r), trump };
    if (game === 'sueca') return { suit: (c) => c.s, power: (c) => 10 - [14, 7, 13, 12, 11, 6, 5, 4, 3, 2].indexOf(c.r), trump };
    return { suit: (c) => c.s, power: (c) => c.r, trump: trump || null };
  }

  // Follow suit if you can.
  function follow(hand, ledSuit, L) {
    if (!ledSuit) return hand;
    const same = hand.filter((c) => L.suit(c) === ledSuit);
    return same.length ? same : hand;
  }

  // Winner of a finished trick: [{ p, card }, ...] in play order.
  function trickWinner(trick, L) {
    const led = L.suit(trick[0].card);
    let best = trick[0];
    for (const t of trick.slice(1)) {
      const c = t.card;
      const b = best.card;
      const cs = L.suit(c);
      const bs = L.suit(b);
      if ((cs === bs && L.power(c) > L.power(b)) || (L.trump && cs === L.trump && bs !== L.trump)) best = t;
    }
    return best.p;
  }

  // Hearts: what you may play. first = the first trick of the hand; lowClub = the card that must lead it.
  function heartsLegal(hand, trick, broken, first, lowClubId) {
    const L = lens('hearts');
    if (!trick.length) {
      if (first) return hand.filter((c) => c.id === lowClubId);
      if (broken) return hand;
      const other = hand.filter((c) => c.s !== 'H');
      return other.length ? other : hand;
    }
    let ok = follow(hand, trick[0].card.s, L);
    if (first && ok.length && ok[0].s !== trick[0].card.s) {
      // No points on the first trick unless that's all you hold.
      const clean = ok.filter((c) => c.s !== 'H' && !(c.s === 'S' && c.r === 12));
      if (clean.length) ok = clean;
    }
    return ok;
  }
  const heartsPoints = (cards) => cards.reduce((a, c) => a + (c.s === 'H' ? 1 : c.s === 'S' && c.r === 12 ? 13 : 0), 0);

  const api = { RED, partnerSuit, lens, follow, trickWinner, heartsLegal, heartsPoints, euchreSuit, euchrePower };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TricksRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
