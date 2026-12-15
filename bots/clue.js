'use strict';
// Claude for Clue. It keeps a detective's notebook from what it's allowed to know: its hand, the cards
// shown to it, and the public record of who passed and who showed something to whom.
//   Hard: full deductions (a player who showed a card for A/B/C must hold one of them; full hands hold
//     nothing else; each category has exactly one card in the envelope), and accuses only when certain.
//   Medium: crosses off what it holds and has been shown, and notes who couldn't show anything.
//   Easy: forgets some of what it was shown, and sometimes guesses early.
const { SUSPECTS, WEAPONS, ROOMS } = require('../games/clue');
const CATS = [SUSPECTS, WEAPONS, ROOMS];
const forget = new Map();

function notebook(v, me, level) {
  const players = v.players; const ALL = [...SUSPECTS, ...WEAPONS, ...ROOMS];
  const can = Object.fromEntries(ALL.map((c) => [c, new Set([...players, 'env'])]));
  const own = (c, q) => { can[c] = new Set([q]); };
  for (const c of v.hand) own(c, me);
  for (const c of ALL) if (!v.hand.includes(c)) can[c].delete(me);
  let seen = v.seen;
  if (level === 'easy') { const k = `${me}:${v.players.join()}`; if (!forget.has(k)) forget.set(k, new Set()); const f = forget.get(k); seen = seen.filter((x, i) => { if (f.has(i)) return false; if (i === seen.length - 1 && Math.random() < 0.3) { f.add(i); return false; } return true; }); }
  for (const x of seen) own(x.card, x.from);
  const groups = [];
  if (level !== 'easy') for (const h of v.history) {
    for (const q of h.passed) for (const c of [h.s, h.w, h.r]) if (can[c].size > 1) can[c].delete(q);
    if (h.shownBy && h.shownBy !== me && h.by !== me && level === 'hard') groups.push({ q: h.shownBy, cards: [h.s, h.w, h.r] });
    if (!h.shownBy && h.by !== me && level === 'hard') {} // nobody could show: the asker might hold them, nothing certain
  }
  if (level === 'hard' && v.lastWrong) {} // a wrong accusation only rules out that exact combination
  for (let pass = 0; pass < 20 && level === 'hard'; pass++) {
    let changed = false;
    for (const g of groups) { const left = g.cards.filter((c) => can[c].has(g.q)); if (left.length === 1 && can[left[0]].size > 1) { own(left[0], g.q); changed = true; } }
    for (const q of players) { const mine = ALL.filter((c) => can[c].size === 1 && can[c].has(q)).length; if (mine >= v.handCounts[q]) for (const c of ALL) if (can[c].size > 1 && can[c].has(q)) { can[c].delete(q); changed = true; } }
    for (const cat of CATS) {
      const envs = cat.filter((c) => can[c].has('env'));
      if (envs.length === 1 && can[envs[0]].size > 1) { own(envs[0], 'env'); changed = true; }
      if (cat.some((c) => can[c].size === 1 && can[c].has('env'))) for (const c of cat) if (can[c].size > 1 && can[c].has('env')) { can[c].delete('env'); changed = true; }
    }
    for (const c of ALL) if (can[c].size === 1 && !can[c].has('env') && false) changed = true;
    if (!changed) break;
  }
  if (level !== 'hard') for (const cat of CATS) { const envs = cat.filter((c) => can[c].has('env')); if (envs.length === 1) own(envs[0], 'env'); }
  const answer = CATS.map((cat) => cat.filter((c) => can[c].has('env')));
  return { can, answer };
}

function choose(v, me, level) {
  if (v.turn !== me) return [];
  if (v.phase === 'show') {
    const opts = v.suggestion.canShow;
    // Hard shows a card it already showed that player if it can (gives nothing new away).
    if (level === 'hard') { const again = opts.find((c) => v.history.some((h) => h.by === v.suggestion.by && h.shownBy === me)); if (again) return [{ type: 'show', card: again }]; }
    return opts.map((c) => ({ type: 'show', card: c })).sort(() => Math.random() - 0.5);
  }
  const { can, answer } = notebook(v, me, level);
  const sure = answer.every((a) => a.length === 1);
  const accuse = sure || (level === 'easy' && answer.every((a) => a.length <= 2) && Math.random() < 0.25) || (level === 'medium' && answer.reduce((s, a) => s * a.length, 1) <= 2 && v.players.length - v.out.length <= 2 && Math.random() < 0.5);
  if (accuse && v.phase !== 'show') { const pick = (a) => a[Math.floor(Math.random() * a.length)]; return [{ type: 'accuse', suspect: pick(answer[0]), weapon: pick(answer[1]), room: pick(answer[2]) }]; }
  if (v.phase === 'move') {
    const here = v.where[me];
    const unknownRooms = answer[2].length > 1 ? answer[2] : ROOMS.filter((r) => can[r].size > 1 || answer[2].includes(r));
    if (here && v.movedIn && unknownRooms.includes(here)) return [{ type: 'stay' }, { type: 'go', room: ROOMS.find((r) => r !== here) }];
    let options = (unknownRooms.length ? unknownRooms : ROOMS).filter((r) => r !== here);
    if (!options.length) options = ROOMS.filter((r) => r !== here); // the only room still in doubt is this one
    const d = (r) => v.distances[r];
    const target = level === 'easy' ? options[Math.floor(Math.random() * options.length)] : [...options].sort((a, b) => d(a) - d(b) + (level === 'medium' ? (Math.random() - 0.5) * 6 : 0))[0] || ROOMS.find((r) => r !== here);
    const keep = v.heading[me] && options.includes(v.heading[me]) ? v.heading[me] : target;
    return [{ type: 'go', room: keep }, { type: 'go', room: target }];
  }
  if (v.phase === 'suggest') {
    const pick = (cat, ans) => { const unknown = cat.filter((c) => can[c].size > 1); const pool = ans.length > 1 ? ans : unknown.length ? unknown : ans.length ? ans : cat; return pool[Math.floor(Math.random() * pool.length)]; };
    return [{ type: 'suggest', suspect: pick(SUSPECTS, answer[0]), weapon: pick(WEAPONS, answer[1]) }, { type: 'skip' }];
  }
  if (v.phase === 'accuse') return [{ type: 'end' }];
  return [{ type: 'end' }];
}
module.exports = { clue: { choose: (v, me, level) => choose(v, me, level) } };
