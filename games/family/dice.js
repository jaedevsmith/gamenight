'use strict';
// Family dice and luck games: Pig, Shut the Box, Ship Captain and Crew, Left Center Right, Bunco,
// Coin Flip, Rock Paper Scissors and Roulette.
const L = require('../lib');
const d6 = () => 1 + Math.floor(Math.random() * 6);
const waitOne = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
const base = (type, players, extra = {}) => ({ type, players: [...players], turn: 0, moveNo: 0, last: null, status: 'active', winners: [], log: [], ...extra });
const best = (s, f, low) => { const vals = s.players.map(f); const t = low ? Math.min(...vals) : Math.max(...vals); return s.players.filter((p) => f(p) === t); };
const own = (s, p) => { if (s.status !== 'active') throw new Error('This game is over.'); if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`); s.moveNo++; };
const next = (s) => { s.turn = (s.turn + 1) % s.players.length; };
const simple = (name, min, max, o) => ({ name, minPlayers: min, maxPlayers: max, waitingOn: o.waitingOn || waitOne, currentPlayer: (s) => (o.waitingOn || waitOne)(s)[0] || null, turnMessage: () => `Your turn in ${name}.`, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `${name}: ${o.line(s)}`), ...o });

// ---------- Pig: roll one die as often as you like; a 1 wipes your turn total. Hold to bank it. ----------
const pig = simple('Pig', 2, 6, {
  options: [{ id: 'target', label: 'Play to', choices: ['50', '100'], default: '100' }],
  create(players, opts = {}) { const t = (opts.rules || {}).target === '50' ? '50' : '100'; return base('pig', players, { rules: { target: t }, scores: Object.fromEntries(players.map((p) => [p, 0])), pot: 0, rolls: [] }); },
  move(s, p, a) {
    own(s, p);
    if (a.type === 'hold') { if (!s.pot) throw new Error('Roll at least once.'); s.scores[p] += s.pot; s.log.push(`${p} banks ${s.pot}.`); s.last = { player: p, banked: s.pot }; s.pot = 0; s.rolls = []; if (s.scores[p] >= Number(s.rules.target)) { s.status = 'finished'; s.winners = [p]; return; } return next(s); }
    if (a.type !== 'roll') throw new Error('Roll or hold.');
    const r = d6(); s.rolls.push(r); s.last = { player: p, roll: r };
    if (r === 1) { s.log.push(`${p} rolled a 1 and lost ${s.pot}.`); s.last.bust = s.pot; s.pot = 0; s.rolls = []; next(s); } else s.pot += r;
  },
  view: (s) => ({ type: s.type, players: s.players, rules: s.rules, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), scores: s.scores, pot: s.pot, rolls: s.rolls, target: Number(s.rules.target), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  line: (s) => s.players.map((p) => `${p} ${s.scores[p]}`).join(', '),
  finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }),
});

// ---------- Shut the Box: tiles 1-9. Roll two dice (one once 7, 8 and 9 are shut) and shut tiles that add
// up to the roll. When you can't, your turn ends and the open tiles count against you. Low total wins. ----------
function subsetsTo(tiles, n) { const out = []; const rec = (i, sum, pick) => { if (sum === n) { out.push(pick.slice()); return; } if (sum > n || i >= tiles.length) return; pick.push(tiles[i]); rec(i + 1, sum + tiles[i], pick); pick.pop(); rec(i + 1, sum, pick); }; rec(0, 0, []); return out; }
const stb = simple('Shut the Box', 1, 6, {
  options: [{ id: 'rounds', label: 'Rounds', choices: ['1', '3', '5'], default: '3' }],
  create(players, opts = {}) { const r = ['1', '3', '5'].includes(String((opts.rules || {}).rounds)) ? String(opts.rules.rounds) : '3'; const s = base('shut-the-box', players, { rules: { rounds: r }, scores: Object.fromEntries(players.map((p) => [p, 0])), round: 0, history: [] }); stbStart(s); return s; },
  move(s, p, a) {
    own(s, p);
    if (a.type === 'roll') { if (s.roll) throw new Error('Shut tiles first.'); const one = a.one && !s.tiles.some((t) => t >= 7); s.dice = one ? [d6()] : [d6(), d6()]; s.roll = s.dice.reduce((x, y) => x + y, 0); s.last = { player: p, dice: s.dice };
      if (!subsetsTo(s.tiles, s.roll).length) return stbEnd(s, p); return; }
    if (a.type !== 'shut') throw new Error('Roll, then shut tiles.');
    const pick = (a.tiles || []).map(Number);
    if (!s.roll || !pick.length || new Set(pick).size !== pick.length || !pick.every((t) => s.tiles.includes(t)) || pick.reduce((x, y) => x + y, 0) !== s.roll) throw new Error(`Pick open tiles that add up to ${s.roll}.`);
    s.tiles = s.tiles.filter((t) => !pick.includes(t)); s.roll = 0; s.dice = []; s.last = { player: p, shut: pick };
    if (!s.tiles.length) return stbEnd(s, p);
  },
  view: (s) => ({ type: s.type, players: s.players, rules: s.rules, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), tiles: s.tiles, roll: s.roll, dice: s.dice, options: s.roll ? subsetsTo(s.tiles, s.roll) : [], canOne: !s.tiles.some((t) => t >= 7), scores: s.scores, round: s.round, history: s.history.slice(-12), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  line: (s) => s.players.map((p) => `${p} ${s.scores[p]}`).join(', '),
  finalScores: (s) => ({ scores: { ...s.scores }, lowWins: true }), subsetsTo,
});
function stbStart(s) { s.tiles = [1, 2, 3, 4, 5, 6, 7, 8, 9]; s.roll = 0; s.dice = []; }
function stbEnd(s, p) {
  const left = s.tiles.reduce((x, y) => x + y, 0); s.scores[p] += left; s.history.push({ round: s.round, player: p, left, tiles: s.tiles.slice() });
  s.log.push(left ? `${p} is stuck with ${left}.` : `${p} shut the box!`); s.last = { ...s.last, player: p, ended: left };
  s.turn++; if (s.turn >= s.players.length) { s.turn = 0; s.round++; }
  if (s.round >= Number(s.rules.rounds)) { s.status = 'finished'; s.winners = best(s, (q) => s.scores[q], true); return; }
  stbStart(s);
}

// ---------- Ship, Captain and Crew: five dice, three rolls. You need a 6 (ship), then a 5 (captain), then
// a 4 (crew), in that order. The other two dice are your cargo; you may reroll them with rolls left.
// No crew, no score. Most points after the rounds wins. ----------
const scc = simple('Ship Captain and Crew', 2, 6, {
  options: [{ id: 'rounds', label: 'Rounds', choices: ['3', '5', '10'], default: '5' }],
  create(players, opts = {}) { const r = ['3', '5', '10'].includes(String((opts.rules || {}).rounds)) ? String(opts.rules.rounds) : '5'; const s = base('ship-captain-crew', players, { rules: { rounds: r }, scores: Object.fromEntries(players.map((p) => [p, 0])), round: 0, history: [] }); sccStart(s); return s; },
  move(s, p, a) {
    own(s, p);
    if (a.type === 'stop') { if (!s.have.crew || !s.rolled) throw new Error('You can only stop once you have a ship, captain and crew.'); return sccEnd(s, p); }
    if (a.type !== 'roll') throw new Error('Roll or stop.');
    if (s.rollsLeft <= 0) throw new Error('No rolls left.');
    const n = 5 - (s.have.ship ? 1 : 0) - (s.have.cap ? 1 : 0) - (s.have.crew ? 1 : 0);
    s.dice = Array.from({ length: n }, d6); s.rollsLeft--; s.rolled = true;
    const take = (v, k) => { if (!s.have[k] && s.dice.includes(v)) { s.dice.splice(s.dice.indexOf(v), 1); s.have[k] = true; return true; } return false; };
    if (!s.have.ship) take(6, 'ship');
    if (s.have.ship && !s.have.cap) take(5, 'cap');
    if (s.have.cap && !s.have.crew) take(4, 'crew');
    s.last = { player: p, dice: s.dice.slice(), have: { ...s.have } };
    if (s.rollsLeft === 0) sccEnd(s, p);
  },
  view: (s) => ({ type: s.type, players: s.players, rules: s.rules, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), dice: s.dice, have: s.have, rollsLeft: s.rollsLeft, rolled: s.rolled, cargo: s.have.crew ? s.dice.reduce((a, b) => a + b, 0) : 0, scores: s.scores, round: s.round, history: s.history.slice(-12), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  line: (s) => s.players.map((p) => `${p} ${s.scores[p]}`).join(', '),
  finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }),
});
function sccStart(s) { s.have = { ship: false, cap: false, crew: false }; s.dice = []; s.rollsLeft = 3; s.rolled = false; }
function sccEnd(s, p) {
  const v = s.have.crew ? s.dice.reduce((a, b) => a + b, 0) : 0; s.scores[p] += v; s.history.push({ round: s.round, player: p, cargo: v });
  s.log.push(s.have.crew ? `${p} sails with ${v} in cargo.` : `${p} didn't get a full crew: 0.`); s.last = { ...s.last, player: p, scored: v };
  s.turn++; if (s.turn >= s.players.length) { s.turn = 0; s.round++; }
  if (s.round >= Number(s.rules.rounds)) { s.status = 'finished'; s.winners = best(s, (q) => s.scores[q]); return; }
  sccStart(s);
}

