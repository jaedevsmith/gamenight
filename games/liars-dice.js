'use strict';
// Liar's Dice for 2 to 6. Everyone has five dice under a cup and sees only their own. Take turns
// bidding on how many of one face are on the whole table: "four 3s". Ones are wild (they count as any
// face) and can't be bid on. Each bid must be more dice, or the same number of a higher face. Instead of
// raising, call "Liar!": everyone shows. If there are at least that many, the caller loses a die;
// otherwise the bidder does. The loser starts the next round. Lose all your dice and you're out.
const L = require('./lib');

const roll = (n) => Array.from({ length: n }, () => L.rand(6) + 1).sort();

function newRound(state) {
  for (const p of state.players) state.cups[p] = roll(state.counts[p]);
  state.bid = null;
  state.bids = [];
  state.roundNo++;
}

function create(players) {
  if (players.length < 2 || players.length > 6) throw new Error("Liar's Dice is for 2 to 6 players.");
  const state = {
    type: 'liars-dice', players: [...players], counts: Object.fromEntries(players.map((p) => [p, 5])),
    cups: {}, bid: null, bids: [], roundNo: 0, turn: L.rand(players.length),
    reveal: null, out: [], status: 'active', winners: [], log: [],
  };
  newRound(state);
  state.log.push(`${state.players[state.turn]} bids first.`);
  return state;
}
const alive = (state) => state.players.filter((p) => state.counts[p] > 0);
const waitingOn = (state) => (state.status === 'active' ? [state.players[state.turn]] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;
const totalDice = (state) => alive(state).reduce((a, p) => a + state.counts[p], 0);
function nextAlive(state, i) {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (state.counts[state.players[j]] > 0) return j; }
  return i;
}
const higher = (bid, prev) => !prev || bid.qty > prev.qty || (bid.qty === prev.qty && bid.face > prev.face);

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  if (action.type === 'bid') {
    const qty = action.qty;
    const face = action.face;
    if (!Number.isInteger(qty) || qty < 1 || qty > totalDice(state)) throw new Error(`Bid between 1 and ${totalDice(state)} dice.`);
    if (!Number.isInteger(face) || face < 2 || face > 6) throw new Error('Bid on 2s through 6s (1s are wild).');
    if (!higher({ qty, face }, state.bid)) throw new Error(`Go higher than ${state.bid.qty} ${state.bid.face}s: more dice, or the same number of a higher face.`);
    state.bid = { player, qty, face };
    state.bids.push(state.bid);
    state.reveal = null;
    state.turn = nextAlive(state, state.turn);
    return;
  }
  if (action.type === 'liar') {
    if (!state.bid) throw new Error('Nobody has bid yet. Make the first bid.');
    const { qty, face } = state.bid;
    const actual = alive(state).reduce((a, p) => a + state.cups[p].filter((d) => d === face || d === 1).length, 0);
    const loser = actual >= qty ? player : state.bid.player;
    state.counts[loser]--;
    state.reveal = { caller: player, bid: state.bid, actual, loser, cups: Object.fromEntries(alive(state).concat(loser).map((p) => [p, state.cups[p]])) };
    state.log.push(`${player} called liar on ${state.bid.player}'s ${qty} ${face}s. There were ${actual}. ${loser} loses a die.`);
    if (!state.counts[loser]) { state.out.push(loser); state.log.push(`${loser} is out.`); }
    const left = alive(state);
    if (left.length === 1) {
      state.status = 'finished';
      state.winners = left;
      state.log.push(`${left[0]} wins!`);
      return;
    }
    state.turn = state.counts[loser] ? state.players.indexOf(loser) : nextAlive(state, state.players.indexOf(loser));
    newRound(state);
    return;
  }
  throw new Error('Bid or call liar.');
}

function view(state, player) {
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state),
    cup: state.cups[player] && state.counts[player] ? state.cups[player] : [],
    counts: state.counts, total: totalDice(state), bid: state.bid, bids: state.bids.slice(-8),
    reveal: state.reveal, roundNo: state.roundNo, out: state.out,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : `Dice left: ${alive(state).map((p) => `${p} ${state.counts[p]}`).join(', ')}`);
const turnMessage = (state) => (state.bid ? `${state.bid.player} bid ${state.bid.qty} ${state.bid.face}s. Raise or call liar.` : "Your bid in Liar's Dice.");
const finalScores = (state) => ({ scores: { ...state.counts }, lowWins: false });

module.exports = { name: "Liar's Dice", minPlayers: 2, maxPlayers: 6, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, higher };
