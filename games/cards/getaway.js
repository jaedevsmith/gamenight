'use strict';
// Getaway, 3 to 8 players. The whole deck is dealt. The ace of spades leads the first trick. Follow
// suit if you can. If everyone follows, the trick is thrown away and the highest card leads next. If
// someone can't follow, they play any card and the trick stops there: whoever played the highest card
// of the suit led picks up the whole trick and leads. On the first trick nobody picks up. Play your
// last card without having to pick up and you get away. The last player holding cards loses.
const L = require('../lib');

function create(players) {
  if (players.length < 3 || players.length > 8) throw new Error('Getaway is for 3 to 8 players.');
  const d = L.shuffle(L.deck()); const hands = Object.fromEntries(players.map((p) => [p, []]));
  d.forEach((c, i) => hands[players[i % players.length]].push(c));
  const lead = players.find((p) => hands[p].some((c) => c.r === 14 && c.s === 'S'));
  return { type: 'getaway', players: [...players], hands, turn: players.indexOf(lead), trick: [], first: true, away: [], lastTrick: null, moveNo: 0, last: null, status: 'active', winners: [], log: [`${lead} has the ace of spades and leads.`] };
}
const holding = (s) => s.players.filter((p) => s.hands[p].length);
function nextHolder(s, i) { for (let k = 1; k <= s.players.length; k++) { const j = (i + k) % s.players.length; if (s.hands[s.players[j]].length) return j; } return i; }
function legal(s, p) {
  const h = s.hands[p];
  if (s.first && !s.trick.length) return h.filter((c) => c.r === 14 && c.s === 'S');
  if (!s.trick.length) return h;
  const same = h.filter((c) => c.s === s.trick[0].card.s); return same.length ? same : h;
}
function finishTrick(s, broken) {
  const led = s.trick[0].card.s;
  const top = s.trick.filter((t) => t.card.s === led).reduce((a, b) => (b.card.r > a.card.r ? b : a));
  const pick = broken && !s.first;
  s.lastTrick = { cards: s.trick, taker: pick ? top.p : null, high: top.p };
  if (pick) { s.hands[top.p].push(...s.trick.map((t) => t.card)); s.log.push(`${top.p} picks up ${s.trick.length} card${s.trick.length > 1 ? 's' : ''}.`); }
  else s.log.push(broken ? 'Nobody picks up on the first trick.' : 'Everyone followed: the trick is thrown away.');
  // Anyone who played their last card and didn't pick up gets away.
  for (const t of s.trick) if (!s.hands[t.p].length && !s.away.includes(t.p)) { s.away.push(t.p); s.log.push(`${t.p} got away!`); }
  s.trick = []; s.first = false;
  const left = holding(s);
  if (left.length <= 1) { s.status = 'finished'; s.loser = left[0] || null; s.winners = s.away.length ? [s.away[0]] : []; s.log.push(left.length ? `${left[0]} is left holding cards.` : 'Everyone got away.'); return; }
  const i = s.players.indexOf(top.p);
  s.turn = s.hands[top.p].length ? i : nextHolder(s, i);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  if (a.type !== 'play') throw new Error('Play a card.');
  const c = s.hands[p].find((x) => x.id === a.cardId); if (!c) throw new Error("That card isn't in your hand.");
  if (!legal(s, p).includes(c)) throw new Error(s.first && !s.trick.length ? 'Lead the ace of spades.' : 'Follow suit if you can.');
  s.hands[p] = s.hands[p].filter((x) => x !== c); s.trick.push({ p, card: c }); s.moveNo++; s.last = { player: p, card: c };
  if (!s.trick.length || c.s !== s.trick[0].card.s) {
    if (!s.first) return finishTrick(s, true);
  }
  // Trick complete when everyone who had cards when it started has played.
  const started = s.trick.map((t) => t.p);
  const due = s.players.filter((q) => (s.hands[q].length || started.includes(q)) && !s.away.includes(q));
  if (due.every((q) => started.includes(q))) return finishTrick(s, s.trick.some((t) => t.card.s !== s.trick[0].card.s));
  s.turn = nextHolder(s, s.turn);
  while (started.includes(s.players[s.turn])) s.turn = nextHolder(s, s.turn);
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function view(s, p) {
  const mine = s.status === 'active' && s.players[s.turn] === p;
  return { type: 'getaway', players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], trick: s.trick, lastTrick: s.lastTrick, first: s.first, away: s.away, loser: s.loser || null, legal: mine ? legal(s, p).map((c) => c.id) : [], handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Getaway', minPlayers: 3, maxPlayers: 8, create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.away[0]} got away first; ${s.loser || 'nobody'} lost.` : `Getaway: ${s.players.map((p) => `${p} ${s.hands[p].length}`).join(', ')}`), turnMessage: () => 'Your turn in Getaway.', finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.away.includes(p) ? s.players.length - s.away.indexOf(p) : 0])), lowWins: false }) };
