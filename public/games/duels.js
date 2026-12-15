'use strict';
// Screens for the two-player board games built on games/duel.js. One frame (players, status, resign,
// rules drawer); each game draws its own board and turns taps into moves.
(() => {
  const K = Kit;
  const key = (m) => JSON.stringify(m);
  const ui = { sel: null, extra: null, for: null };
  const DOT = (c) => `<i class="du-dot" style="--c:${c}"></i>`;

  // ---------- helpers ----------
  const grid = (n, cells, cls = '') => `<div class="du-grid ${cls}" style="--n:${n}">${cells.join('')}</div>`;
  const has = (v, pred) => v.legal.some(pred);
  const find = (v, pred) => v.legal.find(pred);

  const R = {};

  // ---------- Connect 4 ----------
  R['connect-4'] = {
    colors: [['Red', '#d9332b'], ['Yellow', '#f2c230']],
    rules: ['Take turns dropping a disc into a column. It falls to the lowest open space.', 'Four of your color in a row across, down or diagonally wins. A full board is a draw.'],
    board(v) {
      const win = new Set((v.extra && v.extra.win) || []);
      const cols = [];
      for (let x = 0; x < 7; x++) {
        const can = has(v, (m) => m.col === x);
        let h = `<button class="c4-col ${can ? 'can' : ''}" data-col="${x}" ${can ? '' : 'disabled'} aria-label="Column ${x + 1}">`;
        for (let y = 0; y < 6; y++) { const i = y * 7 + x; const c = v.pos.board[i]; h += `<i class="c4-cell ${c === 0 ? 'red' : c === 1 ? 'yel' : ''} ${win.has(i) ? 'win' : ''} ${v.pos.lastCell === i ? 'last' : ''}"></i>`; }
        cols.push(`${h}</button>`);
      }
      return `<div class="c4-board">${cols.join('')}</div>`;
    },
    click(t, v) { const c = t.closest('[data-col]'); return c ? find(v, (m) => m.col === Number(c.dataset.col)) : undefined; },
  };

  // ---------- Tic-Tac-Toe ----------
  R['tic-tac-toe'] = {
    colors: [['X', '#e8604c'], ['O', '#3a8bd1']],
    rules: ['Take turns marking a square. Three in a row across, down or diagonally wins.'],
    board(v) {
      const win = new Set((v.extra && v.extra.win) || []);
      return grid(3, v.pos.board.map((c, i) => `<button class="ttt-c ${win.has(i) ? 'win' : ''}" data-cell="${i}" ${c === -1 && v.legal.length ? '' : 'disabled'}>${c === 0 ? 'X' : c === 1 ? 'O' : ''}</button>`), 'ttt');
    },
    click(t, v) { const c = t.closest('[data-cell]'); return c ? find(v, (m) => m.cell === Number(c.dataset.cell)) : undefined; },
  };

  // ---------- Ultimate Tic-Tac-Toe ----------
  R['ultimate-tic-tac-toe'] = {
    colors: [['X', '#e8604c'], ['O', '#3a8bd1']],
    rules: ['Nine small boards make one big one. Win a small board with three in a row.', 'The square you pick sends the other player to the matching small board. If that board is finished, they can go anywhere.', 'Three small boards in a row wins. If the big board fills up with no line, most small boards wins.'],
    board(v) {
      const live = new Set(v.legal.map((m) => m.b));
      const boards = [];
      for (let b = 0; b < 9; b++) {
        const won = v.pos.big[b];
        const cells = [];
        for (let i = 0; i < 9; i++) { const c = v.pos.cells[b * 9 + i]; cells.push(`<button class="ttt-c sm" data-b="${b}" data-i="${i}" ${live.has(b) && c === -1 ? '' : 'disabled'}>${c === 0 ? 'X' : c === 1 ? 'O' : ''}</button>`); }
        boards.push(`<div class="ut-small ${live.has(b) ? 'live' : ''} ${won !== -1 ? `won w${won}` : ''}">${grid(3, cells, 'ttt sm')}${won === 0 || won === 1 ? `<b class="ut-big">${won ? 'O' : 'X'}</b>` : ''}</div>`);
      }
      return `<div class="ut-board">${boards.join('')}</div>`;
    },
    click(t, v) { const c = t.closest('[data-b]'); return c ? find(v, (m) => m.b === Number(c.dataset.b) && m.i === Number(c.dataset.i)) : undefined; },
  };

  // ---------- Gomoku ----------
  R.gomoku = {
    colors: [['Black', '#1d1a22'], ['White', '#f3f0e6']],
    rules: ['Take turns placing a stone on any empty point. Five or more in a row wins. Black goes first.'],
    board(v) {
      return grid(15, v.pos.board.map((c, i) => `<button class="go-pt ${c === 0 ? 'b' : c === 1 ? 'w' : ''} ${v.pos.lastCell === i ? 'last' : ''}" data-cell="${i}" ${c === -1 && v.legal.length ? '' : 'disabled'}></button>`), 'go-board');
    },
    click(t, v) { const c = t.closest('[data-cell]'); return c ? find(v, (m) => m.cell === Number(c.dataset.cell)) : undefined; },
  };

  // ---------- Othello ----------
  R.othello = {
    colors: [['Black', '#1d1a22'], ['White', '#f3f0e6']],
    rules: ['Place a disc so that it traps a straight line of the other color between it and one of your discs; every trapped disc flips.', 'If you can\'t make a move, you pass. When neither player can move, most discs wins.'],
    board(v) {
      const can = new Set(v.legal.filter((m) => !m.pass).map((m) => m.cell));
      return grid(8, v.pos.board.map((c, i) => `<button class="oth-c ${can.has(i) ? 'can' : ''}" data-cell="${i}" ${can.has(i) ? '' : 'disabled'}>${c === -1 ? '' : `<i class="oth-d ${c ? 'w' : 'b'} ${v.pos.lastCell === i ? 'last' : ''}"></i>`}</button>`), 'oth');
    },
    score(v) { return [0, 1].map((s) => v.pos.board.filter((c) => c === s).length); },
    actions(v) { return has(v, (m) => m.pass) ? '<button class="btn primary" data-pass>No moves: pass</button>' : ''; },
    click(t, v) { if (t.closest('[data-pass]')) return find(v, (m) => m.pass); const c = t.closest('[data-cell]'); return c ? find(v, (m) => m.cell === Number(c.dataset.cell)) : undefined; },
  };

  // ---------- Checkers ----------
  const pathPick = (v, from, to) => find(v, (m) => m.path[0] === from && m.path[m.path.length - 1] === to);
  R.checkers = {
    colors: [['Red', '#d9332b'], ['Black', '#2b2731']],
    flip: true,
    rules: ['Move diagonally forward one square on the dark squares. Kings (crowned on the far row) move both ways.', 'Jump over an opponent\'s piece to take it. Jumps are required, and you keep jumping while you can.', 'Take all their pieces or leave them with no move to win. 40 moves each with no capture or man move is a draw.'],
    board(v) {
      const froms = new Set(v.legal.map((m) => m.path[0]));
      const tos = new Set(ui.sel !== null ? v.legal.filter((m) => m.path[0] === ui.sel).map((m) => m.path[m.path.length - 1]) : []);
      const last = new Set(v.pos.lastPath || []);
      const order = [...Array(64).keys()]; if (v.mySide === 1) order.reverse();
      return grid(8, order.map((i) => { const c = v.pos.board[i]; const dark = ((i % 8) + Math.floor(i / 8)) % 2 === 1; return `<button class="ck-c ${dark ? 'dk' : ''} ${tos.has(i) ? 'to' : ''} ${last.has(i) ? 'last' : ''}" data-sq="${i}" ${dark ? '' : 'disabled'}>${c === -1 ? '' : `<i class="ck-p ${c % 2 ? 'blk' : 'red'} ${c >= 2 ? 'king' : ''} ${ui.sel === i ? 'sel' : ''} ${froms.has(i) ? 'can' : ''}"></i>`}</button>`; }), 'ck');
    },
    click(t, v) {
      const c = t.closest('[data-sq]'); if (!c) return undefined; const i = Number(c.dataset.sq);
      if (ui.sel !== null) { const m = pathPick(v, ui.sel, i); if (m) { ui.sel = null; return m; } }
      ui.sel = v.legal.some((m) => m.path[0] === i) ? (ui.sel === i ? null : i) : null; return 'redraw';
    },
  };

  // ---------- Chess ----------
  // \uFE0E keeps phones from drawing these as emoji.
  const GLYPH = { K: '♚\uFE0E', Q: '♛\uFE0E', R: '♜\uFE0E', B: '♝\uFE0E', N: '♞\uFE0E', P: '♟\uFE0E' };
  R.chess = {
    colors: [['White', '#f3f0e6'], ['Black', '#1d1a22']],
    rules: ['Standard chess: castling, en passant and promotion (you pick the piece). Checkmate wins.', 'Draws: stalemate, 50 moves each with no capture or pawn move, the same position three times, or too little material to mate.', 'Tap a piece to see where it can go, then tap the square.'],
    board(v) {
      const froms = new Set(v.legal.map((m) => m.from));
      const tos = new Set(ui.sel !== null ? v.legal.filter((m) => m.from === ui.sel).map((m) => m.to) : []);
      const last = v.pos.last ? [v.pos.last.from, v.pos.last.to] : [];
      const king = v.extra && v.extra.check ? v.pos.board.indexOf(v.pos.side === 0 ? 'K' : 'k') : -1;
      const order = [...Array(64).keys()]; if (v.mySide === 1) order.reverse();
      const cells = order.map((i) => { const c = v.pos.board[i]; const dark = ((i % 8) + Math.floor(i / 8)) % 2 === 1; return `<button class="ch-c ${dark ? 'dk' : ''} ${tos.has(i) ? (c ? 'cap' : 'to') : ''} ${last.includes(i) ? 'last' : ''} ${ui.sel === i ? 'sel' : ''} ${king === i ? 'chk' : ''} ${froms.has(i) ? 'can' : ''}" data-sq="${i}">${c ? `<span class="ch-p ${c === c.toUpperCase() ? 'w' : 'b'}">${GLYPH[c.toUpperCase()]}</span>` : ''}</button>`; });
      const promo = ui.extra && ui.extra.promo ? `<div class="overlay"><div class="sheet"><h2>Promote to</h2><div class="group">${['Q', 'R', 'B', 'N'].map((p) => `<button class="btn ch-promo" data-promo="${p}">${GLYPH[p]} ${{ Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight' }[p]}</button>`).join('')}</div></div></div>` : '';
      return grid(8, cells, 'ch') + promo;
    },
    click(t, v) {
      const pr = t.closest('[data-promo]');
      if (pr && ui.extra && ui.extra.promo) { const { from, to } = ui.extra.promo; ui.extra = null; ui.sel = null; return find(v, (m) => m.from === from && m.to === to && m.promo === pr.dataset.promo); }
      const c = t.closest('[data-sq]'); if (!c) return undefined; const i = Number(c.dataset.sq);
      if (ui.sel !== null) {
        const ms = v.legal.filter((m) => m.from === ui.sel && m.to === i);
        if (ms.length > 1) { ui.extra = { promo: { from: ui.sel, to: i } }; return 'redraw'; }
        if (ms.length === 1) { ui.sel = null; return ms[0]; }
      }
      ui.sel = v.legal.some((m) => m.from === i) && ui.sel !== i ? i : null; return 'redraw';
    },
  };

  // ---------- Mancala / Oware ----------
  function pitsBoard(v, opts) {
    const me = v.mySide === 1 ? 1 : 0;
    const can = new Set(v.legal.map((m) => m.pit));
    const pit = (i) => `<button class="mc-pit ${can.has(i) ? 'can' : ''} ${v.pos.lastPit === i ? 'last' : ''}" data-pit="${i}" ${can.has(i) ? '' : 'disabled'}><b>${v.pos.pits[i]}</b>${'<i></i>'.repeat(Math.min(v.pos.pits[i], 12))}</button>`;
    const mine = opts.side(me); const theirs = opts.side(1 - me).slice().reverse();
    return `<div class="mc-board">${opts.store ? `<div class="mc-store"><b>${opts.store(1 - me)}</b><small>theirs</small></div>` : ''}<div class="mc-rows"><div class="mc-row">${theirs.map(pit).join('')}</div><div class="mc-row">${mine.map(pit).join('')}</div></div>${opts.store ? `<div class="mc-store mine"><b>${opts.store(me)}</b><small>yours</small></div>` : ''}</div>`;
  }
  R.mancala = {
    colors: [['South', '#e8b24c'], ['North', '#7fb8e6']],
    rules: ['Pick up all the stones in one of your pits (bottom row) and sow them one by one counter-clockwise, into your store on the right but never the other player\'s.', 'End in your store: go again. End in an empty pit on your side: capture it and the stones in the pit opposite.', 'When one side is empty, each player keeps what\'s left on their side. Most stones in the store wins.'],
    board(v) { return pitsBoard(v, { side: (s) => (s ? [7, 8, 9, 10, 11, 12] : [0, 1, 2, 3, 4, 5]), store: (s) => v.pos.pits[s ? 13 : 6] }); },
    score(v) { return [v.pos.pits[6], v.pos.pits[13]]; },
    click(t, v) { const c = t.closest('[data-pit]'); return c ? find(v, (m) => m.pit === Number(c.dataset.pit)) : undefined; },
  };
  R.oware = {
    colors: [['South', '#e8b24c'], ['North', '#7fb8e6']],
    rules: ['Pick up a pit on your side (bottom row) and sow counter-clockwise, skipping the pit you emptied.', 'If your last seed makes 2 or 3 in one of their pits, you capture it, and keep capturing backward while those pits hold 2 or 3.', 'You must leave the other player something to play if you can. More than 24 captured wins.'],
    board(v) { return pitsBoard(v, { side: (s) => (s ? [6, 7, 8, 9, 10, 11] : [0, 1, 2, 3, 4, 5]), store: (s) => v.pos.store[s] }); },
    score(v) { return v.pos.store; },
    click(t, v) { const c = t.closest('[data-pit]'); return c ? find(v, (m) => m.pit === Number(c.dataset.pit)) : undefined; },
  };

  // ---------- Dots and Boxes ----------
  R['dots-and-boxes'] = {
    colors: [['Blue', '#3a8bd1'], ['Red', '#e8604c']],
    rules: ['Take turns drawing one line between two neighboring dots.', 'Finish the fourth side of a box and it\'s yours, and you draw again. Most boxes wins.'],
    board(v) {
      const n = v.pos.n; const S = 56; const O = 14; const W = n * S + O * 2; const H = (n + 1) * n;
      const col = (s) => (s === 0 ? '#3a8bd1' : '#e8604c');
      let svg = '';
      v.pos.boxes.forEach((b, i) => { if (b !== -1) svg += `<rect x="${O + (i % n) * S + 4}" y="${O + Math.floor(i / n) * S + 4}" width="${S - 8}" height="${S - 8}" rx="6" fill="${col(b)}" opacity=".45"/>`; });
      v.pos.lines.forEach((l, i) => {
        let x1; let y1; let x2; let y2;
        if (i < H) { const y = Math.floor(i / n); const x = i % n; x1 = O + x * S; y1 = O + y * S; x2 = x1 + S; y2 = y1; } else { const k = i - H; const y = Math.floor(k / (n + 1)); const x = k % (n + 1); x1 = O + x * S; y1 = O + y * S; x2 = x1; y2 = y1 + S; }
        const can = l === -1 && v.legal.length;
        svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${l === -1 ? 'rgba(255,255,255,.12)' : col(l)}" stroke-width="${l === -1 ? 5 : 7}" stroke-linecap="round" ${v.pos.lastLine === i ? 'class="db-last"' : ''}/>`;
        if (can) svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="22" data-line="${i}" class="db-hit"/>`;
      });
      for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) svg += `<circle cx="${O + x * S}" cy="${O + y * S}" r="5" fill="#fbf6ea"/>`;
      return `<svg class="db-board" viewBox="0 0 ${W} ${W}">${svg}</svg>`;
    },
    score(v) { return [0, 1].map((s) => v.pos.boxes.filter((b) => b === s).length); },
    click(t, v) { const c = t.closest('[data-line]'); return c ? find(v, (m) => m.line === Number(c.getAttribute('data-line'))) : undefined; },
  };

  // ---------- Nim ----------
  R.nim = {
    colors: [['First', '#e8b24c'], ['Second', '#7fb8e6']],
    rules: ['Take as many matches as you like from one row (at least one).', 'Whoever takes the last match loses (unless the "last one wins" house rule is on).', 'Tap a match: you take it and every match to its right in that row.'],
    board(v) {
      return `<div class="nim">${v.pos.rows.map((n, r) => `<div class="nim-row">${Array.from({ length: n }, (_, k) => `<button class="nim-m" data-row="${r}" data-k="${n - k}" ${v.legal.length ? '' : 'disabled'} aria-label="Take ${n - k} from row ${r + 1}"></button>`).join('') || '<small>empty</small>'}</div>`).join('')}</div>
        <p class="rk-hint">${v.pos.lastWins ? 'Taking the last match wins.' : 'Taking the last match loses.'}</p>`;
    },
    click(t, v) { const c = t.closest('[data-row]'); return c ? find(v, (m) => m.row === Number(c.dataset.row) && m.take === Number(c.dataset.k)) : undefined; },
  };

  // ---------- Hex ----------
  R.hex = {
    colors: [['Red', '#e8604c'], ['Blue', '#3a8bd1']],
    rules: ['Take turns placing a stone. Red tries to connect the top and bottom edges, Blue the left and right. Someone always wins.', 'After Red\'s first stone, Blue may take it over instead of playing (the swap rule), to keep the first move fair.'],
    board(v) {
      const N = 11; let rows = '';
      for (let y = 0; y < N; y++) { let r = `<div class="hx-row" style="margin-left:calc(${y} * var(--hx) / 2)">`; for (let x = 0; x < N; x++) { const i = y * N + x; const c = v.pos.board[i]; r += `<button class="hx-c ${c === 0 ? 'r' : c === 1 ? 'b' : ''} ${v.pos.lastCell === i ? 'last' : ''}" data-cell="${i}" ${c === -1 && v.legal.length ? '' : 'disabled'}></button>`; } rows += `${r}</div>`; }
      return `<div class="hx-wrap"><div class="hx">${rows}</div></div>`;
    },
    actions(v) { return has(v, (m) => m.swap) ? '<button class="btn" data-swap>Swap: take Red\'s first stone</button>' : ''; },
    click(t, v) { if (t.closest('[data-swap]')) return find(v, (m) => m.swap); const c = t.closest('[data-cell]'); return c ? find(v, (m) => m.cell === Number(c.dataset.cell)) : undefined; },
  };

  // ---------- Pentago ----------
  R.pentago = {
    colors: [['White', '#f3f0e6'], ['Black', '#1d1a22']],
    rules: ['Place a marble on any empty spot, then turn one of the four quarters a quarter turn either way.', 'Five in a row (after the turn) wins. If both players get five at once, or the board fills, it\'s a draw.'],
    board(v) {
      const cells = [];
      for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { const i = y * 6 + x; const c = v.pos.board[i]; cells.push(`<button class="pg-c q${(y >= 3 ? 2 : 0) + (x >= 3 ? 1 : 0)} ${ui.sel === i ? 'sel' : ''} ${v.pos.lastCell === i ? 'last' : ''}" data-cell="${i}" ${c === -1 && v.legal.length ? '' : 'disabled'}>${c === -1 ? (ui.sel === i ? '<i class="pg-m ghost"></i>' : '') : `<i class="pg-m ${c ? 'b' : 'w'}"></i>`}</button>`); }
      const twist = ui.sel !== null ? `<div class="pg-twist">${['Top left', 'Top right', 'Bottom left', 'Bottom right'].map((n, q) => `<div><small>${n}</small><button class="btn sm" data-q="${q}" data-cw="0">↺</button><button class="btn sm" data-q="${q}" data-cw="1">↻</button></div>`).join('')}</div>` : '';
      return grid(6, cells, 'pg') + twist;
    },
    click(t, v) {
      const q = t.closest('[data-q]');
      if (q && ui.sel !== null) { const cell = ui.sel; ui.sel = null; return find(v, (m) => m.cell === cell && m.q === Number(q.dataset.q) && m.cw === (q.dataset.cw === '1')); }
      const c = t.closest('[data-cell]'); if (c) { const i = Number(c.dataset.cell); ui.sel = ui.sel === i ? null : i; return 'redraw'; }
      return undefined;
    },
  };

  // ---------- Nine Men's Morris ----------
  const MM_XY = (() => { const out = []; for (const [r, s] of [[0, 6], [1, 4], [2, 2]]) { const o = r; const pts = [[o, o], [3, o], [6 - o, o], [6 - o, 3], [6 - o, 6 - o], [3, 6 - o], [o, 6 - o], [o, 3]]; out.push(...pts); void s; } return out; })();
  R['nine-mens-morris'] = {
    colors: [['White', '#f3f0e6'], ['Black', '#1d1a22']],
    rules: ['First place your nine pieces one at a time, then slide them along the lines to a neighboring empty point.', 'Three in a line (a mill) lets you take one of their pieces, but not one in a mill unless that\'s all they have.', 'Down to three pieces, you can fly to any empty point. Down to two, or no moves, and you lose.'],
    board(v) {
      const S = 40; const O = 20; const W = 6 * S + O * 2;
      const placing = v.legal.length && v.legal[0].from === undefined;
      const takeMode = ui.extra && ui.extra.take;
      const takes = new Set(takeMode ? v.legal.filter((m) => m.to === ui.extra.to && m.from === ui.extra.from).map((m) => m.take) : []);
      const tos = new Set(ui.sel !== null ? v.legal.filter((m) => m.from === ui.sel).map((m) => m.to) : placing ? v.legal.map((m) => m.to) : []);
      let svg = '';
      for (const r of [0, 1, 2]) { const a = O + r * S; const b = O + (6 - r) * S; svg += `<rect x="${a}" y="${a}" width="${b - a}" height="${b - a}" fill="none" stroke="#e9dcc0" stroke-width="3"/>`; }
      for (const [x1, y1, x2, y2] of [[3, 0, 3, 2], [3, 4, 3, 6], [0, 3, 2, 3], [4, 3, 6, 3]]) svg += `<line x1="${O + x1 * S}" y1="${O + y1 * S}" x2="${O + x2 * S}" y2="${O + y2 * S}" stroke="#e9dcc0" stroke-width="3"/>`;
      MM_XY.forEach(([x, y], i) => {
        const c = v.pos.board[i]; const cx = O + x * S; const cy = O + y * S;
        svg += `<circle cx="${cx}" cy="${cy}" r="${c === -1 ? 6 : 14}" fill="${c === 0 ? '#f3f0e6' : c === 1 ? '#1d1a22' : '#e9dcc0'}" stroke="${ui.sel === i ? '#f2b33d' : takes.has(i) ? '#e8604c' : '#000'}" stroke-width="${ui.sel === i || takes.has(i) ? 4 : 1}"/>`;
        if (tos.has(i) && !takeMode) svg += `<circle cx="${cx}" cy="${cy}" r="10" fill="none" stroke="#f2b33d" stroke-width="3"/>`;
        svg += `<circle cx="${cx}" cy="${cy}" r="18" fill="transparent" data-pt="${i}" class="db-hit"/>`;
      });
      return `<svg class="mm-board" viewBox="0 0 ${W} ${W}">${svg}</svg><p class="rk-hint">In hand: you ${v.pos.hand[v.mySide] ?? 0}, them ${v.pos.hand[1 - v.mySide] ?? 0}.${takeMode ? ' <b>Mill! Tap a piece to take.</b>' : ''}</p>`;
    },
    click(t, v) {
      const c = t.closest('[data-pt]'); if (!c) return undefined; const i = Number(c.getAttribute('data-pt'));
      if (ui.extra && ui.extra.take) { const m = find(v, (x) => x.to === ui.extra.to && x.from === ui.extra.from && x.take === i); if (m) { ui.extra = null; ui.sel = null; return m; } return undefined; }
      const placing = v.legal.length && v.legal[0].from === undefined;
      const pick = (from, to) => { const ms = v.legal.filter((m) => m.to === to && m.from === from); if (!ms.length) return undefined; if (ms[0].take !== undefined) { ui.extra = { take: true, from, to }; return 'redraw'; } ui.sel = null; return ms[0]; };
      if (placing) return pick(undefined, i);
      if (ui.sel !== null) { const r = pick(ui.sel, i); if (r) return r; }
      ui.sel = v.legal.some((m) => m.from === i) && ui.sel !== i ? i : null; return 'redraw';
    },
  };

  // ---------- Fox and Geese ----------
  R['fox-and-geese'] = {
    colors: [['Geese', '#f3f0e6'], ['Fox', '#e8733c']],
    rules: ['Thirteen geese against one fox on a cross-shaped board. The geese move first.', 'Geese move one step forward or sideways along the lines, never backward. The fox moves one step any way, or jumps a goose (and keeps jumping if it can) to take it.', 'The geese win by trapping the fox. The fox wins by taking enough geese that fewer than nine are left.'],
    board(v) {
      const N = 7; const froms = new Set(v.legal.map((m) => m.path[0]));
      const tos = new Set(ui.sel !== null ? v.legal.filter((m) => m.path[0] === ui.sel).map((m) => m.path[m.path.length - 1]) : []);
      const on = (x, y) => (x >= 2 && x <= 4) || (y >= 2 && y <= 4);
      const cells = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (!on(x, y)) { cells.push('<span></span>'); continue; } const c = v.pos.board[i]; cells.push(`<button class="fg-c ${tos.has(i) ? 'to' : ''} ${(v.pos.lastPath || []).includes(i) ? 'last' : ''}" data-sq="${i}">${c === 0 ? `<i class="fg-g ${froms.has(i) ? 'can' : ''} ${ui.sel === i ? 'sel' : ''}">🪿</i>` : c === 1 ? `<i class="fg-f ${ui.sel === i ? 'sel' : ''}">🦊</i>` : '<i class="fg-dot"></i>'}</button>`); }
      return grid(N, cells, 'fg') + `<p class="rk-hint">${v.pos.board.filter((c) => c === 0).length} geese left (the fox needs fewer than 9).</p>`;
    },
    click(t, v) { const c = t.closest('[data-sq]'); if (!c) return undefined; const i = Number(c.dataset.sq); if (ui.sel !== null) { const m = find(v, (x) => x.path[0] === ui.sel && x.path[x.path.length - 1] === i); if (m) { ui.sel = null; return m; } } ui.sel = v.legal.some((m) => m.path[0] === i) && ui.sel !== i ? i : null; return 'redraw'; },
  };

  // ---------- Quoridor ----------
  R.quoridor = {
    colors: [['Orange', '#e8733c'], ['Teal', '#3fb6a8']],
    flip: true,
    rules: ['Race your pawn to the far side. Each turn: move one step (you can hop straight over the other pawn, or to its side if a wall blocks the hop), or place one of your 10 walls.', 'A wall is two squares long. Walls can\'t overlap or cross, and can never completely block anyone\'s path.', 'To place a wall, tap a gold dot between squares, then pick across or down.'],
    board(v) {
      const N = 9; const flip = v.mySide === 1;
      const tr = (x, y) => (flip ? [N - 1 - x, N - 1 - y] : [x, y]);
      const tos = new Set(v.legal.filter((m) => m.to).map((m) => `${m.to.x},${m.to.y}`));
      let cells = '';
      for (let vy = 0; vy < N; vy++) for (let vx = 0; vx < N; vx++) { const [x, y] = tr(vx, vy); const pawn = v.pos.pawns.findIndex((p) => p.x === x && p.y === y); cells += `<button class="qd-c ${tos.has(`${x},${y}`) ? 'to' : ''} ${y === (v.mySide === 1 ? 8 : 0) ? 'goal' : ''}" data-x="${x}" data-y="${y}" style="grid-column:${vx * 2 + 1};grid-row:${vy * 2 + 1}">${pawn >= 0 ? `<i class="qd-p p${pawn}"></i>` : ''}</button>`; }
      let walls = '';
      for (const w of v.pos.walls) {
        // A wall at corner (x, y) sits between rows y/y+1 (h) or columns x/x+1 (v), spanning two squares.
        let [gx, gy] = flip ? [N - 2 - w.x, N - 2 - w.y] : [w.x, w.y];
        walls += w.o === 'h' ? `<i class="qd-w h" style="grid-column:${gx * 2 + 1} / span 3;grid-row:${gy * 2 + 2}"></i>` : `<i class="qd-w v" style="grid-column:${gx * 2 + 2};grid-row:${gy * 2 + 1} / span 3"></i>`;
      }
      let anchors = '';
      if (v.legal.some((m) => m.wall)) for (let gy = 0; gy < N - 1; gy++) for (let gx = 0; gx < N - 1; gx++) { const [x, y] = flip ? [N - 2 - gx, N - 2 - gy] : [gx, gy]; if (v.legal.some((m) => m.wall && m.wall.x === x && m.wall.y === y)) anchors += `<button class="qd-a ${ui.sel && ui.sel.x === x && ui.sel.y === y ? 'sel' : ''}" data-ax="${x}" data-ay="${y}" style="grid-column:${gx * 2 + 2};grid-row:${gy * 2 + 2}" aria-label="Wall spot"></button>`; }
      const pick = ui.sel ? `<div class="group qd-pick">${['h', 'v'].map((o) => (v.legal.some((m) => m.wall && m.wall.x === ui.sel.x && m.wall.y === ui.sel.y && m.wall.o === o) ? `<button class="btn sm" data-o="${o}">${o === 'h' ? 'Wall across ⟷' : 'Wall down ↕'}</button>` : '')).join('')}</div>` : '';
      return `<div class="qd">${cells}${walls}${anchors}</div>${pick}<p class="rk-hint">Walls left: you ${v.pos.left[v.mySide]}, them ${v.pos.left[1 - v.mySide]}. Get your pawn to the top of your screen.</p>`;
    },
    click(t, v) {
      const o = t.closest('[data-o]'); if (o && ui.sel) { const s = ui.sel; ui.sel = null; return find(v, (m) => m.wall && m.wall.x === s.x && m.wall.y === s.y && m.wall.o === o.dataset.o); }
      const a = t.closest('[data-ax]'); if (a) { ui.sel = { x: Number(a.dataset.ax), y: Number(a.dataset.ay) }; return 'redraw'; }
      const c = t.closest('[data-x]'); if (c) { ui.sel = null; return find(v, (m) => m.to && m.to.x === Number(c.dataset.x) && m.to.y === Number(c.dataset.y)); }
      return undefined;
    },
  };

  // ---------- Royal Game of Ur ----------
  // Board cells: row 0 = side 1's private row, row 1 = shared, row 2 = side 0's private row (flipped for side 1).
  const UR_ROSE = new Set([4, 8, 14]);
  function urCell(side, q) { if (q >= 5 && q <= 12) return { row: 1, col: q - 5 }; if (q >= 1 && q <= 4) return { row: side ? 0 : 2, col: 4 - q }; if (q === 13 || q === 14) return { row: side ? 0 : 2, col: 20 - q }; return null; }
  const pips = (n) => `<span class="ur-dice">${[0, 1, 2, 3].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  R['royal-ur'] = {
    colors: [['Light', '#f2e6c9'], ['Dark', '#3a2a1a']],
    rules: ['Race your seven pieces along your path (start → 1-4 on your row → 5-12 down the middle → 13-14 → off). Roll four two-sided dice: move one piece 0-4 squares.', 'You need the exact number to bear off. You can\'t land on your own piece.', 'In the middle row, landing on an opponent sends it back to start, except on the central rosette, which is safe.', 'Landing on a rosette (★) gives you another roll. First to bring all seven home wins.'],
    board(v) {
      const me = v.mySide < 0 ? 0 : v.mySide; const P = v.pos; const can = new Map(v.legal.filter((m) => !m.pass).map((m) => [m.from, m]));
      const cells = Array.from({ length: 3 }, () => Array(8).fill(null));
      for (let q = 1; q <= 14; q++) for (const side of [0, 1]) { const c = urCell(side, q); if (!c) continue; let row = c.row; if (me === 1 && row !== 1) row = 2 - row; cells[row][c.col] = cells[row][c.col] || { q, sides: [] }; cells[row][c.col].sides.push(side); }
      const occupant = (side, q) => P.pieces[side].filter((x) => x === q).length;
      const tgt = ui.sel !== null && can.has(ui.sel) ? can.get(ui.sel).to : null;
      let html = '<div class="ur-board">';
      for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
        const cell = cells[r][c];
        if (!cell) { html += '<i class="ur-gap"></i>'; continue; }
        const q = cell.q; const rowSide = r === 1 ? null : (r === 2 ? me : 1 - me);
        const who = r === 1 ? [0, 1].find((s) => occupant(s, q)) : (occupant(rowSide, q) ? rowSide : undefined);
        const mineHere = who === me && can.has(q);
        const isTarget = tgt !== null && tgt === q && (r === 1 || rowSide === me);
        html += `<button class="ur-sq ${UR_ROSE.has(q) ? 'rose' : ''} ${mineHere ? 'can' : ''} ${ui.sel === q && who === me ? 'sel' : ''} ${isTarget ? 'tgt' : ''}" data-q="${q}" data-row="${r}">${UR_ROSE.has(q) ? '<s>★</s>' : ''}${who !== undefined ? `<b class="ur-pc p${who}"></b>` : ''}</button>`;
      }
      html += '</div>';
      const start = (s) => P.pieces[s].filter((x) => x === 0).length; const home = (s) => P.pieces[s].filter((x) => x === 15).length;
      const canEnter = can.has(0); const canOff = [...can.values()].some((m) => m.to === 15);
      return `<div class="ur-wrap"><div class="ur-side"><span>Them: ${start(1 - me)} waiting · ${home(1 - me)} home</span></div>${html}<div class="ur-side"><button class="btn sm ${canEnter ? 'primary' : ''}" data-q="0" ${canEnter ? '' : 'disabled'}>Enter a piece (${start(me)} waiting)</button><span>${home(me)} home</span>${canOff && ui.sel !== null && can.get(ui.sel) && can.get(ui.sel).to === 15 ? '<button class="btn sm primary" data-off>Bear off</button>' : ''}</div><p class="rk-hint">${v.pos.side === me ? 'Your roll: ' : 'Their roll: '}${pips(v.pos.roll)} <b>${v.pos.roll}</b>${v.legal.some((m) => m.pass) ? ' — no move.' : ''}</p></div>`;
    },
    score(v) { return [0, 1].map((s) => v.pos.pieces[s].filter((x) => x === 15).length); },
    actions(v) { return v.legal.some((m) => m.pass) ? '<button class="btn primary" data-pass>Pass</button>' : ''; },
    click(t, v) {
      if (t.closest('[data-pass]')) return find(v, (m) => m.pass);
      if (t.closest('[data-off]')) return find(v, (m) => m.from === ui.sel && m.to === 15);
      const b = t.closest('[data-q]'); if (!b) return undefined;
      const q = Number(b.dataset.q); const m = find(v, (x) => !x.pass && x.from === q);
      if (q === 0 && m) return m;
      if (m) { if (ui.sel === q) return m; ui.sel = q; return 'redraw'; }
      if (ui.sel !== null) { const mv = find(v, (x) => x.from === ui.sel && x.to === q); if (mv) return mv; }
      return undefined;
    },
  };

  // ---------- Senet ----------
  const SENET_SPECIAL = { 15: '☥', 26: '★', 27: '≈', 28: 'III', 29: 'II', 30: 'I' };
  R.senet = {
    colors: [['Cones', '#e8c36b'], ['Spools', '#3a5a8a']],
    rules: ['Thirty squares in three rows, snaking. Five pieces each start on squares 1-10. Throw four sticks: light sides up move 1-4; none up moves 5. Throws of 1, 4 and 5 throw again.', 'Move forward. Land on a lone opposing piece to swap places with it. Two in a row protect each other; three in a row can\'t be passed.', 'Every piece must stop exactly on 26 before going on. 27 is water: back to 15.', 'From 26 a 5 bears off; from 28, 29 and 30 you need exactly 3, 2 or 1. First to bear off all five wins.'],
    board(v) {
      const P = v.pos; const can = new Map(v.legal.filter((m) => !m.pass).map((m) => [m.from, m]));
      const tgt = ui.sel !== null && can.has(ui.sel) ? can.get(ui.sel).to : null;
      const sq = (q) => { const o = P.pieces[0].includes(q) ? 0 : P.pieces[1].includes(q) ? 1 : -1; const mine = o === v.mySide && can.has(q); return `<button class="sn-sq ${mine ? 'can' : ''} ${ui.sel === q ? 'sel' : ''} ${tgt === q ? 'tgt' : ''} ${SENET_SPECIAL[q] ? 'sp' : ''}" data-q="${q}"><small>${SENET_SPECIAL[q] || q}</small>${o >= 0 ? `<b class="sn-pc p${o}"></b>` : ''}</button>`; };
      const row = (a, b) => { const out = []; if (a < b) for (let q = a; q <= b; q++) out.push(sq(q)); else for (let q = a; q >= b; q--) out.push(sq(q)); return `<div class="sn-row">${out.join('')}</div>`; };
      const off = (s) => P.pieces[s].filter((x) => x === 31).length;
      const offMove = ui.sel !== null && can.get(ui.sel) && can.get(ui.sel).to === 31;
      return `<div class="sn-board">${row(1, 10)}${row(20, 11)}${row(21, 30)}</div><p class="rk-hint">${P.side === v.mySide ? 'Your throw' : 'Their throw'}: <b>${P.roll}</b>${[1, 4, 5].includes(P.roll) ? ' (throw again after)' : ''} · borne off: you ${off(v.mySide < 0 ? 0 : v.mySide)}, them ${off(v.mySide === 1 ? 0 : 1)}${offMove ? ' · <button class="btn sm primary" data-off>Bear off</button>' : ''}</p>`;
    },
    score(v) { return [0, 1].map((s) => v.pos.pieces[s].filter((x) => x === 31).length); },
    actions(v) { return v.legal.some((m) => m.pass) ? '<button class="btn primary" data-pass>Pass</button>' : ''; },
    click(t, v) {
      if (t.closest('[data-pass]')) return find(v, (m) => m.pass);
      if (t.closest('[data-off]')) return find(v, (m) => m.from === ui.sel && m.to === 31);
      const b = t.closest('[data-q]'); if (!b) return undefined; const q = Number(b.dataset.q);
      const m = find(v, (x) => !x.pass && x.from === q);
      if (m) { if (ui.sel === q) return m; ui.sel = q; return 'redraw'; }
      if (ui.sel !== null) { const mv = find(v, (x) => x.from === ui.sel && (x.to === q || (x.to === 27 && q === 27))); if (mv) return mv; }
      return undefined;
    },
  };

  // ---------- Hus ----------
  R.hus = {
    colors: [['South', '#e8b24c'], ['North', '#7fb8e6']],
    rules: ['Each player owns two rows of eight pits (your inner row faces the other player). Two seeds in every outer pit and in the right-hand four inner pits.', 'Pick up a pit with two or more seeds and sow anticlockwise around your two rows. If the last seed lands in an occupied pit, pick it up and keep going.', 'If it lands in your inner row and the opponent\'s inner pit opposite has seeds, capture that pit and the one behind it, and keep sowing the captured seeds.', 'The move ends in an empty pit. A player who can\'t move (no pit with two or more) loses.'],
    board(v) {
      const me = v.mySide < 0 ? 0 : v.mySide; const R2 = v.pos.rings; const can = new Set(v.legal.map((m) => m.pit));
      const pit = (side, i) => { const ok = side === me && can.has(i); return `<button class="mc-pit ${ok ? 'can' : ''} ${v.pos.lastSide === side && v.pos.lastPit === i ? 'last' : ''}" data-pit="${side === me ? i : -1}" ${ok ? '' : 'disabled'}><b>${R2[side][i]}</b>${'<i></i>'.repeat(Math.min(R2[side][i], 12))}</button>`; };
      const them = 1 - me;
      // Their outer row (far), their inner row, my inner row, my outer row (near). Columns aligned so my inner i faces their inner 7-i.
      const rowTheirOuter = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => pit(them, 8 + c)).join('');
      const rowTheirInner = [7, 6, 5, 4, 3, 2, 1, 0].map((i) => pit(them, i)).join('');
      const rowMyInner = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => pit(me, i)).join('');
      const rowMyOuter = [15, 14, 13, 12, 11, 10, 9, 8].map((i) => pit(me, i)).join('');
      return `<div class="hus-board"><div class="mc-row">${rowTheirOuter}</div><div class="mc-row">${rowTheirInner}</div><div class="hus-mid"></div><div class="mc-row">${rowMyInner}</div><div class="mc-row">${rowMyOuter}</div></div>`;
    },
    score(v) { return [0, 1].map((s) => v.pos.rings[s].reduce((a, n) => a + n, 0)); },
    click(t, v) { const c = t.closest('[data-pit]'); return c && Number(c.dataset.pit) >= 0 ? find(v, (m) => m.pit === Number(c.dataset.pit)) : undefined; },
  };

  // ---------- Go ----------
  R.go = {
    colors: [['Black', '#1d1a22'], ['White', '#f6f1e4']],
    rules: ['Black plays first. Put a stone on an empty point. A group with no empty points next to it (liberties) is captured.', 'You can\'t play where your stone would have no liberties unless it captures, and you can\'t retake a single stone right back (ko).', 'Pass when you\'re done; two passes in a row end the game.', 'Area scoring: your stones plus the empty points only you surround. White gets 6.5 for going second.', 'There\'s no marking of dead stones here: capture any stones you think are dead before passing.'],
    board(v) {
      const n = v.pos.n; const can = new Set(v.legal.filter((m) => !m.pass).map((m) => m.cell));
      const stars = n === 9 ? [20, 24, 40, 56, 60] : n === 13 ? [42, 48, 84, 120, 126] : [60, 66, 72, 174, 180, 186, 288, 294, 300];
      const cells = v.pos.board.map((c, i) => `<button class="go-pt ${c === 0 ? 'b' : c === 1 ? 'w' : ''} ${v.pos.lastCell === i ? 'last' : ''} ${stars.includes(i) && c === -1 ? 'star' : ''}" data-cell="${i}" ${can.has(i) ? '' : 'disabled'}></button>`).join('');
      const a = v.extra && v.extra.area;
      return `<div class="go-board" style="--n:${n}">${cells}</div><p class="rk-hint">Captured: Black ${v.pos.caps[0]}, White ${v.pos.caps[1]}${a && (v.pos.passes || v.status !== 'active') ? ` · area: Black ${a[0]}, White ${a[1]} + 6.5` : ''}${v.pos.passes ? ' · last move was a pass' : ''}</p>`;
    },
    score(v) { return v.extra && v.extra.area && (v.pos.passes || v.status !== 'active') ? [v.extra.area[0], v.extra.area[1] + 6.5] : [v.pos.caps[0], v.pos.caps[1]]; },
    actions(v) { return v.legal.some((m) => m.pass) ? '<button class="btn" data-pass>Pass</button>' : ''; },
    click(t, v) { if (t.closest('[data-pass]')) return find(v, (m) => m.pass); const c = t.closest('[data-cell]'); return c ? find(v, (m) => m.cell === Number(c.dataset.cell)) : undefined; },
  };

  // ---------- Chinese Checkers ----------
  R['chinese-checkers'] = {
    colors: [['Red', '#e8604c'], ['Green', '#4caf6a']],
    rules: ['Move one marble a turn: a step to a neighboring hole, or a chain of jumps over single marbles into the holes beyond.', 'You can jump through the side points but not stop in them.', 'First to fill the opposite point wins (a full point with at least one of your marbles in it counts).'],
    board(v) {
      const pts = v.extra.pts; const flip = v.mySide === 1;
      const xy = ([q, r]) => { const rr = flip ? -r : r; const qq = flip ? -q : q; return [(qq + rr / 2) * 6.2 + 50, rr * 5.37 + 50]; };
      const from = new Set(v.legal.map((m) => m.from));
      const tgt = ui.sel !== null ? new Set(v.legal.filter((m) => m.from === ui.sel).map((m) => m.to)) : new Set();
      const goal = new Set(v.extra.goal[v.mySide < 0 ? 0 : v.mySide]);
      const last = v.pos.last;
      return `<div class="cc-star">${pts.map((p, i) => { const [x, y] = xy(p); const c = v.pos.board[i]; return `<button class="cc-h ${c === 0 ? 'r' : c === 1 ? 'g' : ''} ${from.has(i) ? 'can' : ''} ${ui.sel === i ? 'sel' : ''} ${tgt.has(i) ? 'tgt' : ''} ${goal.has(i) && c === -1 ? 'goal' : ''} ${last && (last.from === i || last.to === i) ? 'last' : ''}" style="left:${x}%;top:${y}%" data-h="${i}"></button>`; }).join('')}</div>`;
    },
    click(t, v) {
      const b = t.closest('[data-h]'); if (!b) return undefined; const i = Number(b.dataset.h);
      if (ui.sel !== null) { const m = find(v, (x) => x.from === ui.sel && x.to === i); if (m) return m; }
      if (v.legal.some((m) => m.from === i)) { ui.sel = ui.sel === i ? null : i; return 'redraw'; }
      return undefined;
    },
  };

  // ---------- Xiangqi ----------
  const XQ = [{ K: '帥', A: '仕', E: '相', H: '傌', R: '俥', C: '炮', P: '兵' }, { K: '將', A: '士', E: '象', H: '馬', R: '車', C: '砲', P: '卒' }];
  R.xiangqi = {
    colors: [['Red', '#c62f3b'], ['Black', '#1d1a22']],
    rules: ['Red moves first. General (帥/將): one step along a line, inside the palace (the 3 × 3 box with the X). Advisor (仕/士): one step diagonally, inside the palace.', 'Elephant (相/象): exactly two points diagonally, can\'t cross the river, blocked if the point between is taken. Horse (傌/馬): one step straight then one diagonally outward, blocked if the first point is taken.', 'Chariot (俥/車): any distance along a line. Cannon (炮/砲): moves like a chariot but captures by jumping over exactly one piece.', 'Soldier (兵/卒): one step forward; after crossing the river, sideways too.', 'The generals may never face each other on an open file. You can\'t leave your general in check. No legal move — checkmate or stalemate — loses.'],
    board(v) {
      const flip = v.mySide === 1; const from = new Set(v.legal.map((m) => m.from));
      const tgt = ui.sel !== null ? new Set(v.legal.filter((m) => m.from === ui.sel).map((m) => m.to)) : new Set();
      const last = v.pos.last; const pts = [];
      for (let vr = 0; vr < 10; vr++) for (let vf = 0; vf < 9; vf++) {
        const r = flip ? vr : 9 - vr; const f = flip ? 8 - vf : vf; const i = r * 9 + f; const c = v.pos.board[i];
        pts.push(`<button class="xq-pt ${from.has(i) ? 'can' : ''} ${ui.sel === i ? 'sel' : ''} ${tgt.has(i) ? 'tgt' : ''} ${last && (last.from === i || last.to === i) ? 'last' : ''}" style="left:${5 + vf * 11.25}%;top:${4.5 + vr * 10.1}%" data-i="${i}">${c ? `<b class="xq-pc s${c.s}">${XQ[c.s][c.t]}</b>` : ''}</button>`);
      }
      const X = (f) => 5 + f * 11.25; const Y = (r) => 4.5 + r * 10.1;
      let lines = '';
      for (let r = 0; r < 10; r++) lines += `<line x1="${X(0)}" y1="${Y(r)}" x2="${X(8)}" y2="${Y(r)}"/>`;
      for (let f = 0; f < 9; f++) { if (f === 0 || f === 8) lines += `<line x1="${X(f)}" y1="${Y(0)}" x2="${X(f)}" y2="${Y(9)}"/>`; else lines += `<line x1="${X(f)}" y1="${Y(0)}" x2="${X(f)}" y2="${Y(4)}"/><line x1="${X(f)}" y1="${Y(5)}" x2="${X(f)}" y2="${Y(9)}"/>`; }
      lines += `<line x1="${X(3)}" y1="${Y(0)}" x2="${X(5)}" y2="${Y(2)}"/><line x1="${X(5)}" y1="${Y(0)}" x2="${X(3)}" y2="${Y(2)}"/><line x1="${X(3)}" y1="${Y(7)}" x2="${X(5)}" y2="${Y(9)}"/><line x1="${X(5)}" y1="${Y(7)}" x2="${X(3)}" y2="${Y(9)}"/>`;
      return `<div class="xq-board"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}<text x="50" y="${(Y(4) + Y(5)) / 2 + 1.5}" text-anchor="middle">楚 河　　　漢 界</text></svg>${pts.join('')}</div>`;
    },
    click(t, v) {
      const b = t.closest('[data-i]'); if (!b) return undefined; const i = Number(b.dataset.i);
      if (ui.sel !== null) { const m = find(v, (x) => x.from === ui.sel && x.to === i); if (m) return m; }
      if (v.legal.some((m) => m.from === i)) { ui.sel = ui.sel === i ? null : i; return 'redraw'; }
      return undefined;
    },
  };

  // ---------- Hive ----------
  const HIVE_E = { Q: '🐝', B: '🪲', G: '🦗', S: '🕷️', A: '🐜' };
  const HIVE_N = { Q: 'Queen Bee', B: 'Beetle', G: 'Grasshopper', S: 'Spider', A: 'Soldier Ant' };
  R.hive = {
    colors: [['White', '#f6f1e4'], ['Black', '#2b2440']],
    rules: ['No board: the pieces make it. Each side has a Queen Bee, 2 Beetles, 3 Grasshoppers, 2 Spiders and 3 Soldier Ants.', 'On your turn place a piece (touching only your own color, after the first two) or move one. Your Queen must be down by your fourth turn, and nothing can move until she is.', 'The hive must never split, and pieces can\'t squeeze through gaps they couldn\'t slide through.', 'Queen: 1 space. Beetle: 1 space, can climb on top. Grasshopper: jumps straight over a line of pieces. Spider: exactly 3 spaces around the hive. Ant: any distance around the hive.', 'Surround the other Queen on all six sides to win.'],
    board(v) {
      const me = v.mySide < 0 ? 0 : v.mySide; const cells = v.pos.cells;
      const sel = ui.sel; const targets = new Set(v.legal.filter((m) => (sel && sel.place ? m.place === sel.place : sel && sel.from ? m.from === sel.from : false)).map((m) => m.to));
      const froms = new Set(v.legal.filter((m) => m.from).map((m) => m.from));
      const keys = new Set([...Object.keys(cells), ...targets]);
      if (!keys.size) keys.add('0,0');
      const pts = [...keys].map((k) => { const [q, r] = k.split(',').map(Number); return { k, x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r }; });
      const minX = Math.min(...pts.map((p) => p.x)) - 1; const maxX = Math.max(...pts.map((p) => p.x)) + 1; const minY = Math.min(...pts.map((p) => p.y)) - 1.2; const maxY = Math.max(...pts.map((p) => p.y)) + 1.2;
      const W = Math.max(maxX - minX, 9); const Hh = Math.max(maxY - minY, 8); const unit = Math.min(100 / W, 100 / Hh);
      const hexes = pts.map((p) => {
        const st = cells[p.k] || []; const t = st[st.length - 1];
        const left = 50 + (p.x - (minX + maxX) / 2) * unit; const tp = 50 + (p.y - (minY + maxY) / 2) * unit;
        return `<button class="hv-hex ${t ? `s${t.s}` : 'empty'} ${targets.has(p.k) ? 'tgt' : ''} ${froms.has(p.k) ? 'can' : ''} ${sel && sel.from === p.k ? 'sel' : ''} ${v.pos.last && v.pos.last.to === p.k ? 'last' : ''}" style="left:${left}%;top:${tp}%;width:${unit * 1.72}%;" data-k="${p.k}">${t ? `<span>${HIVE_E[t.t]}</span>${st.length > 1 ? `<i>${st.length}</i>` : ''}` : ''}</button>`;
      }).join('');
      const hand = (s) => Object.entries(v.pos.hands[s]).filter(([, n]) => n > 0).map(([t, n]) => `<button class="hv-hand s${s} ${sel && sel.place === t && s === me ? 'sel' : ''}" data-place="${s === me ? t : ''}" ${s === me && v.legal.some((m) => m.place === t) ? '' : 'disabled'} title="${HIVE_N[t]}">${HIVE_E[t]}<small>×${n}</small></button>`).join('') || '<small class="rk-hint">all placed</small>';
      return `<div class="hv-hands">${hand(1 - me)}</div><div class="hv-board">${hexes}</div><div class="hv-hands">${hand(me)}</div>${sel ? `<p class="rk-hint">${sel.place ? `Place your ${HIVE_N[sel.place]}: tap a glowing space.` : 'Tap a glowing space to move there.'}</p>` : ''}`;
    },
    actions(v) { return v.legal.some((m) => m.pass) ? '<button class="btn primary" data-pass>Pass</button>' : ''; },
    click(t, v) {
      if (t.closest('[data-pass]')) return find(v, (m) => m.pass);
      const h = t.closest('[data-place]'); if (h && h.dataset.place) { ui.sel = { place: h.dataset.place }; return 'redraw'; }
      const c = t.closest('[data-k]'); if (!c) return undefined; const k = c.dataset.k;
      if (ui.sel) { const m = find(v, (x) => x.to === k && (ui.sel.place ? x.place === ui.sel.place : x.from === ui.sel.from)); if (m) return m; }
      if (v.legal.some((m) => m.from === k)) { ui.sel = { from: k }; return 'redraw'; }
      return undefined;
    },
  };

  // ---------- the frame ----------
  function render(root, g, ctx) {
    const v = g.view;
    const r = R[v.type];
    const { esc, me } = ctx;
    const k = `${g.id}:${v.moveNo}`;
    if (ui.for !== k) { ui.sel = null; ui.extra = null; ui.for = k; }
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const name = ((window.GameNight && GameNight.config && GameNight.config.games) || []).find((x) => x.type === v.type)?.name || v.type;
    const scores = r.score ? r.score(v) : null;
    const seat = (s) => `<div class="score ${active && v.pos.side === s ? 'active' : ''}"><span>${DOT(r.colors[s][1])} ${esc(v.players[s] === me ? 'You' : ctx.label(v.players[s]))}<br><small>${r.colors[s][0]}</small></span>${scores ? `<b>${scores[s]}</b>` : ''}</div>`;
    let status;
    if (!active) status = v.winners.length ? (v.winners.includes(me) ? 'You win!' : `${esc(v.winners[0])} wins.`) : "It's a draw.";
    else if (myTurn) status = `Your move (${r.colors[v.mySide][0]}).${v.last && v.last.text ? ` ${esc(v.last.player)}: ${esc(v.last.text)}.` : ''}`;
    else status = `Waiting on ${esc(v.turn)}.`;
    if (active && v.extra && v.extra.check && myTurn) status = `Check! ${status}`;
    root.innerHTML = `<section class="fc std du du-${v.type}">
      <header class="fc-top"><span class="fc-round">${esc(name)}</span><span>${v.moveNo} move${v.moveNo === 1 ? '' : 's'}</span></header>
      <div class="fc-scores">${seat(0)}${seat(1)}</div>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      <div class="du-board">${r.board(v, ctx)}</div>
      ${active ? `<div class="fc-actions"><div class="group">${myTurn && r.actions ? r.actions(v) : ''}</div><div class="group"><button class="btn sm" data-resign ${myTurn ? '' : 'disabled'}>Resign</button></div></div>` : K.backToGames}
      ${K.drawer(ctx, v, r.rules, v.history.length ? `<p class="rk-hint">Moves: ${v.history.filter(Boolean).map(esc).join(', ')}</p>` : '')}
    </section>`;
    K.wire(root, g, ctx, `du-${v.type}`);
    root.querySelector('.du').addEventListener('click', (e) => {
      const rs = e.target.closest('[data-resign]');
      if (rs) { if (!rs.dataset.sure) { rs.dataset.sure = '1'; rs.textContent = 'Really resign? Tap again.'; return; } return ctx.move({ type: 'resign' }); }
      if (!myTurn || e.target.closest('.kit-more')) return;
      const m = r.click(e.target, v, ctx);
      if (m === 'redraw') return ctx.redraw();
      if (m) ctx.move({ type: 'move', move: m });
    });
  }
  for (const t of Object.keys(R)) GameUI[t] = { render };
  window.DuelScreens = R;
  void key;
})();
