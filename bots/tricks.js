'use strict';
// Claude for the trick-taking games (Hearts, Euchre, Oh Hell!). Each chooser sees only its own view.
// Easy plays a legal card at random-ish; Medium and Hard duck, win cheaply and count what's needed.
const R = require('../public/games/tricks-rules');

const byPower = (L) => (a, b) => L.power(a) - L.power(b);
// Would this card take the trick if nobody after it beats it?
function wouldWin(card, trick, L) {
  if (!trick.length) return true;
  return R.trickWinner([...trick, { p: '?', card }], L) === '?';
}
function pickToWin(legal, trick, L) {
  const win = legal.filter((c) => wouldWin(c, trick, L)).sort(byPower(L));
  return win.length ? win[0] : null;
}
function pickToLose(legal, trick, L) {
  const lose = legal.filter((c) => !wouldWin(c, trick, L)).sort(byPower(L));
  return lose.length ? lose[lose.length - 1] : null;
}
const plays = (cards) => cards.filter(Boolean).map((c) => ({ type: 'play', cardId: c.id }));
const shuffled = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);

// ---------- Hearts ----------
function heartsDanger(c, hand) {
  const spades = hand.filter((x) => x.s === 'S').length;
  if (c.s === 'S' && c.r >= 12) return spades >= 5 ? c.r : 100 + c.r;
  const inSuit = hand.filter((x) => x.s === c.s).length;
  return c.r * (c.s === 'H' ? 2 : 1) + (inSuit <= 2 ? 8 : 0);
}
function hearts(v, me, level) {
  if (v.phase === 'pass') {
    const order = level === 'easy' ? shuffled(v.hand) : [...v.hand].sort((a, b) => heartsDanger(b, v.hand) - heartsDanger(a, v.hand));
    return [{ type: 'pass', cardIds: order.slice(0, 3).map((c) => c.id) }];
  }
  const legal = v.hand.filter((c) => v.legal.includes(c.id));
  if (level === 'easy') return plays(shuffled(legal));
  const L = R.lens('hearts');
  const low = [...legal].sort((a, b) => a.r - b.r);
  const queenOut = !v.hand.some((c) => c.s === 'S' && c.r === 12);
  if (!v.trick.length) {
    // Lead low, and stay out of spades high cards while the queen could still drop on them.
    const safe = low.filter((c) => !(c.s === 'S' && c.r >= 13 && queenOut));
    return plays([...safe.filter((c) => c.s !== 'H'), ...safe, ...low]);
  }
  const led = v.trick[0].card.s;
  const following = legal[0].s === led;
  const last = v.trick.length === v.players.length - 1;
  const pts = R.heartsPoints(v.trick.map((t) => t.card));
  if (!following) {
    const q = legal.find((c) => c.s === 'S' && c.r === 12);
    const dump = [...legal].sort((a, b) => heartsDanger(b, v.hand) - heartsDanger(a, v.hand));
    return plays([q, ...dump]);
  }
  if (last && pts === 0 && !(led === 'S' && legal.some((c) => c.r === 12))) return plays([low[low.length - 1], ...low]);
  return plays([pickToLose(legal, v.trick, L), low[low.length - 1], ...low]);
}

