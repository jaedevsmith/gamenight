'use strict';
// Tock, 2 players or 4 in partnerships (across). Played with cards instead of dice. Each player has four
// pegs in their start, a 72-hole track (18 per seat) and four home holes. Cards are dealt five at a time;
// on your turn play one to move a peg, or throw one away if nothing can move.
//   A: bring a peg out, or move 1. K: bring a peg out. Q: 12. J: swap one of your pegs on the track with
//   an opponent's. 10, 9, 8, 7, 6, 5, 3, 2: move that many. 4: move back 4.
// Land on any other peg and it goes back to its start. A peg sitting on its own starting hole can't be
// landed on or passed. You can't land on your own peg. Home needs an exact count.
// When you've filled your home, you play your cards for your partner. First side with every peg home wins.
// (Simplified from the full game: the 7 isn't split.)
const L = require('../lib');
const T = 72; const SEAT = 18;
const VALUE = { 2: 2, 3: 3, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 12: 12 };
function create(players) {
  if (players.length !== 2 && players.length !== 4) throw new Error('Tock is for 2 players, or 4 in partnerships.');
  const seats = players.length === 2 ? [0, 2] : [0, 1, 2, 3];
  const s = { type: 'tock', players: [...players], seats, teams: players.length === 4 ? [[players[0], players[2]], [players[1], players[3]]] : [[players[0]], [players[1]]], pegs: players.map(() => [-1, -1, -1, -1]), deck: [], hands: {}, dealNo: 0, turn: 0, moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  deal(s); return s;
}
function deal(s) {
  if (s.deck.length < s.players.length * 4) s.deck = L.shuffle(L.deck());
  const n = Math.min(5, Math.floor(s.deck.length / s.players.length));
  for (const p of s.players) s.hands[p] = s.deck.splice(0, n);
  s.dealNo++;
}
const startAbs = (s, i) => s.seats[i] * SEAT;
const abs = (s, i, r) => (startAbs(s, i) + r) % T;
const done = (s, i) => s.pegs[i].every((r) => r >= T);
const partnerIdx = (s, i) => (s.players.length === 4 ? (i + 2) % 4 : i);
// Whose pegs this player moves now (their own, or their partner's once they're home).
const actingFor = (s, i) => (done(s, i) && s.players.length === 4 ? partnerIdx(s, i) : i);
function occupant(s, a) { for (let j = 0; j < s.players.length; j++) for (let k = 0; k < 4; k++) { const r = s.pegs[j][k]; if (r >= 0 && r < T && abs(s, j, r) === a) return { j, k, r }; } return null; }
function pathClear(s, i, from, steps, dir) {
  // A peg sitting on its own start can't be passed (or landed on).
  for (let k = 1; k <= steps; k++) {
    const r = from + dir * k; if (dir > 0 && r >= T) break;
    const o = occupant(s, abs(s, i, (r + T) % T)); if (o && o.r === 0 && !(o.j === i)) return false;
  }
  return true;
}
function movesFor(s, p) {
  const me = s.players.indexOf(p); const i = actingFor(s, me); const out = [];
  for (const c of s.hands[p]) {
    const r0 = c.r === 14 ? 'A' : c.r === 13 ? 'K' : c.r === 11 ? 'J' : c.r === 4 ? 4 : VALUE[c.r];
    s.pegs[i].forEach((r, k) => {
      if (r === -1) {
        if (r0 === 'A' || r0 === 'K') { const o = occupant(s, abs(s, i, 0)); if (!(o && o.j === i)) out.push({ card: c.id, peg: k, to: 0 }); }
        return;
      }
      if (r0 === 'J') {
        if (r >= T) return;
        for (let j = 0; j < s.players.length; j++) { if (s.teams.some((t) => t.includes(s.players[j]) && t.includes(s.players[i]))) continue; s.pegs[j].forEach((rr, kk) => { if (rr > 0 && rr < T) out.push({ card: c.id, peg: k, to: r, swap: { j, k: kk } }); }); }
        return;
      }
      if (r0 === 'K') return;
      let to; let dir = 1; let n = r0 === 'A' ? 1 : r0;
      if (r0 === 4) { if (r >= T) return; dir = -1; n = 4; to = (r - 4 + T) % T; }
      else { to = r + n; if (r >= T) { if (to > T + 3) return; } else if (to > T + 3) return; }
      if (r < T && !pathClear(s, i, r, n, dir)) return;
      if (to >= T) { if (s.pegs[i].some((x, kk) => kk !== k && x === to)) return; if (s.pegs[i].some((x, kk) => kk !== k && x > Math.max(r, T - 1) && x < to)) return; }
      else { const o = occupant(s, abs(s, i, to)); if (o && o.j === i) return; if (o && o.r === 0) return; }
      out.push({ card: c.id, peg: k, to });
    });
  }
  return out;
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  s.moveNo++; const me = s.players.indexOf(p); const i = actingFor(s, me);
  const legal = movesFor(s, p);
  if (a.type === 'discard') {
    if (legal.length) throw new Error('You have a card you can play.');
    const c = s.hands[p].find((x) => x.id === a.card); if (!c) throw new Error('Pick a card to throw away.');
    s.hands[p] = s.hands[p].filter((x) => x !== c); s.log.push(`${p} couldn't move and threw away a card.`); s.last = { player: p, discard: c };
  } else {
    if (a.type !== 'play') throw new Error('Play a card.');
    const m = legal.find((x) => x.card === a.card && x.peg === Number(a.peg) && (!x.swap || (a.swap && x.swap.j === a.swap.j && x.swap.k === a.swap.k)));
    if (!m) throw new Error("That card can't move that peg.");
    const c = s.hands[p].find((x) => x.id === a.card); s.hands[p] = s.hands[p].filter((x) => x !== c);
    let hit = null;
    if (m.swap) {
      const theirR = s.pegs[m.swap.j][m.swap.k]; const theirAbs = abs(s, m.swap.j, theirR); const myAbs = abs(s, i, s.pegs[i][m.peg]);
      s.pegs[i][m.peg] = (theirAbs - startAbs(s, i) + T) % T; s.pegs[m.swap.j][m.swap.k] = (myAbs - startAbs(s, m.swap.j) + T) % T;
      s.log.push(`${p} swapped places with ${s.players[m.swap.j]}.`);
    } else {
      if (m.to < T) { const o = occupant(s, abs(s, i, m.to)); if (o) { s.pegs[o.j][o.k] = -1; hit = s.players[o.j]; } }
      s.pegs[i][m.peg] = m.to;
      s.log.push(`${p} played ${L.describe ? L.describe(c) : 'a card'}${hit ? ` and sent ${hit}'s peg home` : ''}${m.to >= T ? ' — into home' : ''}.`);
    }
    s.last = { player: p, card: c, peg: m.peg, seat: i, hit };
    const team = s.teams.find((t) => t.includes(p));
    if (team.every((q) => done(s, s.players.indexOf(q)))) { s.status = 'finished'; s.winners = [...team]; s.log.push(`${team.join(' & ')} win!`); return; }
  }
  if (s.players.every((q) => !s.hands[q].length)) deal(s);
  for (let k = 1; k <= s.players.length; k++) { const j = (s.turn + k) % s.players.length; if (s.hands[s.players[j]].length) { s.turn = j; return; } }
}
const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
function view(s, p) {
  const me = s.players.indexOf(p);
  return { type: 'tock', players: s.players, seats: s.seats, teams: s.teams, pegs: s.pegs, hand: s.hands[p] || [], handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), actingFor: me >= 0 ? actingFor(s, me) : null, legal: s.players[s.turn] === p && s.status === 'active' ? movesFor(s, p) : [], turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), T, SEAT, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Tock', minPlayers: 2, maxPlayers: 4, sizes: [2, 4], teamSizes: [4], teamsFor: (pl) => [[pl[0], pl[2]], [pl[1], pl[3]]], create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' & ')} won.` : `Tock: ${s.players.map((p, i) => `${p} ${s.pegs[i].filter((r) => r >= T).length} home`).join(', ')}`), turnMessage: () => 'Your turn in Tock.', finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p, i) => [p, s.pegs[i].reduce((a, r) => a + r + 1, 0)])), lowWins: false }) };