// ---------- Left Center Right: three chips each. Roll one die per chip (up to three): L passes a chip left,
// R passes right, C puts one in the center, a dot keeps it. Out of chips? You still get passed chips.
// Last player with chips wins the pot. ----------
const FACES = ['L', 'C', 'R', '•', '•', '•'];
const lcr = simple('Left Center Right', 3, 8, {
  create(players) { return base('left-center-right', players, { chips: Object.fromEntries(players.map((p) => [p, 3])), center: 0, dice: [] }); },
  move(s, p, a) {
    own(s, p); if (a.type !== 'roll') throw new Error('Roll.');
    const n = Math.min(3, s.chips[p]); const i = s.players.indexOf(p); const N = s.players.length;
    s.dice = Array.from({ length: n }, () => FACES[Math.floor(Math.random() * 6)]);
    for (const f of s.dice) { if (f === '•') continue; s.chips[p]--; if (f === 'C') s.center++; else s.chips[s.players[(i + (f === 'L' ? 1 : N - 1)) % N]]++; }
    s.last = { player: p, dice: s.dice.slice() }; s.log.push(`${p} rolled ${s.dice.join(' ') || 'nothing'}.`);
    const alive = s.players.filter((q) => s.chips[q] > 0);
    if (alive.length === 1) { s.status = 'finished'; s.winners = alive; s.log.push(`${alive[0]} wins the pot of ${s.center}!`); return; }
    for (let k = 1; k <= N; k++) { const j = (s.turn + k) % N; if (s.chips[s.players[j]] > 0) { s.turn = j; break; } }
  },
  view: (s) => ({ type: s.type, players: s.players, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), chips: s.chips, center: s.center, dice: s.dice, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  line: (s) => s.players.map((p) => `${p} ${s.chips[p]}`).join(', '),
  finalScores: (s) => ({ scores: { ...s.chips }, lowWins: false }),
});

// ---------- Bunco: six rounds; round n's number is n. Roll three dice: a point for each die showing the
// round's number, 21 for all three (Bunco!), 5 for any other three of a kind. Keep rolling while you
// score. A round ends when someone reaches 21 in it. Most points after six rounds wins. ----------
const bunco = simple('Bunco', 2, 8, {
  create(players) { return base('bunco', players, { scores: Object.fromEntries(players.map((p) => [p, 0])), roundPts: Object.fromEntries(players.map((p) => [p, 0])), buncos: Object.fromEntries(players.map((p) => [p, 0])), round: 1, dice: [] }); },
  move(s, p, a) {
    own(s, p); if (a.type !== 'roll') throw new Error('Roll.');
    const d = [d6(), d6(), d6()]; s.dice = d; const r = s.round;
    let pts = d.filter((x) => x === r).length; let note = '';
    if (d.every((x) => x === r)) { pts = 21; s.buncos[p]++; note = 'Bunco!'; } else if (d[0] === d[1] && d[1] === d[2]) { pts = 5; note = 'three of a kind'; }
    s.scores[p] += pts; s.roundPts[p] += pts; s.last = { player: p, dice: d, pts, note };
    if (s.roundPts[p] >= 21) {
      s.log.push(`${p} reaches 21: round ${r} is over.`);
      if (r === 6) { s.status = 'finished'; s.winners = best(s, (q) => s.scores[q]); return; }
      s.round++; for (const q of s.players) s.roundPts[q] = 0; next(s); return;
    }
    if (!pts) next(s);
  },
  view: (s) => ({ type: s.type, players: s.players, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), scores: s.scores, roundPts: s.roundPts, buncos: s.buncos, round: s.round, dice: s.dice, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  line: (s) => `round ${s.round}: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`,
  finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }),
});

