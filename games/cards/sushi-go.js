'use strict';
// Sushi Go!, 2 to 5 players, three rounds. Everyone picks a card from their hand at the same time, then
// hands pass to the left. Score sets at the end of each round; puddings count at the end of the game.
// Hand size: 10 (2 players), 9, 8, 7 (5 players).
//   Tempura: 5 per pair. Sashimi: 10 per three. Dumplings: 1, 3, 6, 10, 15 for 1-5+.
//   Maki rolls: most rolls 6, second 3 (ties split, rounded down).
//   Nigiri: egg 1, salmon 2, squid 3; tripled if placed on a wasabi you already have.
//   Chopsticks: on a later turn, take two cards and put the chopsticks back in the hand.
//   Pudding (end of game): most +6, fewest -6 (no penalty with two players).
const L = require('../lib');
const COUNTS = { tempura: 14, sashimi: 14, dumpling: 14, maki2: 12, maki3: 8, maki1: 6, salmon: 10, squid: 5, egg: 5, pudding: 10, wasabi: 6, chopsticks: 4 };
const NIGIRI = { egg: 1, salmon: 2, squid: 3 };
const MAKI = { maki1: 1, maki2: 2, maki3: 3 };
const DUMPLING = [0, 1, 3, 6, 10, 15];

function deck() { const d = []; let id = 0; for (const [k, n] of Object.entries(COUNTS)) for (let i = 0; i < n; i++) d.push({ id: id++, k }); return L.shuffle(d); }
const handSize = (n) => ({ 2: 10, 3: 9, 4: 8, 5: 7 }[n]);

