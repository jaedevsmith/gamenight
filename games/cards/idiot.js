'use strict';
// Idiot, 2 to 5 players. Three face-down cards, three face-up on top, three in hand. Before play you can
// swap hand cards with your face-up cards. Play one or more cards of a rank equal to or higher than the
// top of the pile (aces high), then refill to three from the deck. 2s go on anything and anything goes
// on a 2. A 10 (or four of a rank in a row) burns the pile and you play again. Can't play? Pick up the
// pile. With your hand and the deck empty, play your face-up cards, then your face-down cards blind.
// Empty everything to get out. The last player holding cards is the Idiot.
const L = require('../lib');

function create(players) {
  if (players.length < 2 || players.length > 5) throw new Error('Idiot is for 2 to 5 players.');
  const d = L.shuffle(L.deck()); const s = { type: 'idiot', players: [...players], down: {}, up: {}, hands: {}, deck: null, pile: [], burned: 0, phase: 'swap', ready: {}, out: [], turn: L.rand(players.length), moveNo: 0, last: null, status: 'active', winners: [], log: ['Swap any hand cards with your face-up cards, then tap Ready.'] };
  for (const p of players) { s.down[p] = d.splice(0, 3); s.up[p] = d.splice(0, 3); s.hands[p] = d.splice(0, 3); }
  s.deck = d; return s;
}
const top = (s) => { for (let i = s.pile.length - 1; i >= 0; i--) return s.pile[i]; return null; };
const canGo = (s, c) => { const t = top(s); return !t || c.r === 2 || c.r === 10 || t.r === 2 || c.r >= t.r; };
const source = (s, p) => (s.hands[p].length ? 'hand' : s.up[p].length ? 'up' : s.down[p].length ? 'down' : null);
const holding = (s, p) => s.hands[p].length + s.up[p].length + s.down[p].length;
function nextIn(s, i) { for (let k = 1; k <= s.players.length; k++) { const j = (i + k) % s.players.length; if (!s.out.includes(s.players[j])) return j; } return i; }
function checkOut(s, p) {
  if (holding(s, p) || s.out.includes(p)) return false;
  s.out.push(p); s.log.push(`${p} is out${s.out.length === 1 ? ' first' : ''}!`);
  const left = s.players.filter((q) => !s.out.includes(q));
  if (left.length <= 1) { s.status = 'finished'; s.idiot = left[0] || null; s.winners = [s.out[0]]; s.log.push(`${s.idiot} is the Idiot.`); }
  return true;
}
function afterPlay(s, p, cards) {
  while (s.hands[p].length < 3 && s.deck.length) s.hands[p].push(s.deck.pop());
  const n = s.pile.length; const fourRun = n >= 4 && s.pile.slice(-4).every((c) => c.r === s.pile[n - 1].r);
  const burn = cards[0].r === 10 || fourRun;
  if (burn) { s.burned += s.pile.length; s.pile = []; s.log.push(`${p} burned the pile!`); s.last.burn = true; }
  checkOut(s, p);
  if (s.status !== 'active') return;
  if (burn && !s.out.includes(p)) return; // play again
  s.turn = nextIn(s, s.turn);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.phase === 'swap') {
    if (s.ready[p]) throw new Error("You're ready. Waiting on the others.");
    if (a.type === 'swap') {
      const h = s.hands[p].findIndex((c) => c.id === a.handId); const u = s.up[p].findIndex((c) => c.id === a.upId);
      if (h < 0 || u < 0) throw new Error('Pick a hand card and a face-up card.');
      [s.hands[p][h], s.up[p][u]] = [s.up[p][u], s.hands[p][h]]; s.moveNo++; return;
    }
    if (a.type !== 'ready') throw new Error('Swap cards or tap Ready.');
    s.ready[p] = true; s.moveNo++;
    if (s.players.every((q) => s.ready[q])) { s.phase = 'play'; s.log.push(`${s.players[s.turn]} starts.`); }
    return;
  }
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++;
  if (a.type === 'pickup') {
    if (!s.pile.length) throw new Error('The pile is empty: play something.');
    s.hands[p].push(...s.pile); s.log.push(`${p} picked up ${s.pile.length} card${s.pile.length > 1 ? 's' : ''}.`); s.last = { player: p, picked: s.pile.length }; s.pile = [];
    s.turn = nextIn(s, s.turn); return;
  }
  const src = source(s, p);
  if (a.type === 'blind') {
    if (src !== 'down') throw new Error('Play your hand and face-up cards first.');
    const i = Number(a.index); const c = s.down[p][i]; if (!c) throw new Error('Pick one of your face-down cards.');
    s.down[p].splice(i, 1); s.last = { player: p, cards: [c], blind: true };
    if (!canGo(s, c)) { s.hands[p].push(c, ...s.pile); s.log.push(`${p} flipped a card that didn't go and picked up the pile.`); s.last.failed = true; s.pile = []; s.turn = nextIn(s, s.turn); return; }
    s.pile.push(c); s.log.push(`${p} flipped a card blind.`); return afterPlay(s, p, [c]);
  }
  if (a.type !== 'play') throw new Error('Play cards or pick up the pile.');
  if (src === 'down') throw new Error('Pick a face-down card to flip.');
  const from = src === 'hand' ? s.hands[p] : s.up[p];
  const ids = a.cardIds || []; const cards = ids.map((id) => from.find((c) => c.id === id));
  if (!cards.length || cards.some((c) => !c) || new Set(ids).size !== ids.length) throw new Error(src === 'up' ? 'Play from your face-up cards now.' : 'Pick cards from your hand.');
  if (!cards.every((c) => c.r === cards[0].r)) throw new Error('Play cards of one rank.');
  if (!canGo(s, cards[0])) throw new Error('Play the same or higher, a 2, or a 10, or pick up.');
  const left = from.filter((c) => !cards.includes(c));
  if (src === 'hand') s.hands[p] = left; else s.up[p] = left;
  s.pile.push(...cards); s.last = { player: p, cards }; s.log.push(`${p} played ${cards.length > 1 ? `${cards.length} ` : 'a '}${L.RANK_NAME ? (L.RANK_NAME[cards[0].r] || cards[0].r) : cards[0].r}${cards.length > 1 ? 's' : ''}.`);
  afterPlay(s, p, cards);
}
const waitingOn = (s) => (s.status !== 'active' ? [] : s.phase === 'swap' ? s.players.filter((p) => !s.ready[p]) : [s.players[s.turn]]);
function view(s, p) {
  const mine = s.status === 'active' && s.phase === 'play' && s.players[s.turn] === p;
  const src = source(s, p);
  const pool = src === 'hand' ? s.hands[p] : src === 'up' ? s.up[p] : [];
  return { type: 'idiot', players: s.players, phase: s.phase, ready: s.ready, turn: s.phase === 'play' ? waitingOn(s)[0] || null : null, waitingOn: waitingOn(s), hand: s.hands[p] || [], up: s.up, downCounts: Object.fromEntries(s.players.map((q) => [q, s.down[q].length])), source: src, pile: s.pile.slice(-6), pileCount: s.pile.length, top: top(s), deckCount: s.deck.length, burned: s.burned, playable: mine ? pool.filter((c) => canGo(s, c)).map((c) => c.id) : [], handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), out: s.out, idiot: s.idiot || null, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Idiot', minPlayers: 2, maxPlayers: 5, create, move, view, waitingOn, currentPlayer: (s) => (s.phase === 'play' ? waitingOn(s)[0] || null : null), summary: (s) => (s.status === 'finished' ? `Finished. ${s.out[0]} went out first; ${s.idiot} is the Idiot.` : `Idiot: ${s.players.map((p) => `${p} ${holding(s, p)}`).join(', ')}`), turnMessage: (s) => (s.phase === 'swap' ? 'Swap your cards in Idiot.' : 'Your turn in Idiot.'), finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.out.includes(p) ? s.players.length - s.out.indexOf(p) : 0])), lowWins: false }) };
