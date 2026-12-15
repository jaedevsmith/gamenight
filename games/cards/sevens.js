'use strict';
// Sevens (also called Fan Tan or Domino), 3 to 8 (2 works too). Deal everything. Whoever holds the 7 of
// diamonds starts by playing it. Then each player plays a 7 to start a new suit row, or a card next to
// one already down in its suit (6 then 5 ... ace below, 8 then 9 ... king above). If you can play you
// must; otherwise pass. First to run out wins.
const L = require('../lib');
const LOW = (c) => (c.r === 14 ? 1 : c.r);
function create(players) {
  if (players.length < 2 || players.length > 8) throw new Error('Sevens is for 2 to 8 players.');
  const d = L.shuffle(L.deck()); const s = { type: 'sevens', players: [...players], hands: Object.fromEntries(players.map((p) => [p, []])), rows: { S: null, H: null, C: null, D: null }, turn: 0, last: null, moveNo: 0, status: 'active', winners: [], log: [] };
  d.forEach((c, i) => s.hands[players[i % players.length]].push(c));
  s.turn = players.findIndex((p) => s.hands[p].some((c) => c.r === 7 && c.s === 'D'));
  s.log.push(`${players[s.turn]} has the 7 of diamonds.`); return s;
}
function legal(s, p) {
  const opening = !s.rows.D;
  return s.hands[p].filter((c) => { if (opening) return c.r === 7 && c.s === 'D'; const row = s.rows[c.s]; if (!row) return c.r === 7; return LOW(c) === row.lo - 1 || LOW(c) === row.hi + 1; });
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  const ok = legal(s, p); s.moveNo++;
  if (a.type === 'pass') { if (ok.length) throw new Error('You have a card you can play, so you must.'); s.last = { player: p, passed: true }; s.log.push(`${p} passed.`); }
  else if (a.type === 'play') {
    const c = ok.find((x) => x.id === a.cardId); if (!c) throw new Error("That card can't go down yet.");
    s.hands[p] = s.hands[p].filter((x) => x !== c);
    const row = s.rows[c.s]; s.rows[c.s] = row ? { lo: Math.min(row.lo, LOW(c)), hi: Math.max(row.hi, LOW(c)) } : { lo: 7, hi: 7 };
    s.last = { player: p, card: c }; s.log.push(`${p} played ${L.describe(c)}.`);
    if (!s.hands[p].length) { s.status = 'finished'; s.winners = [p]; s.log.push(`${p} is out and wins!`); return; }
  } else throw new Error('Play or pass.');
  s.turn = (s.turn + 1) % s.players.length;
}
function view(s, p) { const mine = s.players[s.turn] === p; return { type: s.type, players: s.players, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), hand: s.hands[p] || [], rows: s.rows, playable: mine && s.status === 'active' ? legal(s, p).map((c) => c.id) : [], handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; }
module.exports = { name: 'Sevens', minPlayers: 2, maxPlayers: 8, create, move, view, summary: (s) => `Cards: ${s.players.map((p) => `${p} ${s.hands[p].length}`).join(', ')}`, turnMessage: () => 'Your turn in Sevens.', currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, -s.hands[p].length])), lowWins: false }), handCount: (s, p) => s.hands[p].length, tapNoun: 'card', legal, LOW };
