'use strict';
// Two solo dungeon card games, played as races (same deck order for everyone, best score wins):
//   Scoundrel — fight down a 44-card dungeon with weapons and potions.
//   Dungeon Bounty — catch the twelve outlaws hiding in the mine with tools, snares and grit.
const { makeRace, shuffle } = require('./core');
const val = (c) => (c.r === 1 ? 14 : c.r);
function deck() { const d = []; let id = 0; for (const s of ['S', 'H', 'D', 'C']) for (let r = 1; r <= 13; r++) d.push({ id: id++, r, s }); return d; }

// ---------- Scoundrel ----------
// Clubs and spades are monsters (2-10, J 11, Q 12, K 13, A 14); diamonds 2-10 are weapons; hearts 2-10
// are potions. No red faces or red aces.
const scoundrel = {
  type: 'scoundrel', name: 'Scoundrel',
  rules: ['The dungeon is 44 cards. Clubs and spades are monsters worth their rank (jack 11, queen 12, king 13, ace 14). Diamonds are weapons, hearts are potions. You start with 20 health.', 'Each room is four cards. Play three of them in any order; the fourth stays and starts the next room. Or run from the room (all four go to the bottom) — but never twice in a row.', 'Weapon: equip it (your old one is thrown away). Monster: fight it bare-handed (lose its full value) or with your weapon (lose only what\'s more than the weapon). Once a weapon kills a monster, it can only be used on smaller monsters than the last one it killed.', 'Potion: heal by its value, up to 20 — but only one potion per room works; a second is wasted.', 'Clear the dungeon to win: your score is your health. Die and your score is minus the monsters left. Highest score wins.'],
  init(rand) { const d = shuffle(deck().filter((c) => !((c.s === 'H' || c.s === 'D') && (c.r === 1 || c.r > 10))), rand); const b = { deck: d, room: [], hp: 20, weapon: null, lastKill: null, ranLast: false, potionUsed: false, played: 0, dead: false, lastPotion: 0 }; scDeal(b); return b; },
  move(b, a) {
    if (a.type === 'avoid') {
      if (b.ranLast) throw new Error('You ran from the last room — you can\'t run twice in a row.');
      if (b.played) throw new Error('You\'ve already started this room.');
      b.deck.push(...b.room); b.room = []; b.ranLast = true; b.potionUsed = false; scDeal(b); return;
    }
    if (a.type !== 'play') throw new Error('Play a card or run.');
    const i = b.room.findIndex((c) => c.id === Number(a.card)); if (i < 0) throw new Error('Pick a card in the room.');
    const c = b.room[i]; b.lastPotion = 0;
    if (c.s === 'D') { b.weapon = c; b.lastKill = null; }
    else if (c.s === 'H') { if (!b.potionUsed) { b.hp = Math.min(20, b.hp + c.r); b.potionUsed = true; b.lastPotion = c.r; } }
    else {
      const m = val(c); const useW = !a.bare && b.weapon && (b.lastKill === null || m < b.lastKill);
      if (!a.bare && b.weapon && !useW) throw new Error(`Your weapon can only take monsters smaller than ${b.lastKill}. Fight bare-handed.`);
      b.hp -= useW ? Math.max(0, m - b.weapon.r) : m; if (useW) b.lastKill = m;
    }
    b.room.splice(i, 1); b.played++;
    if (b.hp <= 0) { b.dead = true; return; }
    if (b.played === 3 || !b.deck.length && !b.room.length) { b.played = 0; b.ranLast = false; b.potionUsed = false; scDeal(b); }
  },
  done: (b) => b.dead || (!b.deck.length && !b.room.length),
  score: (b) => (b.dead ? -[...b.deck, ...b.room].filter((c) => c.s === 'C' || c.s === 'S').reduce((s, c) => s + val(c), 0) : b.hp + (b.hp === 20 ? b.lastPotion : 0)),
  scoreText: (b) => (b.dead ? `died (${scoundrel.score(b)})` : scoundrel.done(b) ? `escaped with ${scoundrel.score(b)}` : `${b.hp} health`),
  progress: (b) => `${b.hp}♥ · ${b.deck.length + b.room.length} left`,
  view: (b) => ({ room: b.room, hp: b.hp, weapon: b.weapon, lastKill: b.lastKill, canRun: !b.ranLast && !b.played, played: b.played, potionUsed: b.potionUsed, left: b.deck.length, dead: b.dead }),
};
function scDeal(b) { while (b.room.length < 4 && b.deck.length) b.room.push(b.deck.shift()); }

