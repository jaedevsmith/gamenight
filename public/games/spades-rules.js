'use strict';
// Spades rules shared by the server engine and the browser.
// Card: { id, r, s }. r is 2 to 14 (14 is the ace), s is S, H, C or D. Spades are trump.
(function (root) {
  const TARGET = 500;
  const BAG_LIMIT = 10;
  const BAG_PENALTY = 100;
  const NIL = 100;

  // Cards you're allowed to play. `led` is the suit led this trick, or null if you're leading.
  function legal(hand, led, broken) {
    if (led) {
      const follow = hand.filter((c) => c.s === led);
      return follow.length ? follow : hand;
    }
    if (broken) return hand;
    const other = hand.filter((c) => c.s !== 'S');
    return other.length ? other : hand;
  }
  // Winner of a finished trick: [{ p, card }, ...] in play order.
  function trickWinner(trick) {
    const led = trick[0].card.s;
    let best = trick[0];
    for (const t of trick.slice(1)) {
      const c = t.card;
      const b = best.card;
      if ((c.s === b.s && c.r > b.r) || (c.s === 'S' && b.s !== 'S')) best = t;
    }
    return best.p;
  }
  // Score one hand for one player. bags is the running bag count before this hand.
  function scoreHand(bid, won, bags) {
    let points;
    let newBags = 0;
    if (bid === 0) {
      points = won === 0 ? NIL : -NIL;
      newBags = won; // tricks taken on a failed nil still count as bags
    } else if (won >= bid) {
      newBags = won - bid;
      points = bid * 10 + newBags;
    } else {
      points = -bid * 10;
    }
    let total = bags + newBags;
    let penalty = 0;
    while (total >= BAG_LIMIT) { total -= BAG_LIMIT; penalty += BAG_PENALTY; }
    return { points: points - penalty, made: bid === 0 ? won === 0 : won >= bid, newBags, penalty, bags: total };
  }
  // Score one hand for a side: one player, or a partnership. members: [{ bid, won }].
  // Partners add their bids (nil bids aside) into one contract and their tricks toward it; a nil bid
  // is won or lost by that player alone (100 either way, for the side), and tricks taken on a failed nil
  // count as bags. With one member this is the same as scoreHand.
  function scoreSide(members, bags) {
    if (members.length === 1) return scoreHand(members[0].bid, members[0].won, bags);
    let points = 0;
    let newBags = 0;
    const bid = members.filter((m) => m.bid !== 0).reduce((a, m) => a + m.bid, 0);
    const won = members.filter((m) => m.bid !== 0).reduce((a, m) => a + m.won, 0);
    for (const m of members) if (m.bid === 0) {
      points += m.won === 0 ? NIL : -NIL;
      newBags += m.won;
    }
    let made = true;
    if (bid > 0) {
      if (won >= bid) { points += bid * 10 + (won - bid); newBags += won - bid; }
      else { points -= bid * 10; made = false; }
    }
    let total = bags + newBags;
    let penalty = 0;
    while (total >= BAG_LIMIT) { total -= BAG_LIMIT; penalty += BAG_PENALTY; }
    return { points: points - penalty, made: made && members.every((m) => m.bid !== 0 || m.won === 0), newBags, penalty, bags: total };
  }
  const api = { TARGET, BAG_LIMIT, BAG_PENALTY, NIL, legal, trickWinner, scoreHand, scoreSide };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpadesRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
