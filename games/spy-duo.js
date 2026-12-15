'use strict';
// Codenames Duet, a two-player team game. 25 words on the table. Each of you has a
// secret key: 9 of the words are your agents (green), 3 are assassins, the rest are bystanders. Your
// keys differ (they share 3 agents, and some of your agents are the other player's assassins).
// Take turns giving a one-word clue plus a number to point at your agents. The other player taps words:
// an agent (by YOUR key) and they can keep going; a bystander ends the turn; an assassin ends the game.
// Find all 15 agents before you run out of 9 turns. Claude doesn't play this one: it's for two people.
const L = require('./lib');

const WORDS = `anchor apple arrow atlas badge bakery ball balloon band bank bark bat battery beach beam bean bear bed bee bell belt bench berry bike bill bird blade block board boat bolt bomb bone book boot bottle bow bowl box brain branch brick bridge brush bubble bucket bug button cabin cake camel camera camp candle cane cap captain car card carpet cart castle cat cave cell chain chair chalk check cheese chest chick chip circle city clock cloud club coach coast coat code coin comet compass cook copper cord corn cotton court cow crab crane crash crown cup curtain dance dart deck desert diamond dice dinosaur doctor dog doll door dragon drill drum duck dust eagle earth egg engine eye fair fan farm feather fence field file film fire fish flag flame flute fly fog foot forest fork fountain fox frog frost game garden gas ghost giant glass glove goat gold grape grass guitar hammer hand harbor hat hawk heart helmet hill hole honey hook horn horse hose hotel ice iron island ivory jacket jam jet jewel joke judge jungle kangaroo key king kite knife knight ladder lamp lane laser lawn leaf lemon letter light lime line lion lock log luck magnet mail map marble mask match maze medal mercury mile milk mill mint mirror model mole moon moth mouse mouth mud nail needle nest net night note nurse nut oak ocean octopus oil olive orange organ owl paint palm pan paper park parrot party pass paste peach pearl pen pencil penguin piano pie pig pilot pin pipe pirate pit plane plant plate plot pocket point pole pool post pot press prince puzzle pyramid queen rabbit racket radio rail rain ranch ring river robot rock rocket roll roof root rope rose ruler saddle salt sand saw scale school scout screen seal shadow shark sheep shell ship shoe shop shot sink skate ski skull sky slip slug snake snow soap sock soldier soup space spider spike spoon spring spy square stable stadium staff star steam stick storm straw string sugar suit sun swan sweater table tail tank tap teacher telescope tent thread throne thumb ticket tiger tooth torch tower track train trap tree triangle truck trumpet tube turtle umbrella unicorn van vase violin volcano wagon wall watch water wave web whale wheel whip whistle wind window wing wire witch wolf worm yard`.split(' ');
const TURNS = 9;

function key() {
  // [A role, B role] per word: g = agent, x = assassin, b = bystander.
  const pairs = [...Array(3).fill('gg'), ...Array(5).fill('gb'), 'gx', ...Array(5).fill('bg'), 'xg', 'xx', 'xb', 'bx', ...Array(7).fill('bb')];
  return L.shuffle(pairs);
}

function create(players) {
  if (players.length !== 2) throw new Error('Codenames Duet is for two players.');
  const words = L.shuffle([...WORDS]).slice(0, 25);
  const k = key();
  const [a, b] = players;
  return {
    type: 'spy-duo', players: [...players], words, keys: { [a]: k.map((x) => x[0]), [b]: k.map((x) => x[1]) },
    // found[i]: 'g' once found as an agent; bystander guesses are tracked per guesser, since a bystander
    // for one key can still be an agent on the other.
    found: Array(25).fill(null), bystanders: { [a]: [], [b]: [] },
    turnsLeft: TURNS, giver: L.rand(2), phase: 'clue', clue: null, guesses: 0, clues: [],
    last: null, moveNo: 0, status: 'active', winners: [], log: [],
  };
}
const giverOf = (state) => state.players[state.giver];
const guesserOf = (state) => state.players[1 - state.giver];
const waitingOn = (state) => (state.status !== 'active' ? [] : [state.phase === 'clue' ? giverOf(state) : guesserOf(state)]);
const currentPlayer = (state) => waitingOn(state)[0] || null;
const agentsLeft = (state, p) => state.keys[p].filter((r, i) => r === 'g' && !state.found[i]).length;
const totalLeft = (state) => state.found.reduce((a, f, i) => a + (!f && state.players.some((p) => state.keys[p][i] === 'g') ? 1 : 0), 0);

