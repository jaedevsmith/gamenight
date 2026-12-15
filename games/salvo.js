'use strict';
// Battleship, two players on 10 x 10 grids. Fleet: 5, 4, 3, 3 and 2 long.
// Both of you place ships at the same time (or let the game place them). Then take turns firing one
// shot. A hit says "hit"; the last hit on a ship says which ship sank. Sink the whole fleet to win.
// House rule: a hit earns another shot.
const L = require('./lib');

const N = 10;
const FLEET = [['Carrier', 5], ['Battleship', 4], ['Cruiser', 3], ['Submarine', 3], ['Destroyer', 2]];
const options = [{ id: 'again', label: 'A hit earns another shot', default: false }];
const cellsOf = (s) => Array.from({ length: s.len }, (_, i) => [s.x + (s.dir === 'h' ? i : 0), s.y + (s.dir === 'v' ? i : 0)]);

function validFleet(ships) {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return 'Place all five ships.';
  const taken = new Set();
  for (let i = 0; i < FLEET.length; i++) {
    const s = ships[i];
    if (!s || s.len !== FLEET[i][1] || !['h', 'v'].includes(s.dir) || !Number.isInteger(s.x) || !Number.isInteger(s.y)) return 'Something is off with your ships.';
    for (const [x, y] of cellsOf(s)) {
      if (x < 0 || y < 0 || x >= N || y >= N) return 'A ship hangs off the edge.';
      if (taken.has(`${x},${y}`)) return 'Two ships overlap.';
      taken.add(`${x},${y}`);
    }
  }
  return null;
}
function randomFleet() {
  for (;;) {
    const ships = FLEET.map(([, len]) => ({ len, dir: L.rand(2) ? 'h' : 'v', x: 0, y: 0 }));
    let ok = true;
    const taken = new Set();
    for (const s of ships) {
      let placed = false;
      for (let t = 0; t < 200 && !placed; t++) {
        s.x = L.rand(N - (s.dir === 'h' ? s.len - 1 : 0));
        s.y = L.rand(N - (s.dir === 'v' ? s.len - 1 : 0));
        const cs = cellsOf(s);
        if (cs.every(([x, y]) => !taken.has(`${x},${y}`))) { cs.forEach(([x, y]) => taken.add(`${x},${y}`)); placed = true; }
      }
      if (!placed) { ok = false; break; }
    }
    if (ok) return ships;
  }
}

function create(players, opts = {}) {
  if (players.length !== 2) throw new Error('Battleship is for two players.');
  return {
    type: 'salvo', players: [...players], rules: { again: !!(opts.rules || {}).again },
    phase: 'setup', fleets: { [players[0]]: null, [players[1]]: null },
    shots: { [players[0]]: {}, [players[1]]: {} }, // shots each player has fired: "x,y" -> hit/miss/sunk
    turn: L.rand(2), last: null, shotNo: 0, status: 'active', winners: [], log: ['Place your ships.'],
  };
}
const waitingOn = (state) => {
  if (state.status !== 'active') return [];
  if (state.phase === 'setup') return state.players.filter((p) => !state.fleets[p]);
  return [state.players[state.turn]];
};
const currentPlayer = (state) => waitingOn(state)[0] || null;
const other = (state, p) => state.players.find((x) => x !== p);
function sunk(state, owner, ship) {
  const shots = state.shots[other(state, owner)];
  return cellsOf(ship).every(([x, y]) => shots[`${x},${y}`]);
}
const afloat = (state, owner) => (state.fleets[owner] || []).filter((s) => !sunk(state, owner, s)).map((s) => s.len);

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (!state.players.includes(player)) throw new Error("You're not in this game.");
  if (state.phase === 'setup') {
    if (state.fleets[player]) throw new Error('Your ships are set. Waiting on the other player.');
    let ships;
    if (action.type === 'random') ships = randomFleet();
    else if (action.type === 'place') {
      ships = (action.ships || []).map((s) => ({ x: s.x, y: s.y, len: s.len, dir: s.dir }));
      const err = validFleet(ships);
      if (err) throw new Error(err);
    } else throw new Error('Place your ships first.');
    state.fleets[player] = ships;
    state.log.push(`${player} is ready.`);
    if (state.players.every((p) => state.fleets[p])) { state.phase = 'battle'; state.log.push(`${state.players[state.turn]} fires first.`); }
    return;
  }
  if (action.type !== 'fire') throw new Error('Fire a shot.');
  if (state.players[state.turn] !== player) throw new Error(`It's ${state.players[state.turn]}'s turn.`);
  const { x, y } = action;
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= N || y >= N) throw new Error('Aim inside the grid.');
  const k = `${x},${y}`;
  const mine = state.shots[player];
  if (mine[k]) throw new Error("You've already fired there.");
  const foe = other(state, player);
  const ship = state.fleets[foe].find((s) => cellsOf(s).some(([a, b]) => a === x && b === y));
  mine[k] = ship ? 'hit' : 'miss';
  let sankName = null;
  if (ship && sunk(state, foe, ship)) {
    sankName = FLEET[state.fleets[foe].indexOf(ship)][0];
    for (const [a, b] of cellsOf(ship)) mine[`${a},${b}`] = 'sunk';
  }
  state.last = { player, x, y, hit: !!ship, sank: sankName };
  state.shotNo++;
  state.log.push(`${player} fired at ${'ABCDEFGHIJ'[x]}${y + 1}: ${sankName ? `sank the ${sankName}!` : ship ? 'hit.' : 'miss.'}`);
  if (!afloat(state, foe).length) {
    state.status = 'finished';
    state.winners = [player];
    state.log.push(`${player} sank the whole fleet.`);
    return;
  }
  if (!(ship && state.rules.again)) state.turn = 1 - state.turn;
}

function view(state, player) {
  const foe = other(state, player);
  return {
    type: state.type, players: state.players, phase: state.phase, rules: state.rules,
    turn: currentPlayer(state), waitingOn: waitingOn(state),
    fleet: state.fleets[player], ready: Object.fromEntries(state.players.map((p) => [p, !!state.fleets[p]])),
    shots: state.shots, // both players' shots are public: you see where you've been shot at
    afloat: Object.fromEntries(state.players.map((p) => [p, afloat(state, p)])),
    foeFleet: state.status === 'finished' ? state.fleets[foe] : null,
    fleetNames: FLEET, last: state.last, shotNo: state.shotNo,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : state.phase === 'setup' ? 'Placing ships.' : `Ships afloat: ${state.players.map((p) => `${p} ${afloat(state, p).length}`).join(', ')}`);
const turnMessage = (state) => (state.phase === 'setup' ? 'Battleship: place your ships.' : state.last ? `${state.last.player} fired: ${state.last.sank ? `sank your ${state.last.sank}` : state.last.hit ? 'hit' : 'miss'}. Your shot.` : 'Your shot in Battleship.');
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, afloat(state, p).length])), lowWins: false });

module.exports = { name: 'Battleship', minPlayers: 2, maxPlayers: 2, options, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, FLEET, validFleet };
