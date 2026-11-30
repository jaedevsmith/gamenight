'use strict';
// Sudoku screen. Tap a square, then a number (or type it). Notes mode pencils numbers in instead.
// Taps show at once and are sent to the server in order behind the scenes, so fast fingers never lose one.
// The clock runs only while the puzzle is on screen.
(() => {
  const ROW = (i) => Math.floor(i / 9), COL = (i) => i % 9, BOX = (i) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);
  const PEERS = [...Array(81)].map((_, i) => [...Array(81).keys()].filter((j) => j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))));
  const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

  let gameId = null;
  let local = null; // the view as we believe it, including taps not yet confirmed
  let localVersion = 0;
  let queue = [];
  let sending = false;
  let sel = null; // selected square
  let focusNum = null; // a number picked with no square selected: highlight it everywhere
  let notesMode = false;
  let clock = { base: 0, since: null }; // seconds banked + when the current on-screen stretch began
  let ticker = null;
  let bests = null;
  let lastSave = 0;
  let ctxRef = null;
  let keyHandler = null;

  const seconds = () => clock.base + (clock.since && document.visibilityState === 'visible' ? (performance.now() - clock.since) / 1000 : 0);
  function pauseClock() { if (clock.since) { clock.base = seconds(); clock.since = null; } }
  function runClock() { if (!clock.since && local && local.status === 'active') clock.since = performance.now(); }

  function send(action) {
    queue.push({ ...action, t: Math.floor(seconds()) });
    flush();
  }
  async function flush() {
    if (sending || !queue.length) return;
    sending = true;
    const id = gameId;
    while (queue.length && id === gameId) {
      const action = queue[0];
      try {
        const data = await GameNight.api('POST', `/api/games/${id}/move`, { player: ctxRef.me, action });
        queue.shift();
        localVersion = data.version;
        if (!queue.length) { adopt(data.view); ctxRef.sync(data); }
      } catch (e) {
        queue = [];
        ctxRef.toast(e.message);
        // Re-read the truth.
        try { const data = await GameNight.api('GET', `/api/games/${id}?player=${encodeURIComponent(ctxRef.me)}`); localVersion = data.version; adopt(data.view); ctxRef.sync(data); } catch { /* next poll fixes it */ }
      }
    }
    sending = false;
  }
  function adopt(view) {
    local = JSON.parse(JSON.stringify(view));
    if (view.time > clock.base + (clock.since ? (performance.now() - clock.since) / 1000 : 0)) { clock.base = view.time; if (clock.since) clock.since = performance.now(); }
    if (local.status !== 'active') pauseClock();
  }

  // Local copies of the server's simple moves, so the board answers the tap straight away.
  function applyLocal(a) {
    const v = local;
    if (a.type === 'set') {
      v.grid[a.cell] = a.n; v.notes[a.cell] = 0;
      for (const j of PEERS[a.cell]) v.notes[j] &= ~(1 << a.n);
      v.canUndo = true;
    } else if (a.type === 'clear') { v.grid[a.cell] = 0; v.notes[a.cell] = 0; if (v.wrong) v.wrong[a.cell] = false; v.canUndo = true; v.fullWrong = false; }
    else if (a.type === 'note') { v.notes[a.cell] ^= 1 << a.n; v.canUndo = true; }
    v.counts = new Array(10).fill(0);
    for (const d of v.grid) if (d) v.counts[d]++;
  }
  const locked = (i) => local.given[i] || local.hinted.includes(i);

  function render(root, g, ctx) {
    ctxRef = ctx;
    const { esc, me, store } = ctx;
    if (gameId !== g.id) {
      gameId = g.id; queue = []; sending = false; sel = null; focusNum = null; bests = null; localVersion = 0;
      clock = { base: g.view.time || 0, since: null };
      notesMode = store.get('sd-notes', false);
      GameNight.api('GET', `/api/solo?player=${encodeURIComponent(me)}&type=sudoku`).then((r) => { bests = r.results; if (gameId === g.id) draw(); }).catch(() => {});
    }
    // Take the server's view unless we have taps it hasn't seen yet.
    if (!queue.length && !sending && g.version >= localVersion) { localVersion = g.version; adopt(g.view); }
    if (!local) adopt(g.view);
    runClock();
    // Once it's solved, fetch the best times again so this solve counts.
    if (local.status !== 'active' && bests && !bests.some((r) => r.id === g.id) && !render.refetching) {
      render.refetching = true;
      GameNight.api('GET', `/api/solo?player=${encodeURIComponent(me)}&type=sudoku`).then((r) => { bests = r.results; render.refetching = false; if (gameId === g.id) ctx.redraw(); }).catch(() => { render.refetching = false; });
    }

    function bestFor(level) {
      const mine = (bests || []).filter((r) => r.solved && r.level === level);
      return mine.length ? Math.min(...mine.map((r) => r.time)) : null;
    }

    root.innerHTML = '<section class="sd"></section>';
    const shell = root.querySelector('.sd');
    function draw() {
      if (!shell.isConnected) return;
      const v = local;
      const done = v.status !== 'active';
      const selVal = sel !== null ? v.grid[sel] : 0;
      const hiNum = selVal || focusNum;
      const best = bestFor(v.level);
      const cells = v.grid.map((d, i) => {
        const cls = ['sd-cell'];
        if (v.given[i]) cls.push('given'); else if (v.hinted.includes(i)) cls.push('hinted'); else if (d) cls.push('mine');
        if (v.wrong && v.wrong[i]) cls.push('wrong');
        if (sel === i) cls.push('sel');
        else if (sel !== null && (ROW(i) === ROW(sel) || COL(i) === COL(sel) || BOX(i) === BOX(sel))) cls.push('peer');
        if (hiNum && d === hiNum) cls.push('same');
        if (COL(i) % 3 === 2 && COL(i) < 8) cls.push('br');
        if (ROW(i) % 3 === 2 && ROW(i) < 8) cls.push('bb');
        if (done && v.solution && !d) cls.push('reveal');
        let inner = '';
        if (d) inner = `<b>${d}</b>`;
        else if (done && v.solution) inner = `<b>${v.solution[i]}</b>`;
        else if (v.notes[i]) inner = `<span class="sd-notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<i class="${hiNum === n && v.notes[i] & (1 << n) ? 'hi' : ''}">${v.notes[i] & (1 << n) ? n : ''}</i>`).join('')}</span>`;
        return `<button class="${cls.join(' ')}" data-cell="${i}" aria-label="Row ${ROW(i) + 1}, column ${COL(i) + 1}: ${d || 'empty'}${v.given[i] ? ', given' : ''}">${inner}</button>`;
      }).join('');
      const pad = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
        const left = 9 - v.counts[n];
        return `<button class="sd-num${left <= 0 ? ' used' : ''}${focusNum === n && sel === null ? ' focus' : ''}" data-n="${n}" aria-label="${n}, ${Math.max(0, left)} left"><b>${n}</b><small>${left > 0 ? left : '✓'}</small></button>`;
      }).join('');
      const strikes = v.strikes ? `<span class="sd-strikes" aria-label="${v.mistakes} of ${v.strikes} strikes">${[...Array(v.strikes)].map((_, k) => `<i class="${k < v.mistakes ? 'x' : ''}">✕</i>`).join('')}</span>` : v.wrong ? `<span class="sd-miss">Mistakes: ${v.mistakes}</span>` : '';
      let status = '';
      if (done) status = v.lost ? `Three strikes. Here's the solution.` : `Solved in <b>${fmt(v.time)}</b>!${best !== null && v.time <= best ? ((bests || []).filter((r) => r.solved && r.level === v.level).length > 1 ? ` A new best for ${esc(v.level)}.` : ` Your first ${esc(v.level)} solve.`) : best !== null ? ` Your best ${esc(v.level)} is ${fmt(best)}.` : ''}${v.mistakes ? ` ${v.mistakes} mistake${v.mistakes === 1 ? '' : 's'}.` : ''}${v.hints ? ` ${v.hints} hint${v.hints === 1 ? '' : 's'}.` : ''}`;
      else if (v.fullWrong) status = v.wrong ? 'Every square is full, but the red ones are wrong.' : "Every square is full, but something's not right. Keep looking!";
      shell.innerHTML = `
        <header class="sd-top"><span class="sd-level">Sudoku · ${esc(v.level)}</span>${strikes}<span class="sd-clock" aria-live="off">${fmt(done ? v.time : seconds())}</span></header>
        ${best !== null ? `<p class="sd-best">Best ${esc(v.level)}: ${fmt(best)}</p>` : ''}
        <div class="sd-board" role="grid" aria-label="Sudoku board">${cells}</div>
        ${status ? `<p class="sd-status${done && !v.lost ? ' won' : ''}">${status}</p>` : ''}
        ${done ? `<div class="sd-tools done"><a class="btn primary" href="#/new/sudoku">New puzzle</a><a class="btn" href="#/">All games</a></div>` : `
        <div class="sd-tools">
          <button class="sd-tool" data-act="undo" ${v.canUndo || queue.length ? '' : 'disabled'}><span>↶</span>Undo</button>
          <button class="sd-tool" data-act="erase" ${sel !== null && !locked(sel) && (v.grid[sel] || v.notes[sel]) ? '' : 'disabled'}><span>⌫</span>Erase</button>
          <button class="sd-tool${notesMode ? ' on' : ''}" data-act="notes" aria-pressed="${notesMode}"><span>✎</span>Notes ${notesMode ? 'on' : 'off'}</button>
          <button class="sd-tool" data-act="hint"><span>💡</span>Hint${v.hints ? ` (${v.hints})` : ''}</button>
        </div>
        <div class="sd-pad${notesMode ? ' notes' : ''}">${pad}</div>`}
        <details class="fc-more"><summary>How to play, settings</summary>
          <ul class="fc-log">
            <li>Fill every row, column and 3×3 box with 1 to 9, each once. There's exactly one answer.</li>
            <li>Tap a square, then a number. Or tap a number first to light it up everywhere. On a keyboard: arrows, 1-9, Backspace, N for notes.</li>
            <li>Notes mode pencils small numbers in. They clear themselves when you place that number in the same row, column or box.</li>
            <li>Wrong numbers: <b>${esc(v.mode)}</b>. ${v.mode === '3 strikes' ? 'The third wrong number ends the puzzle.' : v.mode === 'Check when full' ? "Nothing is checked until every square is filled." : 'They turn red straight away.'} Pick a different setting when you start a puzzle.</li>
            <li>Hint fills in the square you've selected (or the easiest one left). The numbers under the keypad count how many of each are left to place.</li>
            <li>The clock only runs while this puzzle is open.</li>
          </ul>
          <button class="link danger" data-act="delete">Delete this puzzle</button>
        </details>`;
      const more = shell.querySelector('.fc-more');
      more.open = store.get('sd-more-open', false);
      more.addEventListener('toggle', () => store.set('sd-more-open', more.open));
    }
    draw();

    clearInterval(ticker);
    ticker = setInterval(() => {
      if (gameId !== g.id || !shell.isConnected) { if (!document.querySelector('.sd')) { clearInterval(ticker); pauseClock(); } return; }
      const el = shell.querySelector('.sd-clock');
      if (el && local.status === 'active') el.textContent = fmt(seconds());
      // Bank the clock every 30 s while playing.
      if (local.status === 'active' && document.visibilityState === 'visible' && seconds() - lastSave > 30 && !queue.length) { lastSave = seconds(); send({ type: 'time' }); }
    }, 1000);

    const act = (a) => {
      if (local.status !== 'active') return;
      if (a.type === 'set' || a.type === 'clear' || a.type === 'note') applyLocal(a);
      send(a);
      draw();
    };
    const pressNumber = (n) => {
      if (local.status !== 'active') return;
      if (sel === null || locked(sel)) { focusNum = focusNum === n ? null : n; sel = sel !== null && locked(sel) ? sel : null; return draw(); }
      if (notesMode) { if (local.grid[sel]) return ctx.toast('Erase the number first to add notes.'); return act({ type: 'note', cell: sel, n }); }
      if (local.grid[sel] === n) return act({ type: 'clear', cell: sel });
      act({ type: 'set', cell: sel, n });
    };

    shell.addEventListener('click', async (e) => {
      const c = e.target.closest('[data-cell]');
      if (c) { const i = Number(c.dataset.cell); sel = sel === i ? null : i; if (sel !== null) focusNum = null; return draw(); }
      const nEl = e.target.closest('[data-n]');
      if (nEl) return pressNumber(Number(nEl.dataset.n));
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (!a) return;
      if (a === 'undo') { send({ type: 'undo' }); }
      else if (a === 'erase' && sel !== null) act({ type: 'clear', cell: sel });
      else if (a === 'notes') { notesMode = !notesMode; store.set('sd-notes', notesMode); draw(); }
      else if (a === 'hint') send({ type: 'hint', ...(sel !== null && !locked(sel) ? { cell: sel } : {}) });
      else if (a === 'delete') {
        const b = e.target.closest('[data-act]');
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to delete this puzzle'; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });

    if (keyHandler) document.removeEventListener('keydown', keyHandler);
    keyHandler = (e) => {
      if (!shell.isConnected || gameId !== g.id) return;
      if (e.target.closest && e.target.closest('input, textarea')) return;
      const k = e.key;
      if (/^[1-9]$/.test(k)) { e.preventDefault(); return pressNumber(Number(k)); }
      if ((k === 'Backspace' || k === 'Delete' || k === '0') && sel !== null && !locked(sel)) { e.preventDefault(); return act({ type: 'clear', cell: sel }); }
      if (k === 'n' || k === 'N') { notesMode = !notesMode; store.set('sd-notes', notesMode); return draw(); }
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); return send({ type: 'undo' }); }
      const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[k];
      if (mv) { e.preventDefault(); sel = sel === null ? 40 : Math.min(80, Math.max(0, sel + mv)); focusNum = null; draw(); }
    };
    document.addEventListener('keydown', keyHandler);
  }

  // Bank the clock when the page is hidden or closed.
  document.addEventListener('visibilitychange', () => {
    if (!local || !gameId || local.status !== 'active') return;
    if (document.visibilityState === 'hidden') { pauseClock(); if (ctxRef) send({ type: 'time' }); } else runClock();
  });

  GameUI.sudoku = { render };
})();
