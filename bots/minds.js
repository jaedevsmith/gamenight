'use strict';
// Claude for the thinking games.
//   Mastermind: as code maker every level picks a random code. As code breaker, Easy guesses anything
//     that fits the last mark; Medium always guesses a code consistent with every mark so far; Hard picks,
//     among consistent codes, the one that splits the remaining possibilities best.
//   Guess Who?: Easy asks random questions and guesses early. Medium asks the question that splits the
//     faces best. Hard does too and only guesses when it's sure (or when the other player is about to win).
//   Bingo: nothing to decide; every level just calls.
//   Boggle: Claude finds every word on the board, then sends a share: Easy about 15%, Medium 35%, Hard 70%
//     (it favors longer words at Hard).
const { mastermind: MM, 'guess-who': GW, boggle: BG } = require('../games/family/minds');
const ALL = []; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) for (let c = 0; c < 6; c++) for (let d = 0; d < 6; d++) ALL.push([a, b, c, d]);
function mastermind(v, me, level) {
  if (v.phase === 'set') return [{ type: 'set', code: ALL[Math.floor(Math.random() * ALL.length)] }];
  let cand = ALL.filter((c) => v.guesses.every((g) => { const m = MM.mark(c, g.code); return m[0] === g.mark[0] && m[1] === g.mark[1]; }));
  if (level === 'easy') { const lastG = v.guesses[v.guesses.length - 1]; const pool = lastG ? ALL.filter((c) => { const m = MM.mark(c, lastG.code); return m[0] === lastG.mark[0] && m[1] === lastG.mark[1]; }) : ALL; return [{ type: 'guess', code: pool[Math.floor(Math.random() * pool.length)] }]; }
  if (!v.guesses.length) return [{ type: 'guess', code: [0, 0, 1, 1] }];
  if (level === 'medium' || cand.length > 300) return [{ type: 'guess', code: cand[Math.floor(Math.random() * cand.length)] }];
  let best = cand[0]; let bestWorst = Infinity;
  for (const g of cand) { const parts = {}; for (const c of cand) { const k = MM.mark(c, g).join(); parts[k] = (parts[k] || 0) + 1; } const worst = Math.max(...Object.values(parts)); if (worst < bestWorst) { bestWorst = worst; best = g; } }
  return [{ type: 'guess', code: best }];
}
function guessWho(v, me, level) {
  const up = GW.PEOPLE.filter((p) => v.up.includes(p.name));
  const asked = new Set(v.asked.map((a) => a.q));
  if (up.length === 1) return [{ type: 'guess', name: up[0].name }];
  if (level === 'easy' && up.length <= 4 && Math.random() < 0.5) return [{ type: 'guess', name: up[Math.floor(Math.random() * up.length)].name }];
  if (level === 'hard' && v.theirUp <= 1 && up.length > 1) return [{ type: 'guess', name: up[Math.floor(Math.random() * up.length)].name }];
  const qs = Object.entries(GW.QUESTIONS).filter(([k]) => !asked.has(k)).map(([k, q]) => { const yes = up.filter((p) => q[1](p)).length; return { k, split: Math.abs(yes - up.length / 2), useful: yes > 0 && yes < up.length }; }).filter((x) => x.useful);
  if (!qs.length) return [{ type: 'guess', name: up[Math.floor(Math.random() * up.length)].name }];
  if (level === 'easy') return [{ type: 'ask', q: qs[Math.floor(Math.random() * qs.length)].k }];
  qs.sort((a, b) => a.split - b.split);
  return [{ type: 'ask', q: qs[0].k }];
}
function boggle(v, me, level) {
  const all = BG.allWords(v.grid); const share = level === 'easy' ? 0.15 : level === 'medium' ? 0.35 : 0.7;
  const pool = level === 'hard' ? all.sort((a, b) => b.length - a.length + (Math.random() - 0.5) * 3) : all.sort(() => Math.random() - 0.5);
  return [{ type: 'words', words: pool.slice(0, Math.max(1, Math.round(all.length * share))) }];
}
module.exports = { mastermind: { choose: mastermind }, 'guess-who': { choose: guessWho }, bingo: { choose: () => [{ type: 'call' }] }, boggle: { choose: boggle } };
