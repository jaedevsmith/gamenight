'use strict';
// Clue for 2-6 players. One suspect, one weapon and one room are hidden in the envelope; the rest are
// dealt out. On your turn you roll two dice and walk toward a room (long walks take more than one turn;
// the corner rooms have secret passages). In a room you make a suggestion — the suspect is called into
// that room — and the players to your left, in turn, must show you one of the named cards if they can.
// Make an accusation any time on your turn: right and you win; wrong and you're out (but still show cards).
const crypto = require('crypto');
const SUSPECTS = ['Miss Scarlett', 'Colonel Mustard', 'Mrs. White', 'Mr. Green', 'Mrs. Peacock', 'Professor Plum'];
const WEAPONS = ['Candlestick', 'Dagger', 'Lead Pipe', 'Revolver', 'Rope', 'Wrench'];
const ROOMS = ['Kitchen', 'Ballroom', 'Conservatory', 'Dining Room', 'Billiard Room', 'Library', 'Lounge', 'Hall', 'Study'];
const XY = { Kitchen: [0, 0], Ballroom: [1, 0], Conservatory: [2, 0], 'Dining Room': [0, 1.1], 'Billiard Room': [2, 1], Library: [2, 1.7], Lounge: [0, 2.3], Hall: [1, 2.3], Study: [2, 2.4] };
const PASSAGE = { Kitchen: 'Study', Study: 'Kitchen', Conservatory: 'Lounge', Lounge: 'Conservatory' };
const dist = (a, b) => (a === b ? 0 : PASSAGE[a] === b ? 0 : Math.max(4, Math.round(Math.hypot(XY[a][0] - XY[b][0], XY[a][1] - XY[b][1]) * 9)));
const START = 7; // squares from any start space to the first room
const ri = (n) => crypto.randomInt(n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function create(players) {
  if (players.length < 2 || players.length > 6) throw new Error('Clue is for 2 to 6 players.');
  const env = { suspect: SUSPECTS[ri(6)], weapon: WEAPONS[ri(6)], room: ROOMS[ri(9)] };
  const rest = shuffle([...SUSPECTS, ...WEAPONS, ...ROOMS].filter((c) => c !== env.suspect && c !== env.weapon && c !== env.room));
  const hands = Object.fromEntries(players.map((p) => [p, []]));
  rest.forEach((c, i) => hands[players[i % players.length]].push(c));
  const pawn = Object.fromEntries(players.map((p, i) => [p, SUSPECTS[i]]));
  return {
    type: 'clue', players: [...players], env, hands, pawn, where: Object.fromEntries(players.map((p) => [p, null])), heading: Object.fromEntries(players.map((p) => [p, null])), left: Object.fromEntries(players.map((p) => [p, START])),
    tokens: Object.fromEntries(SUSPECTS.map((s) => [s, null])), weaponAt: Object.fromEntries(WEAPONS.map((w, i) => [w, ROOMS[(i * 2) % 9]])),
    turn: 0, phase: 'move', roll: null, movedIn: Object.fromEntries(players.map((p) => [p, false])), suggestion: null, out: [], status: 'active', winners: [], moveNo: 0,
    history: [], // public: { by, s, w, r, shownBy, passed: [] }
    seen: Object.fromEntries(players.map((p) => [p, []])), // private: { card, from }
    log: [`${players[0]} goes first. Every player starts ${START} squares from the rooms.`],
  };
}
const current = (s) => s.players[s.turn];
const currentPlayer = (s) => (s.status !== 'active' ? null : s.phase === 'show' ? s.suggestion.asking : current(s));
const waitingOn = (s) => [currentPlayer(s)].filter(Boolean);
function nextTurn(s) {
  const live = s.players.filter((p) => !s.out.includes(p));
  if (live.length === 1) { s.status = 'finished'; s.winners = live; s.log.push(`${live[0]} is the last detective standing and wins! It was ${s.env.suspect} with the ${s.env.weapon} in the ${s.env.room}.`); return; }
  do { s.turn = (s.turn + 1) % s.players.length; } while (s.out.includes(current(s)));
  s.phase = 'move'; s.roll = null; s.suggestion = null;
}
const roll = () => 2 + ri(6) + ri(6);
function askNext(s) {
  const sg = s.suggestion; const by = sg.by; const n = s.players.length;
  for (let k = (sg.askIdx || 0) + 1; k < n; k++) {
    const q = s.players[(s.players.indexOf(by) + k) % n];
    const has = s.hands[q].filter((c) => c === sg.s || c === sg.w || c === sg.r);
    if (!has.length) { sg.passed.push(q); continue; }
    sg.askIdx = k;
    if (has.length === 1) return show(s, q, has[0]);
    sg.asking = q; s.phase = 'show'; return;
  }
  s.history.push({ by, s: sg.s, w: sg.w, r: sg.r, shownBy: null, passed: sg.passed });
  s.log.push(`Nobody could show ${by} a card.`);
  s.phase = 'accuse';
}
function show(s, q, card) {
  const sg = s.suggestion; s.seen[sg.by].push({ card, from: q });
  s.history.push({ by: sg.by, s: sg.s, w: sg.w, r: sg.r, shownBy: q, passed: sg.passed });
  s.log.push(`${q} showed ${sg.by} a card.`); sg.shown = { by: q, card }; s.phase = 'accuse';
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (p !== currentPlayer(s)) throw new Error(`Waiting on ${currentPlayer(s)}.`);
  s.moveNo++;
  if (s.phase === 'show') {
    const sg = s.suggestion; const c = String(a.card);
    if (a.type !== 'show' || ![sg.s, sg.w, sg.r].includes(c) || !s.hands[p].includes(c)) throw new Error('Show one of the named cards from your hand.');
    s.phase = 'x'; show(s, p, c); sg.asking = null; return;
  }
  if (a.type === 'accuse') {
    const ok = a.suspect === s.env.suspect && a.weapon === s.env.weapon && a.room === s.env.room;
    s.log.push(`${p} accuses ${a.suspect} with the ${a.weapon} in the ${a.room}: ${ok ? 'right!' : 'wrong.'}`);
    if (ok) { s.status = 'finished'; s.winners = [p]; return; }
    s.out.push(p); s.lastWrong = { by: p, suspect: a.suspect, weapon: a.weapon, room: a.room };
    if (s.out.length === s.players.length) { s.status = 'finished'; s.winners = []; s.log.push(`Nobody solved it. It was ${s.env.suspect} with the ${s.env.weapon} in the ${s.env.room}.`); return; }
    return nextTurn(s);
  }
  if (s.phase === 'move') {
    if (a.type === 'stay') {
      if (!s.movedIn[p] || !s.where[p]) throw new Error('You can only stay if someone\'s suggestion brought you here.');
      s.movedIn[p] = false; s.phase = 'suggest'; s.log.push(`${p} stays in the ${s.where[p]}.`); return;
    }
    if (a.type !== 'go' || !ROOMS.includes(a.room)) throw new Error('Pick a room to head for.');
    if (a.room === s.where[p]) throw new Error('You\'re already there — pick another room.');
    s.movedIn[p] = false;
    if (s.where[p] && PASSAGE[s.where[p]] === a.room) { s.where[p] = a.room; s.heading[p] = null; s.tokens[s.pawn[p]] = a.room; s.phase = 'suggest'; s.log.push(`${p} takes the secret passage to the ${a.room}.`); return; }
    if (s.heading[p] !== a.room) { s.left[p] = s.where[p] ? dist(s.where[p], a.room) : s.heading[p] ? Math.max(s.left[p], 4) : s.left[p]; s.heading[p] = a.room; }
    s.where[p] = null; s.tokens[s.pawn[p]] = null;
    const r = roll(); s.roll = r; s.left[p] -= r;
    if (s.left[p] <= 0) { s.where[p] = a.room; s.heading[p] = null; s.tokens[s.pawn[p]] = a.room; s.phase = 'suggest'; s.log.push(`${p} rolls ${r} and reaches the ${a.room}.`); return; }
    s.log.push(`${p} rolls ${r}, ${s.left[p]} square${s.left[p] === 1 ? '' : 's'} short of the ${a.room}.`); s.phase = 'accuse'; return;
  }
  if (s.phase === 'suggest') {
    if (a.type === 'skip') { s.phase = 'accuse'; return; }
    if (a.type !== 'suggest' || !SUSPECTS.includes(a.suspect) || !WEAPONS.includes(a.weapon)) throw new Error('Name a suspect and a weapon.');
    const r = s.where[p];
    s.suggestion = { by: p, s: a.suspect, w: a.weapon, r, passed: [], askIdx: 0 };
    s.log.push(`${p} suggests ${a.suspect} with the ${a.weapon} in the ${r}.`);
    // The named suspect (and their player, if any) and the weapon come into the room.
    s.tokens[a.suspect] = r; s.weaponAt[a.weapon] = r;
    const who = s.players.find((q) => s.pawn[q] === a.suspect); if (who && who !== p) { s.where[who] = r; s.heading[who] = null; s.movedIn[who] = true; }
    return askNext(s);
  }
  if (s.phase === 'accuse') { if (a.type !== 'end') throw new Error('End your turn, or make an accusation.'); return nextTurn(s); }
  throw new Error('Not now.');
}
function view(s, p) {
  const me = s.players.includes(p) ? p : null; const over = s.status !== 'active';
  const sg = s.suggestion;
  return {
    type: 'clue', players: s.players, turn: currentPlayer(s), current: current(s), phase: s.phase, roll: s.roll, status: s.status, winners: s.winners, moveNo: s.moveNo,
    SUSPECTS, WEAPONS, ROOMS, passages: PASSAGE,
    hand: me ? s.hands[me] : [], handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])),
    pawn: s.pawn, where: s.where, heading: s.heading, left: s.left, tokens: s.tokens, weaponAt: s.weaponAt, out: s.out, movedIn: me ? s.movedIn[me] : false,
    distances: me ? Object.fromEntries(ROOMS.map((r) => [r, s.where[me] ? dist(s.where[me], r) : s.heading[me] === r ? s.left[me] : Math.max(s.left[me], 4)])) : null,
    suggestion: sg ? { by: sg.by, s: sg.s, w: sg.w, r: sg.r, asking: sg.asking || null, passed: sg.passed, shownBy: sg.shown ? sg.shown.by : null, card: sg.shown && (sg.by === me || sg.shown.by === me) ? sg.shown.card : null, canShow: sg.asking === me ? s.hands[me].filter((c) => [sg.s, sg.w, sg.r].includes(c)) : [] } : null,
    history: s.history, seen: me ? s.seen[me] : [], lastWrong: s.lastWrong || null,
    envelope: over ? s.env : null, log: s.log.slice(-10),
  };
}
module.exports = {
  name: 'Clue', minPlayers: 2, maxPlayers: 6, create, move, view, currentPlayer, waitingOn,
  summary: (s) => (s.status === 'finished' ? `Solved: ${s.env.suspect}, ${s.env.weapon}, ${s.env.room}.` : `${current(s)} is investigating.`),
  turnMessage: (s, p) => (s.phase === 'show' ? `${s.suggestion.by} needs you to show a card in Clue.` : 'Your turn in Clue.'),
  finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((q) => [q, s.winners.includes(q) ? 1 : 0])), lowWins: false }),
  SUSPECTS, WEAPONS, ROOMS, dist, PASSAGE,
};
