'use strict';
// Screen: Blokus.
(() => {
  const K = Kit;
  const SHAPES = { I1: [[0, 0]], I2: [[0, 0], [1, 0]], I3: [[0, 0], [1, 0], [2, 0]], V3: [[0, 0], [1, 0], [0, 1]], I4: [[0, 0], [1, 0], [2, 0], [3, 0]], O4: [[0, 0], [1, 0], [0, 1], [1, 1]], T4: [[0, 0], [1, 0], [2, 0], [1, 1]], L4: [[0, 0], [0, 1], [0, 2], [1, 2]], Z4: [[0, 0], [1, 0], [1, 1], [2, 1]], F: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], I5: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], L5: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]], N: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]], P: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], T5: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]], U: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]], V5: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], W: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]], X: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], Y: [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3]], Z5: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]] };
  const norm = (cs) => { const mx = Math.min(...cs.map((c) => c[0])); const my = Math.min(...cs.map((c) => c[1])); return cs.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]); };
  const ORIENT = Object.fromEntries(Object.entries(SHAPES).map(([k, cs]) => { const seen = new Set(); const out = []; let cur = cs; for (let f = 0; f < 2; f++) { for (let r = 0; r < 4; r++) { const n = norm(cur); const key = JSON.stringify(n); if (!seen.has(key)) { seen.add(key); out.push(n); } cur = cur.map(([x, y]) => [-y, x]); } cur = cs.map(([x, y]) => [-x, y]); } return [k, out]; }));
  const HEX = { blue: '#3a7bd5', yellow: '#f2c230', red: '#e2443a', green: '#3fae5a' };
  const ui = { piece: null, o: 0, ax: null, ay: null, for: null };
  function fits(v, pl, piece, o, ax, ay) {
    const n = v.n; const shape = ORIENT[piece][o]; const cells = []; let corner = false; const first = v.placedCount[pl] === 0;
    for (const [dx, dy] of shape) { const x = ax + dx; const y = ay + dy; if (x < 0 || y < 0 || x >= n || y >= n) return null; const i = y * n + x; if (v.board[i] !== -1) return null; for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + ex; const yy = y + ey; if (xx >= 0 && yy >= 0 && xx < n && yy < n && v.board[yy * n + xx] === pl) return null; } if (!first) for (const [ex, ey] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const xx = x + ex; const yy = y + ey; if (xx >= 0 && yy >= 0 && xx < n && yy < n && v.board[yy * n + xx] === pl) corner = true; } cells.push(i); }
    if (first) { const [sx, sy] = v.starts[pl]; if (!cells.includes(sy * n + sx)) return null; } else if (!corner) return null;
    return cells;
  }
  const mini = (cs, col, sz = 9) => { const w = Math.max(...cs.map((c) => c[0])) + 1; const h = Math.max(...cs.map((c) => c[1])) + 1; return `<svg width="${w * sz}" height="${h * sz}">${cs.map(([x, y]) => `<rect x="${x * sz}" y="${y * sz}" width="${sz - 1}" height="${sz - 1}" rx="1.5" fill="${col}"/>`).join('')}</svg>`; };
  function render(root, g, ctx) {
    const v = g.view; const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const pl = v.mine; const col = HEX[v.colors[pl]] || '#888';
    const k = `${g.id}:${v.moveNo}`; if (ui.for !== k) { ui.for = k; ui.ax = null; ui.ay = null; if (ui.piece && !(v.left[pl] || []).includes(ui.piece)) ui.piece = null; }
    const shape = ui.piece ? ORIENT[ui.piece][ui.o % ORIENT[ui.piece].length] : null;
    const ghost = shape && ui.ax !== null ? fits(v, pl, ui.piece, ui.o % ORIENT[ui.piece].length, ui.ax, ui.ay) : null;
    const ghostAny = shape && ui.ax !== null ? shape.map(([dx, dy]) => { const x = ui.ax + dx; const y = ui.ay + dy; return x >= 0 && y >= 0 && x < v.n && y < v.n ? y * v.n + x : -1; }) : [];
    const spots = new Set();
    if (my && shape) for (let y = 0; y < v.n; y++) for (let x = 0; x < v.n; x++) { const c = fits(v, pl, ui.piece, ui.o % ORIENT[ui.piece].length, x - Math.floor(Math.max(...shape.map((q) => q[0])) / 2), y - Math.floor(Math.max(...shape.map((q) => q[1])) / 2)); if (c) spots.add(y * v.n + x); }
    const startSet = new Set(v.starts.map(([x, y]) => y * v.n + x));
    const cells = v.board.map((c, i) => `<button class="bk-c ${c >= 0 ? 'f' : ''} ${ghost && ghost.includes(i) ? 'gh ok' : ghostAny.includes(i) ? 'gh bad' : ''} ${spots.has(i) ? 'spot' : ''} ${v.last && v.last.cells.includes(i) ? 'last' : ''} ${startSet.has(i) && c < 0 ? 'start' : ''}" style="${c >= 0 ? `--c:${HEX[v.colors[c]]}` : ghost && ghost.includes(i) ? `--c:${col}` : ''}" data-i="${i}"></button>`).join('');
    const status = !active ? ctx.resultLine(v, (p) => v.scores[v.players.indexOf(p)])
      : v.out[pl] ? `You can't place any more pieces. Waiting on ${esc(v.turn)}.`
      : !my ? `Waiting on ${esc(v.turn)}.`
      : !ui.piece ? (v.placedCount[pl] === 0 ? 'Pick a piece. Your first one has to cover your starting square (the dot).' : 'Pick a piece. It has to touch your color corner to corner, never along a side.')
      : ghost ? 'Looks good. Tap Place, or tap somewhere else.' : 'Tap the board where it should go (the faint dots show where it fits as turned).';
    const tray = (v.left[pl] || []).map((p) => `<button class="bk-pc ${ui.piece === p ? 'sel' : ''}" data-p="${p}" ${my ? '' : 'disabled'}>${mini(ORIENT[p][0], col)}</button>`).join('');
    root.innerHTML = `<section class="fc std bk">
      <header class="fc-top"><span class="fc-round">Blokus</span><span>${v.n} × ${v.n}</span></header>
      ${K.scores(ctx, v, (p) => v.scores[v.players.indexOf(p)], { note: (p) => { const i = v.players.indexOf(p); return `<i class="du-dot" style="--c:${HEX[v.colors[i]]}"></i> ${v.left[i].length} pieces${v.out[i] ? ' · done' : ''}`; } })}
      <p class="fc-status ${my ? 'go' : ''}">${status}</p>
      <div class="bk-board" style="--n:${v.n}">${cells}</div>
      ${my ? `<div class="fc-actions"><div class="group"><button class="btn sm" data-act="turn" ${ui.piece ? '' : 'disabled'}>↻ Turn / flip</button><button class="btn primary" data-act="place" ${ghost ? '' : 'disabled'}>Place</button></div></div>` : active ? '' : K.backToGames}
      <div class="bk-tray">${tray}</div>
      ${shape ? `<p class="rk-hint">Turned: ${mini(shape, col, 14)} (${(ui.o % ORIENT[ui.piece].length) + 1} of ${ORIENT[ui.piece].length})</p>` : ''}
      ${K.drawer(ctx, v, ['Everyone has the same 21 pieces. Your first piece must cover your starting square.', 'Every later piece must touch one of your own pieces at a corner — never along a side. Other colors can touch any way.', 'When you can\'t place anything you\'re done. At the end you lose a point per square left in your tray; placing everything scores +15 (+20 if your last piece was the single square).', 'Two players: 14 × 14 board with starts near the middle. Three or four: 20 × 20 with corner starts.'], '')}
    </section>`;
    K.wire(root, g, ctx, 'bk');
    root.querySelector('.bk').addEventListener('click', (e) => {
      if (!my || e.target.closest('.kit-more')) return;
      const pc = e.target.closest('[data-p]'); if (pc) { ui.piece = pc.dataset.p; ui.o = 0; ui.ax = null; return ctx.redraw(); }
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'turn' && ui.piece) { ui.o = (ui.o + 1) % ORIENT[ui.piece].length; return ctx.redraw(); }
      if (a === 'place' && ghost) { const m = { type: 'place', piece: ui.piece, o: ui.o % ORIENT[ui.piece].length, x: ui.ax, y: ui.ay }; ui.piece = null; return ctx.move(m); }
      const c = e.target.closest('[data-i]');
      if (c && shape) { const i = Number(c.dataset.i); const x = i % v.n; const y = (i / v.n) | 0; ui.ax = x - Math.floor(Math.max(...shape.map((q) => q[0])) / 2); ui.ay = y - Math.floor(Math.max(...shape.map((q) => q[1])) / 2); ctx.redraw(); }
    });
  }
  GameUI.blokus = { render };
})();
