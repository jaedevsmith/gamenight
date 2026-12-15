'use strict';
// King of Tokyo, 2 to 6 monsters. Everyone starts with 10 health, 0 stars, 0 energy.
// On your turn roll six dice up to three times, keeping any between rolls. Then they count:
//   1 / 2 / 3: three of a kind scores that many stars (+1 per extra die). ❤️: heal 1 (not in Tokyo, max 10).
//   ⚡: 1 energy each. 👊: 1 damage each — to the monster in Tokyo if you're outside, or to everyone
//   outside if you're in Tokyo.
// A monster in Tokyo that takes damage may leave, and the attacker moves in. If Tokyo is empty after your
// roll, you move in (+1 star). Start your turn in Tokyo: +2 stars. You can't heal in Tokyo.
// Then spend energy on power cards (three are for sale; 2 energy sweeps them for new ones).
// First to 20 stars, or the last monster standing, wins.
const L = require('../lib');
const FACES = ['1', '2', '3', 'claw', 'heart', 'energy'];
const CARDS = [
  { id: 'heal', name: 'Heal', cost: 3, keep: false, text: 'Heal 2.' },
  { id: 'fire', name: 'Fire Blast', cost: 3, keep: false, text: '2 damage to every other monster.' },
  { id: 'apartment', name: 'Apartment Building', cost: 5, keep: false, text: '+3 stars.' },
  { id: 'train', name: 'Commuter Train', cost: 4, keep: false, text: '+2 stars.' },
  { id: 'skyscraper', name: 'Skyscraper', cost: 6, keep: false, text: '+4 stars.' },
  { id: 'energize', name: 'Energize', cost: 8, keep: false, text: '+9 energy.' },
  { id: 'head', name: 'Extra Head', cost: 7, keep: true, text: 'Roll one more die.' },
  { id: 'armor', name: 'Armor Plating', cost: 4, keep: true, text: 'Ignore damage of exactly 1.' },
  { id: 'acid', name: 'Acid Attack', cost: 6, keep: true, text: 'Deal 1 extra damage when you attack.' },
  { id: 'regen', name: 'Regeneration', cost: 4, keep: true, text: 'Heal 1 extra whenever you heal.' },
  { id: 'friend', name: 'Friend of Children', cost: 3, keep: true, text: '+1 energy whenever you gain energy.' },
  { id: 'brain', name: 'Giant Brain', cost: 5, keep: true, text: 'One extra reroll each turn.' },
  { id: 'bigger', name: 'Even Bigger', cost: 4, keep: true, text: '+2 maximum health; heal 2 now.' },
  { id: 'alien', name: 'Alien Metabolism', cost: 3, keep: true, text: 'Cards cost you 1 less energy.' },
];
function shopDeck() { const d = []; for (const c of CARDS) for (let i = 0; i < (c.keep ? 1 : 2); i++) d.push(c.id); return L.shuffle(d); }
const card = (id) => CARDS.find((c) => c.id === id);
const has = (s, p, id) => s.mon[p].cards.includes(id);
const maxHp = (s, p) => 10 + (has(s, p, 'bigger') ? 2 : 0);
const alive = (s) => s.players.filter((p) => s.mon[p].hp > 0);