// ---------- Simultaneous-call games: everyone picks at once, then it's revealed. ----------
const waitAll = (s) => (s.status === 'active' ? s.players.filter((p) => !(p in s.picks)) : []);
// Coin Flip: everyone calls heads or tails; right calls score. First to 5.
const coin = simple('Coin Flip', 1, 8, {
  waitingOn: waitAll,
  create(players) { return base('coin-flip', players, { scores: Object.fromEntries(players.map((p) => [p, 0])), picks: {}, flips: [], target: 5 }); },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.'); if (p in s.picks) throw new Error('You already called it.');
    if (a.type !== 'call' || !['H', 'T'].includes(a.call)) throw new Error('Call heads or tails.');
    s.picks[p] = a.call; s.moveNo++;
    if (Object.keys(s.picks).length < s.players.length) return;
    const f = Math.random() < 0.5 ? 'H' : 'T'; s.flips.push(f);
    for (const q of s.players) if (s.picks[q] === f) s.scores[q]++;
    s.last = { flip: f, picks: { ...s.picks } }; s.log.push(`${f === 'H' ? 'Heads' : 'Tails'}!`); s.picks = {};
    const top = Math.max(...Object.values(s.scores));
    if (top >= s.target) { const w = s.players.filter((q) => s.scores[q] === top); if (w.length === 1 || s.players.length === 1) { s.status = 'finished'; s.winners = w; } }
  },
  view: (s, p) => ({ type: s.type, players: s.players, turn: null, waitingOn: waitAll(s), called: s.picks[p] || null, scores: s.scores, flips: s.flips.slice(-10), target: s.target, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  line: (s) => s.players.map((p) => `${p} ${s.scores[p]}`).join(', '),
  finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }),
});
// Rock Paper Scissors: two players, best of 3, 5 or 7.
const BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
const rps = simple('Rock Paper Scissors', 2, 2, {
  waitingOn: waitAll,
  options: [{ id: 'bestOf', label: 'Best of', choices: ['3', '5', '7'], default: '5' }],
  create(players, opts = {}) { const b = ['3', '5', '7'].includes(String((opts.rules || {}).bestOf)) ? String(opts.rules.bestOf) : '5'; return base('rock-paper-scissors', players, { rules: { bestOf: b }, scores: Object.fromEntries(players.map((p) => [p, 0])), picks: {}, history: [] }); },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.'); if (p in s.picks) throw new Error('You already picked.');
    if (a.type !== 'throw' || !BEATS[a.hand]) throw new Error('Rock, paper or scissors.');
    s.picks[p] = a.hand; s.moveNo++;
    if (Object.keys(s.picks).length < 2) return;
    const [x, y] = s.players; const hx = s.picks[x]; const hy = s.picks[y];
    const w = hx === hy ? null : BEATS[hx] === hy ? x : y; if (w) s.scores[w]++;
    s.history.push({ [x]: hx, [y]: hy, winner: w }); s.last = { picks: { ...s.picks }, winner: w }; s.picks = {};
    s.log.push(w ? `${hx} vs ${hy}: ${w} takes it.` : `${hx} vs ${hy}: a tie.`);
    const need = Math.ceil(Number(s.rules.bestOf) / 2); if (s.scores[x] >= need || s.scores[y] >= need) { s.status = 'finished'; s.winners = [s.scores[x] > s.scores[y] ? x : y]; }
  },
  view: (s, p) => ({ type: s.type, players: s.players, rules: s.rules, turn: null, waitingOn: waitAll(s), picked: s.picks[p] || null, scores: s.scores, history: s.history.slice(-20), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  line: (s) => s.players.map((p) => `${p} ${s.scores[p]}`).join(', '),
  finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }), BEATS,
});