// ---------- Dungeon Bounty ----------
const BASE = { 11: 7, 12: 10, 13: 13 }; const PTS = { 11: 10, 12: 15, 13: 20 };
const bounty = {
  type: 'dungeon-bounty', name: 'Dungeon Bounty', options: [{ id: 'grit', label: 'Starting grit', choices: ['5', '6'], default: '5' }],
  rules: ['The mine hides twelve outlaws (jacks, queens, kings). Clubs are tools, spades are snares, diamonds are jewels. Your grit (life) starts at 5 and tops out at 10.', 'Each turn two cards turn up. No outlaw: keep one in your pack, leave the other. You carry at most two tools.', 'An outlaw must be faced. It takes jack 7, queen 10, king 13, plus 1 for every outlaw already caught. Your tools count automatically (each only while your grit is at least its number); add any snares you like (used up).', 'A jewel matching a tool\'s number doubles that tool; a snare matching a tool\'s number counts double.', 'Catch it: +1 grit, and the other card is still yours to take or leave. Fall short: pay it off with a card from your pack, or let it go and lose 1 grit. Either way it escapes, taking the other card with it.', 'When the deck runs out, everything left behind (escapees too) is shuffled for a second trip, with outlaws costing double. Zero grit ends your run.', 'Score: jack 10, queen 15, king 20 for each outlaw caught, plus your jewels. 60 is Deputy, 120 Marshal, 200 Legend of the mine.'],
  init(rand, r) {
    const d = shuffle(deck().filter((c) => !(c.s === 'H' && c.r <= 10)), rand);
    const b = { deck: d, pack: [], grit: Number(r.grit) || 5, caught: [], left: [], up: [], trip: 1, over: false, seed: Math.floor(rand() * 2 ** 31) };
    // Three starting cards for the pack (no outlaws: they go back in).
    while (b.pack.length < 3) { const c = b.deck.shift(); if (c.r > 10) b.deck.push(c); else b.pack.push(c); }
    dbTurn(b); return b;
  },
  cost: (b, c) => (BASE[c.r] + b.caught.length) * b.trip,
  tools: (b) => b.pack.filter((c) => c.s === 'C'),
  power(b, snares) {
    const tools = bounty.tools(b).filter((t) => b.grit >= t.r);
    let p = 0; for (const t of tools) p += t.r * (b.pack.some((j) => j.s === 'D' && j.r === t.r) ? 2 : 1);
    for (const s of snares) p += s.r * (tools.some((t) => t.r === s.r) ? 2 : 1);
    return p;
  },
  move(b, a) {
    const out = b.up.find((c) => c.r > 10);
    if (out) {
      if (a.type === 'face') {
        const ids = (a.snares || []).map(Number); const snares = b.pack.filter((c) => c.s === 'S' && ids.includes(c.id));
        if (bounty.power(b, snares) < bounty.cost(b, out)) throw new Error(`Not enough: you need ${bounty.cost(b, out)}. Add snares, pay it off, or let it go.`);
        b.pack = b.pack.filter((c) => !snares.includes(c)); b.left.push(...snares); b.caught.push(out); b.grit = Math.min(10, b.grit + 1); b.up = b.up.filter((c) => c !== out);
        if (!b.up.length) dbTurn(b); return;
      }
      if (a.type === 'payoff' || a.type === 'letgo') {
        if (a.type === 'payoff') { const k = b.pack.findIndex((c) => c.id === Number(a.card)); if (k < 0) throw new Error('Pick a card from your pack.'); b.left.push(...b.pack.splice(k, 1)); }
        else { b.grit--; if (b.grit <= 0) { b.over = true; return; } }
        b.left.push(...b.up); b.up = []; dbTurn(b); return;
      }
      throw new Error('Face the outlaw, pay it off, or let it go.');
    }
    if (a.type === 'keep') {
      const c = b.up.find((x) => x.id === Number(a.card)); if (!c) throw new Error('Pick one of the cards.');
      if (c.s === 'C' && bounty.tools(b).length >= 2) { const k = b.pack.findIndex((x) => x.id === Number(a.drop) && x.s === 'C'); if (k < 0) throw new Error('You can carry only two tools — pick one to leave behind.'); b.left.push(...b.pack.splice(k, 1)); }
      b.pack.push(c); b.left.push(...b.up.filter((x) => x !== c)); b.up = []; dbTurn(b); return;
    }
    if (a.type === 'leave') { if (b.up.length !== 1) throw new Error('Keep one of the two.'); b.left.push(...b.up); b.up = []; dbTurn(b); return; }
    throw new Error('Keep a card.');
  },
  done: (b) => b.over,
  score: (b) => b.caught.reduce((s, c) => s + PTS[c.r], 0) + b.pack.filter((c) => c.s === 'D').reduce((s, c) => s + c.r, 0),
  scoreText: (b) => { const s = bounty.score(b); return `${s} points, ${b.caught.length} caught${s >= 200 ? ' — Legend of the mine' : s >= 120 ? ' — Marshal' : s >= 60 ? ' — Deputy' : ''}`; },
  progress: (b) => `${bounty.score(b)} pts · ${b.grit} grit`,
  view: (b) => ({ up: b.up, pack: b.pack, grit: b.grit, caught: b.caught, deck: b.deck.length, trip: b.trip, cost: b.up.find((c) => c.r > 10) ? bounty.cost(b, b.up.find((c) => c.r > 10)) : null, power: bounty.power(b, []), score: bounty.score(b) }),
};
function dbTurn(b) {
  if (b.over) return;
  if (b.deck.length < 2) {
    if (b.trip === 2) { b.over = true; return; }
    const { rngFrom } = require('./core'); b.deck.push(...b.left); b.left = []; shuffle(b.deck, rngFrom(b.seed)); b.trip = 2;
    if (b.deck.length < 2) { b.over = true; return; }
  }
  b.up = [b.deck.shift(), b.deck.shift()];
  // Two outlaws at once: face them one at a time, the second waits on top of the deck.
  if (b.up[0].r > 10 && b.up[1].r > 10) b.deck.unshift(b.up.pop());
}

const ALL = [scoundrel, bounty];
module.exports = Object.fromEntries(ALL.map((g) => [g.type, makeRace({
  type: g.type, name: g.name, noun: 'dungeon', options: g.options || [], giveUpWord: 'stopped', lowerMovesBreakTies: false,
  init: g.init, move: g.move, done: g.done, score: g.score, scoreText: g.scoreText, progress: g.progress,
  view: (b, r, over) => ({ game: g.type, rules: g.rules, ...g.view(b, r, over) }),
})]));
module.exports._specs = { scoundrel, 'dungeon-bounty': bounty };
