'use strict';
// Solitaire and Sudoku keep their solo screens; a game with two or more players is a race and gets the
// race screen instead. Loaded after every other game screen.
(() => {
  const K = Kit;
  const st = { for: null, sel: null, notes: false, sure: false };
  function sudokuRace(root, g, ctx) {
    const v = g.view; const b = v.mine; const active = v.status === 'active' && !v.myDone;
    if (st.for !== g.id) { st.for = g.id; st.sel = null; st.notes = false; }
    const cells = b.grid.map((d, i) => {
      const r = Math.floor(i / 9); const c = i % 9; const cls = ['sr-c', b.given[i] ? 'given' : '', st.sel === i ? 'sel' : '', st.sel !== null && b.grid[st.sel] && d === b.grid[st.sel] ? 'same' : '', b.wrong && b.wrong[i] ? 'wrong' : '', c % 3 === 2 && c < 8 ? 'br' : '', r % 3 === 2 && r < 8 ? 'bb' : ''].filter(Boolean).join(' ');
      const notes = !d && b.notes[i] ? `<span class="sr-n">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<i>${b.notes[i] & (1 << n) ? n : ''}</i>`).join('')}</span>` : '';
      return `<button class="${cls}" data-at="${i}">${d || notes}</button>`;
    }).join('');
    root.innerHTML = `<section class="fc std ly sr">
      <header class="fc-top"><span class="fc-round">Sudoku · ${b.level} · race</span><span>${v.myMoves} moves</span></header>
      ${RaceKit.strip(ctx, v)}
      <p class="fc-status ${active ? 'go' : ''}">${RaceKit.status(ctx, v, st.sel === null ? 'Tap a square, then a number. Wrong numbers only show at the end!' : st.notes ? 'Pencil mode: numbers go in as notes.' : 'Pick a number.')}</p>
      <div class="sr-grid">${cells}</div>
      ${active ? `<div class="pz-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="btn" data-n="${n}" ${st.sel === null ? 'disabled' : ''}>${n}</button>`).join('')}</div>
      <div class="ly-row"><button class="btn ${st.notes ? 'primary' : ''}" data-notes="1">✎ Notes ${st.notes ? 'on' : 'off'}</button><button class="btn" data-n="0" ${st.sel === null ? 'disabled' : ''}>Erase</button></div>
      <div class="fc-actions"><div class="group"><button class="btn ${st.sure ? 'danger' : ''}" data-act="finish">${st.sure ? 'Tap again: stop here' : "I'm done"}</button></div></div>` : K.backToGames}
      ${K.drawer(ctx, v, ['Everyone gets the same puzzle. Fill every square so each row, column and 3×3 box has 1 to 9.', 'Wrong numbers aren\'t marked until the end. Solved beats unsolved; among solves, fewer moves wins. If nobody solves it, most squares right wins.'])}
    </section>`;
    K.wire(root, g, ctx, 'sudoku-race');
    root.querySelector('.sr').addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const f = e.target.closest('[data-act="finish"]'); if (f) { if (!st.sure) { st.sure = true; return ctx.redraw(); } st.sure = false; return ctx.move({ type: 'finish' }); }
      if (!active) return;
      if (e.target.closest('[data-notes]')) { st.notes = !st.notes; return ctx.redraw(); }
      const n = e.target.closest('[data-n]'); if (n && st.sel !== null) { const k = Number(n.dataset.n); return ctx.move(k ? { type: st.notes ? 'note' : 'set', cell: st.sel, n: k } : { type: 'clear', cell: st.sel }); }
      const c = e.target.closest('[data-at]'); if (c) { st.sel = Number(c.dataset.at); return ctx.redraw(); }
    });
  }
  const sol = GameUI.solitaire; const sud = GameUI.sudoku;
  GameUI.solitaire = { ...sol, render: (root, g, ctx) => (g.view.race ? PatienceUI.render(root, g, ctx) : sol.render(root, g, ctx)) };
  GameUI.sudoku = { ...sud, render: (root, g, ctx) => (g.view.race ? sudokuRace(root, g, ctx) : sud.render(root, g, ctx)) };
})();
