'use strict';
// Claude for Bridge. Bidding is plain natural bridge: count high-card points (A4 K3 Q2 J1) plus length,
// open with 12+ (1NT with a balanced 15-17, 2NT with 20-21, otherwise the longest suit, majors first),
// raise partner's suit with support, show a new suit, or bid notrump; aim for game with about 25
// combined points and slam with 33. Easy guesses at its points and stops low. Medium follows the
// system. Hard also overcalls, doubles opponents who overreach, and counts partner's bids more closely.
// Card play: second hand low, third hand high, win as cheaply as possible, lead from long suits, and
// the declarer draws trumps first.
const STR = ['C', 'D', 'H', 'S', 'N'];
const hcp = (h) => h.reduce((a, c) => a + (c.r === 14 ? 4 : c.r === 13 ? 3 : c.r === 12 ? 2 : c.r === 11 ? 1 : 0), 0);
const len = (h, s) => h.filter((c) => c.s === s).length;
const balanced = (h) => ['S', 'H', 'D', 'C'].every((s) => len(h, s) >= 2) && ['S', 'H', 'D', 'C'].filter((s) => len(h, s) === 2).length <= 1;
function bidding(v, me, level) {
  const h = v.hand; let pts = hcp(h) + ['S', 'H', 'D', 'C'].reduce((a, s) => a + Math.max(0, len(h, s) - 4), 0);
  if (level === 'easy') pts += Math.round((Math.random() - 0.5) * 6);
  const legal = v.legalCalls; const can = (lv, st) => legal.some((c) => c.type === 'bid' && c.level === lv && c.strain === st);
  const bid = (lv, st) => ({ type: 'bid', level: lv, strain: st });
  const pass = { type: 'pass' };
  const mine = v.calls.filter((c) => c.player === me && c.type === 'bid');
  const partner = v.calls.filter((c) => c.player === v.partner && c.type === 'bid');
  const opps = v.calls.filter((c) => c.player !== me && c.player !== v.partner && c.type === 'bid');
  const lastB = [...v.calls].reverse().find((c) => c.type === 'bid');
  const longest = ['S', 'H', 'D', 'C'].sort((a, b) => len(h, b) - len(h, a) || 'SHDC'.indexOf(a) - 'SHDC'.indexOf(b))[0];
  const cheapest = (st) => { for (let lv = 1; lv <= 7; lv++) if (can(lv, st)) return lv; return 99; };
  // Opening.
  if (!mine.length && !partner.length) {
    if (opps.length) {
      // Overcall with a good 5-card suit.
      if (level !== 'easy' && pts >= 10 && len(h, longest) >= 5 && cheapest(longest) <= 2) return [bid(cheapest(longest), longest), pass];
      if (level === 'hard' && pts >= 15 && balanced(h) && cheapest('N') === 1) return [bid(1, 'N'), pass];
      return [pass];
    }
    if (pts < 12) return [pass];
    if (balanced(h) && hcp(h) >= 15 && hcp(h) <= 17 && can(1, 'N')) return [bid(1, 'N'), pass];
    if (balanced(h) && hcp(h) >= 20 && hcp(h) <= 21 && can(2, 'N')) return [bid(2, 'N'), pass];
    const major = ['S', 'H'].find((s) => len(h, s) >= 5);
    const minor = len(h, 'D') > len(h, 'C') ? 'D' : 'C';
    const st = major || (len(h, longest) >= 5 ? longest : minor);
    return [bid(cheapest(st), st), pass];
  }
  // Estimate partner's points from what they've bid.
  const firstOurs = v.calls.find((c) => c.type === 'bid' && (c.player === me || c.player === v.partner));
  const partnerOpened = firstOurs && firstOurs.player === v.partner;
  let pShown = 0;
  if (partner.length) {
    const p0 = partner[0];
    pShown = partnerOpened ? (p0.strain === 'N' ? (p0.level === 1 ? 16 : 20) : 13) : (p0.level >= 3 ? 11 : 8);
    pShown += (partner.length - 1);
  }
  const total = pts + pShown;
  const target = total >= 33 ? 6 : total >= 25 ? 'game' : total >= 21 ? 2 : 1;
  // A fit: partner's suit where we hold 3+ (8+ together).
  const pSuits = [...new Set(partner.filter((c) => c.strain !== 'N').map((c) => c.strain))];
  const fit = pSuits.find((s) => len(h, s) >= 3 && (s === 'H' || s === 'S')) || pSuits.find((s) => len(h, s) >= 4) || mine.map((c) => c.strain).find((s) => s !== 'N' && pSuits.includes(s));
  const strain = fit || (partner.some((c) => c.strain === 'N') && !['S', 'H'].some((s) => len(h, s) >= 5) ? 'N' : null) || (balanced(h) ? 'N' : longest);
  const gameLevel = strain === 'N' ? 3 : strain === 'H' || strain === 'S' ? 4 : 5;
  const want = target === 'game' ? gameLevel : target === 6 ? 6 : target;
  const out = [];
  if (pts < 6 && partner.length && !mine.length) return [pass];
  const lv = cheapest(strain);
  // Partner already reached our goal: stop.
  const ourTop = Math.max(0, ...v.calls.filter((c) => c.type === 'bid' && (c.player === me || c.player === v.partner)).map((c) => c.level));
  if (lastB && (lastB.player === v.partner || lastB.player === me) && ourTop >= want) return [pass];
  if (lv <= want) out.push(bid(Math.max(lv, mine.length || partner.length ? Math.min(want, lv) : lv), strain));
  // New suit to show shape at the 1 level when we have nothing better.
  if (!out.length && !mine.length && partner.length && pts >= 6) { const ns = ['S', 'H', 'D', 'C'].find((s) => len(h, s) >= 4 && cheapest(s) === 1); if (ns) out.push(bid(1, ns)); else if (can(1, 'N')) out.push(bid(1, 'N')); }
  // Penalty double when opponents climb high and we hold their trumps.
  if (level === 'hard' && lastB && lastB.player !== v.partner && lastB.player !== me && lastB.strain !== 'N' && len(h, lastB.strain) >= 4 && lastB.level >= 3 && hcp(h) >= 10 && legal.some((c) => c.type === 'double')) out.unshift({ type: 'double' });
  out.push(pass);
  return out;
}
function play(v, me, level) {
  const playingFor = v.playingDummy ? v.dummy.seat : me;
  const hand = v.playingDummy ? v.dummy.cards : v.hand;
  const legal = hand.filter((c) => v.legal.includes(c.id));
  const act = (c) => ({ type: 'play', cardId: c.id });
  if (level === 'easy') return legal.sort(() => Math.random() - 0.5).map(act);
  const trump = v.trump; const t = v.trick;
  const power = (c) => c.r + (trump && c.s === trump ? 100 : 0);
  const winner = (tr) => { let b = tr[0]; for (const x of tr.slice(1)) if ((x.card.s === b.card.s && x.card.r > b.card.r) || (trump && x.card.s === trump && b.card.s !== trump)) b = x; return b; };
  const mySide = v.teams.find((tm) => tm.includes(playingFor));
  const asc = [...legal].sort((a, b) => power(a) - power(b));
  if (!t.length) {
    const declaring = v.contract && mySide.includes(v.contract.declarer);
    if (declaring && trump && legal.some((c) => c.s === trump) && level === 'hard') { const tr = legal.filter((c) => c.s === trump).sort((a, b) => b.r - a.r); return [...tr, ...asc].map(act); }
    // Lead the top of a sequence, else fourth from the longest suit.
    const aces = legal.filter((c) => c.r === 14 && c.s !== trump);
    const bySuit = ['S', 'H', 'D', 'C'].filter((s) => legal.some((c) => c.s === s) && s !== trump).sort((a, b) => len(legal, b) - len(legal, a));
    const lng = bySuit[0] ? legal.filter((c) => c.s === bySuit[0]).sort((a, b) => b.r - a.r) : [];
    const lead = lng.length >= 4 ? lng[3] : lng[lng.length - 1];
    return [...aces, ...(lead ? [lead] : []), ...asc].map(act);
  }
  const cur = winner(t); const partnerWinning = mySide.includes(cur.p);
  const wins = (c) => winner([...t, { p: playingFor, card: c }]).p === playingFor;
  const winners = asc.filter(wins);
  if (partnerWinning && (t.length === 3 || (t.length === 2 && cur.card.r >= 12))) return asc.map(act);
  if (t.length === 1 && level === 'hard' && !winners.some((c) => c.r >= 13)) return asc.map(act); // second hand low
  if (winners.length) return [winners[0], ...asc].map(act);
  return asc.map(act);
}
function choose(v, me, level) { return v.phase === 'auction' ? bidding(v, me, level) : play(v, me, level); }
module.exports = { bridge: { choose } };
void STR;
