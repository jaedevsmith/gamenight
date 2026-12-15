'use strict';
// Clank!, 2-4 players: a deck-building dash into a dragon's dungeon. Each turn play your five cards for
// skill (buy new cards from the dungeon row), boots (move), swords (fight monsters and fight past monster
// tunnels) — and clank, noise that puts your cubes on the table. When a dragon card shows up in the row
// (and on every countdown turn), the dragon attacks: all clank goes into the bag and cubes are drawn;
// each of yours is a point of damage. Grab one artifact and get back out. Ten damage and you're down —
// above ground you keep your points, below you lose them. When the first player is out, everyone else
// has four more turns. Score: artifact + gold + card points (+20 for escaping with an artifact).
// This is a streamlined version: no keys, crystal caves, secrets or market.
const crypto = require('crypto');
const ri = (n) => crypto.randomInt(n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// [name, cost, {skill, boots, swords, clank, gold, draw, heal, points}, dragon?, monster: [swords, reward]]
const C = (name, cost, fx, extra = {}) => ({ name, cost, ...fx, ...extra });
const START = [...Array(6).fill(C('Burgle', 0, { skill: 1 })), ...Array(2).fill(C('Stumble', 0, { clank: 1, skill: 1 })), C('Sidestep', 0, { boots: 1 }), C('Scramble', 0, { skill: 1, boots: 1 })];
const DUNGEON = [
  ...Array(3).fill(C('Explorer', 3, { skill: 2, boots: 1 })), ...Array(3).fill(C('Mercenary', 2, { skill: 2, swords: 1 })), ...Array(2).fill(C('Dead Run', 3, { boots: 2 })),
  ...Array(2).fill(C('Treasure Hunter', 3, { skill: 2, gold: 1 })), ...Array(2).fill(C('Elven Cloak', 4, { boots: 1, clank: -2 })), ...Array(2).fill(C('Silver Spear', 3, { swords: 2 }, { points: 1 })),
  ...Array(2).fill(C('Brilliance', 6, { draw: 3 })), ...Array(2).fill(C('Pickaxe', 4, { swords: 2, skill: 1 })), ...Array(2).fill(C('Lucky Coin', 1, { skill: 1, gold: 1 }, { points: 1 })),
  ...Array(2).fill(C('Archmage', 5, { skill: 3, draw: 1 }, { points: 2 })), ...Array(2).fill(C('Healing Draught', 3, { heal: 2, skill: 1 })), ...Array(2).fill(C('Boots of Swiftness', 5, { boots: 3 }, { points: 1 })),
  ...Array(2).fill(C('Loud Brute', 2, { swords: 3, clank: 2 })), ...Array(2).fill(C('Treasure Map', 4, { gold: 3 }, { dragon: true })), ...Array(2).fill(C('Rebel Scout', 3, { boots: 2, skill: 1 }, { dragon: true })),
  ...Array(2).fill(C('Dragon Shrine', 5, { gold: 2, skill: 2 }, { dragon: true, points: 2 })), C('Crown Jewel', 7, { gold: 2 }, { points: 7 }), C('Master Burglar', 6, { skill: 3, boots: 1 }, { points: 3 }),
  ...Array(3).fill(C('Goblin', 0, {}, { monster: [2, { gold: 3 }] })), ...Array(2).fill(C('Cave Troll', 0, {}, { monster: [4, { gold: 4, skill: 1 }], dragon: true })), ...Array(2).fill(C('Kobold', 0, {}, { monster: [1, { skill: 1 }] })), C('Ogre', 0, {}, { monster: [5, { gold: 7 }] }),
];
// The dungeon: room 0 is the entrance; deeper rooms hold artifacts. Tunnels: [a, b, kind] kind: '' | 'steep' (2 boots) | 'monster' (1 sword or 1 damage).
const ROOMS = [{ name: 'Entrance', depth: 0, x: 50, y: 6 }, { name: 'Gatehouse', depth: 1, x: 22, y: 20 }, { name: 'Long Hall', depth: 1, x: 50, y: 20 }, { name: 'Bat Roost', depth: 1, x: 78, y: 20 },
  { name: 'Mushroom Grove', depth: 2, x: 10, y: 36, gold: 2 }, { name: 'Armory', depth: 2, x: 34, y: 36, gold: 2 }, { name: 'Well', depth: 2, x: 58, y: 36, heal: 1 }, { name: 'Chapel', depth: 2, x: 84, y: 36, heal: 2 },
  { name: 'Spider Den', depth: 3, x: 18, y: 54, art: 10 }, { name: 'Flooded Mine', depth: 3, x: 44, y: 54, art: 7 }, { name: 'Library', depth: 3, x: 68, y: 54, art: 15 }, { name: 'Bone Pit', depth: 3, x: 90, y: 54, gold: 2 },
  { name: 'Crystal Vault', depth: 4, x: 28, y: 72, art: 20 }, { name: 'Throne Room', depth: 4, x: 56, y: 72, art: 25 }, { name: 'Dragon\'s Lair', depth: 4, x: 82, y: 72, art: 30 }];
const TUNNELS = [[0, 1, 'steep'], [0, 2, ''], [0, 3, 'steep'], [1, 2, ''], [2, 3, ''], [1, 4, 'steep'], [1, 5, ''], [2, 5, 'monster'], [2, 6, ''], [3, 6, ''], [3, 7, 'monster'], [4, 5, ''], [5, 6, ''], [6, 7, 'steep'], [4, 8, ''], [5, 9, 'monster'], [6, 9, ''], [6, 10, ''], [7, 11, ''], [8, 9, ''], [9, 10, 'steep'], [10, 11, 'monster'], [8, 12, 'monster'], [9, 12, ''], [9, 13, 'steep'], [10, 13, ''], [11, 14, ''], [12, 13, ''], [13, 14, 'monster']];
const RAGE = [2, 2, 3, 3, 4, 4, 5];

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Clank! is for 2 to 4 players.');
  const ps = Object.fromEntries(players.map((p, i) => [p, { deck: shuffle(START.map((c) => ({ ...c }))), hand: [], discard: [], played: [], at: 0, dmg: 0, gold: 0, artifact: null, out: null, pool: { skill: 0, boots: 0, swords: 0 }, clank: i, turnsLeft: null, taken: [] }]));
  const s = { type: 'clank', players: [...players], ps, dungeon: shuffle(DUNGEON.map((c) => ({ ...c }))), row: [], area: Object.fromEntries(players.map((p) => [p, 0])), bag: Array(24).fill('dragon'), rage: 0, arts: ROOMS.map((r) => !!r.art), goldLeft: ROOMS.map((r) => r.gold || 0), turn: 0, countdown: false, status: 'active', winners: [], moveNo: 0, lastAttack: null, log: [`${players[0]} goes first. Later players start with a little clank.`] };
  for (const p of players) { s.area[p] = s.ps[p].clank; draw(s.ps[p], 5); }
  while (s.row.length < 6) { const c = s.dungeon.pop(); if (c.dragon && s.row.length < 6) { s.dungeon.unshift(c); shuffle(s.dungeon); continue; } s.row.push(c); }
  return s;
}
function draw(pl, n) { for (let k = 0; k < n; k++) { if (!pl.deck.length) { pl.deck = shuffle(pl.discard); pl.discard = []; } if (!pl.deck.length) return; pl.hand.push(pl.deck.pop()); } }
const cur = (s) => s.players[s.turn];
const currentPlayer = (s) => (s.status === 'active' ? cur(s) : null);
const say = (s, t) => { s.log.push(t); if (s.log.length > 40) s.log.shift(); };
const tunnelsFrom = (r) => TUNNELS.filter((t) => t[0] === r || t[1] === r).map((t) => ({ to: t[0] === r ? t[1] : t[0], kind: t[2] }));
function attack(s, why) {
  const cubes = []; for (const p of s.players) { if (s.ps[p].out) { s.area[p] = 0; continue; } for (let k = 0; k < s.area[p]; k++) cubes.push(p); s.area[p] = 0; }
  s.bag.push(...cubes); shuffle(s.bag); const n = RAGE[Math.min(s.rage, RAGE.length - 1)] + (s.countdown ? 1 : 0); const drawn = s.bag.splice(0, n);
  const hits = {}; for (const c of drawn) if (c !== 'dragon') hits[c] = (hits[c] || 0) + 1;
  s.bag.push(...drawn.filter((c) => c === 'dragon'));
  for (const [p, h] of Object.entries(hits)) { const pl = s.ps[p]; pl.dmg += h; if (pl.dmg >= 10 && !pl.out) { pl.out = ROOMS[pl.at].depth <= 1 ? 'rescued' : 'lost'; say(s, `${p} is knocked out ${pl.out === 'rescued' ? 'near the surface and is dragged to safety' : 'deep in the dungeon'}!`); if (!s.countdown) startCountdown(s); } }
  s.lastAttack = { why, drawn: drawn.length, hits }; say(s, `The dragon attacks (${why})! ${Object.entries(hits).map(([p, h]) => `${p} −${h}`).join(', ') || 'No one is hurt.'}`);
}
function startCountdown(s) { s.countdown = true; for (const p of s.players) if (!s.ps[p].out) s.ps[p].turnsLeft = 4; say(s, 'Countdown: four more turns for everyone still inside!'); }
function finishIfDone(s) {
  if (!s.players.every((p) => s.ps[p].out)) return false;
  s.status = 'finished'; const sc = Object.fromEntries(s.players.map((p) => [p, score(s, p)])); const top = Math.max(...Object.values(sc));
  s.winners = s.players.filter((p) => sc[p] === top); say(s, `Final: ${s.players.map((p) => `${p} ${sc[p]}`).join(', ')}.`); return true;
}
function score(s, p) {
  const pl = s.ps[p]; if (pl.out === 'lost') return 0;
  const cards = [...pl.deck, ...pl.hand, ...pl.discard, ...pl.played].reduce((n, c) => n + (c.points || 0), 0);
  return pl.gold + cards + (pl.artifact || 0) + (pl.out === 'escaped' && pl.artifact ? 20 : 0);
}
function endTurn(s) {
  const p = cur(s); const pl = s.ps[p];
  pl.discard.push(...pl.played, ...pl.hand); pl.played = []; pl.hand = []; pl.pool = { skill: 0, boots: 0, swords: 0 }; draw(pl, 5);
  let dragon = false; while (s.row.length < 6 && s.dungeon.length) { const c = s.dungeon.pop(); if (c.dragon) dragon = true; s.row.push(c); }
  if (dragon) attack(s, 'a dragon card appeared');
  if (s.countdown) { if (pl.turnsLeft !== null && !pl.out) { pl.turnsLeft--; attack(s, 'countdown'); if (pl.turnsLeft <= 0 && !pl.out) { pl.out = 'lost'; say(s, `${p} didn't make it out in time.`); } } }
  if (finishIfDone(s)) return;
  do { s.turn = (s.turn + 1) % s.players.length; } while (s.ps[cur(s)].out);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (p !== cur(s)) throw new Error(`It's ${cur(s)}'s turn.`);
  const pl = s.ps[p]; s.moveNo++;
  if (a.type === 'play') {
    const i = Number(a.i); const c = pl.hand[i]; if (!c) throw new Error('Pick a card.');
    pl.hand.splice(i, 1); pl.played.push(c);
    for (const k of ['skill', 'boots', 'swords']) pl.pool[k] += c[k] || 0;
    if (c.gold) pl.gold += c.gold; if (c.heal) pl.dmg = Math.max(0, pl.dmg - c.heal); if (c.draw) draw(pl, c.draw);
    if (c.clank) { s.area[p] = Math.max(0, s.area[p] + c.clank); } return;
  }
  if (a.type === 'play-all') { while (pl.hand.length) move(s, p, { type: 'play', i: 0 }); return; }
  if (a.type === 'buy') {
    const i = Number(a.i); const c = s.row[i]; if (!c) throw new Error('Pick a card from the row.');
    if (c.monster) { if (pl.pool.swords < c.monster[0]) throw new Error(`You need ${c.monster[0]} swords.`); pl.pool.swords -= c.monster[0]; s.row.splice(i, 1); const r = c.monster[1]; pl.gold += r.gold || 0; pl.pool.skill += r.skill || 0; say(s, `${p} defeats the ${c.name}.`); return; }
    if (pl.pool.skill < c.cost) throw new Error(`You need ${c.cost} skill.`); pl.pool.skill -= c.cost; s.row.splice(i, 1); pl.discard.push(c); say(s, `${p} buys ${c.name}.`); return;
  }
  if (a.type === 'go') {
    const to = Number(a.to); const t = tunnelsFrom(pl.at).find((x) => x.to === to); if (!t) throw new Error('No tunnel there.');
    const cost = t.kind === 'steep' ? 2 : 1; if (pl.pool.boots < cost) throw new Error(`You need ${cost} boot${cost > 1 ? 's' : ''}.`);
    if (pl.artifact && ROOMS[to].depth > ROOMS[pl.at].depth && false) throw new Error();
    pl.pool.boots -= cost;
    if (t.kind === 'monster') { if (pl.pool.swords >= 1) pl.pool.swords--; else { pl.dmg++; say(s, `${p} takes a hit fighting through the tunnel.`); if (pl.dmg >= 10) { pl.out = ROOMS[pl.at].depth <= 1 ? 'rescued' : 'lost'; if (!s.countdown) startCountdown(s); if (!finishIfDone(s)) endTurn(s); return; } } }
    pl.at = to; const room = ROOMS[to];
    if (s.goldLeft[to]) { pl.gold += s.goldLeft[to]; s.goldLeft[to] = 0; }
    if (room.heal) pl.dmg = Math.max(0, pl.dmg - room.heal);
    if (to === 0 && pl.artifact) { pl.out = 'escaped'; say(s, `${p} escapes with a treasure worth ${pl.artifact}!`); if (!s.countdown) startCountdown(s); if (!finishIfDone(s)) endTurn(s); return; }
    return;
  }
  if (a.type === 'take') {
    const r = pl.at; if (!s.arts[r]) throw new Error('No artifact here.'); if (pl.artifact) throw new Error('You can carry only one artifact.');
    s.arts[r] = false; pl.artifact = ROOMS[r].art; s.rage++; s.area[p] += 2; say(s, `${p} takes the ${ROOMS[r].art}-point artifact from the ${ROOMS[r].name}! The dragon grows angrier.`); return;
  }
  if (a.type === 'leave' && pl.at === 0) { pl.out = pl.artifact ? 'escaped' : 'rescued'; say(s, `${p} leaves the dungeon${pl.artifact ? ' with treasure' : ''}.`); if (!s.countdown) startCountdown(s); if (!finishIfDone(s)) endTurn(s); return; }
  if (a.type === 'end') { if (pl.hand.length) throw new Error('Play all your cards first.'); return endTurn(s); }
  throw new Error('Play cards, buy, move, or end your turn.');
}
function view(s, p) {
  const me = s.players.includes(p) ? p : null; const pl = me && s.ps[me]; const over = s.status !== 'active';
  return {
    type: 'clank', players: s.players, turn: currentPlayer(s), status: s.status, winners: s.winners, moveNo: s.moveNo, rooms: ROOMS.map((r, i) => ({ ...r, art: s.arts[i] ? r.art : null, gold: s.goldLeft[i] })), tunnels: TUNNELS,
    row: s.row, deckLeft: s.dungeon.length, rage: RAGE[Math.min(s.rage, RAGE.length - 1)], bag: s.bag.length, area: s.area, countdown: s.countdown, lastAttack: s.lastAttack,
    hand: me ? pl.hand : [], pool: me ? pl.pool : null, deckCount: me ? pl.deck.length : 0, discardCount: me ? pl.discard.length : 0,
    exits: me ? tunnelsFrom(pl.at) : [],
    seats: Object.fromEntries(s.players.map((q) => { const x = s.ps[q]; return [q, { at: x.at, dmg: x.dmg, gold: x.gold, artifact: x.artifact, out: x.out, turnsLeft: x.turnsLeft, score: over || q === me ? score(s, q) : null }]; })),
    log: s.log.slice(-10),
  };
}
module.exports = {
  name: 'Clank!', minPlayers: 2, maxPlayers: 4, create, move, view, currentPlayer,
  summary: (s) => (s.status === 'finished' ? `${s.winners.join(' and ')} won.` : `${cur(s)}'s turn.`),
  turnMessage: () => 'Your turn in Clank!',
  finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((q) => [q, score(s, q)])), lowWins: false }),
  ROOMS, TUNNELS, tunnelsFrom,
};
