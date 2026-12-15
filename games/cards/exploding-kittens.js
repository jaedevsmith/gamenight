'use strict';
// Exploding Kittens, 2 to 5 players. Play as many cards as you like, then end your turn by drawing.
// Draw an Exploding Kitten and you're out, unless you play a Defuse and slip the kitten back into the
// deck wherever you like. Last player alive wins.
//   Attack: end your turn without drawing; the next player takes two turns (stacks).
//   Skip: end one turn without drawing. Favor: someone gives you a card of their choice.
//   Shuffle: shuffle the deck. See the Future: peek at the top three cards.
//   Two matching cat cards: steal a random card from someone.
//   Nope: stop any action except a Defuse or Exploding Kitten. A Nope can be Noped.
// After an action is played, the other players get a chance to Nope it.
const L = require('../lib');
const CATS = ['Tacocat', 'Cattermelon', 'Hairy Potato Cat', 'Beard Cat', 'Rainbow-Ralphing Cat'];
const COUNTS = { attack: 4, skip: 4, favor: 4, shuffle: 4, future: 5, nope: 5 };
const NOPE_MODES = ['Only players holding a Nope (faster)', 'Everyone answers (keeps Nopes secret)'];

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 5) throw new Error('Exploding Kittens is for 2 to 5 players.');
  const mode = NOPE_MODES.includes((opts.rules || {}).nopes) ? opts.rules.nopes : NOPE_MODES[0];
  let id = 0; const d = [];
  for (const [k, n] of Object.entries(COUNTS)) for (let i = 0; i < n; i++) d.push({ id: id++, k });
  for (const c of CATS) for (let i = 0; i < 4; i++) d.push({ id: id++, k: 'cat', cat: c });
  const deck = L.shuffle(d);
  const s = { type: 'exploding-kittens', players: [...players], rules: { nopes: mode }, hands: {}, out: [], turn: L.rand(players.length), turnsLeft: 1, action: null, wait: null, future: {}, moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  for (const p of players) s.hands[p] = [...deck.splice(0, 7), { id: id++, k: 'defuse' }];
  const extraDefuse = players.length <= 3 ? 2 : 6 - players.length;
  for (let i = 0; i < extraDefuse; i++) deck.push({ id: id++, k: 'defuse' });
  for (let i = 0; i < players.length - 1; i++) deck.push({ id: id++, k: 'kitten' });
  s.deck = L.shuffle(deck); return s;
}
const living = (s) => s.players.filter((p) => !s.out.includes(p));
function endTurn(s, skipDraw) {
  void skipDraw;
  s.turnsLeft--;
  if (s.turnsLeft > 0) return;
  let i = s.turn; do { i = (i + 1) % s.players.length; } while (s.out.includes(s.players[i]));
  s.turn = i; s.turnsLeft = s.pendingTurns || 1; s.pendingTurns = 0;
}
function responders(s) {
  const a = s.action; if (!a) return [];
  return living(s).filter((p) => p !== a.lastBy && !(p in a.responses) && (s.rules.nopes === NOPE_MODES[1] || s.hands[p].some((c) => c.k === 'nope')));
}
function openWindow(s) { s.wait = { k: 'nope' }; if (!responders(s).length) resolve(s); }
function resolve(s) {
  const a = s.action; s.wait = null; s.action = null;
  const p = a.by;
  if (a.nopes % 2 === 1) { s.log.push(`The ${a.label} was Noped.`); return; }
  if (a.k === 'attack') { s.pendingTurns = (s.turnsLeft > 1 ? s.turnsLeft - 1 : 0) + 2; s.turnsLeft = 1; s.log.push(`${p} attacks: the next player takes ${s.pendingTurns} turns.`); endTurn(s); return; }
  if (a.k === 'skip') { s.log.push(`${p} skips a turn.`); endTurn(s); return; }
  if (a.k === 'shuffle') { s.deck = L.shuffle(s.deck); s.future = {}; s.log.push(`${p} shuffled the deck.`); return; }
  if (a.k === 'future') { s.future = { [p]: s.deck.slice(-3).reverse() }; s.log.push(`${p} looked at the top three cards.`); return; }
  if (a.k === 'favor') { if (s.out.includes(a.target) || !s.hands[a.target].length) { s.log.push(`${a.target} has nothing to give.`); return; } s.wait = { k: 'favor', p: a.target, to: p }; return; }
  if (a.k === 'cat') {
    const h = s.hands[a.target]; if (!h.length) { s.log.push(`${a.target} has nothing to steal.`); return; }
    const c = h.splice(Math.floor(Math.random() * h.length), 1)[0]; s.hands[p].push(c); s.last = { player: p, stole: a.target };
    s.log.push(`${p} stole a card from ${a.target}.`); s.stolen = { by: p, from: a.target, card: c }; return;
  }
}
function draw(s, p) {
  const c = s.deck.pop(); s.future = {};
  if (c.k !== 'kitten') { s.hands[p].push(c); s.log.push(`${p} drew a card.`); s.last = { player: p, drew: true }; s.drew = { by: p, card: c }; endTurn(s); return; }
  s.log.push(`${p} drew an Exploding Kitten!`); s.last = { player: p, kitten: true };
  const d = s.hands[p].findIndex((x) => x.k === 'defuse');
  if (d < 0) {
    s.out.push(p); s.log.push(`${p} exploded!`); s.hands[p] = [];
    const left = living(s);
    if (left.length === 1) { s.status = 'finished'; s.winners = left; s.log.push(`${left[0]} is the last one standing!`); return; }
    s.turnsLeft = 1; endTurn(s); return;
  }
  s.hands[p].splice(d, 1); s.kitten = c; s.wait = { k: 'defuse', p }; s.log.push(`${p} defused it.`);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  s.moveNo++;
  if (s.wait && s.wait.k === 'defuse') {
    if (s.wait.p !== p || a.type !== 'insert') throw new Error(`Waiting on ${s.wait.p} to hide the kitten.`);
    const n = s.deck.length; const pos = Math.max(0, Math.min(n, Number(a.depth) || 0));
    s.deck.splice(n - pos, 0, s.kitten); s.kitten = null; s.wait = null; s.log.push(`${p} slipped the kitten back into the deck.`);
    endTurn(s); return;
  }
  if (s.wait && s.wait.k === 'favor') {
    if (s.wait.p !== p || a.type !== 'give') throw new Error(`Waiting on ${s.wait.p} to give a card.`);
    const i = s.hands[p].findIndex((c) => c.id === a.cardId); if (i < 0) throw new Error('Pick a card from your hand.');
    const [c] = s.hands[p].splice(i, 1); s.hands[s.wait.to].push(c); s.log.push(`${p} gave ${s.wait.to} a card.`); s.given = { by: p, to: s.wait.to, card: c }; s.wait = null; return;
  }
  if (s.wait && s.wait.k === 'nope') {
    if (!responders(s).includes(p)) throw new Error("You don't need to answer this.");
    const act = s.action;
    if (a.type === 'nope') {
      const i = s.hands[p].findIndex((c) => c.k === 'nope'); if (i < 0) throw new Error("You don't have a Nope.");
      s.hands[p].splice(i, 1); act.nopes++; act.lastBy = p; act.responses = {}; s.log.push(`${p}: Nope!`); s.last = { player: p, nope: true };
      if (!responders(s).length) resolve(s);
      return;
    }
    if (a.type !== 'allow') throw new Error('Nope or let it happen.');
    act.responses[p] = true; if (!responders(s).length) resolve(s); return;
  }
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  if (a.type === 'draw') return draw(s, p);
  if (a.type !== 'play') throw new Error('Play a card or draw.');
  const ids = a.cardIds || []; const cards = ids.map((id) => s.hands[p].find((c) => c.id === id));
  if (!cards.length || cards.some((c) => !c) || new Set(ids).size !== ids.length) throw new Error('Pick cards from your hand.');
  let k; let label;
  if (cards.length === 2 && cards.every((c) => c.k === 'cat' && c.cat === cards[0].cat)) { k = 'cat'; label = `pair of ${cards[0].cat}s`; }
  else if (cards.length === 1 && COUNTS[cards[0].k] && cards[0].k !== 'nope') { k = cards[0].k; label = { attack: 'Attack', skip: 'Skip', favor: 'Favor', shuffle: 'Shuffle', future: 'See the Future' }[k]; }
  else throw new Error('Play one action card, or two matching cats.');
  let target = null;
  if (k === 'cat' || k === 'favor') { target = a.target; if (!living(s).includes(target) || target === p) throw new Error('Pick another player.'); }
  s.hands[p] = s.hands[p].filter((c) => !cards.includes(c));
  s.action = { k, by: p, target, label, nopes: 0, lastBy: p, responses: {} }; s.last = { player: p, played: k, target, label };
  s.log.push(`${p} played ${k === 'cat' ? 'a' : 'the'} ${label}${target ? ` on ${target}` : ''}.`);
  s.stolen = null; s.given = null;
  openWindow(s);
}
function waitingOn(s) {
  if (s.status !== 'active') return [];
  if (s.wait) return s.wait.k === 'nope' ? responders(s) : [s.wait.p];
  return [s.players[s.turn]];
}
function view(s, p) {
  const a = s.action;
  return {
    type: s.type, players: s.players, rules: s.rules, turn: s.players[s.turn], turnsLeft: s.turnsLeft, waitingOn: waitingOn(s), hand: s.hands[p] || [],
    handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), out: s.out, deckCount: s.deck.length,
    kittensLeft: s.deck.filter((c) => c.k === 'kitten').length, wait: s.wait ? { ...s.wait } : null,
    action: a ? { k: a.k, by: a.by, target: a.target, label: a.label, nopes: a.nopes, lastBy: a.lastBy } : null,
    canNope: s.wait && s.wait.k === 'nope' && responders(s).includes(p) && s.hands[p].some((c) => c.k === 'nope'),
    future: s.future[p] || null,
    stolen: s.stolen && (s.stolen.by === p || s.stolen.from === p) ? s.stolen : null,
    given: s.given && (s.given.by === p || s.given.to === p) ? s.given : null,
    drew: s.drew && s.drew.by === p ? s.drew.card : null,
    last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-10),
  };
}
module.exports = { name: 'Exploding Kittens', minPlayers: 2, maxPlayers: 5, options: [{ id: 'nopes', label: 'Nope chances', choices: NOPE_MODES, default: NOPE_MODES[0] }], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} survived.` : `Exploding Kittens: ${s.deck.length} cards left, ${living(s).length} players alive`), turnMessage: (s) => (s.wait && s.wait.k === 'nope' ? 'Nope or allow in Exploding Kittens.' : 'Your move in Exploding Kittens.'), finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.out.includes(p) ? s.out.indexOf(p) : s.players.length])), lowWins: false }), CATS };
