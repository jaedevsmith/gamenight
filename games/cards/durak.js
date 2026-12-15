'use strict';
// Durak, 2 to 6, with a 36-card deck (6 through ace). The bottom card sets trump. Six cards each.
// The attacker leads a card; the defender must beat it (a higher card of the same suit, or any trump
// over a non-trump) or pick everything up. The attacker may keep adding cards of ranks already on the
// table, up to six or as many as the defender holds. If the defender beats them all, the cards are
// discarded and the defender attacks next; if they pick up, the player after them attacks. Everyone
// refills to six, attacker first, while the deck lasts. Players with no cards once the deck is gone are
// safe. The last player holding cards is the durak (the fool) and loses.
const L = require('../lib');
function create(players) {
  if (players.length < 2 || players.length > 6) throw new Error('Durak is for 2 to 6 players.');
  const d = L.shuffle(L.deck(6, 14));
  const s = { type: 'durak', players: [...players], hands: {}, deck: d, trumpCard: d[0], trump: d[0].s, table: [], out: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  for (const p of players) s.hands[p] = d.splice(d.length - 6, 6);
  // Lowest trump attacks first.
  let best = null; for (const p of players) for (const c of s.hands[p]) if (c.s === s.trump && (!best || c.r < best.c.r)) best = { p, c };
  s.attacker = best ? players.indexOf(best.p) : 0;
  s.defender = nextLive(s, s.attacker); s.phase = 'attack';
  s.log.push(`Trump is ${L.SUIT_NAME[s.trump]}. ${players[s.attacker]} attacks ${players[s.defender]}.`);
  return s;
}
function nextLive(s, i) { const n = s.players.length; for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (!s.out.includes(s.players[j])) return j; } return i; }
const beats = (s, a, b) => (a.s === b.s && a.r > b.r) || (a.s === s.trump && b.s !== s.trump);
function waitingOn(s) { if (s.status !== 'active') return []; return [s.players[s.phase === 'attack' ? s.attacker : s.defender]]; }
function refill(s, order) { for (const i of order) { const p = s.players[i]; while (s.hands[p].length < 6 && s.deck.length) s.hands[p].push(s.deck.pop()); } }
function settle(s) {
  for (const p of s.players) if (!s.deck.length && !s.hands[p].length && !s.out.includes(p)) { s.out.push(p); s.log.push(`${p} is out of cards and safe.`); }
  const live = s.players.filter((p) => !s.out.includes(p));
  if (live.length <= 1) { s.status = 'finished'; s.durak = live[0] || null; s.winners = s.players.filter((p) => p !== s.durak); s.log.push(s.durak ? `${s.durak} is the durak!` : 'Everyone got out: no durak.'); return true; }
  return false;
}
function endBout(s, took) {
  const a = s.attacker; const d = s.defender; const n = s.players.length;
  const order = [a]; for (let k = 1; k < n; k++) { const j = (a + k) % n; if (j !== d) order.push(j); } order.push(d);
  if (took) s.hands[s.players[d]].push(...s.table.flatMap((t) => (t.def ? [t.att, t.def] : [t.att])));
  s.table = []; refill(s, order);
  if (settle(s)) return;
  s.attacker = took ? nextLive(s, d) : (s.out.includes(s.players[d]) ? nextLive(s, d) : d);
  s.defender = nextLive(s, s.attacker); s.phase = 'attack';
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (!waitingOn(s).includes(p)) throw new Error("It isn't your turn.");
  s.moveNo++;
  const hand = s.hands[p]; const def = s.players[s.defender];
  if (s.phase === 'attack') {
    if (a.type === 'done') { if (!s.table.length || s.table.some((t) => !t.def)) throw new Error('Lead a card first.'); s.log.push(`${def} beat everything. Bout over.`); s.last = { player: p, done: true }; return endBout(s, false); }
    if (a.type !== 'attack') throw new Error('Play a card to attack.');
    const c = hand.find((x) => x.id === a.cardId); if (!c) throw new Error("That card isn't in your hand.");
    if (s.table.length && !s.table.some((t) => t.att.r === c.r || (t.def && t.def.r === c.r))) throw new Error('You can only add ranks already on the table.');
    const open = s.table.filter((t) => !t.def).length;
    if (s.table.length >= 6 || open + 1 > s.hands[def].length) throw new Error('That\'s as many as the defender can face.');
    s.hands[p] = hand.filter((x) => x !== c); s.table.push({ att: c, def: null }); s.phase = 'defend';
    s.last = { player: p, attacked: c }; s.log.push(`${p} attacks with ${L.describe(c)}.`); return;
  }
  if (a.type === 'take') { s.log.push(`${p} picks up ${s.table.length * 2 - s.table.filter((t) => !t.def).length} cards.`); s.last = { player: p, took: true }; return endBout(s, true); }
  if (a.type !== 'defend') throw new Error('Beat the card, or pick up.');
  const t = s.table.find((x) => !x.def); const c = hand.find((x) => x.id === a.cardId);
  if (!c) throw new Error("That card isn't in your hand.");
  if (!beats(s, c, t.att)) throw new Error(`That doesn't beat ${L.describe(t.att)}: play a higher ${L.SUIT_NAME[t.att.s]} or a trump.`);
  s.hands[p] = hand.filter((x) => x !== c); t.def = c; s.last = { player: p, beat: t.att, with: c };
  s.log.push(`${p} beats it with ${L.describe(c)}.`);
  const atk = s.players[s.attacker];
  if (!s.hands[p].length || s.table.length >= 6 || !s.hands[atk].some((x) => s.table.some((u) => u.att.r === x.r || (u.def && u.def.r === x.r)))) { s.log.push('Bout over.'); return endBout(s, false); }
  s.phase = 'attack';
}
function view(s, p) {
  return { type: s.type, players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), phase: s.phase, attacker: s.players[s.attacker], defender: s.players[s.defender], hand: s.hands[p] || [], table: s.table, trump: s.trump, trumpCard: s.deck.length ? s.trumpCard : null, deckCount: s.deck.length, out: s.out, durak: s.durak || null,
    handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Durak', minPlayers: 2, maxPlayers: 6, create, move, view, summary: (s) => (s.status === 'finished' ? `${s.durak || 'Nobody'} is the durak.` : `Cards: ${s.players.map((p) => `${p} ${s.hands[p].length}`).join(', ')}`), turnMessage: (s) => (s.phase === 'defend' ? 'Defend in Durak!' : 'Your attack in Durak.'), currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, p === s.durak ? 0 : 1])), lowWins: false }), beats };
