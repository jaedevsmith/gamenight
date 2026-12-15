'use strict';
// Love Letter, 2 to 4 players. 16 cards. You hold one card; on your turn draw a second and play one.
// Last player in, or the highest card when the deck runs out, wins the round and a token of affection.
// First to 7 tokens (2 players), 5 (3) or 4 (4) wins; the short game is first to 3.
//   1 Guard (5): name a card other than Guard; if another player holds it, they're out.
//   2 Priest (2): look at another player's hand.
//   3 Baron (2): compare hands with another player; the lower card is out.
//   4 Handmaid (2): nobody can target you until your next turn.
//   5 Prince (2): any player (you too) discards their hand and draws a new one. Discard the Princess: out.
//   6 King (1): trade hands with another player.
//   7 Countess (1): must be played if you also hold the King or a Prince.
//   8 Princess (1): if you discard her, you're out.
const L = require('../lib');
const NAMES = { 1: 'Guard', 2: 'Priest', 3: 'Baron', 4: 'Handmaid', 5: 'Prince', 6: 'King', 7: 'Countess', 8: 'Princess' };
const COUNT = { 1: 5, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1, 7: 1, 8: 1 };
const TARGETED = new Set([1, 2, 3, 5, 6]);

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 4) throw new Error('Love Letter is for 2 to 4 players.');
  const short = (opts.rules || {}).length === 'Short (3 tokens)';
  const s = { type: 'love-letter', players: [...players], rules: { length: short ? 'Short (3 tokens)' : 'Standard' }, tokens: Object.fromEntries(players.map((p) => [p, 0])), round: 0, starter: L.rand(players.length), history: [], moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  const d = []; let id = 0; for (const [v, n] of Object.entries(COUNT)) for (let i = 0; i < n; i++) d.push({ id: id++, v: Number(v) });
  s.deck = L.shuffle(d); s.burned = s.deck.pop(); s.aside = s.players.length === 2 ? s.deck.splice(-3) : [];
  s.hands = {}; for (const p of s.players) s.hands[p] = [s.deck.pop()];
  s.discards = Object.fromEntries(s.players.map((p) => [p, []])); s.out = {}; s.protected = {}; s.knows = Object.fromEntries(s.players.map((p) => [p, {}]));
  s.turn = s.starter; s.hands[s.players[s.turn]].push(s.deck.pop());
  s.log.push(`Round ${s.round + 1}.`);
}
const live = (s) => s.players.filter((p) => !s.out[p]);
const need = (s) => (s.rules.length === 'Short (3 tokens)' ? 3 : { 2: 7, 3: 5, 4: 4 }[s.players.length]);
function knock(s, p, why) { s.out[p] = true; s.discards[p].push(...s.hands[p]); s.hands[p] = []; s.log.push(`${p} is out${why ? ` (${why})` : ''}.`); for (const q of s.players) delete s.knows[q][p]; }
function endRound(s) {
  const left = live(s); let w;
  if (left.length === 1) w = left;
  else {
    const top = Math.max(...left.map((p) => s.hands[p][0].v)); w = left.filter((p) => s.hands[p][0].v === top);
    if (w.length > 1) { const sum = (p) => s.discards[p].reduce((a, c) => a + c.v, 0); const m = Math.max(...w.map(sum)); w = w.filter((p) => sum(p) === m); }
  }
  for (const p of w) s.tokens[p]++;
  s.history.push({ round: s.round, winners: w, hands: Object.fromEntries(left.map((p) => [p, s.hands[p][0].v])) });
  s.log.push(`${w.join(' and ')} win${w.length > 1 ? '' : 's'} the round${left.length > 1 ? ` with the ${NAMES[s.hands[w[0]][0].v]}` : ''}.`);
  s.reveal = Object.fromEntries(left.map((p) => [p, s.hands[p][0]]));
  const champ = s.players.filter((p) => s.tokens[p] >= need(s));
  if (champ.length) { s.status = 'finished'; s.winners = champ; s.log.push(`${champ.join(' and ')} win${champ.length > 1 ? '' : 's'} the game!`); return; }
  s.round++; s.starter = s.players.indexOf(w[0]); deal(s);
}
function advance(s) {
  if (live(s).length <= 1 || !s.deck.length) return endRound(s);
  let i = s.turn; do { i = (i + 1) % s.players.length; } while (s.out[s.players[i]]);
  s.turn = i; const p = s.players[i]; delete s.protected[p]; s.hands[p].push(s.deck.pop());
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  if (a.type !== 'play') throw new Error('Play a card.');
  const h = s.hands[p]; const c = h.find((x) => x.id === a.cardId); if (!c) throw new Error("That card isn't in your hand.");
  const other = h.find((x) => x !== c);
  if (other && other.v === 7 && (c.v === 5 || c.v === 6)) throw new Error('You have to play the Countess when you hold the King or a Prince.');
  const targets = live(s).filter((q) => !s.protected[q] && (c.v === 5 || q !== p));
  let t = a.target ?? null;
  if (TARGETED.has(c.v)) {
    if (targets.length) { if (!targets.includes(t)) throw new Error(`Pick who to use the ${NAMES[c.v]} on.`); }
    else t = null;
  }
  if (c.v === 1 && t && !(a.guess >= 2 && a.guess <= 8)) throw new Error('Name a card other than Guard.');
  s.moveNo++;
  s.hands[p] = h.filter((x) => x !== c); s.discards[p].push(c);
  for (const q of s.players) if (s.knows[q][p] === c.v) delete s.knows[q][p];
  const last = { player: p, card: c.v, target: t }; s.last = last;
  const nm = NAMES[c.v];
  if (TARGETED.has(c.v) && !t) s.log.push(`${p} played the ${nm}, but there was nobody to use it on.`);
  else if (c.v === 1) { last.guess = a.guess; const hit = s.hands[t][0].v === a.guess; last.hit = hit; s.log.push(`${p} played the Guard on ${t} and guessed ${NAMES[a.guess]}${hit ? '. Right!' : '. Wrong.'}`); if (hit) knock(s, t, `had the ${NAMES[a.guess]}`); }
  else if (c.v === 2) { s.knows[p][t] = s.hands[t][0].v; last.seen = { by: p, card: s.hands[t][0].v }; s.log.push(`${p} looked at ${t}'s hand.`); }
  else if (c.v === 3) {
    const mine = s.hands[p][0].v; const theirs = s.hands[t][0].v; last.baron = { [p]: mine, [t]: theirs };
    s.log.push(`${p} compared hands with ${t}.`);
    if (mine > theirs) knock(s, t, `lost to ${p}'s Baron`); else if (theirs > mine) knock(s, p, `lost the Baron comparison`);
    else { s.knows[p][t] = theirs; s.knows[t][p] = mine; s.log.push('A tie: nothing happens.'); }
  } else if (c.v === 4) { s.protected[p] = true; s.log.push(`${p} played the Handmaid and is safe until their next turn.`); }
  else if (c.v === 5) {
    const gone = s.hands[t].pop(); s.discards[t].push(gone); last.discarded = gone.v;
    for (const q of s.players) delete s.knows[q][t];
    s.log.push(`${p} played the Prince on ${t === p ? 'themselves' : t}: they discard the ${NAMES[gone.v]}.`);
    if (gone.v === 8) knock(s, t, 'discarded the Princess');
    else s.hands[t].push(s.deck.length ? s.deck.pop() : s.burned);
  } else if (c.v === 6) {
    const a1 = s.hands[p]; s.hands[p] = s.hands[t]; s.hands[t] = a1;
    s.knows[p][t] = s.hands[t][0].v; s.knows[t][p] = s.hands[p][0].v;
    for (const q of s.players) if (q !== p && q !== t) { const x = s.knows[q][p]; s.knows[q][p] = s.knows[q][t]; s.knows[q][t] = x; }
    s.log.push(`${p} traded hands with ${t}.`);
  } else if (c.v === 7) s.log.push(`${p} played the Countess.`);
  else if (c.v === 8) { s.log.push(`${p} discarded the Princess!`); knock(s, p, 'discarded the Princess'); }
  advance(s);
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function view(s, p) {
  const L2 = s.last ? { ...s.last } : null;
  if (L2 && L2.seen && L2.seen.by !== p) delete L2.seen;
  if (L2 && L2.baron && !(p in L2.baron)) L2.baron = { lost: Object.keys(L2.baron).find((q) => s.out[q]) || null };
  const unseen = {}; for (let v = 1; v <= 8; v++) unseen[v] = COUNT[v];
  for (const q of s.players) for (const c of s.discards[q]) unseen[c.v]--;
  for (const c of s.aside) unseen[c.v]--;
  for (const c of s.hands[p] || []) unseen[c.v]--;
  return { type: 'love-letter', players: s.players, rules: s.rules, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], discards: s.discards, aside: s.aside, out: s.out, protected: s.protected, knows: s.knows[p] || {}, unseen, deckCount: s.deck.length, tokens: s.tokens, need: need(s), round: s.round, reveal: s.reveal || null, history: s.history, last: L2, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Love Letter', minPlayers: 2, maxPlayers: 4, options: [{ id: 'length', label: 'Length', choices: ['Standard', 'Short (3 tokens)'], default: 'Standard' }], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Love Letter round ${s.round + 1}: ${s.players.map((p) => `${p} ${s.tokens[p]}♥`).join(', ')}`), turnMessage: () => 'Your turn in Love Letter.', finalScores: (s) => ({ scores: { ...s.tokens }, lowWins: false }), NAMES };
