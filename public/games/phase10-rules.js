'use strict';
// Phase 10 rules shared by the server engine and the browser.
// Card: { id, n, c }. Number cards: n 1..12, c 'r' | 'b' | 'g' | 'y'. Wild: n 0, c 'w'. Skip: n -1, c 's'.
(function (root) {
  const PHASES = [
    [{ kind: 'set', size: 3 }, { kind: 'set', size: 3 }],
    [{ kind: 'set', size: 3 }, { kind: 'run', size: 4 }],
    [{ kind: 'set', size: 4 }, { kind: 'run', size: 4 }],
    [{ kind: 'run', size: 7 }],
    [{ kind: 'run', size: 8 }],
    [{ kind: 'run', size: 9 }],
    [{ kind: 'set', size: 4 }, { kind: 'set', size: 4 }],
    [{ kind: 'color', size: 7 }],
    [{ kind: 'set', size: 5 }, { kind: 'set', size: 2 }],
    [{ kind: 'set', size: 5 }, { kind: 'set', size: 3 }],
  ];
  const isWild = (c) => c.n === 0;
  const isSkip = (c) => c.n === -1;
  const describeReq = (r) => (r.kind === 'color' ? `${r.size} cards of one color` : `${r.kind} of ${r.size}`);
  const describePhase = (num) => (PHASES[num - 1] || []).map(describeReq).join(' and ');
  const points = (c) => (isSkip(c) ? 15 : isWild(c) ? 25 : c.n >= 10 ? 10 : 5);

  // Do these cards satisfy one requirement of a phase? Extra cards beyond the minimum are fine.
  // Returns the laid-down group, or null.
  function checkGroup(req, cards) {
    if (cards.length < req.size || cards.some(isSkip)) return null;
    const nat = cards.filter((c) => !isWild(c));
    const wilds = cards.filter(isWild);
    if (!nat.length) return null; // at least one real card per group
    if (req.kind === 'set') return nat.every((c) => c.n === nat[0].n) ? { kind: 'set', n: nat[0].n, cards: [...nat, ...wilds] } : null;
    if (req.kind === 'color') return nat.every((c) => c.c === nat[0].c) ? { kind: 'color', c: nat[0].c, cards: [...nat].sort((a, b) => a.n - b.n).concat(wilds) } : null;
    // If the cards are already in run order (wilds sitting where they stand in), keep that arrangement,
    // so a player can choose to put a wild at the low end.
    {
      const i = cards.findIndex((c) => !isWild(c));
      const start = cards[i].n - i;
      if (cards.length <= 12 && start >= 1 && start + cards.length - 1 <= 12 && cards.every((c, k) => isWild(c) || c.n === start + k)) {
        return { kind: 'run', lo: start, hi: start + cards.length - 1, cards: [...cards] };
      }
    }
    const nums = nat.map((c) => c.n);
    const lo = Math.min(...nums);
    const hi = Math.max(...nums);
    const size = cards.length;
    if (size > 12 || new Set(nums).size !== nums.length || hi - lo + 1 > size) return null;
    const start = Math.min(lo, 13 - size); // spare wilds go on the high end when there's room
    const spare = [...wilds];
    const ordered = [];
    for (let n = start; n < start + size; n++) ordered.push(nat.find((c) => c.n === n) || spare.shift());
    return { kind: 'run', lo: start, hi: start + size - 1, cards: ordered };
  }

  // Add one card to a laid-down group. Returns the new group, or null if it doesn't fit.
  function hit(group, card, end) {
    if (isSkip(card)) return null;
    if (group.kind === 'set') return isWild(card) || card.n === group.n ? { ...group, cards: [...group.cards, card] } : null;
    if (group.kind === 'color') return isWild(card) || card.c === group.c ? { ...group, cards: [...group.cards, card] } : null;
    const low = () => (group.lo > 1 ? { ...group, lo: group.lo - 1, cards: [card, ...group.cards] } : null);
    const high = () => (group.hi < 12 ? { ...group, hi: group.hi + 1, cards: [...group.cards, card] } : null);
    if (isWild(card)) return end === 'low' ? low() || high() : high() || low();
    if (card.n === group.lo - 1) return low();
    if (card.n === group.hi + 1) return high();
    return null;
  }

  const api = { PHASES, isWild, isSkip, describeReq, describePhase, points, checkGroup, hit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Phase10Rules = api;
})(typeof window !== 'undefined' ? window : globalThis);
