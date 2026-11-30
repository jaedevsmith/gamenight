'use strict';
// Stratego rules shared by the server engine and the browser.
// Internally a rank is its strength: 10 Marshal down to 2 Scout, 1 the Spy, 'B' Bomb, 'F' Flag; higher wins.
// What players see is the classic US numbering, where the Marshal is 1 and the Scout is 9 (see `label`).
(function (root) {
  const SIZE = 10;
  const LAKES = new Set(['4,2', '4,3', '5,2', '5,3', '4,6', '4,7', '5,6', '5,7']);
  const ARMY = [[10, 1], [9, 1], [8, 2], [7, 3], [6, 4], [5, 4], [4, 4], [3, 5], [2, 8], [1, 1], ['B', 6], ['F', 1]];
  const NAME = { 10: 'Marshal', 9: 'General', 8: 'Colonel', 7: 'Major', 6: 'Captain', 5: 'Lieutenant', 4: 'Sergeant', 3: 'Miner', 2: 'Scout', 1: 'Spy', B: 'Bomb', F: 'Flag' };
  // Printed number: Marshal 1, General 2, ... Miner 8, Scout 9, Spy S.
  const label = (rank) => (rank === 1 ? 'S' : typeof rank === 'number' ? String(11 - rank) : rank);
  // "Captain (5)" for numbered pieces, just the name for the Spy, bombs and the flag.
  const titled = (rank) => (typeof rank === 'number' && rank > 1 ? `${NAME[rank]} (${label(rank)})` : NAME[rank]);
  const isLake = (r, c) => LAKES.has(`${r},${c}`);
  const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  const movable = (rank) => rank !== 'B' && rank !== 'F';
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  // Squares the piece at (r, c) may move to. `rank` is the piece's rank; `owner` is who owns it.
  // board[r][c] is null or an object with an `owner` field. Scouts slide any distance through empty
  // squares and may attack at the end of the slide; everything else moves one square.
  function targets(board, r, c, rank, owner) {
    if (!movable(rank)) return [];
    const out = [];
    for (const [dr, dc] of DIRS) {
      for (let k = 1; k < SIZE; k++) {
        const nr = r + dr * k;
        const nc = c + dc * k;
        if (!inside(nr, nc) || isLake(nr, nc)) break;
        const cell = board[nr][nc];
        if (cell && cell.owner === owner) break;
        out.push([nr, nc]);
        if (cell || rank !== 2) break;
      }
    }
    return out;
  }

  // Who survives when `att` attacks `def`: 'attacker', 'defender' or 'neither'.
  function battle(att, def) {
    if (def === 'F') return 'attacker';
    if (def === 'B') return att === 3 ? 'attacker' : 'defender';
    if (att === 1 && def === 10) return 'attacker';
    if (att === def) return 'neither';
    return att > def ? 'attacker' : 'defender';
  }

  const api = { SIZE, LAKES, ARMY, NAME, label, titled, isLake, inside, movable, targets, battle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StrategoRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