// ---------- Euchre ----------
function euchreStrength(hand, suit) {
  let t = 0;
  for (const c of hand) {
    const s = R.euchreSuit(c, suit);
    const pw = R.euchrePower(c, suit);
    if (s === suit) t += pw === 30 ? 3 : pw === 29 ? 2.5 : c.r === 14 ? 2 : c.r === 13 ? 1.5 : 1;
    else if (c.r === 14) t += 1;
  }
  return t;
}
function euchre(v, me, level) {
  const hard = level === 'hard';
  const bar = level === 'easy' ? 6 : 7;
  const dealerMe = v.dealer === me;
  const partnerDeals = v.dealer === v.partner;
  if (v.phase === 'order1') {
    const s = v.upcard.s;
    let st = euchreStrength(v.hand, s);
    if (dealerMe) st += R.euchrePower(v.upcard, s) >= 29 ? 2.5 : 1;
    else if (partnerDeals) st += 0.7;
    else st -= 0.8; // handing the dealer a trump
    if (st >= bar) return [{ type: 'order', alone: hard && st >= 11 }, { type: 'pass' }];
    return [{ type: 'pass' }];
  }
  if (v.phase === 'order2') {
    const choices = ['S', 'H', 'C', 'D'].filter((s) => s !== v.upcard.s).map((s) => ({ s, st: euchreStrength(v.hand, s) })).sort((a, b) => b.st - a.st);
    const best = choices[0];
    if (best.st >= bar - 0.5 || dealerMe) return [{ type: 'name', suit: best.s, alone: hard && best.st >= 11 }, ...(dealerMe ? choices.slice(1).map((c) => ({ type: 'name', suit: c.s })) : [{ type: 'pass' }])];
    return [{ type: 'pass' }];
  }
  const L = R.lens('euchre', v.trump);
  if (v.phase === 'discard') {
    const off = v.hand.filter((c) => L.suit(c) !== v.trump && c.r !== 14).sort((a, b) => {
      const na = v.hand.filter((x) => L.suit(x) === L.suit(a)).length;
      const nb = v.hand.filter((x) => L.suit(x) === L.suit(b)).length;
      return na - nb || a.r - b.r; // short suits first, to make a void
    });
    const rest = [...v.hand].sort(byPower(L));
    return [...off, ...rest].map((c) => ({ type: 'discard', cardId: c.id }));
  }
  const legal = v.hand.filter((c) => v.legal.includes(c.id));
  if (level === 'easy') return plays(shuffled(legal));
  const sorted = [...legal].sort(byPower(L));
  const weMade = v.maker === me || v.maker === v.partner;
  if (!v.trick.length) {
    const trumps = sorted.filter((c) => L.suit(c) === v.trump);
    const aces = sorted.filter((c) => L.suit(c) !== v.trump && c.r === 14);
    if (weMade && trumps.length) return plays([trumps[trumps.length - 1], ...aces, ...sorted]);
    return plays([...aces, ...sorted.filter((c) => L.suit(c) !== v.trump), ...sorted]);
  }
  const winning = R.trickWinner(v.trick, L);
  if (winning === v.partner) return plays([sorted[0], ...sorted]);
  return plays([pickToWin(legal, v.trick, L), sorted[0], ...sorted]);
}

// ---------- Oh Hell! ----------
function ohHell(v, me, level) {
  const L = R.lens('oh-hell', v.trump);
  if (v.phase === 'bid') {
    const n = v.players.length;
    let est = 0;
    for (const c of v.hand) {
      if (c.s === v.trump) est += c.r >= 12 ? 1 : c.r >= 9 ? 0.5 : 0.25;
      else if (c.r === 14) est += n <= 4 ? 0.9 : 0.7;
      else if (c.r === 13) est += n <= 3 ? 0.5 : 0.3;
    }
    if (level === 'easy') est += Math.random() - 0.5;
    let bid = Math.max(0, Math.min(v.handSize, Math.round(est)));
    const order = [bid, bid + 1, bid - 1, bid + 2, bid - 2, 0].filter((b) => b >= 0 && b <= v.handSize && b !== v.banned);
    return order.map((b) => ({ type: 'bid', bid: b }));
  }
  const legal = v.hand.filter((c) => v.legal.includes(c.id));
  if (level === 'easy') return plays(shuffled(legal));
  const sorted = [...legal].sort(byPower(L));
  const need = v.bids[me] - v.won[me];
  if (need > 0) {
    if (!v.trick.length) return plays([sorted[sorted.length - 1], ...sorted]);
    return plays([pickToWin(legal, v.trick, L), sorted[0], ...sorted]);
  }
  if (!v.trick.length) return plays([sorted[0], ...sorted]);
  return plays([pickToLose(legal, v.trick, L), sorted[sorted.length - 1], ...sorted]);
}

module.exports = { hearts: { choose: hearts }, euchre: { choose: euchre }, 'oh-hell': { choose: ohHell } };