function create(players) {
  if (players.length < 2 || players.length > 5) throw new Error('Sushi Go! is for 2 to 5 players.');
  const s = { type: 'sushi-go', players: [...players], deck: deck(), round: 0, scores: Object.fromEntries(players.map((p) => [p, 0])), puddings: Object.fromEntries(players.map((p) => [p, 0])), history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  const n = handSize(s.players.length);
  s.hands = {}; for (const p of s.players) s.hands[p] = s.deck.splice(0, n);
  s.played = Object.fromEntries(s.players.map((p) => [p, []])); s.picks = {}; s.turnNo = 0;
  s.log.push(`Round ${s.round + 1}.`);
}
function place(s, p, c) {
  const t = s.played[p];
  if (NIGIRI[c.k]) { const w = t.find((x) => x.k === 'wasabi' && !x.used); if (w) { w.used = true; c.onWasabi = true; } }
  t.push(c);
}
function roundScore(s) {
  const pts = Object.fromEntries(s.players.map((p) => [p, 0])); const why = Object.fromEntries(s.players.map((p) => [p, []]));
  for (const p of s.players) {
    const t = s.played[p]; const n = (k) => t.filter((c) => c.k === k).length;
    const tem = Math.floor(n('tempura') / 2) * 5; const sas = Math.floor(n('sashimi') / 3) * 10; const dum = DUMPLING[Math.min(5, n('dumpling'))];
    const nig = t.filter((c) => NIGIRI[c.k]).reduce((a, c) => a + NIGIRI[c.k] * (c.onWasabi ? 3 : 1), 0);
    pts[p] += tem + sas + dum + nig;
    if (tem) why[p].push(`tempura ${tem}`); if (sas) why[p].push(`sashimi ${sas}`); if (dum) why[p].push(`dumplings ${dum}`); if (nig) why[p].push(`nigiri ${nig}`);
    s.puddings[p] += n('pudding');
  }
  const maki = Object.fromEntries(s.players.map((p) => [p, s.played[p].reduce((a, c) => a + (MAKI[c.k] || 0), 0)]));
  const vals = [...new Set(Object.values(maki).filter((x) => x > 0))].sort((a, b) => b - a);
  if (vals.length) {
    const first = s.players.filter((p) => maki[p] === vals[0]); for (const p of first) { const v = Math.floor(6 / first.length); pts[p] += v; why[p].push(`maki ${v}`); }
    if (first.length === 1 && vals.length > 1) { const second = s.players.filter((p) => maki[p] === vals[1]); for (const p of second) { const v = Math.floor(3 / second.length); pts[p] += v; why[p].push(`maki ${v}`); } }
  }
  return { pts, why, maki };
}
function endRound(s) {
  const { pts, why } = roundScore(s);
  let puddingNote = null;
  if (s.round === 2) {
    const pv = s.puddings; const hi = Math.max(...Object.values(pv)); const lo = Math.min(...Object.values(pv));
    if (hi !== lo) {
      const most = s.players.filter((p) => pv[p] === hi); for (const p of most) { const v = Math.floor(6 / most.length); pts[p] += v; why[p].push(`pudding +${v}`); }
      if (s.players.length > 2) { const least = s.players.filter((p) => pv[p] === lo); for (const p of least) { const v = Math.floor(6 / least.length); pts[p] -= v; why[p].push(`pudding -${v}`); } }
      puddingNote = true;
    }
  }
  for (const p of s.players) s.scores[p] += pts[p];
  s.history.push({ round: s.round, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p], total: s.scores[p], why: why[p] }])), pudding: puddingNote });
  s.log.push(`Round ${s.round + 1}: ${s.players.map((p) => `${p} +${pts[p]}`).join(', ')}.`);
  if (s.round === 2) {
    const top = Math.max(...Object.values(s.scores)); let w = s.players.filter((p) => s.scores[p] === top);
    if (w.length > 1) { const mp = Math.max(...w.map((p) => s.puddings[p])); w = w.filter((p) => s.puddings[p] === mp); }
    s.status = 'finished'; s.winners = w; s.log.push(`${w.join(' and ')} win${w.length > 1 ? '' : 's'}!`); return;
  }
  s.round++; deal(s);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (!s.players.includes(p)) throw new Error("You're not in this game.");
  if (s.picks[p]) throw new Error("You've picked. Waiting on the others.");
  if (a.type !== 'pick') throw new Error('Pick a card.');
  const h = s.hands[p]; const c = h.find((x) => x.id === a.cardId); if (!c) throw new Error("That card isn't in your hand.");
  let c2 = null;
  if (a.second !== undefined && a.second !== null) {
    if (!s.played[p].some((x) => x.k === 'chopsticks')) throw new Error("You need chopsticks on the table to take two.");
    c2 = h.find((x) => x.id === a.second); if (!c2 || c2 === c) throw new Error('Pick a different second card.');
  }
  s.picks[p] = { ids: c2 ? [c.id, c2.id] : [c.id] }; s.moveNo++;
  if (s.players.every((q) => s.picks[q])) reveal(s);
}
function reveal(s) {
  const shown = {};
  for (const p of s.players) {
    const ids = s.picks[p].ids; const h = s.hands[p];
    const cards = ids.map((id) => h.find((x) => x.id === id)); s.hands[p] = h.filter((x) => !ids.includes(x.id));
    for (const c of cards) place(s, p, c);
    if (cards.length === 2) { const ch = s.played[p].findIndex((x) => x.k === 'chopsticks'); const [stick] = s.played[p].splice(ch, 1); s.hands[p].push(stick); }
    shown[p] = cards.map((c) => c.k);
  }
  s.last = { shown }; s.picks = {}; s.turnNo++;
  // Pass hands to the left.
  const hs = s.players.map((p) => s.hands[p]); s.players.forEach((p, i) => { s.hands[p] = hs[(i - 1 + s.players.length) % s.players.length]; });
  if (s.players.every((p) => !s.hands[p].length) || s.players.some((p) => !s.hands[p].length)) endRound(s);
}
const waitingOn = (s) => (s.status === 'active' ? s.players.filter((p) => !s.picks[p]) : []);
function view(s, p) {
  return { type: 'sushi-go', players: s.players, turn: null, waitingOn: waitingOn(s), hand: s.hands[p] || [], picked: s.picks[p] ? s.picks[p].ids : null, played: s.played, puddings: s.puddings, round: s.round, turnNo: s.turnNo, handSize: handSize(s.players.length), live: roundScore(s).pts, maki: roundScore(s).maki, scores: s.scores, history: s.history, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Sushi Go!', minPlayers: 2, maxPlayers: 5, create, move, view, waitingOn, currentPlayer: () => null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Sushi Go! round ${s.round + 1}: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`), turnMessage: () => 'Pick a card in Sushi Go!', finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), NIGIRI, MAKI, DUMPLING };
