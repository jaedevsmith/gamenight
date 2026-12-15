'use strict';
// Tichu, four players in partnerships (across). 56 cards: 2 to ace in four suits plus four specials:
//   Mah Jong (1): whoever holds it leads first. It can start a straight. Playing it you may wish for a
//     rank; the next player who can legally play that rank has to.
//   Dog: can only be led, alone; the lead passes to your partner.
//   Phoenix: wild in any combination except a bomb. Alone, it's half a rank above the single it beats
//     (1½ when led), but it can't beat the Dragon. Worth -25.
//   Dragon: the highest single, worth 25. A trick won with it goes to an opponent of your choice.
// Deal 8, then you may call Grand Tichu (200), then 6 more and pass one card to each other player. A
// Tichu (100) can be called any time before you play your first card: you win the bet if you go out first.
// Plays: single, pair, three of a kind, steps (2+ pairs in a row), full house, straight (5+ in a row).
// Follow with the same kind and size, higher, or pass (you can still play later in the trick). Bombs (four
// of a kind, or a straight of 5+ in one suit) beat anything but a bigger bomb; in Game Night you play them
// on your turn. When everyone else passes, the trick goes to whoever played last.
// The hand ends when three players are out (or both partners go out first and second: 200, no card
// points). The last player gives their tricks to the first one out and their hand to the other team.
// Card points: 5s 5, 10s and kings 10, Dragon 25, Phoenix -25. First team to the target wins.
const L = require('../lib');
const TARGETS = ['500', '1000'];
function deck() {
  const d = []; let id = 0;
  for (const s of ['S', 'H', 'D', 'C']) for (let r = 2; r <= 14; r++) d.push({ id: id++, r, s });
  d.push({ id: id++, sp: 'mahjong', r: 1 }, { id: id++, sp: 'dog', r: 0 }, { id: id++, sp: 'phoenix', r: null }, { id: id++, sp: 'dragon', r: 15 });
  return L.shuffle(d);
}
const cardPts = (c) => (c.sp === 'dragon' ? 25 : c.sp === 'phoenix' ? -25 : c.r === 5 ? 5 : c.r === 10 || c.r === 13 ? 10 : 0);
function plain(cards) {
  // Classify a set of cards with no Phoenix (Mah Jong allowed as 1 in straights or alone).
  const n = cards.length; if (!n) return null;
  if (cards.some((c) => c.sp === 'dog' || c.sp === 'dragon')) return null;
  const cnt = {}; for (const c of cards) cnt[c.r] = (cnt[c.r] || 0) + 1;
  const rs = Object.keys(cnt).map(Number).sort((a, b) => a - b);
  const consec = (a) => a.every((x, i) => i === 0 || x === a[i - 1] + 1);
  if (n === 1) return { kind: 'single', n, main: rs[0] };
  if (cards.some((c) => c.sp === 'mahjong') && !(n >= 5 && rs.length === n && consec(rs))) return null;
  if (n === 4 && rs.length === 1) return { kind: 'bomb4', n, main: rs[0], bomb: true };
  if (n >= 5 && rs.length === n && consec(rs)) {
    const flush = !cards.some((c) => c.sp) && cards.every((c) => c.s === cards[0].s);
    return flush ? { kind: 'bombsf', n, main: rs[n - 1], bomb: true } : { kind: 'straight', n, main: rs[n - 1] };
  }
  if (n === 2 && rs.length === 1) return { kind: 'pair', n, main: rs[0] };
  if (n === 3 && rs.length === 1) return { kind: 'triple', n, main: rs[0] };
  if (n === 5 && rs.length === 2 && Object.values(cnt).sort().join() === '2,3') return { kind: 'full', n, main: rs.find((r) => cnt[r] === 3) };
  if (n >= 4 && n % 2 === 0 && rs.every((r) => cnt[r] === 2) && consec(rs)) return { kind: 'steps', n, main: rs[rs.length - 1] };
  return null;
}
// Every way this set of cards can be read (the Phoenix can stand for any rank 2-14).
function readings(cards, prev) {
  const ph = cards.find((c) => c.sp === 'phoenix');
  if (cards.length === 1) {
    const c = cards[0];
    if (c.sp === 'dog') return [{ kind: 'dog', n: 1, main: 0 }];
    if (c.sp === 'dragon') return [{ kind: 'single', n: 1, main: 15, dragon: true }];
    if (ph) return [{ kind: 'single', n: 1, main: prev && prev.kind === 'single' ? prev.main + 0.5 : 1.5, phoenix: true }];
    return [plain(cards)].filter(Boolean);
  }
  if (!ph) return [plain(cards)].filter(Boolean);
  const rest = cards.filter((c) => c !== ph); const out = [];
  for (let r = 2; r <= 14; r++) { const k = plain([...rest, { id: -1, r, s: 'X' }]); if (k && !k.bomb) out.push(k); }
  return out;
}
function beats(b, a) {
  if (!a) return b.kind !== 'dog' || true;
  if (b.kind === 'dog') return false;
  if (b.bomb) {
    if (!a.bomb) return true;
    if (b.kind === 'bombsf' && a.kind === 'bomb4') return true;
    if (b.kind === 'bomb4' && a.kind === 'bombsf') return false;
    if (b.kind === 'bombsf') return b.n > a.n || (b.n === a.n && b.main > a.main);
    return b.main > a.main;
  }
  if (a.bomb) return false;
  if (a.dragon) return false;
  return b.kind === a.kind && b.n === a.n && b.main > a.main;
}
function create(players, opts = {}) {
  if (players.length !== 4) throw new Error('Tichu is for four players in two partnerships.');
  const t = String((opts.rules || {}).target || '500');
  const s = { type: 'tichu', players: [...players], teams: [[players[0], players[2]], [players[1], players[3]]], rules: { target: TARGETS.includes(t) ? t : '500' }, scores: Object.fromEntries(players.map((p) => [p, 0])), handNo: 0, history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  const d = deck(); s.rest = {}; s.hands = {};
  s.players.forEach((p, i) => { s.hands[p] = d.slice(i * 14, i * 14 + 8); s.rest[p] = d.slice(i * 14 + 8, i * 14 + 14); });
  s.phase = 'grand'; s.ready = {}; s.calls = {}; s.passes = {}; s.played = {}; s.out = []; s.taken = Object.fromEntries(s.players.map((p) => [p, []]));
  s.trick = null; s.trickCards = []; s.passCount = 0; s.wish = null; s.pendingDragon = null; s.turn = 0;
  s.log.push(`Hand ${s.handNo + 1}: eight cards each. Call Grand Tichu?`);
}
const partnerOf = (s, p) => s.players[(s.players.indexOf(p) + 2) % 4];
const activeAfter = (s, i) => { for (let k = 1; k <= 4; k++) { const j = (i + k) % 4; if (!s.out.includes(s.players[j])) return j; } return i; };
function startPlay(s) {
  for (const p of s.players) {
    const give = s.passes[p]; // [left, partner, right]
    s.hands[p] = s.hands[p].filter((c) => !give.some((g) => g.id === c.id));
  }
  for (const p of s.players) {
    const i = s.players.indexOf(p); const [l, pt, r] = s.passes[p];
    s.hands[s.players[(i + 1) % 4]].push(l); s.hands[s.players[(i + 2) % 4]].push(pt); s.hands[s.players[(i + 3) % 4]].push(r);
  }
  s.received = Object.fromEntries(s.players.map((p, i) => [p, { left: s.passes[s.players[(i + 3) % 4]][0], partner: s.passes[s.players[(i + 2) % 4]][1], right: s.passes[s.players[(i + 1) % 4]][2] }]));
  s.phase = 'play'; s.turn = s.players.findIndex((p) => s.hands[p].some((c) => c.sp === 'mahjong'));
  s.log.push(`${s.players[s.turn]} has the Mah Jong and leads.`);
}
function mustWish(s, p) {
  if (!s.wish || !s.hands[p].some((c) => c.r === s.wish)) return null;
  // Is there a legal play containing the wished rank?
  const opts = playsWith(s.hands[p], s.wish, s.trick && s.trick.combo);
  return opts.length ? opts : null;
}
function playsWith(hand, rank, cur) {
  const has = hand.filter((c) => c.r === rank); const ph = hand.find((c) => c.sp === 'phoenix');
  const tries = [];
  for (const c of has) tries.push([c]);
  if (has.length >= 2) tries.push(has.slice(0, 2)); if (has.length >= 3) tries.push(has.slice(0, 3)); if (has.length === 4) tries.push(has);
  if (ph) { tries.push([has[0], ph]); if (has.length >= 2) tries.push([...has.slice(0, 2), ph]); }
  // Straights through the wished rank.
  for (let lo = Math.max(1, rank - 13); lo <= rank; lo++) for (let len = 5; len <= 14; len++) {
    const hi = lo + len - 1; if (hi > 14 || hi < rank) continue;
    const pick = []; let usedPh = false; let ok = true;
    for (let r = lo; r <= hi; r++) { const c = hand.find((x) => x.r === r && !pick.includes(x)); if (c) pick.push(c); else if (ph && !usedPh && r !== rank) { pick.push(ph); usedPh = true; } else { ok = false; break; } }
    if (ok) tries.push(pick);
  }
  return tries.filter((t) => readings(t, cur).some((k) => !cur || beats(k, cur)));
}
function endTrick(s, winner) {
  const cards = s.trickCards;
  if (s.trick.combo.dragon && cards.some((c) => c.sp === 'dragon')) { s.pendingDragon = { winner, cards }; s.phase = 'dragon'; s.turn = s.players.indexOf(winner); s.log.push(`${winner} won with the Dragon and has to give the trick away.`); return; }
  s.taken[winner].push(...cards); afterTrick(s, winner);
}
function afterTrick(s, winner) {
  s.lastTrick = { cards: s.trickCards, winner }; s.trick = null; s.trickCards = []; s.passCount = 0;
  if (checkEnd(s)) return;
  const i = s.players.indexOf(winner); s.turn = s.out.includes(winner) ? activeAfter(s, i) : i;
}
function checkEnd(s) {
  const [a, b] = s.out;
  if (s.out.length >= 2 && partnerOf(s, a) === b && s.out.length === 2) return endHand(s, true);
  if (s.out.length >= 3) return endHand(s, false);
  return false;
}
function endHand(s, double) {
  const pts = Object.fromEntries(s.players.map((p) => [p, 0]));
  const team = (p) => s.teams.findIndex((t) => t.includes(p));
  const tp = [0, 0];
  if (double) tp[team(s.out[0])] += 200;
  else {
    const last = s.players.find((p) => !s.out.includes(p));
    s.taken[s.out[0]].push(...s.taken[last]); s.taken[last] = [];
    if (s.trickCards.length) { s.taken[s.out[0]].push(...s.trickCards); s.trickCards = []; }
    const opp = s.teams[1 - team(last)][0]; s.taken[opp].push(...s.hands[last]); s.hands[last] = [];
    for (const p of s.players) tp[team(p)] += s.taken[p].reduce((x, c) => x + cardPts(c), 0);
  }
  const notes = [];
  for (const p of s.players) if (s.calls[p]) { const v = s.calls[p] === 'grand' ? 200 : 100; const ok = s.out[0] === p; tp[team(p)] += ok ? v : -v; notes.push(`${p}'s ${s.calls[p] === 'grand' ? 'Grand ' : ''}Tichu ${ok ? 'made' : 'failed'} (${ok ? '+' : '-'}${v})`); }
  s.teams.forEach((t, k) => { for (const p of t) pts[p] = tp[k]; for (const p of t) s.scores[p] += tp[k]; });
  const note = `${double ? `${s.out[0]} and ${s.out[1]} went out first and second: 200!` : `${s.out[0]} went out first.`} ${s.teams.map((t, k) => `${t.join(' & ')} ${tp[k] >= 0 ? '+' : ''}${tp[k]}`).join(', ')}.${notes.length ? ` ${notes.join('; ')}.` : ''}`;
  s.history.push({ hand: s.handNo, note, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p], total: s.scores[p] }])) });
  s.log.push(note);
  const target = Number(s.rules.target); const t0 = s.scores[s.teams[0][0]]; const t1 = s.scores[s.teams[1][0]];
  if ((t0 >= target || t1 >= target) && t0 !== t1) { s.status = 'finished'; s.winners = [...s.teams[t0 > t1 ? 0 : 1]]; return true; }
  s.handNo++; deal(s); return true;
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (!s.players.includes(p)) throw new Error("You're not in this game.");
  s.moveNo++;
  if (a.type === 'tichu') {
    if (s.calls[p] || s.played[p] || s.phase === 'grand') throw new Error("You can't call Tichu now.");
    s.calls[p] = 'tichu'; s.log.push(`${p} calls Tichu!`); return;
  }
  if (s.phase === 'grand') {
    if (s.ready[p]) throw new Error('Waiting on the others.');
    if (a.type === 'grand') { s.calls[p] = 'grand'; s.log.push(`${p} calls Grand Tichu!`); } else if (a.type !== 'nogrand') throw new Error('Call Grand Tichu or not.');
    s.ready[p] = true;
    if (s.players.every((q) => s.ready[q])) { for (const q of s.players) s.hands[q].push(...s.rest[q]); s.phase = 'pass'; s.ready = {}; s.log.push('Six more cards each. Pass one card to each player.'); }
    return;
  }
  if (s.phase === 'pass') {
    if (s.passes[p]) throw new Error('Waiting on the others.');
    const ids = a.cardIds || []; const cs = ids.map((id) => s.hands[p].find((c) => c.id === id));
    if (a.type !== 'pass-cards' || cs.length !== 3 || cs.some((c) => !c) || new Set(ids).size !== 3) throw new Error('Pick three different cards: left, partner, right.');
    s.passes[p] = cs;
    if (s.players.every((q) => s.passes[q])) startPlay(s);
    return;
  }
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  if (s.phase === 'dragon') {
    const opps = s.teams.find((t) => !t.includes(p));
    if (a.type !== 'give' || !opps.includes(a.to)) throw new Error('Give the Dragon trick to an opponent.');
    s.taken[a.to].push(...s.pendingDragon.cards); s.log.push(`${p} gives the Dragon trick to ${a.to}.`); s.phase = 'play'; const w = s.pendingDragon.winner; s.pendingDragon = null; afterTrick(s, w); return;
  }
  const forced = mustWish(s, p);
  if (a.type === 'pass') {
    if (!s.trick) throw new Error("You're leading: play something.");
    if (forced) throw new Error(`The wish is for a ${s.wish}: you have to play it.`);
    s.passCount++; s.log.push(`${p} passed.`); s.last = { player: p, passed: true };
    const others = s.players.filter((q) => !s.out.includes(q) && q !== s.trick.by).length;
    if (s.passCount >= others) return endTrick(s, s.trick.by);
    s.turn = activeAfter(s, s.turn); return;
  }
  if (a.type !== 'play') throw new Error('Play or pass.');
  const ids = a.cardIds || []; const cards = ids.map((id) => s.hands[p].find((c) => c.id === id));
  if (!cards.length || cards.some((c) => !c) || new Set(ids).size !== ids.length) throw new Error('Pick cards from your hand.');
  const cur = s.trick && s.trick.combo;
  let opts = readings(cards, cur);
  if (!opts.length) throw new Error("That isn't a play in Tichu.");
  if (opts[0].kind === 'dog' && cur) throw new Error('The Dog can only be led.');
  if (cur) opts = opts.filter((k) => beats(k, cur));
  if (!opts.length) throw new Error("That doesn't beat what's on the table.");
  if (forced && !cards.some((c) => c.r === s.wish) && !opts[0].bomb) throw new Error(`The wish is for a ${s.wish}: you have to play it.`);
  const combo = opts.sort((x, y) => y.main - x.main)[0];
  s.hands[p] = s.hands[p].filter((c) => !cards.includes(c)); s.played[p] = true;
  if (s.wish && cards.some((c) => c.r === s.wish)) s.wish = null;
  if (cards.some((c) => c.sp === 'mahjong') && a.wish >= 2 && a.wish <= 14) { s.wish = Number(a.wish); s.log.push(`${p} wishes for a ${s.wish}.`); }
  s.last = { player: p, cards }; s.log.push(`${p} played ${cards.length > 1 ? `${cards.length} cards` : 'a card'}.`);
  if (combo.kind === 'dog') {
    s.taken[p].push(...cards); if (!s.hands[p].length) s.out.push(p);
    const pt = partnerOf(s, p); const i = s.players.indexOf(pt); s.turn = s.out.includes(pt) ? activeAfter(s, i) : i; s.passCount = 0;
    s.log.push(`The Dog passes the lead to ${s.players[s.turn]}.`); if (checkEnd(s)) return; return;
  }
  s.trick = { combo, by: p, cards }; s.trickCards.push(...cards); s.passCount = 0;
  if (!s.hands[p].length) { s.out.push(p); s.log.push(`${p} is out${s.out.length === 1 ? ' first' : ''}!`); if (s.out.length === 2 && partnerOf(s, s.out[0]) === s.out[1]) { s.taken[p].push(...s.trickCards); s.trickCards = []; return void endHand(s, true); } if (s.out.length >= 3) { s.taken[p].push(...s.trickCards); s.trickCards = []; return void endHand(s, false); } }
  s.turn = activeAfter(s, s.turn);
  if (s.out.includes(p) && s.players.filter((q) => !s.out.includes(q)).length === 0) endTrick(s, p);
}
function waitingOn(s) {
  if (s.status !== 'active') return [];
  if (s.phase === 'grand') return s.players.filter((p) => !s.ready[p]);
  if (s.phase === 'pass') return s.players.filter((p) => !s.passes[p]);
  return [s.players[s.turn]];
}
function view(s, p) {
  const mine = s.phase === 'play' && s.players[s.turn] === p;
  return {
    type: 'tichu', players: s.players, teams: s.teams, partner: partnerOf(s, p), rules: s.rules, turn: s.phase === 'play' || s.phase === 'dragon' ? s.players[s.turn] : null, waitingOn: waitingOn(s), phase: s.phase,
    hand: s.hands[p] || [], calls: s.calls, canTichu: !s.calls[p] && !s.played[p] && s.phase !== 'grand', passed: !!s.passes[p] || !!s.ready[p], received: s.received ? s.received[p] : null,
    trick: s.trick ? { combo: s.trick.combo, by: s.trick.by, cards: s.trick.cards } : null, lastTrick: s.lastTrick || null, wish: s.wish, mustWish: mine && !!mustWish(s, p),
    out: s.out, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), trickPoints: Object.fromEntries(s.players.map((q) => [q, s.taken[q].reduce((a, c) => a + cardPts(c), 0)])),
    scores: s.scores, history: s.history, handNo: s.handNo, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8),
  };
}
module.exports = { name: 'Tichu', minPlayers: 4, maxPlayers: 4, sizes: [4], teamSizes: [4], teamsFor: (pl) => [[pl[0], pl[2]], [pl[1], pl[3]]], options: [{ id: 'target', label: 'Play to', choices: TARGETS, default: '500' }], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' & ')} won.` : `Tichu hand ${s.handNo + 1}: ${s.teams.map((t) => `${t.join(' & ')} ${s.scores[t[0]]}`).join(', ')}`), turnMessage: (s) => (s.phase === 'pass' ? 'Pass cards in Tichu.' : s.phase === 'grand' ? 'Grand Tichu?' : 'Your turn in Tichu.'), finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), readings, beats, plain, cardPts, playsWith };