// ---------- Roulette (European, single zero), 1 to 6 against the house. On your turn pick a bet and spin.
// Even-money bets (red/black, odd/even, 1-18/19-36) pay 1 to 1, dozens 2 to 1, a single number 35 to 1.
// Zero loses everything but a bet on zero. Everyone starts with 500; most chips after the rounds wins. ----------
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
function payout(bet, n) {
  const k = bet.kind;
  if (k === 'number') return n === Number(bet.n) ? 35 : -1;
  if (n === 0) return -1;
  if (k === 'red') return REDS.has(n) ? 1 : -1; if (k === 'black') return REDS.has(n) ? -1 : 1;
  if (k === 'odd') return n % 2 ? 1 : -1; if (k === 'even') return n % 2 ? -1 : 1;
  if (k === 'low') return n <= 18 ? 1 : -1; if (k === 'high') return n >= 19 ? 1 : -1;
  if (k === 'dozen') return Math.ceil(n / 12) === Number(bet.n) ? 2 : -1;
  return -1;
}
const roulette = simple('Roulette', 1, 6, {
  options: [{ id: 'rounds', label: 'Spins each', choices: ['5', '10', '20'], default: '10' }],
  create(players, opts = {}) { const r = ['5', '10', '20'].includes(String((opts.rules || {}).rounds)) ? String(opts.rules.rounds) : '10'; return base('roulette', players, { rules: { rounds: r }, chips: Object.fromEntries(players.map((p) => [p, 500])), round: 0, spins: [] }); },
  move(s, p, a) {
    own(s, p); if (a.type !== 'bet') throw new Error('Place a bet.');
    const amt = Number(a.amount); if (![10, 25, 50, 100].includes(amt)) throw new Error('Bet 10, 25, 50 or 100.');
    if (amt > s.chips[p]) throw new Error("You don't have that many chips.");
    const bet = { kind: a.kind, n: a.n };
    if (!['red', 'black', 'odd', 'even', 'low', 'high', 'dozen', 'number'].includes(bet.kind) || (bet.kind === 'number' && !(bet.n >= 0 && bet.n <= 36)) || (bet.kind === 'dozen' && ![1, 2, 3].includes(Number(bet.n)))) throw new Error('Pick a bet.');
    const n = Math.floor(Math.random() * 37); const m = payout(bet, n); s.chips[p] += m * amt; s.spins.push(n);
    s.last = { player: p, n, bet, amount: amt, won: m * amt }; s.log.push(`${p} spun ${n}${n ? (REDS.has(n) ? ' red' : ' black') : ''}: ${m > 0 ? '+' : ''}${m * amt}.`);
    s.turn++; if (s.turn >= s.players.length) { s.turn = 0; s.round++; }
    const broke = s.players.every((q) => s.chips[q] < 10);
    if (s.round >= Number(s.rules.rounds) || broke) { s.status = 'finished'; s.winners = best(s, (q) => s.chips[q]); return; }
    while (s.chips[s.players[s.turn]] < 10) { s.turn++; if (s.turn >= s.players.length) { s.turn = 0; s.round++; if (s.round >= Number(s.rules.rounds)) { s.status = 'finished'; s.winners = best(s, (q) => s.chips[q]); return; } } }
  },
  view: (s) => ({ type: s.type, players: s.players, rules: s.rules, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), chips: s.chips, round: s.round, spins: s.spins.slice(-12), last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }),
  line: (s) => s.players.map((p) => `${p} ${s.chips[p]}`).join(', '),
  finalScores: (s) => ({ scores: { ...s.chips }, lowWins: false }), REDS,
});
module.exports = { pig, 'shut-the-box': stb, 'ship-captain-crew': scc, 'left-center-right': lcr, bunco, 'coin-flip': coin, 'rock-paper-scissors': rps, roulette };
void L;
