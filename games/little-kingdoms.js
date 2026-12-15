'use strict';
// Kingdomino, 2 to 4 players. 48 numbered land tiles, each two squares of
// wheat, forest, lake, grass, swamp or mine, some with crowns. Higher numbers are better (more crowns).
// Each round a row of tiles (4, or 3 with three players) is laid out in number order and everyone picks
// one for next round; with two players each of you picks two. The lower your pick, the earlier you
// choose next time. On your turn you add the tile you picked last round to your kingdom, then pick from
// the new row. A tile must touch your castle or a matching land, and the kingdom must fit a 5 x 5 square.
// If it can't go anywhere it's thrown away. Score each connected patch of one land: squares x crowns.
// The tiles are our own set.
const L = require('./lib');

const TERRAINS = ['W', 'F', 'L', 'G', 'S', 'M']; // wheat, forest, lake, grass, swamp, mine
const TILES = [
  ['W', 0, 'W', 0], ['W', 0, 'W', 0], ['F', 0, 'F', 0], ['F', 0, 'F', 0], ['F', 0, 'F', 0], ['F', 0, 'F', 0], ['L', 0, 'L', 0], ['L', 0, 'L', 0], ['L', 0, 'L', 0], ['G', 0, 'G', 0], ['G', 0, 'G', 0], ['S', 0, 'S', 0],
  ['W', 0, 'F', 0], ['W', 0, 'L', 0], ['W', 0, 'G', 0], ['W', 0, 'S', 0], ['F', 0, 'L', 0], ['F', 0, 'G', 0],
  ['W', 1, 'F', 0], ['W', 1, 'L', 0], ['W', 1, 'G', 0], ['W', 1, 'S', 0], ['W', 1, 'M', 0], ['F', 1, 'W', 0], ['F', 1, 'W', 0], ['F', 1, 'W', 0], ['F', 1, 'W', 0], ['F', 1, 'L', 0], ['F', 1, 'G', 0],
  ['L', 1, 'W', 0], ['L', 1, 'W', 0], ['L', 1, 'F', 0], ['L', 1, 'F', 0], ['L', 1, 'F', 0], ['L', 1, 'F', 0], ['W', 0, 'G', 1], ['L', 0, 'G', 1], ['W', 0, 'S', 1], ['G', 0, 'S', 1], ['M', 1, 'W', 0],
  ['W', 0, 'G', 2], ['L', 0, 'G', 2], ['W', 0, 'S', 2], ['G', 0, 'S', 2], ['M', 2, 'W', 0], ['S', 0, 'M', 2], ['S', 0, 'M', 2], ['W', 0, 'M', 3],
].map(([a, ca, b, cb], i) => ({ n: i + 1, a: { t: a, c: ca }, b: { t: b, c: cb } }));
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const key = (x, y) => `${x},${y}`;

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Kingdomino is for 2 to 4 players.');
  const n = players.length;
  const count = n === 2 ? 24 : n === 3 ? 36 : 48;
  const pile = L.shuffle(TILES.map((t) => ({ ...t }))).slice(0, count);
  const per = n === 3 ? 3 : 4;
  // Kings: two each with two players, one each otherwise. The first picks go in a random order.
  const kings = L.shuffle(n === 2 ? [players[0], players[0], players[1], players[1]] : [...players]);
  const state = {
    type: 'little-kingdoms', players: [...players], per, pile,
    lands: Object.fromEntries(players.map((p) => [p, { [key(0, 0)]: { t: 'castle', c: 0 } }])),
    line: [], next: draw(pile, per).map((tile) => ({ tile, owner: null })),
    pickOrder: kings, // first round: who picks, in order
    phase: 'first', at: 0, roundNo: 0, discarded: Object.fromEntries(players.map((p) => [p, 0])),
    last: null, moveNo: 0, status: 'active', winners: [], log: ['The first row is out. Pick your tiles.'],
  };
  return state;
}
function draw(pile, per) { return pile.splice(0, per).sort((a, b) => a.n - b.n); }
const actor = (state) => (state.phase === 'first' ? state.pickOrder[state.at] : state.line[state.at] && state.line[state.at].owner);
const waitingOn = (state) => (state.status === 'active' && actor(state) ? [actor(state)] : []);
const currentPlayer = (state) => waitingOn(state)[0] || null;

function fits(land, cells) {
  const all = Object.keys(land).map((k) => k.split(',').map(Number)).concat(cells.map((c) => [c.x, c.y]));
  const xs = all.map((c) => c[0]);
  const ys = all.map((c) => c[1]);
  return Math.max(...xs) - Math.min(...xs) < 5 && Math.max(...ys) - Math.min(...ys) < 5;
}
// Squares for a tile placed with half a at (x, y), half b one step in dir.
const squares = (tile, x, y, dir) => [{ x, y, ...tile.a }, { x: x + DIRS[dir][0], y: y + DIRS[dir][1], ...tile.b }];
function legal(land, tile, x, y, dir) {
  const sq = squares(tile, x, y, dir);
  if (sq.some((s) => land[key(s.x, s.y)])) return false;
  if (!fits(land, sq)) return false;
  return sq.some((s) => DIRS.some(([dx, dy]) => { const o = land[key(s.x + dx, s.y + dy)]; return o && (o.t === 'castle' || o.t === s.t); }));
}
function placements(land, tile) {
  const out = [];
  for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) for (let d = 0; d < 4; d++) if (legal(land, tile, x, y, d)) out.push({ x, y, dir: d });
  return out;
}
function score(land) {
  const seen = new Set();
  let total = 0;
  const regions = [];
  for (const [k, sq] of Object.entries(land)) {
    if (seen.has(k) || sq.t === 'castle') continue;
    let size = 0;
    let crowns = 0;
    const stack = [k];
    seen.add(k);
    while (stack.length) {
      const cur = stack.pop();
      const [x, y] = cur.split(',').map(Number);
      size++;
      crowns += land[cur].c;
      for (const [dx, dy] of DIRS) {
        const nk = key(x + dx, y + dy);
        if (!seen.has(nk) && land[nk] && land[nk].t === sq.t) { seen.add(nk); stack.push(nk); }
      }
    }
    total += size * crowns;
    regions.push({ t: sq.t, size, crowns });
  }
  return { total, regions };
}

