'use strict';
// Claude for Farkle, Liar's Dice and Spelling Bee.
const FR = require('../public/games/farkle-rules');

// ---------- Farkle ----------
// Keeps the biggest scoring set, but on hard keeps fewer dice when that leaves more to roll for
// about the same points. Banks once the turn is worth it for the dice left.
const BANK_AT = { easy: [0, 300, 300, 300, 350, 400, 400], medium: [0, 300, 300, 350, 400, 500, 600], hard: [0, 250, 300, 350, 450, 600, 900] };
function farkle(v, me, level) {
  if (!v.rolled) return [{ type: 'roll' }];
  const keeps = FR.keeps(v.dice);
  let pick = keeps[0];
  if (level !== 'easy') {
    // Value: points now, plus a little for each die left to roll (hot dice if none).
    const val = (k) => k.pts + (v.dice.length - k.idx.length === 0 ? 400 : (v.dice.length - k.idx.length) * 45);
    pick = keeps.slice().sort((a, b) => val(b) - val(a))[0];
  }
  const after = v.turnPts + pick.pts;
  const left = v.dice.length - pick.idx.length;
  const leftAfter = left === 0 ? 6 : left;
  const need = BANK_AT[level][leftAfter] || 300;
  const mine = v.scores[me];
  const leader = Math.max(...v.players.filter((p) => p !== me).map((p) => v.scores[p]));
  let bank = after >= need && left !== 0;
  if (v.rules.entry && mine === 0 && after < 500) bank = false;
  if (v.finalFrom && mine + after <= leader) bank = false; // last turn: keep going until you're ahead
  if (v.finalFrom && mine + after > leader) bank = true;
  const first = { type: 'keep', idx: pick.idx, then: bank ? 'bank' : 'roll' };
  return [first, { ...first, then: bank ? 'roll' : 'bank' }, { type: 'keep', idx: keeps[0].idx, then: 'roll' }];
}

// ---------- Liar's Dice ----------
function binomAtLeast(n, k, p) {
  if (k <= 0) return 1;
  if (k > n) return 0;
  let sum = 0;
  let c = 1;
  for (let i = 0; i <= n; i++) {
    if (i >= k) sum += c * p ** i * (1 - p) ** (n - i);
    c = (c * (n - i)) / (i + 1);
  }
  return sum;
}
function liars(v, me, level) {
  const unknown = v.total - v.cup.length;
  const have = (face) => v.cup.filter((d) => d === face || d === 1).length;
  const chance = (qty, face) => binomAtLeast(unknown, qty - have(face), 1 / 3);
  const options = [];
  for (let qty = 1; qty <= v.total; qty++) for (let face = 2; face <= 6; face++) {
    if (v.bid && !(qty > v.bid.qty || (qty === v.bid.qty && face > v.bid.face))) continue;
    if (v.bid && qty > v.bid.qty + 2) continue;
    options.push({ qty, face, p: chance(qty, face) });
  }
  if (level === 'easy') {
    if (v.bid && Math.random() < 0.3) return [{ type: 'liar' }, ...options.slice(0, 3).map((o) => ({ type: 'bid', qty: o.qty, face: o.face }))];
    const o = options.slice(0, 5);
    return [...o.sort(() => Math.random() - 0.5).map((x) => ({ type: 'bid', qty: x.qty, face: x.face })), ...(v.bid ? [{ type: 'liar' }] : [])];
  }
  const bidTrue = v.bid ? chance(v.bid.qty, v.bid.face) : 1;
  // Prefer bids that are likely true and not too far up; a dash of bluff on medium.
  options.sort((a, b) => b.p - a.p || a.qty - b.qty);
  const best = options[0];
  const callAt = level === 'hard' ? 0.45 : 0.38;
  const moves = [];
  if (v.bid && (!best || bidTrue < callAt || bidTrue < best.p - 0.35)) moves.push({ type: 'liar' });
  for (const o of options.slice(0, 4)) moves.push({ type: 'bid', qty: o.qty, face: o.face });
  if (v.bid) moves.push({ type: 'liar' });
  return moves;
}

// ---------- Spelling Bee ----------
// Claude "finds" a share of the list: easy about a quarter (mostly short words), hard most of it.
const SHARE = { easy: 25, medium: 45, hard: 70 };
const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return Math.abs(h); };
const WH = require('../games/word-hive');
function wordHive(v, me, level) {
  const letters = [v.center, ...v.letters];
  const found = new Set(v.found[me] || []);
  const share = SHARE[level] || 45;
  for (const w of WH.answersFor(letters, v.center)) {
    if (found.has(w)) continue;
    const bias = level === 'easy' ? w.length * 4 : 0;
    if ((hash(w + me) % 100) + bias < share) return [{ type: 'word', word: w }];
  }
  return [{ type: 'done' }];
}

module.exports = { farkle: { choose: farkle }, 'liars-dice': { choose: liars }, 'word-hive': { choose: wordHive } };

// ---------- UNO ----------
// Hard: dumps action cards on whoever's closest to going out, saves wilds, picks the color it holds most.
function colorClash(v, me, level) {
  const hand = v.hand;
  const playable = hand.filter((c) => v.playable.includes(c.id));
  const counts = { R: 0, Y: 0, G: 0, B: 0 };
  for (const c of hand) if (c.c !== 'W') counts[c.c]++;
  const bestColor = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const n = v.players.length;
  const nextP = v.players[(((v.players.indexOf(me) + v.dir) % n) + n) % n];
  const danger = v.handCounts[nextP] <= 2;
  const val = (c) => {
    if (level === 'easy') return Math.random();
    let s = typeof c.v === 'number' ? c.v / 10 : 1;
    if (c.c === 'W') s = danger ? 3 : -2; // save wilds unless someone's about to go out
    if (['skip', 'draw2'].includes(c.v)) s += danger ? 4 : 1;
    if (c.v === 'wild4' && danger) s += 2;
    if (c.c !== 'W') s += counts[c.c] * 0.3; // keep playing your long color
    return s;
  };
  const moves = playable.sort((a, b) => val(b) - val(a)).map((c) => ({ type: 'play', cardId: c.id, color: c.c === 'W' ? bestColor : undefined }));
  if (v.drawn !== null && v.drawn !== undefined) moves.push({ type: 'pass' });
  else moves.push({ type: 'draw' });
  return moves;
}
module.exports['color-clash'] = { choose: colorClash };
