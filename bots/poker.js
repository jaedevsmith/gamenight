'use strict';
// Texas Hold'em bot. It only sees its own two cards and the board.
// Hard: estimates its chance of winning by dealing the rest out a few hundred times against the
//   players still in, reads big bets as strong hands, bets for value, sizes to the pot, semi-bluffs
//   now and then, and shoves a short stack. Medium: the same with a rougher estimate, calls more and
//   bluffs less. Easy: a loose, chatty table regular who plays by feel: calls a lot, raises only big
//   hands, and folds to big bets without something real.
const R = require('../public/games/poker-rules');

const SIMS = { hard: 700, medium: 250 };

function remainingDeck(known) {
  const used = new Set(known.map((c) => `${c.r}${c.s}`));
  const out = [];
  for (const s of ['S', 'H', 'C', 'D']) for (let r = 2; r <= 14; r++) if (!used.has(`${r}${s}`)) out.push({ r, s });
  return out;
}

// Share of the pot it expects to win against `opps` random hands.
function equity(hole, board, opps, sims, omaha = false) {
  const holeN = omaha ? 4 : 2;
  const ev = omaha ? (h, b) => R.omaha(h, b) : (h, b) => R.evaluate(h.concat(b));
  const deck = remainingDeck([...hole, ...board]);
  const need = 5 - board.length;
  let score = 0;
  for (let i = 0; i < sims; i++) {
    // Partial shuffle: just enough cards off the top.
    const take = need + opps * holeN;
    for (let k = 0; k < take; k++) {
      const j = k + Math.floor(Math.random() * (deck.length - k));
      [deck[k], deck[j]] = [deck[j], deck[k]];
    }
    const full = board.concat(deck.slice(0, need));
    const mine = ev(hole, full).score;
    let best = 0;
    let ties = 0;
    let lost = false;
    for (let o = 0; o < opps; o++) {
      const sc = ev(deck.slice(need + o * holeN, need + (o + 1) * holeN), full).score;
      if (sc > mine) { lost = true; break; }
      if (sc === mine) ties++;
      best = Math.max(best, sc);
    }
    if (!lost) score += 1 / (ties + 1);
  }
  return score / sims;
}

// Easy's gut feel for two cards: 0 (trash) to 1 (aces).
function feel(hole) {
  const [a, b] = hole.map((c) => c.r).sort((x, y) => y - x);
  let f = (a + b - 4) / 24;
  if (a === b) f = 0.55 + a / 30;
  if (hole[0].s === hole[1].s) f += 0.06;
  if (a - b === 1) f += 0.04;
  return Math.min(1, f);
}

function choose(v, me, level = 'hard') {
  const bb = v.blinds.bb;
  const stack = v.chips[me];
  const toCall = v.toCall;
  const pot = v.pot;
  const opps = v.players.filter((p) => p !== me && v.inHand[p] && !v.folded[p]).length;
  const preflop = v.street === 'preflop';
  const snap = (x) => Math.max(1, Math.round(x / Math.max(1, v.blinds.sb)) * Math.max(1, v.blinds.sb));
  const raiseTo = (to) => {
    if (!v.canRaise) return null;
    let t = Math.max(v.minRaiseTo, Math.min(v.maxRaiseTo, snap(to)));
    if (t >= v.maxRaiseTo * 0.85) t = v.maxRaiseTo; // nearly everything: just go all in
    return { type: 'raise', to: t };
  };
  const passive = v.canCheck ? { type: 'check' } : { type: 'call' };
  const fold = v.canCheck ? { type: 'check' } : { type: 'fold' };
  const list = (...moves) => [...moves.filter(Boolean), passive, { type: 'fold' }];

  if (level === 'easy') {
    let f = v.hole.length === 4 ? Math.max(...[[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]].map(([a, b]) => feel([v.hole[a], v.hole[b]]))) * 0.85 : feel(v.hole);
    if (v.board.length) {
      const h = v.hole.length === 4 ? R.omaha(v.hole, v.board) : R.evaluate([...v.hole, ...v.board]);
      const boardOnly = v.board.length >= 5 ? R.evaluate(v.board).cat : 0;
      const real = h.cat > boardOnly; // its own cards help
      f = real ? Math.min(1, 0.35 + h.cat * 0.18) : 0.2;
    }
    const big = toCall > Math.max(stack * 0.25, bb * 6);
    if (f > 0.8 && Math.random() < 0.6) return list(raiseTo(v.currentBet + Math.max(v.minRaiseTo - v.currentBet, pot * 0.5)));
    if (Math.random() < 0.05) return list(raiseTo(v.minRaiseTo)); // a random poke
    if (!toCall) return list();
    if (big && f < 0.6) return [fold, passive];
    if (f < 0.15 && Math.random() < 0.5) return [fold, passive];
    return list();
  }

  // Medium and Hard.
  const om = v.hole.length === 4;
  const e = equity(v.hole, v.board, Math.max(1, opps), om ? Math.round(SIMS[level] / 3) : SIMS[level], om);
  const fair = 1 / (opps + 1); // an average hand's share
  const pressure = pot > 0 ? toCall / pot : 0;
  // A big bet usually means a good hand: Hard trusts it more than Medium does.
  const read = level === 'hard' ? e * (1 - 0.3 * Math.min(1, pressure)) : e * (1 - 0.1 * Math.min(1, pressure));
  const odds = toCall > 0 ? toCall / (pot + toCall) : 0;
  const strong = read > Math.max(0.62, fair * 1.9);
  const decent = read > Math.max(0.4, fair * 1.3);
  const bluffy = level === 'hard' ? 0.12 : 0.05;
  const headsUpish = opps <= 2;

  // Short stack before the flop: all in or fold.
  if (preflop && stack + v.bet[me] <= bb * (level === 'hard' ? 10 : 7)) {
    if (read > fair * (level === 'hard' ? 1.15 : 1.3)) return [{ type: 'allin' }, passive, fold];
    return toCall ? [fold, passive] : list();
  }

  if (preflop) {
    const open = bb * 3 + (v.currentBet > bb ? v.currentBet * 2 : 0);
    if (strong) return list(raiseTo(Math.max(open, v.currentBet * 3)));
    if (decent && !toCall) return list(raiseTo(open));
    if (decent && toCall <= stack * 0.2) return list(read > fair * 1.6 && Math.random() < 0.3 ? raiseTo(v.currentBet * 3) : null);
    if (!toCall) return list(level === 'hard' && headsUpish && Math.random() < bluffy ? raiseTo(open) : null);
    if (read > odds + (level === 'hard' ? 0.05 : 0) && toCall <= bb * 3) return list();
    return [fold, passive];
  }

  // After the flop.
  if (!toCall) {
    if (strong) return list(raiseTo(pot * (0.55 + Math.random() * 0.3)));
    if (decent && Math.random() < 0.5) return list(raiseTo(pot * 0.45));
    if (headsUpish && v.street !== 'river' && Math.random() < bluffy) return list(raiseTo(pot * 0.5)); // semi-bluff
    return list();
  }
  if (strong && read > 0.7) return list(raiseTo(v.currentBet + pot * 0.75));
  if (read > odds + (level === 'hard' ? 0.04 : -0.02)) return list();
  if (level === 'hard' && opps === 1 && v.street !== 'river' && Math.random() < 0.04) return list(raiseTo(v.currentBet * 2.5));
  return [fold, passive];
}

module.exports = { choose, equity };
