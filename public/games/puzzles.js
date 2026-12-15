'use strict';
// Screens for the puzzle races: Minesweeper, Lights Out, 15 Puzzle, 2048, Peg Solitaire, Simon,
// Nonograms, Queens and KenKen.
(() => {
  const st = { for: null, mode: 'a', sel: null, taps: [], tapsFor: null, sure: false, playing: false };
  const REG = ['#f4b6a8', '#b8d8f0', '#c8e6b0', '#f6dc8c', '#d8c0ec', '#f0c0d8', '#b0e0d8', '#e0d0b0'];
  const G = {};

  G.minesweeper = (v, active) => {
    const flag = st.mode === 'b';
    const cells = v.cells.map((c, i) => {
      if (typeof c === 'number') return `<button class="pz-ms open n${c}" data-at="${i}">${c || ''}</button>`;
      if (c === 'm') return `<span class="pz-ms mine ${v.boom === i ? 'boom' : ''}">💣</span>`;
      return `<button class="pz-ms" data-at="${i}" ${active ? '' : 'disabled'}>${c === 'f' ? '🚩' : ''}</button>`;
    }).join('');
    return { html: `<div class="ly-row"><div class="seg"><button class="btn ${flag ? '' : 'primary'}" data-mode="a">⛏ Dig</button><button class="btn ${flag ? 'primary' : ''}" data-mode="b">🚩 Flag</button></div><span class="ly-note">${v.mines - v.flags} mines unflagged</span></div><div class="pz-grid pz-msg" style="--w:${v.w}">${cells}</div>`,
      hint: flag ? 'Flag mode: tap a square to mark a mine.' : 'Tap to dig. Tap a number with all its mines flagged to dig around it.',
      click: (at) => ({ type: flag ? 'flag' : 'dig', cell: Number(at) }) };
  };
  G['lights-out'] = (v) => ({ html: `<div class="pz-grid pz-lo" style="--w:5">${v.on.map((o, i) => `<button class="pz-lo-c ${o ? 'on' : ''}" data-at="${i}" aria-label="${o ? 'on' : 'off'}"></button>`).join('')}</div>`,
    hint: `${v.on.filter(Boolean).length} lights on. Tap one to flip it and its neighbours.`, click: (at) => ({ type: 'press', cell: Number(at) }) });
  G['fifteen-puzzle'] = (v) => ({ html: `<div class="pz-grid pz-15" style="--w:4">${v.t.map((x, i) => (x ? `<button class="pz-tile ${x === i + 1 ? 'ok' : ''}" data-at="${i}">${x}</button>` : '<span class="pz-tile gap"></span>')).join('')}</div>`,
    hint: 'Tap a tile in line with the gap to slide it.', click: (at) => ({ type: 'slide', cell: Number(at) }) });
  G['2048'] = (v, active) => ({ html: `<div class="ly-row"><span class="pz-2048-s">${v.score}</span><span class="ly-note">best tile ${v.best}</span></div><div class="pz-grid pz-48" style="--w:4">${v.g.map((x) => `<span class="pz-48c v${Math.min(x, 4096)}">${x || ''}</span>`).join('')}</div>${active ? '<div class="pz-arrows"><button class="btn" data-dir="up">↑</button><button class="btn" data-dir="left">←</button><button class="btn" data-dir="down">↓</button><button class="btn" data-dir="right">→</button></div>' : ''}`,
    hint: 'Swipe on the board, use the arrows, or your keyboard\'s arrow keys.' });
  G['peg-solitaire'] = (v) => {
    const sel = st.sel; const targets = new Set(v.jumps.filter((j) => j.from === sel).map((j) => j.to));
    const cells = Array.from({ length: 49 }, (_, i) => (v.holes.includes(i) ? `<button class="pz-peg ${v.p[i] ? 'on' : ''} ${sel === i ? 'sel' : ''} ${targets.has(i) ? 'tgt' : ''}" data-at="${i}"></button>` : '<span></span>')).join('');
    return { html: `<div class="pz-grid pz-pegs" style="--w:7">${cells}</div><p class="ly-note">${v.p.filter(Boolean).length} pegs left</p>`,
      hint: sel !== null && sel !== undefined ? 'Tap the hole to jump into.' : 'Tap a peg that can jump.',
      click(at) {
        const i = Number(at);
        if (targets.has(i)) { st.sel = null; return { type: 'jump', from: sel, to: i }; }
        const mine = v.jumps.filter((j) => j.from === i);
        if (mine.length === 1) { st.sel = null; return { type: 'jump', from: i, to: mine[0].to }; }
        if (mine.length) { st.sel = i; return 'redraw'; }
        st.sel = null; return v.p[i] ? { toast: 'That peg has no jump.' } : 'redraw';
      } };
  };
  G.simon = (v, active, root, g) => {
    const k = `${g.id}:${v.round}`; if (st.tapsFor !== k) { st.taps = []; st.tapsFor = k; }
    const pads = ['green', 'red', 'yellow', 'blue'].map((c, i) => `<button class="pz-simon ${c}" data-at="${i}" aria-label="${c}"></button>`).join('');
    return { html: `<div class="pz-simon-wrap">${pads}<span class="pz-simon-mid">${v.round - 1}</span></div>${active ? `<div class="ly-row"><button class="btn primary" data-play="1">▶ Watch round ${v.round}</button><span class="ly-note">${st.taps.length} of ${v.round} tapped</span></div>` : ''}`,
      hint: v.fail ? 'Missed one!' : `Round ${v.round}: watch, then tap the ${v.round} colour${v.round === 1 ? '' : 's'} back.`,
      click(at) { if (st.playing) return null; st.taps.push(Number(at)); flash(root, Number(at)); if (st.taps.length === v.round) { const taps = st.taps; st.taps = []; return { type: 'answer', taps }; } return 'redraw'; },
      play() { if (st.playing) return; st.playing = true; st.taps = []; v.show.forEach((c, i) => setTimeout(() => { flash(root, c); if (i === v.show.length - 1) setTimeout(() => { st.playing = false; }, 400); }, 300 + i * 620)); } };
  };
  function flash(root, i) { const el = root.querySelectorAll('.pz-simon')[i]; if (!el) return; el.classList.add('lit'); setTimeout(() => { const e2 = root.querySelectorAll('.pz-simon')[i]; if (e2) e2.classList.remove('lit'); }, 380); }
  G.nonograms = (v) => {
    const n = v.n; const cross = st.mode === 'b';
    const head = `<span></span>${v.cols.map((c, x) => `<span class="pz-nc ${v.colOk[x] ? 'ok' : ''}">${c.join('<br>')}</span>`).join('')}`;
    const body = Array.from({ length: n }, (_, y) => `<span class="pz-nr ${v.rowOk[y] ? 'ok' : ''}">${v.rows[y].join(' ')}</span>${Array.from({ length: n }, (_, x) => { const i = y * n + x; const c = v.cell[i]; return `<button class="pz-nn ${c === 1 ? 'f' : c === 2 ? 'x' : ''} ${x % 5 === 4 && x < n - 1 ? 'br' : ''} ${y % 5 === 4 && y < n - 1 ? 'bb' : ''}" data-at="${i}">${c === 2 ? '✕' : ''}</button>`; }).join('')}`).join('');
    return { html: `<div class="ly-row"><div class="seg"><button class="btn ${cross ? '' : 'primary'}" data-mode="a">■ Fill</button><button class="btn ${cross ? 'primary' : ''}" data-mode="b">✕ Cross</button></div></div><div class="pz-nono" style="--n:${n}">${head}${body}</div>`,
      hint: 'Fill squares to match the numbers. Lines turn green when they match.', click: (at) => ({ type: cross ? 'cross' : 'fill', cell: Number(at) }) };
  };
  G.queens = (v) => {
    const bad = new Set(v.bad);
    return { html: `<div class="pz-grid pz-q" style="--w:8">${v.q.map((q, i) => { const r = v.region[i]; const x = i % 8; const y = Math.floor(i / 8);
      const edge = [y === 0 || v.region[i - 8] !== r ? 't' : '', x === 7 || v.region[i + 1] !== r ? 'r' : '', y === 7 || v.region[i + 8] !== r ? 'b' : '', x === 0 || v.region[i - 1] !== r ? 'l' : ''].join(' ');
      return `<button class="pz-qc ${edge} ${bad.has(i) ? 'bad' : ''}" style="background:${REG[r]}" data-at="${i}">${q === 1 ? '♛' : q === 2 ? '✕' : ''}</button>`; }).join('')}</div>`,
      hint: 'Tap once for ✕, again for a queen, again to clear.', click: (at) => { const i = Number(at); const q = v.q[i]; return { type: q === 0 ? 'mark' : q === 2 ? 'queen' : 'clear', cell: i }; } };
  };
  G.kenken = (v, active) => {
    const label = new Map(v.cages.map((c) => [Math.min(...c.cells), `${c.target}${c.op}`]));
    const ok = new Set(v.cages.filter((c) => c.ok).flatMap((c) => c.cells));
    const cells = v.val.map((d, i) => { const c = v.cage[i]; const x = i % 5; const y = Math.floor(i / 5);
      const edge = [y === 0 || v.cage[i - 5] !== c ? 't' : '', x === 4 || v.cage[i + 1] !== c ? 'r' : '', y === 4 || v.cage[i + 5] !== c ? 'b' : '', x === 0 || v.cage[i - 1] !== c ? 'l' : ''].join(' ');
      return `<button class="pz-kk ${edge} ${st.sel === i ? 'sel' : ''} ${ok.has(i) ? 'ok' : ''}" data-at="${i}">${label.has(i) ? `<small>${label.get(i)}</small>` : ''}${d || ''}</button>`; }).join('');
    return { html: `<div class="pz-grid pz-kgrid" style="--w:5">${cells}</div>${active ? `<div class="pz-pad">${[1, 2, 3, 4, 5].map((d) => `<button class="btn" data-num="${d}" ${st.sel === null ? 'disabled' : ''}>${d}</button>`).join('')}<button class="btn" data-num="0" ${st.sel === null ? 'disabled' : ''}>⌫</button></div>` : ''}`,
      hint: st.sel === null ? 'Tap a square, then a number.' : 'Now pick a number.', click: (at) => { st.sel = Number(at); return 'redraw'; } };
  };

  const TITLES = { minesweeper: 'Minesweeper', 'lights-out': 'Lights Out', 'fifteen-puzzle': '15 Puzzle', 2048: '2048', 'peg-solitaire': 'Peg Solitaire', simon: 'Simon', nonograms: 'Nonograms', queens: 'Queens', kenken: 'KenKen' };
  let keyHandler = null;
  function render(root, g, ctx) {
    const v = g.view; const b = v.mine; const K = Kit;
    if (st.for !== g.id) { st.for = g.id; st.mode = 'a'; st.sel = null; st.sure = false; }
    const active = v.status === 'active' && !v.myDone;
    const scr = G[b.game](b, active, root, g);
    root.innerHTML = `<section class="fc std ly pz pz-${b.game}">
      <header class="fc-top"><span class="fc-round">${TITLES[b.game]}</span><span>${v.myMoves} moves</span></header>
      ${v.players.length > 1 ? RaceKit.strip(ctx, v) : ''}
      <p class="fc-status ${active ? 'go' : ''}">${RaceKit.status(ctx, v, scr.hint)}</p>
      ${scr.html}
      ${active ? `<div class="fc-actions"><div class="group"><button class="btn ${st.sure ? 'danger' : ''}" data-act="finish">${st.sure ? 'Tap again: stop here' : "I'm done"}</button></div></div>` : K.backToGames}
      ${K.drawer(ctx, v, [...b.rules, 'Race: everyone gets this exact puzzle.'])}
    </section>`;
    K.wire(root, g, ctx, 'puzzles');
    const sec = root.querySelector('.pz');
    const send = (r) => { if (r === 'redraw') return ctx.redraw(); if (r && r.toast) { ctx.toast(r.toast); return ctx.redraw(); } if (r) ctx.move(r); };
    sec.addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const f = e.target.closest('[data-act="finish"]'); if (f) { if (!st.sure) { st.sure = true; return ctx.redraw(); } st.sure = false; return ctx.move({ type: 'finish' }); }
      if (!active) return;
      const m = e.target.closest('[data-mode]'); if (m) { st.mode = m.dataset.mode; return ctx.redraw(); }
      const d = e.target.closest('[data-dir]'); if (d) return ctx.move({ type: 'slide', dir: d.dataset.dir });
      const p = e.target.closest('[data-play]'); if (p) return scr.play();
      const nm = e.target.closest('[data-num]'); if (nm && st.sel !== null) { const cell = st.sel; return ctx.move({ type: 'set', cell, value: Number(nm.dataset.num) }); }
      const el = e.target.closest('[data-at]'); if (el && scr.click) send(scr.click(el.dataset.at));
    });
    if (keyHandler) document.removeEventListener('keydown', keyHandler);
    keyHandler = null;
    if (b.game === '2048' && active) {
      keyHandler = (e) => { if (!document.body.contains(sec)) { document.removeEventListener('keydown', keyHandler); return; } const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key]; if (dir) { e.preventDefault(); ctx.move({ type: 'slide', dir }); } };
      document.addEventListener('keydown', keyHandler);
      const grid = sec.querySelector('.pz-48'); let t0 = null;
      grid.addEventListener('touchstart', (e) => { t0 = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
      grid.addEventListener('touchend', (e) => { if (!t0) return; const dx = e.changedTouches[0].clientX - t0[0]; const dy = e.changedTouches[0].clientY - t0[1]; t0 = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; ctx.move({ type: 'slide', dir: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up' }); });
      grid.style.touchAction = 'none';
    }
    if (b.game === 'kenken' && active) {
      keyHandler = (e) => { if (!document.body.contains(sec)) { document.removeEventListener('keydown', keyHandler); return; } if (st.sel !== null && /^[0-5]$/.test(e.key)) ctx.move({ type: 'set', cell: st.sel, value: Number(e.key) }); };
      document.addEventListener('keydown', keyHandler);
    }
  }
  for (const t of Object.keys(G)) GameUI[t] = { render };
})();
