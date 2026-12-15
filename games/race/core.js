'use strict';
// Race mode for solitaires and puzzles. Everyone gets the very same deal or puzzle (one shared seed),
// plays it on their own, at their own pace, and the best result wins. One player works too.
// A puzzle spec supplies:
//   init(rand, rules)      -> a board (plain JSON)
//   move(board, action, rules) -> changes the board or throws an Error with a friendly message
//   done(board)            -> true once this player has nothing left to do
//   score(board)           -> number, higher is better
//   view(board, rules)     -> what the player sees of their own board
//   progress(board)        -> short text about how far along they are (shown to the others)
//   scoreText(board)       -> how their result reads at the end (optional)
//   lowerMovesBreakTies    -> ties go to fewer moves (default true)
function rngFrom(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(a, rand) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function makeRace(spec) {
  const options = spec.options || [];
  function rulesFrom(opts) { const r = {}; for (const o of options) { const v = (opts.rules || {})[o.id]; r[o.id] = o.choices ? (o.choices.includes(String(v)) ? String(v) : o.default) : v === undefined ? o.default : !!v; } return r; }
  function create(players, opts = {}) {
    if (players.length < 1 || players.length > (spec.maxPlayers || 6)) throw new Error(`${spec.name} is for 1 to ${spec.maxPlayers || 6} players.`);
    const rules = rulesFrom(opts); const seed = Math.floor(Math.random() * 2 ** 31);
    const boards = {}; for (const p of players) boards[p] = spec.init(rngFrom(seed), rules);
    return { type: spec.type, race: true, players: [...players], rules, seed, boards, done: {}, moves: Object.fromEntries(players.map((p) => [p, 0])), finishedAt: {}, startedAt: Date.now(), moveNo: 0, last: null, status: 'active', winners: [], log: [`Everyone gets the same ${spec.noun || 'deal'}. Best result wins.`] };
  }
  const waitingOn = (s) => (s.status === 'active' ? s.players.filter((p) => !s.done[p]) : []);
  function finishPlayer(s, p, why) {
    s.done[p] = true; s.finishedAt[p] = Date.now();
    const sc = spec.score(s.boards[p]);
    s.log.push(`${p} ${why || 'finished'}: ${spec.scoreText ? spec.scoreText(s.boards[p]) : sc}.`);
    if (waitingOn(s).length) return;
    s.status = 'finished';
    const key = (q) => [spec.score(s.boards[q]), -(spec.lowerMovesBreakTies === false ? 0 : s.moves[q])];
    let best = null; for (const q of s.players) { const k = key(q); if (!best || k[0] > best[0] || (k[0] === best[0] && k[1] > best[1])) best = k; }
    s.winners = s.players.filter((q) => { const k = key(q); return k[0] === best[0] && k[1] === best[1]; });
    s.log.push(s.players.length > 1 ? `${s.winners.join(' and ')} win${s.winners.length > 1 ? '' : 's'}!` : 'Done!');
  }
  function move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (!s.players.includes(p)) throw new Error("You're not in this game.");
    if (s.done[p]) throw new Error("You've finished. Waiting on the others.");
    if (a.type === 'finish') { finishPlayer(s, p, spec.giveUpWord || 'stopped'); s.moveNo++; return; }
    spec.move(s.boards[p], a, s.rules);
    s.moves[p]++; s.moveNo++; s.last = { player: p };
    if (spec.done(s.boards[p])) finishPlayer(s, p);
  }
  function view(s, p) {
    const mine = s.boards[p];
    return {
      type: s.type, race: true, players: s.players, rules: s.rules, turn: null, waitingOn: waitingOn(s),
      mine: mine ? spec.view(mine, s.rules, s.status !== 'active' || !!s.done[p]) : null, myDone: !!s.done[p], myMoves: s.moves[p] || 0,
      progress: Object.fromEntries(s.players.map((q) => [q, { text: spec.progress(s.boards[q]), done: !!s.done[q], moves: s.moves[q], score: spec.score(s.boards[q]), result: s.done[q] && spec.scoreText ? spec.scoreText(s.boards[q]) : null }])),
      reveal: s.status !== 'active' && spec.reveal ? Object.fromEntries(s.players.map((q) => [q, spec.reveal(s.boards[q])])) : null,
      last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8),
    };
  }
  return {
    name: spec.name, minPlayers: 1, maxPlayers: spec.maxPlayers || 6, options, create, move, view, waitingOn, currentPlayer: () => null,
    summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `${spec.name}: ${s.players.map((q) => `${q} ${spec.progress(s.boards[q])}`).join(', ')}`),
    turnMessage: () => `Your ${spec.noun || 'deal'} of ${spec.name} is waiting.`,
    finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((q) => [q, spec.score(s.boards[q])])), lowWins: false }),
    race: spec,
  };
}
module.exports = { makeRace, rngFrom, shuffle };
