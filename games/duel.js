'use strict';
// A shared engine for two-player, perfect-information board games (Connect 4, Checkers, Chess...).
// Each game supplies pure rules:
//   init(rules)              -> position { side: 0|1, ... }   (side = whose move)
//   moves(pos)               -> legal moves for pos.side (plain JSON values)
//   play(pos, move)          -> the next position (a new object; side updated)
//   result(pos)              -> null while going, 0 or 1 for the winner, 'draw'
//   key(move)                -> string identity of a move (defaults to JSON)
//   describe(pos, move)      -> short text for the log
//   evaluate(pos, side)      -> number, good for `side` (Claude's search)
// Claude searches with alpha-beta to a depth per level (see bots/duel.js).
const L = require('./lib');

function makeDuel(spec) {
  const key = spec.key || ((m) => JSON.stringify(m));
  const legalFor = (pos) => (spec.legalAll || spec.moves)(pos); // people may have more choices than Claude searches
  const options = spec.options || [];
  function create(players, opts = {}) {
    if (players.length !== 2) throw new Error(`${spec.name} is for two players.`);
    const rules = {};
    for (const o of options) {
      const v = (opts.rules || {})[o.id];
      rules[o.id] = o.choices ? (o.choices.includes(v) ? v : o.default) : v === undefined ? o.default : !!v;
    }
    // Seat 0 moves first (white / red / first color). Who sits there is random.
    const seats = L.rand(2) ? [players[0], players[1]] : [players[1], players[0]];
    const pos = spec.init(rules);
    return {
      type: spec.type, players: seats, rules, pos, last: null, moveNo: 0, history: [],
      status: 'active', winners: [], log: [`${seats[0]} ${spec.firstWord || 'goes first'}.`],
    };
  }
  const waitingOn = (state) => (state.status === 'active' ? [state.players[state.pos.side]] : []);
  const currentPlayer = (state) => waitingOn(state)[0] || null;
  function finish(state) {
    const r = spec.result(state.pos);
    if (r === null || r === undefined) return false;
    state.status = 'finished';
    if (r === 'draw') { state.winners = []; state.log.push(spec.drawText || "It's a draw."); }
    else { state.winners = [state.players[r]]; state.log.push(`${state.players[r]} wins${spec.winText ? ` ${spec.winText(state.pos, r)}` : ''}!`); }
    return true;
  }
  function move(state, player, action) {
    if (state.status !== 'active') throw new Error('This game is over.');
    if (state.players[state.pos.side] !== player) throw new Error(`It's ${state.players[state.pos.side]}'s turn.`);
    if (action.type === 'resign') {
      state.status = 'finished';
      state.winners = [state.players[1 - state.pos.side]];
      state.log.push(`${player} resigned.`);
      return;
    }
    if (action.type !== 'move') throw new Error('Make a move.');
    const legal = legalFor(state.pos);
    const k = key(action.move);
    const m = legal.find((x) => key(x) === k);
    if (!m) throw new Error(spec.illegalText || "That move isn't allowed.");
    const text = spec.describe ? spec.describe(state.pos, m) : '';
    const side = state.pos.side;
    state.pos = spec.play(state.pos, m);
    state.last = { player, move: m, side, text };
    state.moveNo++;
    state.history.push(text);
    if (state.history.length > 300) state.history.shift();
    if (text) state.log.push(`${player}: ${text}.`);
    finish(state);
  }
  function view(state, player) {
    const mine = state.status === 'active' && state.players[state.pos.side] === player;
    return {
      type: state.type, players: state.players, rules: state.rules, pos: state.pos,
      mySide: state.players.indexOf(player), turn: currentPlayer(state), waitingOn: waitingOn(state),
      legal: mine ? legalFor(state.pos) : [], extra: spec.viewExtra ? spec.viewExtra(state.pos) : null,
      last: state.last, moveNo: state.moveNo, history: state.history.slice(-40),
      status: state.status, winners: state.winners, log: state.log.slice(-8),
    };
  }
  const summary = (state) => (state.status === 'finished' ? (state.winners.length ? `Finished. ${state.winners[0]} won.` : 'Finished in a draw.') : `${state.moveNo} moves in. ${state.players[state.pos.side]} to move.`);
  const turnMessage = () => `Your move in ${spec.name}.`;
  const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, state.winners.includes(p) ? 1 : 0])), lowWins: false });
  return { name: spec.name, minPlayers: 2, maxPlayers: 2, options, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, duel: spec };
}

module.exports = { makeDuel };
