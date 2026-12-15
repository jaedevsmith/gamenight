'use strict';
// Sichuan Mahjong ("bloody battle"), 2-4 players. 108 tiles: dots, bamboo and characters 1-9, four of each.
// Everyone picks a void suit at the start and must get rid of it before they can win. No chows — you may
// claim a discard only for a pung, a kong or a win. When someone wins, play goes on until all but one have
// won or the wall runs out. Points: 2^fan per win (fan: base 1, all pungs +1, one suit +2, seven pairs +2,
// each kong +1, self-drawn +1); a discard win is paid by the discarder, a self-drawn win by everyone still in.
const crypto = require('crypto');
const ri = (n) => crypto.randomInt(n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const SUITS = ['D', 'B', 'C']; // dots, bamboo, characters; a tile is e.g. 'B7'
const suitOf = (t) => t[0]; const num = (t) => Number(t[1]);
const sortT = (h) => h.slice().sort((a, b) => SUITS.indexOf(a[0]) - SUITS.indexOf(b[0]) || num(a) - num(b));

// Can these tiles (a multiple of 3, plus an optional pair) be split into pungs and runs?
function sets(counts, needPair) {
  const keys = Object.keys(counts).filter((k) => counts[k] > 0).sort((a, b) => SUITS.indexOf(a[0]) - SUITS.indexOf(b[0]) || num(a) - num(b));
  if (!keys.length) return !needPair;
  const k = keys[0];
  if (needPair && counts[k] >= 2) { counts[k] -= 2; const ok = sets(counts, false); counts[k] += 2; if (ok) return true; }
  if (counts[k] >= 3) { counts[k] -= 3; const ok = sets(counts, needPair); counts[k] += 3; if (ok) return true; }
  const n = num(k); const k2 = `${k[0]}${n + 1}`; const k3 = `${k[0]}${n + 2}`;
  if (n <= 7 && counts[k2] > 0 && counts[k3] > 0) { counts[k]--; counts[k2]--; counts[k3]--; const ok = sets(counts, needPair); counts[k]++; counts[k2]++; counts[k3]++; if (ok) return true; }
  return false;
}
const countOf = (h) => { const c = {}; for (const t of h) c[t] = (c[t] || 0) + 1; return c; };
function winShape(hand, melds) {
  if (hand.length + melds.length * 3 !== 14) return null;
  const c = countOf(hand);
  if (!melds.length && Object.values(c).every((n) => n === 2 || n === 4)) return 'pairs';
  return sets(c, true) ? 'normal' : null;
}
function canWin(s, p, extra) {
  const pl = s.ps[p]; const hand = extra ? [...pl.hand, extra] : pl.hand;
  if ([...hand, ...pl.melds.flatMap((m) => m.tiles)].some((t) => suitOf(t) === pl.void)) return null;
  return winShape(hand, pl.melds);
}
function fan(s, p, shape, selfDrawn) {
  const pl = s.ps[p]; const all = [...pl.hand, ...pl.melds.flatMap((m) => m.tiles)];
  let f = 1;
  if (shape === 'pairs') f += 2;
  else { const c = countOf(pl.hand); let allP = Object.values(c).every((n) => n === 3 || n === 2) && Object.values(c).filter((n) => n === 2).length === 1; if (allP) f += 1; }
  if (new Set(all.map(suitOf)).size === 1) f += 2;
  f += pl.melds.filter((m) => m.kind === 'kong').length; if (selfDrawn) f += 1;
  return Math.min(f, 6);
}

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Sichuan Mahjong is for 2 to 4 players.');
  const wall = shuffle(SUITS.flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => Array(4).fill(`${s}${n}`))));
  const ps = Object.fromEntries(players.map((p) => [p, { hand: wall.splice(0, 13), melds: [], discards: [], void: null, won: null, score: 0 }]));
  ps[players[0]].hand.push(wall.pop());
  return { type: 'sichuan-mahjong', players: [...players], ps, wall, turn: 0, phase: 'void', claim: null, drawn: null, wins: [], status: 'active', winners: [], moveNo: 0, log: ['Everyone picks a suit to give up.'] };
}
const cur = (s) => s.players[s.turn];
const live = (s) => s.players.filter((p) => !s.ps[p].won);
function waitingOn(s) {
  if (s.status !== 'active') return [];
  if (s.phase === 'void') return s.players.filter((p) => !s.ps[p].void);
  if (s.phase === 'claim') return s.claim.waiting;
  return [cur(s)];
}
const currentPlayer = (s) => waitingOn(s)[0] || null;
const say = (s, t) => { s.log.push(t); if (s.log.length > 30) s.log.shift(); };
function settle(s, p, shape, from) {
  const self = !from; const f = fan(s, p, shape, self); const pts = 2 ** (f - 1);
  const payers = self ? live(s).filter((q) => q !== p) : [from];
  for (const q of payers) { s.ps[q].score -= pts; s.ps[p].score += pts; }
  s.ps[p].won = { shape, fan: f, self, from: from || null, order: s.wins.length + 1 }; s.wins.push(p);
  say(s, `${p} wins ${self ? 'by self-draw' : `on ${from}'s discard`} — ${f} fan, ${pts} from ${self ? 'each player still in' : from}.`);
  if (live(s).length <= 1 || !s.wall.length) return finish(s);
}
function finish(s) {
  s.status = 'finished'; const best = Math.max(...s.players.map((p) => s.ps[p].score));
  s.winners = s.players.filter((p) => s.ps[p].score === best); say(s, `Hand over. ${s.winners.join(' and ')} come${s.winners.length > 1 ? '' : 's'} out ahead.`);
}
function advance(s, from) {
  // Next player still in draws.
  if (!s.wall.length) return finish(s);
  let i = s.players.indexOf(from); do { i = (i + 1) % s.players.length; } while (s.ps[s.players[i]].won);
  s.turn = i; const t = s.wall.pop(); s.ps[cur(s)].hand.push(t); s.drawn = t; s.phase = 'turn';
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This hand is over.');
  if (!waitingOn(s).includes(p)) throw new Error('Not your move.');
  const pl = s.ps[p]; s.moveNo++;
  if (s.phase === 'void') {
    if (a.type !== 'void' || !SUITS.includes(a.suit)) throw new Error('Pick a suit to give up.');
    pl.void = a.suit; if (s.players.every((q) => s.ps[q].void)) { s.phase = 'turn'; say(s, 'Voids chosen. Play!'); } return;
  }
  if (s.phase === 'claim') {
    const c = s.claim; const opts = c.options[p];
    if (a.type === 'pass') { c.waiting = c.waiting.filter((q) => q !== p); }
    else if (opts.includes(a.type)) { c.calls[p] = a.type; c.waiting = c.waiting.filter((q) => q !== p); }
    else throw new Error('You can\'t do that with this tile.');
    if (c.waiting.length) return;
    // Resolve: wins first (several can win at once), then a kong or pung.
    const winners = Object.keys(c.calls).filter((q) => c.calls[q] === 'win');
    s.claim = null;
    if (winners.length) { const t = c.tile; s.ps[c.from].discards.pop(); for (const q of winners) { s.ps[q].hand.push(t); if (s.status === 'active') settle(s, q, canWin(s, q), c.from); } if (s.status !== 'active') return; return advance(s, winners[winners.length - 1]); }
    const caller = Object.keys(c.calls)[0];
    if (caller) {
      const t = c.tile; const kind = c.calls[caller]; const cp = s.ps[caller]; s.ps[c.from].discards.pop();
      const n = kind === 'kong' ? 3 : 2; for (let k = 0; k < n; k++) cp.hand.splice(cp.hand.indexOf(t), 1);
      cp.melds.push({ kind, tiles: Array(n + 1).fill(t) }); say(s, `${caller} calls ${kind} on ${t}.`);
      s.turn = s.players.indexOf(caller);
      if (kind === 'kong') { if (!s.wall.length) return finish(s); const d = s.wall.pop(); cp.hand.push(d); s.drawn = d; } else s.drawn = null;
      s.phase = 'turn'; return;
    }
    return advance(s, c.from);
  }
  // Your turn: win by self-draw, declare a concealed kong, or discard.
  if (a.type === 'win') { const shape = canWin(s, p); if (!shape) throw new Error('That isn\'t a winning hand.'); settle(s, p, shape, null); if (s.status === 'active') advance(s, p); return; }
  if (a.type === 'kong') {
    const t = String(a.tile); const c = countOf(pl.hand);
    if (c[t] === 4) { pl.hand = pl.hand.filter((x) => x !== t); pl.melds.push({ kind: 'kong', tiles: [t, t, t, t], hidden: true }); }
    else { const m = pl.melds.find((x) => x.kind === 'pung' && x.tiles[0] === t); if (!m || !c[t]) throw new Error('No kong there.'); pl.hand.splice(pl.hand.indexOf(t), 1); m.kind = 'kong'; m.tiles.push(t); }
    say(s, `${p} declares a kong of ${t}.`); if (!s.wall.length) return finish(s); const d = s.wall.pop(); pl.hand.push(d); s.drawn = d; return;
  }
  if (a.type !== 'discard') throw new Error('Discard a tile.');
  const t = String(a.tile); const i = pl.hand.indexOf(t); if (i < 0) throw new Error('You don\'t have that tile.');
  if (suitOf(t) !== pl.void && pl.hand.some((x) => suitOf(x) === pl.void)) throw new Error('Get rid of your void suit first.');
  pl.hand.splice(i, 1); pl.discards.push(t); s.drawn = null; say(s, `${p} discards ${t}.`);
  const options = {};
  for (const q of live(s)) {
    if (q === p) continue; const o = []; const qp = s.ps[q]; const n = qp.hand.filter((x) => x === t).length;
    if (canWin(s, q, t)) o.push('win');
    if (suitOf(t) !== qp.void && n >= 2) o.push('pung'); if (suitOf(t) !== qp.void && n >= 3 && s.wall.length) o.push('kong');
    if (o.length) options[q] = o;
  }
  if (Object.keys(options).length) { s.claim = { tile: t, from: p, options, waiting: Object.keys(options), calls: {} }; s.phase = 'claim'; return; }
  return advance(s, p);
}
function view(s, p) {
  const me = s.players.includes(p) ? p : null; const pl = me && s.ps[me]; const over = s.status !== 'active';
  const myTurn = me && s.phase === 'turn' && cur(s) === me;
  return {
    type: 'sichuan-mahjong', players: s.players, turn: currentPlayer(s), current: cur(s), phase: s.phase, wall: s.wall.length, status: s.status, winners: s.winners, moveNo: s.moveNo,
    hand: me ? sortT(pl.hand) : [], drawn: myTurn ? s.drawn : null, void: me ? pl.void : null,
    canWin: !!(myTurn && canWin(s, me)), kongs: myTurn ? [...new Set(pl.hand)].filter((t) => pl.hand.filter((x) => x === t).length === 4 || pl.melds.some((m) => m.kind === 'pung' && m.tiles[0] === t)) : [],
    claim: s.claim ? { tile: s.claim.tile, from: s.claim.from, mine: me && s.claim.waiting.includes(me) ? s.claim.options[me] : [] } : null,
    seats: Object.fromEntries(s.players.map((q) => { const x = s.ps[q]; return [q, { melds: x.melds.map((m) => ({ kind: m.kind, tiles: m.hidden && q !== me && !over ? ['??', '??', '??', '??'] : m.tiles })), discards: x.discards, count: x.hand.length, void: s.phase === 'void' && q !== me ? (x.void ? 'chosen' : null) : x.void, won: x.won, score: x.score, hand: over || x.won ? sortT(x.hand) : null }]; })),
    log: s.log.slice(-10),
  };
}
module.exports = {
  name: 'Sichuan Mahjong', minPlayers: 2, maxPlayers: 4, create, move, view, waitingOn, currentPlayer,
  summary: (s) => (s.status === 'finished' ? `${s.winners.join(' and ')} came out ahead.` : `${s.wall.length} tiles left in the wall.`),
  turnMessage: () => 'Your move in Sichuan Mahjong.',
  finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((q) => [q, s.ps[q].score])), lowWins: false }),
  winShape, sets, countOf, suitOf, num, SUITS,
};