function advance(state) {
  state.moveNo++;
  state.at++;
  if (state.phase === 'first') {
    if (state.at >= state.pickOrder.length) startRound(state);
    return;
  }
  if (state.at < state.line.length) return;
  startRound(state);
}
function startRound(state) {
  state.roundNo++;
  state.line = state.next;
  state.next = state.pile.length ? draw(state.pile, state.per).map((tile) => ({ tile, owner: null })) : [];
  state.phase = 'build';
  state.at = 0;
  if (!state.line.length || state.line.every((s) => !s.owner)) finish(state);
}
function finish(state) {
  const scores = Object.fromEntries(state.players.map((p) => [p, score(state.lands[p]).total]));
  const best = Math.max(...Object.values(scores));
  let top = state.players.filter((p) => scores[p] === best);
  // Ties: the biggest patch, then the most crowns.
  const biggest = (p) => Math.max(0, ...score(state.lands[p]).regions.map((r) => r.size));
  const b = Math.max(...top.map(biggest));
  top = top.filter((p) => biggest(p) === b);
  state.status = 'finished';
  state.winners = top;
  state.log.push(`Game over. ${top.join(' and ')} ${top.length > 1 ? 'tie' : 'wins'} with ${best}.`);
}

function move(state, player, action) {
  if (state.status !== 'active') throw new Error('This game is over.');
  if (actor(state) !== player) throw new Error(`It's ${actor(state)}'s turn.`);
  const pickIt = (slot, required) => {
    if (!state.next.length) return;
    const s = state.next[slot];
    if (!s) { if (required) throw new Error('Pick a tile from the new row.'); return; }
    if (s.owner) throw new Error('Someone already picked that tile.');
    s.owner = player;
    return s.tile.n;
  };
  if (state.phase === 'first') {
    if (action.type !== 'pick') throw new Error('Pick a tile.');
    const n = pickIt(action.pick, true);
    state.last = { player, picked: n };
    state.log.push(`${player} picked tile ${n}.`);
    return advance(state);
  }
  const mine = state.line[state.at];
  const land = state.lands[player];
  if (action.type === 'place') {
    const { x, y, dir } = action;
    if (![0, 1, 2, 3].includes(dir) || !Number.isInteger(x) || !Number.isInteger(y) || !legal(land, mine.tile, x, y, dir)) throw new Error('It has to touch your castle or a matching land, and fit in 5 x 5.');
    // Pick first (on a copy) so a bad pick doesn't leave a half move.
    if (state.next.length && (!state.next[action.pick] || state.next[action.pick].owner)) throw new Error('Pick an open tile from the new row.');
    for (const s of squares(mine.tile, x, y, dir)) land[key(s.x, s.y)] = { t: s.t, c: s.c };
    const n = pickIt(action.pick, true);
    state.last = { player, placed: mine.tile.n, cells: squares(mine.tile, x, y, dir).map((s) => key(s.x, s.y)), picked: n };
    state.log.push(`${player} built tile ${mine.tile.n}${n ? ` and picked ${n}` : ''}.`);
    return advance(state);
  }
  if (action.type === 'discard') {
    if (placements(land, mine.tile).length) throw new Error('That tile fits somewhere, so you have to build it.');
    if (state.next.length && (!state.next[action.pick] || state.next[action.pick].owner)) throw new Error('Pick an open tile from the new row.');
    const n = pickIt(action.pick, true);
    state.discarded[player]++;
    state.last = { player, discarded: mine.tile.n, picked: n };
    state.log.push(`${player} couldn't fit tile ${mine.tile.n}${n ? ` and picked ${n}` : ''}.`);
    return advance(state);
  }
  throw new Error('Build your tile.');
}

function view(state, player) {
  const cur = state.phase === 'build' ? state.line[state.at] : null;
  return {
    type: state.type, players: state.players, turn: currentPlayer(state), waitingOn: waitingOn(state),
    phase: state.phase, line: state.line, next: state.next, at: state.at, current: cur ? cur.tile : null,
    lands: state.lands, scores: Object.fromEntries(state.players.map((p) => [p, score(state.lands[p]).total])),
    canPlace: cur && cur.owner === player ? placements(state.lands[player], cur.tile) : [],
    tilesLeft: state.pile.length, roundNo: state.roundNo, last: state.last, moveNo: state.moveNo,
    status: state.status, winners: state.winners, log: state.log.slice(-8),
  };
}
const summary = (state) => (state.status === 'finished' ? `Finished. ${state.winners.join(' and ')} won.` : state.players.map((p) => `${p} ${score(state.lands[p]).total}`).join(', '));
const turnMessage = () => 'Your turn in Kingdomino.';
const finalScores = (state) => ({ scores: Object.fromEntries(state.players.map((p) => [p, score(state.lands[p]).total])), lowWins: false });

module.exports = { name: 'Kingdomino', minPlayers: 2, maxPlayers: 4, create, move, view, summary, turnMessage, currentPlayer, waitingOn, finalScores, TILES, TERRAINS, legal, placements, squares, score };
