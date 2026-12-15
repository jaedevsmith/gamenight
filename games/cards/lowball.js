'use strict';
// Lowball (ace-to-five draw), 2 to 6 players. Everyone starts with 1,000 chips and antes 25. Five cards
// each and one joker in the deck. Betting, then one draw (throw away up to three and take new ones),
// then betting again. Bets and raises are 25, 50, 75 or 100, with one bet and up to three raises per round.
// The lowest hand wins: aces are low, straights and flushes don't count, any hand without a pair beats
// any hand with one, and the joker is the lowest card you don't already have. 5-4-3-2-A (the wheel) is
// the best. The house keeps 2% of each pot, up to 3 chips. After the last hand, most chips wins.
const L = require('../lib');
const SIZES = [25, 50, 75, 100];
const HANDS = ['10', '20', '30'];

function key(cards) {
  const rs = cards.filter((c) => !c.joker).map((c) => (c.r === 14 ? 1 : c.r));
  if (cards.some((c) => c.joker)) { let j = 1; while (rs.includes(j)) j++; rs.push(j); }
  const cnt = {}; for (const r of rs) cnt[r] = (cnt[r] || 0) + 1;
  const groups = Object.entries(cnt).map(([r, n]) => [Number(r), n]).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const pattern = groups.map((g) => g[1]).join('');
  const cat = { 11111: 0, 2111: 1, 221: 2, 311: 3, 32: 4, 41: 5, 5: 6 }[pattern];
  return [cat, ...groups.map((g) => g[0])];
}
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); } return 0; };
function describe(cards) {
  const k = key(cards); const N = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }; const nm = (r) => N[r] || String(r);
  if (k[0] === 0) return k.slice(1).map(nm).join('-') + (k[1] === 5 ? ' (the wheel)' : '');
  return ['', 'a pair', 'two pair', 'three of a kind', 'a full house', 'four of a kind', 'five of a kind'][k[0]] + ` (${nm(k[1])}s)`;
}
function create(players, opts = {}) {
  if (players.length < 2 || players.length > 6) throw new Error('Lowball is for 2 to 6 players.');
  const h = String((opts.rules || {}).hands || '10');
  const s = { type: 'lowball', players: [...players], rules: { hands: HANDS.includes(h) ? h : '10' }, chips: Object.fromEntries(players.map((p) => [p, 1000])), dealer: L.rand(players.length), handNo: 0, rake: 0, history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  startHand(s); return s;
}
const seated = (s) => s.players.filter((p) => s.chips[p] > 0 || (s.inHand && s.inHand[p]));
function startHand(s) {
  const d = L.shuffle([...L.deck(), { id: 52, joker: true }]);
  s.inHand = {}; s.folded = {}; s.hands = {}; s.contrib = {}; s.bet = {}; s.acted = {}; s.drawn = {};
  for (const p of s.players) {
    s.inHand[p] = s.chips[p] > 0; s.folded[p] = !s.inHand[p]; s.contrib[p] = 0; s.bet[p] = 0;
    if (s.inHand[p]) { const a = Math.min(25, s.chips[p]); s.chips[p] -= a; s.contrib[p] = a; s.hands[p] = d.splice(0, 5); }
  }
  s.deck = d; s.street = 0; s.currentBet = 0; s.raises = 0; s.phase = 'bet';
  do { s.dealer = (s.dealer + 1) % s.players.length; } while (!s.inHand[s.players[s.dealer]]);
  s.turn = nextActor(s, s.dealer);
  s.log.push(`Hand ${s.handNo + 1}: everyone antes 25.`);
  if (s.turn < 0) advanceStreet(s);
}
const live = (s) => s.players.filter((p) => s.inHand[p] && !s.folded[p]);
const canAct = (s, p) => s.inHand[p] && !s.folded[p] && s.chips[p] > 0;
function nextActor(s, from) { for (let k = 1; k <= s.players.length; k++) { const i = (from + k) % s.players.length; if (canAct(s, s.players[i])) return i; } return -1; }
function roundDone(s) { return live(s).filter((p) => canAct(s, p)).every((p) => s.acted[p] && s.bet[p] === s.currentBet); }
function advanceStreet(s) {
  for (const p of s.players) s.bet[p] = 0;
  s.currentBet = 0; s.raises = 0; s.acted = {};
  if (live(s).length === 1) return showdown(s);
  if (s.street === 0) { s.street = 1; s.phase = 'draw'; s.turn = nextDrawer(s, s.dealer); if (s.turn < 0) return advanceStreet(s); return; }
  if (s.street === 1) { s.street = 2; s.phase = 'bet'; s.turn = nextActor(s, s.dealer); if (s.turn < 0 || live(s).filter((p) => canAct(s, p)).length < 2) { s.street = 3; return showdown(s); } return; }
  showdown(s);
}
function nextDrawer(s, from) { for (let k = 1; k <= s.players.length; k++) { const i = (from + k) % s.players.length; const p = s.players[i]; if (live(s).includes(p) && !s.drawn[p]) return i; } return -1; }
function showdown(s) {
  const lv = live(s); const won = Object.fromEntries(s.players.map((p) => [p, 0]));
  // Side pots by contribution level.
  const levels = [...new Set(s.players.map((p) => s.contrib[p]).filter((x) => x > 0))].sort((a, b) => a - b);
  let prev = 0; const results = [];
  for (const lvl of levels) {
    const amount = s.players.reduce((a, p) => a + Math.max(0, Math.min(s.contrib[p], lvl) - prev), 0);
    const elig = lv.filter((p) => s.contrib[p] >= lvl); prev = lvl;
    if (!amount) continue;
    if (!elig.length) { const back = s.players.filter((p) => s.contrib[p] >= lvl); for (const p of back) won[p] += Math.floor(amount / back.length); continue; }
    const rake = Math.min(3, Math.floor(amount * 0.02)); s.rake += rake; const pot = amount - rake;
    let best = null; let ws = [];
    for (const p of elig) { const k = key(s.hands[p]); const c = best ? cmp(k, best) : -1; if (c < 0) { best = k; ws = [p]; } else if (c === 0) ws.push(p); }
    const share = Math.floor(pot / ws.length); let odd = pot - share * ws.length;
    for (const w of ws) { won[w] += share + (odd > 0 ? 1 : 0); odd--; }
    results.push({ pot, winners: ws, hand: lv.length > 1 ? describe(s.hands[ws[0]]) : null });
  }
  for (const p of s.players) s.chips[p] += won[p];
  const shown = lv.length > 1 ? Object.fromEntries(lv.map((p) => [p, { cards: s.hands[p], name: describe(s.hands[p]) }])) : {};
  s.history.push({ hand: s.handNo, results, shown, won });
  s.lastShow = { results, shown, won };
  s.log.push(results.map((r) => `${r.winners.join(' and ')} win${r.winners.length > 1 ? '' : 's'} ${r.pot}${r.hand ? ` with ${r.hand}` : ''}.`).join(' '));
  s.handNo++;
  const alive = s.players.filter((p) => s.chips[p] > 0);
  if (s.handNo >= Number(s.rules.hands) || alive.length <= 1) { const top = Math.max(...Object.values(s.chips)); s.status = 'finished'; s.winners = s.players.filter((p) => s.chips[p] === top); s.log.push(`${s.winners.join(' and ')} finish${s.winners.length > 1 ? '' : 'es'} with ${top}.`); return; }
  startHand(s);
}
function put(s, p, n) { const x = Math.min(n, s.chips[p]); s.chips[p] -= x; s.bet[p] += x; s.contrib[p] += x; }
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (s.phase === 'draw') {
    if (a.type !== 'draw') throw new Error('Throw away up to three cards, or stand pat.');
    const ids = a.cardIds || []; if (ids.length > 3) throw new Error('You can throw away three at most.');
    const out = ids.map((id) => s.hands[p].find((c) => c.id === id)); if (out.some((c) => !c) || new Set(ids).size !== ids.length) throw new Error('Pick cards from your hand.');
    s.hands[p] = s.hands[p].filter((c) => !out.includes(c));
    while (s.hands[p].length < 5 && s.deck.length) s.hands[p].push(s.deck.pop());
    s.drawn[p] = ids.length || 'pat'; s.log.push(`${p} ${ids.length ? `drew ${ids.length}` : 'stood pat'}.`); s.last = { player: p, drew: ids.length };
    s.turn = nextDrawer(s, s.turn); if (s.turn < 0) advanceStreet(s); return;
  }
  const owe = s.currentBet - s.bet[p];
  if (a.type === 'fold') { s.folded[p] = true; s.log.push(`${p} folds.`); }
  else if (a.type === 'check') { if (owe > 0) throw new Error(`It's ${owe} to call.`); s.log.push(`${p} checks.`); }
  else if (a.type === 'call') { if (owe <= 0) throw new Error('Nothing to call: check.'); put(s, p, owe); s.log.push(`${p} calls.`); }
  else if (a.type === 'bet' || a.type === 'raise') {
    const size = Number(a.amount); if (!SIZES.includes(size)) throw new Error('Bets are 25, 50, 75 or 100.');
    if (a.type === 'bet' && s.currentBet > 0) throw new Error('There\'s already a bet: raise or call.');
    if (a.type === 'raise' && s.currentBet === 0) throw new Error('Nothing to raise: bet.');
    if (a.type === 'raise' && s.raises >= 3) throw new Error('Three raises is the limit.');
    if (s.chips[p] <= owe) throw new Error("You don't have enough to raise: call.");
    put(s, p, owe + size); if (s.bet[p] > s.currentBet) { if (s.currentBet > 0) s.raises++; s.currentBet = s.bet[p]; }
    for (const q of s.players) if (q !== p) s.acted[q] = false;
    s.log.push(`${p} ${a.type === 'bet' ? 'bets' : 'raises'} ${size}.`);
  } else throw new Error('Check, call, bet, raise or fold.');
  s.acted[p] = true; s.last = { player: p, act: a.type, amount: a.amount };
  if (live(s).length === 1) return showdown(s);
  if (roundDone(s)) return advanceStreet(s);
  s.turn = nextActor(s, s.turn); if (s.turn < 0) advanceStreet(s);
}
const waitingOn = (s) => (s.status === 'active' && s.turn >= 0 ? [s.players[s.turn]] : []);
function view(s, p) {
  const owe = s.inHand[p] ? Math.max(0, s.currentBet - s.bet[p]) : 0;
  return { type: 'lowball', players: s.players, rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, street: s.street, hand: s.hands[p] || [], handName: s.hands[p] ? describe(s.hands[p]) : null, key: s.hands[p] ? key(s.hands[p]) : null, chips: s.chips, bet: s.bet, contrib: s.contrib, pot: Object.values(s.contrib).reduce((a, b) => a + b, 0), currentBet: s.currentBet, owe, raises: s.raises, folded: s.folded, inHand: s.inHand, drawn: s.drawn, dealer: s.players[s.dealer], handNo: s.handNo, lastShow: s.lastShow || null, sizes: SIZES, history: s.history.slice(-10), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Lowball', minPlayers: 2, maxPlayers: 6, options: [{ id: 'hands', label: 'Hands', choices: HANDS, default: '10' }], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Lowball hand ${s.handNo + 1}: ${s.players.map((p) => `${p} ${s.chips[p]}`).join(', ')}`), turnMessage: () => 'Your turn in Lowball.', finalScores: (s) => ({ scores: { ...s.chips }, lowWins: false }), key, describe, cmp };
