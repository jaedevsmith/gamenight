'use strict';
// Claude for the team games. Hanabi uses a few plain habits a person can read: hints point at cards
// that can be played now (or at a 5 / last copy about to be thrown away), a card is played once its hints
// show it fits, and otherwise the oldest card nobody has hinted gets discarded.
const COLORS = ['R', 'Y', 'G', 'B', 'W'];
const COPIES = { 1: 3, 2: 2, 3: 2, 4: 2, 5: 1 };

// Colors a hinted card could still be.
const colorsOf = (h) => (h.c ? [h.c] : COLORS.filter((c) => !h.notC.includes(c)));
function surelyPlayable(h, stacks) {
  if (h.c && h.n) return stacks[h.c] === h.n - 1;
  if (h.n) return colorsOf(h).every((c) => stacks[c] === h.n - 1);
  return false;
}
function probablyPlayable(h, stacks) {
  if (h.n) return colorsOf(h).some((c) => stacks[c] === h.n - 1) && colorsOf(h).filter((c) => stacks[c] === h.n - 1).length * 2 >= colorsOf(h).length;
  if (h.c) return false;
  return false;
}
const hinted = (h) => !!(h.c || h.n);
function fireworks(v, me, level) {
  const out = [];
  const stacks = v.stacks;
  const hand = v.hand; // newest first
  // 1. Play what we know fits.
  for (const c of hand) if (surelyPlayable(c.hint, stacks)) out.push({ type: 'play', cardId: c.id });
  if (level !== 'easy' && v.fuses > 1) for (const c of hand) if (probablyPlayable(c.hint, stacks)) out.push({ type: 'play', cardId: c.id });
  // 2. Hint a teammate toward a playable card, or save a 5 / last copy on their chop.
  if (v.hints > 0) {
    const discarded = (c) => v.discards.filter((d) => d.c === c.c && d.n === c.n).length;
    const order = v.players.slice(v.players.indexOf(me) + 1).concat(v.players.slice(0, v.players.indexOf(me)));
    const hints = [];
    order.forEach((p, dist) => {
      const theirs = v.hands[p];
      theirs.forEach((c, i) => {
        if (stacks[c.c] === c.n - 1 && !surelyPlayable(c.hint, stacks)) {
          // Give the hint that finishes the picture: number first (it often says "play" alone).
          const numFits = colorsOf({ ...c.hint, n: c.n }).every((col) => stacks[col] === c.n - 1) || c.hint.c;
          const pick = !c.hint.n && (numFits || !c.hint.c) ? { number: c.n } : !c.hint.c ? { color: c.c } : { number: c.n };
          hints.push({ score: 10 - dist + (c.n === 5 ? 2 : 0) - i * 0.1, h: { type: 'hint', to: p, ...pick } });
        }
      });
      const chop = [...theirs].reverse().find((c) => !hinted(c.hint));
      if (chop && stacks[chop.c] < chop.n && (chop.n === 5 || discarded(chop) === COPIES[chop.n] - 1)) {
        hints.push({ score: 6 - dist, h: { type: 'hint', to: p, number: chop.n } });
      }
    });
    hints.sort((a, b) => b.score - a.score);
    if (level === 'easy') hints.sort(() => Math.random() - 0.5);
    out.push(...hints.map((x) => x.h));
  }
  // 3. Discard the oldest unhinted card.
  if (v.hints < v.maxHints) {
    const chop = [...hand].reverse().find((c) => !hinted(c.hint)) || hand[hand.length - 1];
    out.push({ type: 'discard', cardId: chop.id });
    for (const c of [...hand].reverse()) out.push({ type: 'discard', cardId: c.id });
  }
  // 4. Anything at all: any hint, then a risky play.
  for (const p of v.players) if (p !== me) for (const c of v.hands[p]) out.push({ type: 'hint', to: p, number: c.n }, { type: 'hint', to: p, color: c.c });
  out.push({ type: 'play', cardId: hand[0].id });
  return out;
}

module.exports = { fireworks: { choose: fireworks } };
