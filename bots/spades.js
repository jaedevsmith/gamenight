'use strict';
// Spades bot. Draft: keeps spades and high cards. Bid: counts likely winners. Play: wins tricks
// cheaply while it still needs them, ducks once its bid is made (bags cost), and never tries to win on a nil.
const R = require('../public/games/spades-rules');

const keepWorthy = (c) => (c.s === 'S' ? c.r >= 7 : c.r >= 12);

function estimate(hand) {
  let t = 0;
  const spades = hand.filter((c) => c.s === 'S');
  for (const c of spades) t += c.r >= 12 ? 1 : c.r >= 10 ? 0.7 : 0.45;
  for (const s of ['H', 'C', 'D']) {
    const suit = hand.filter((c) => c.s === s).sort((a, b) => b.r - a.r);
    if (suit[0] && suit[0].r === 14) t += 1;
    if (suit.some((c) => c.r === 13) && suit.length >= 2) t += 0.75;
    if (suit.some((c) => c.r === 12) && suit.length >= 3) t += 0.4;
    if (suit.length <= 1 && spades.length >= 3) t += 0.5; // short suit to trump in
  }
  return t;
}

// For dealt hands (three and four players), where high cards meet more opposition and partners'
// bids add up: aces, protected kings, the top spades and spare spade length.
function estimateDealt(hand, players) {
  let t = 0;
  const spades = hand.filter((c) => c.s === 'S').sort((a, b) => b.r - a.r);
  for (const c of spades) {
    if (c.r >= 13) t += 1;
    else if (c.r === 12) t += spades.length >= 3 ? 0.8 : 0.4;
    else if (c.r === 11) t += spades.length >= 4 ? 0.4 : 0;
  }
  t += Math.max(0, spades.length - (players === 3 ? 4 : 3)) * 0.8;
  for (const s of ['H', 'C', 'D']) {
    const suit = hand.filter((c) => c.s === s);
    if (suit.some((c) => c.r === 14)) t += suit.length <= 5 ? 0.9 : 0.5;
    if (suit.some((c) => c.r === 13)) t += suit.length >= 2 && suit.length <= 5 ? 0.55 : 0.1;
    if (players === 3 && suit.some((c) => c.r === 12) && suit.length >= 3 && suit.length <= 5) t += 0.25;
    if (suit.length <= 1 && spades.length >= 3) t += 0.4; // a short suit to trump in
  }
  return t;
}

// Easy keeps whatever it's offered, bids its aces, kings and big spades, never bids nil, and plays its
// biggest card to win every trick it can (so it piles up bags and gets set more often).
function choose(v, me, level = 'hard') {
  const easy = level === 'easy';
  if (v.phase === 'draft') return [{ type: 'draft', keep: easy ? Math.random() < 0.5 : !!(v.offer && keepWorthy(v.offer)) }, { type: 'draft', keep: true }];
  const hand = v.hand;
  const most = v.handSize || 13;
  const partner = v.partner || null;
  if (v.phase === 'bid') {
    if (easy) {
      const n = hand.filter((c) => c.r >= 13 || (c.s === 'S' && c.r >= 12)).length;
      // Cutthroat hands are 17 cards: count the middling spades too.
      const extra = v.players && v.players.length === 3 ? hand.filter((c) => c.s === 'S' && c.r >= 8 && c.r < 12).length : 0;
      return [{ type: 'bid', bid: Math.max(1, n + extra) }, { type: 'bid', bid: 1 }];
    }
    const dealt = v.players && v.players.length > 2;
    let est = dealt ? estimateDealt(hand, v.players.length) : estimate(hand);
    // Cutthroat: 17 tricks shared three ways, so middling cards win far more often than at four.
    if (dealt && v.players.length === 3) est = est * 1.65 + 0.3;
    // Partners: lean a touch under, since the partner's bid already covers some shared tricks.
    if (partner && v.bids[partner] !== null && v.bids[partner] > 0) est -= 0.4;
    const highSpade = Math.max(0, ...hand.filter((c) => c.s === 'S').map((c) => c.r));
    // Don't go nil when the partner already has: someone has to cover the contract.
    const partnerNil = partner && v.bids[partner] === 0;
    if (!partnerNil && est < 1 && highSpade <= 8 && !hand.some((c) => c.r === 14)) return [{ type: 'bid', bid: 0 }, { type: 'bid', bid: 1 }];
    const bid = Math.max(1, Math.min(most, dealt ? Math.floor(est + 0.35) : Math.round(est)));
    return [{ type: 'bid', bid }, { type: 'bid', bid: 1 }];
  }
  const led = v.trick.length ? v.trick[0].card : null;
  const legal = R.legal(hand, led ? led.s : null, v.broken);
  const bid = v.bids[me];
  // With a partner, the tricks that count are both of ours toward both bids (nil bids aside).
  const side = partner ? [me, partner] : [me];
  const sideBid = side.filter((p) => v.bids[p]).reduce((a, p) => a + v.bids[p], 0);
  const sideWon = side.filter((p) => v.bids[p]).reduce((a, p) => a + v.won[p], 0);
  const needMore = bid !== 0 && sideWon < sideBid;
  const winsNow = (c) => R.trickWinner([...v.trick, { p: me, card: c }]) === me;
  const leading = v.trick.length ? R.trickWinner(v.trick) : null;
  const low = (cards) => [...cards].sort((a, b) => (a.s === 'S') - (b.s === 'S') || a.r - b.r);
  const high = (cards) => [...cards].sort((a, b) => (b.s === 'S') - (a.s === 'S') || b.r - a.r);
  let pick;
  if (easy) {
    const wins = led ? legal.filter(winsNow) : legal;
    pick = wins.length ? high(wins)[0] : low(legal)[0];
    return [pick, ...legal].map((c) => ({ type: 'play', cardId: c.id }));
  }
  if (!led) {
    if (needMore) {
      const aces = legal.filter((c) => c.r === 14 && c.s !== 'S');
      pick = aces[0] || (legal.some((c) => c.s === 'S' && c.r === 14) && v.broken ? legal.find((c) => c.s === 'S' && c.r === 14) : low(legal)[0]);
    } else pick = low(legal)[0];
  } else {
    const wins = legal.filter(winsNow);
    const loses = legal.filter((c) => !wins.includes(c));
    const partnerNil = partner && v.bids[partner] === 0;
    // Partner is winning this trick: let them have it (unless they bid nil, then take it off them).
    if (partner && leading === partner && bid !== 0) {
      pick = partnerNil && wins.length ? high(wins)[0] : loses.length ? low(loses)[0] : low(legal)[0];
    } else if (needMore && wins.length) pick = low(wins)[0];
    else if (loses.length) pick = high(loses)[0]; // dump the biggest card that still loses
    else pick = low(legal)[0];
  }
  return [pick, ...legal].map((c) => ({ type: 'play', cardId: c.id }));
}

module.exports = { choose };