function endTurn(state) {
  state.turnsLeft--;
  state.clue = null;
  state.guesses = 0;
  state.moveNo++;
  if (!totalLeft(state)) return;
  if (state.turnsLeft <= 0) {
    state.status = 'finished';
    state.winners = [];
    state.log.push(`Out of turns with ${totalLeft(state)} agent${totalLeft(state) === 1 ? '' : 's'} still hidden.`);
    return;
  }
  // Next giver: the other player, unless all their agents are found (then the same giver keeps going).
  const next = 1 - state.giver;
  state.giver = agentsLeft(state, state.players[next]) ? next : state.giver;
  if (!agentsLeft(state, giverOf(state))) state.giver = 1 - state.giver;
  state.phase = 'clue';
}
function win(state) {
  state.status = 'finished';
  state.winners = [...state.players];
  state.log.push(`All 15 agents found with ${state.turnsLeft} turn${state.turnsLeft === 1 ? '' : 's'} to spare!`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (currentPlayer(state) !== player) throw new Error(`It's ${currentPlayer(state)}'s turn.`);
  if (state.phase === 'clue') {
    if (action.type !== 'clue') throw new Error('Give a clue.');
    const word = String(action.word || '').trim();
    const n = action.count;
    if (!/^[A-Za-z'-]{2,20}$/.test(word)) throw new Error('A clue is one word.');
    if (state.words.some((w, i) => !state.found[i] && w.toLowerCase() === word.toLowerCase())) throw new Error("Your clue can't be a word on the table.");
    if (!Number.isInteger(n) || n < 0 || n > 9) throw new Error('Give a number from 0 to 9.');
    state.clue = { word, count: n, by: player };
    state.clues.push({ ...state.clue, hits: 0 });
    state.phase = 'guess';
    state.guesses = 0;
    state.last = { player, clue: state.clue };
    state.log.push(`${player}: "${word}", ${n}.`);
    return;
  }
  if (action.type === 'stop') {
    if (!state.guesses) throw new Error('Guess at least one word first.');
    state.log.push(`${player} stopped.`);
    return endTurn(state);
  }
  if (action.type !== 'guess') throw new Error('Tap a word, or stop.');
  const i = action.index;
  if (!Number.isInteger(i) || i < 0 || i > 24) throw new Error('Tap a word.');
  if (state.found[i] === 'g') throw new Error('That one is already found.');
  if (state.bystanders[player].includes(i)) throw new Error('You already know that one is a bystander for them.');
  const role = state.keys[giverOf(state)][i];
  state.guesses++;
  state.moveNo++;
  state.last = { player, guess: i, role };
  if (role === 'x') {
    state.found[i] = 'x';
    state.status = 'finished';
    state.winners = [];
    state.log.push(`${player} touched ${state.words[i]}: an assassin. Game over.`);
    return;
  }
  if (role === 'g') {
    state.found[i] = 'g';
    state.clues[state.clues.length - 1].hits++;
    state.log.push(`${player} found ${state.words[i]}.`);
    if (!totalLeft(state)) return win(state);
    if (!agentsLeft(state, giverOf(state))) { state.log.push(`That's all of ${giverOf(state)}'s agents.`); return endTurn(state); }
    return;
  }
  state.bystanders[player].push(i);
  state.log.push(`${player} touched ${state.words[i]}: a bystander.`);
  endTurn(state);
}

function view(state, player) {
  const over = state.status !== 'active';
  const other = state.players.find((p) => p !== player);
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state),
    phase: state.phase, giver: giverOf(state), guesser: guesserOf(state),
    words: state.words, key: state.keys[player], otherKey: over ? state.keys[other] : null,
    found: state.found, bystanders: state.bystanders, clue: state.clue, clues: state.clues.slice(-12),
    guesses: state.guesses, turnsLeft: state.turnsLeft, left: totalLeft(state),
    teams: [state.players], last: state.last, moveNo: state.moveNo,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? (state.winners.length ? 'Finished: all agents found!' : 'Finished: the spies lost.') : `${totalLeft(state)} agents left, ${state.turnsLeft} turns.`);
const turnMessage = (state) => (state.phase === 'clue' ? 'Codenames Duet: your turn to give a clue.' : `Codenames Duet: ${state.clue.by} says "${state.clue.word}", ${state.clue.count}.`);
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, 15 - totalLeft(state)])), lowWins: false });

module.exports = { name: 'Codenames Duet', minPlayers: 2, maxPlayers: 2, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, WORDS };