function create(players) {
  if (players.length < 2 || players.length > 6) throw new Error('King of Tokyo is for 2 to 6 players.');
  const deck = shopDeck();
  const s = { type: 'king-of-tokyo', players: [...players], mon: Object.fromEntries(players.map((p) => [p, { hp: 10, vp: 0, en: 0, cards: [] }])), tokyo: null, deck, shop: deck.splice(0, 3), turn: 0, moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  startTurn(s); return s;
}
function startTurn(s) {
  const p = s.players[s.turn];
  s.phase = 'roll'; s.dice = []; s.kept = []; s.rolls = 0; s.maxRolls = 3 + (has(s, p, 'brain') ? 1 : 0); s.pendingYield = null; s.attacker = null;
  if (s.tokyo === p) { s.mon[p].vp += 2; s.log.push(`${p} starts in Tokyo: +2 stars.`); checkEnd(s); }
}
function checkEnd(s) {
  if (s.status !== 'active') return true;
  const live = alive(s);
  const win = s.players.find((p) => s.mon[p].hp > 0 && s.mon[p].vp >= 20);
  if (win || live.length <= 1) { s.status = 'finished'; s.winners = win ? [win] : live; s.log.push(`${s.winners[0] || 'Nobody'} is the King of Tokyo!`); return true; }
  return false;
}
function damage(s, p, n, from) {
  if (n <= 0 || s.mon[p].hp <= 0) return 0;
  if (n === 1 && has(s, p, 'armor')) return 0;
  s.mon[p].hp = Math.max(0, s.mon[p].hp - n);
  if (s.mon[p].hp === 0) { s.log.push(`${p} is knocked out!`); if (s.tokyo === p) s.tokyo = null; }
  void from; return n;
}
function gainEnergy(s, p, n) { if (n > 0) s.mon[p].en += n + (has(s, p, 'friend') ? 1 : 0); }
function heal(s, p, n) { if (n > 0) s.mon[p].hp = Math.min(maxHp(s, p), s.mon[p].hp + n + (has(s, p, 'regen') ? 1 : 0)); }
function resolve(s) {
  const p = s.players[s.turn]; const m = s.mon[p]; const d = s.dice; const cnt = (f) => d.filter((x) => x === f).length;
  let stars = 0; for (const n of ['1', '2', '3']) { const k = cnt(n); if (k >= 3) stars += Number(n) + (k - 3); }
  m.vp += stars;
  gainEnergy(s, p, cnt('energy'));
  if (s.tokyo !== p) heal(s, p, cnt('heart'));
  let claws = cnt('claw'); if (claws && has(s, p, 'acid')) claws++;
  const notes = [stars ? `+${stars}★` : '', cnt('energy') ? `+${cnt('energy')}⚡` : '', cnt('heart') && s.tokyo !== p ? `heals ${cnt('heart')}` : '', claws ? `${claws} 👊` : ''].filter(Boolean);
  s.log.push(`${p}: ${notes.join(', ') || 'nothing'}.`); s.last = { player: p, dice: d.slice(), stars, claws };
  s.phase = 'resolved';
  if (claws) {
    if (s.tokyo === p) { for (const q of alive(s)) if (q !== p) damage(s, q, claws, p); }
    else if (s.tokyo) {
      const t = s.tokyo; const hurt = damage(s, t, claws, p);
      if (hurt && s.mon[t].hp > 0) { s.pendingYield = t; s.attacker = p; s.phase = 'yield'; if (checkEnd(s)) return; return; }
    }
  }
  if (checkEnd(s)) return;
  afterAttack(s);
}
function afterAttack(s) {
  const p = s.players[s.turn];
  if (!s.tokyo && s.mon[p].hp > 0) { s.tokyo = p; s.mon[p].vp += 1; s.log.push(`${p} moves into Tokyo: +1 star.`); }
  if (checkEnd(s)) return;
  s.phase = 'buy';
}
function endTurn(s) {
  let i = s.turn; for (let k = 1; k <= s.players.length; k++) { i = (s.turn + k) % s.players.length; if (s.mon[s.players[i]].hp > 0) break; }
  s.turn = i; startTurn(s);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  s.moveNo++;
  if (s.phase === 'yield') {
    if (p !== s.pendingYield) throw new Error(`Waiting on ${s.pendingYield} to decide about Tokyo.`);
    if (a.type === 'yield') { s.log.push(`${p} leaves Tokyo.`); s.tokyo = null; } else if (a.type !== 'stay') throw new Error('Stay in Tokyo or leave.');
    else s.log.push(`${p} stays in Tokyo.`);
    s.pendingYield = null; return afterAttack(s);
  }
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  const me = s.mon[p];
  if (s.phase === 'roll') {
    if (a.type === 'roll') {
      if (s.rolls >= s.maxRolls) throw new Error('No rolls left.');
      const n = 6 + (has(s, p, 'head') ? 1 : 0);
      const keep = s.rolls ? (a.keep || []).map(Number).filter((i) => i >= 0 && i < s.dice.length) : [];
      s.dice = Array.from({ length: n }, (_, i) => (keep.includes(i) ? s.dice[i] : FACES[Math.floor(Math.random() * 6)]));
      s.rolls++; s.last = { player: p, rolling: true };
      if (s.rolls >= s.maxRolls) resolve(s);
      return;
    }
    if (a.type === 'resolve') { if (!s.rolls) throw new Error('Roll first.'); return resolve(s); }
    throw new Error('Roll or keep what you have.');
  }
  if (s.phase === 'buy') {
    if (a.type === 'end') return endTurn(s);
    if (a.type === 'sweep') { if (me.en < 2) throw new Error('Sweeping costs 2 energy.'); me.en -= 2; s.deck.push(...s.shop); s.deck = L.shuffle(s.deck); s.shop = s.deck.splice(0, 3); s.log.push(`${p} swept the cards.`); return; }
    if (a.type !== 'buy') throw new Error('Buy a card, sweep, or end your turn.');
    const id = s.shop[Number(a.slot)]; if (!id) throw new Error('Pick a card for sale.');
    const c = card(id); const cost = Math.max(0, c.cost - (has(s, p, 'alien') ? 1 : 0)); if (me.en < cost) throw new Error(`${c.name} costs ${cost} energy.`);
    me.en -= cost; s.shop.splice(Number(a.slot), 1); if (!s.deck.length) s.deck = shopDeck(); s.shop.push(s.deck.pop());
    s.log.push(`${p} bought ${c.name}.`);
    if (c.keep) { me.cards.push(id); if (id === 'bigger') heal(s, p, 2); }
    else if (id === 'heal') heal(s, p, 2);
    else if (id === 'fire') { for (const q of alive(s)) if (q !== p) damage(s, q, 2, p); }
    else if (id === 'apartment') me.vp += 3; else if (id === 'train') me.vp += 2; else if (id === 'skyscraper') me.vp += 4; else if (id === 'energize') me.en += 9;
    checkEnd(s); return;
  }
  throw new Error('Not now.');
}
function waitingOn(s) { if (s.status !== 'active') return []; if (s.phase === 'yield') return [s.pendingYield]; return [s.players[s.turn]]; }
function view(s, p) {
  return { type: s.type, players: s.players, mon: s.mon, maxHp: Object.fromEntries(s.players.map((q) => [q, maxHp(s, q)])), tokyo: s.tokyo, turn: s.players[s.turn], waitingOn: waitingOn(s), phase: s.phase, dice: s.dice, rolls: s.rolls, maxRolls: s.maxRolls, shop: s.shop.map((id) => ({ ...card(id), cost: Math.max(0, card(id).cost - (s.mon[p] && has(s, p, 'alien') ? 1 : 0)) })), cards: CARDS, attacker: s.attacker, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-10) };
}
module.exports = { name: 'King of Tokyo', minPlayers: 2, maxPlayers: 6, create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `King of Tokyo: ${s.players.map((p) => `${p} ${s.mon[p].vp}★ ${s.mon[p].hp}♥`).join(', ')}`), turnMessage: (s) => (s.phase === 'yield' ? 'Stay in Tokyo or leave?' : 'Your turn in King of Tokyo.'), finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.mon[p].vp + (s.mon[p].hp > 0 ? 100 : 0)])), lowWins: false }), CARDS };
