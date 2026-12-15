'use strict';
// Screens for the word races: Wordle, Hangman, Bulls and Cows, Word Search and Connections.
(() => {
  const st = { for: null, typed: '', sel: [], start: null, sure: false };
  const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const G = {};
  G.wordle = (v, active) => {
    if (st.count !== `w${v.guesses.length}`) { st.typed = ''; st.count = `w${v.guesses.length}`; }
    const rows = []; for (let r = 0; r < 6; r++) { const g = v.guesses[r]; const cur = !g && r === v.guesses.length && active ? st.typed.padEnd(5) : ''; rows.push(`<div class="wd-row">${[0, 1, 2, 3, 4].map((i) => `<span class="wd-c ${g ? g.m[i].replace('-', 'x') : cur[i] && cur[i] !== ' ' ? 'typed' : ''}">${(g ? g.w[i] : cur[i] || '').toUpperCase().trim()}</span>`).join('')}</div>`); }
    const known = {}; for (const g of v.guesses) [...g.w].forEach((l, i) => { const m = g.m[i]; if (m === 'g' || (m === 'y' && known[l] !== 'g') || !known[l]) known[l] = m === 'g' ? 'g' : m === 'y' && known[l] !== 'g' ? 'y' : known[l] || m; });
    const kb = active ? `<div class="wd-kb">${KEYS.map((row, k) => `<div>${k === 2 ? '<button class="btn wd-k wide" data-key="enter">Enter</button>' : ''}${[...row].map((l) => `<button class="btn wd-k ${(known[l] || '').replace('-', 'x')}" data-key="${l}">${l.toUpperCase()}</button>`).join('')}${k === 2 ? '<button class="btn wd-k wide" data-key="back">⌫</button>' : ''}</div>`).join('')}</div>` : '';
    return { html: `<div class="wd-grid">${rows.join('')}</div>${v.answer ? `<p class="ly-note">The word was <b>${v.answer.toUpperCase()}</b>.</p>` : ''}${kb}`, hint: 'Type a five-letter word and press Enter.',
      key(k) { if (k === 'back') st.typed = st.typed.slice(0, -1); else if (k === 'enter') { if (st.typed.length === 5) return { type: 'guess', word: st.typed }; return { toast: 'Five letters, please.' }; } else if (st.typed.length < 5 && /^[a-z]$/.test(k)) st.typed += k; return 'redraw'; } };
  };
  G.hangman = (v, active) => {
    const m = v.misses; const parts = ['<circle cx="70" cy="34" r="9"/>', '<path d="M70 43v26"/>', '<path d="M70 50l-12 10"/>', '<path d="M70 50l12 10"/>', '<path d="M70 69l-10 16"/>', '<path d="M70 69l10 16"/>'].slice(0, m).join('');
    const svg = `<svg class="wd-gallows" viewBox="0 0 110 100"><g stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"><path d="M10 95h60M25 95V10h45v15"/>${parts}</g></svg>`;
    const word = v.word || null;
    return { html: `${svg}<div class="wd-pattern">${v.pattern.map((l, i) => `<span>${(l || '').toUpperCase()}</span>`).join('')}</div>${word ? `<p class="ly-note">The word was <b>${word.toUpperCase()}</b>.</p>` : ''}${active ? `<div class="wd-kb">${KEYS.map((row) => `<div>${[...row].map((l) => `<button class="btn wd-k ${v.tried.includes(l) ? (v.pattern.includes(l) ? 'g' : 'x') : ''}" data-key="${l}" ${v.tried.includes(l) ? 'disabled' : ''}>${l.toUpperCase()}</button>`).join('')}</div>`).join('')}</div>` : ''}`,
      hint: `${6 - m} wrong guess${6 - m === 1 ? '' : 'es'} left.`, key: (k) => (/^[a-z]$/.test(k) && !v.tried.includes(k) ? { type: 'letter', letter: k } : null) };
  };
  G['bulls-and-cows'] = (v, active) => {
    if (st.count !== `b${v.guesses.length}`) { st.typed = ''; st.count = `b${v.guesses.length}`; }
    const hist = v.guesses.map((g, i) => `<div class="wd-bc"><span>${i + 1}.</span><b>${g.g}</b><span>${'🐂'.repeat(g.bulls) || ''}${'🐄'.repeat(g.cows) || ''}${!g.bulls && !g.cows ? '—' : ''}</span><small>${g.bulls} bull${g.bulls === 1 ? '' : 's'}, ${g.cows} cow${g.cows === 1 ? '' : 's'}</small></div>`).join('');
    return { html: `<div class="wd-bcl">${hist || '<p class="ly-note">No guesses yet.</p>'}</div>${v.code ? `<p class="ly-note">The code was <b>${v.code}</b>.</p>` : ''}${active ? `<div class="wd-typed">${(st.typed || '').padEnd(4, '·')}</div><div class="pz-pad">${[...'1234567890'].map((d) => `<button class="btn" data-key="${d}" ${st.typed.includes(d) ? 'disabled' : ''}>${d}</button>`).join('')}</div><div class="ly-row"><button class="btn" data-key="back">⌫</button><button class="btn primary" data-key="enter" ${st.typed.length === 4 ? '' : 'disabled'}>Guess</button></div>` : ''}`,
      hint: `Guess ${v.guesses.length + 1} of 10: four different digits.`,
      key(k) { if (k === 'back') st.typed = st.typed.slice(0, -1); else if (k === 'enter') { if (st.typed.length === 4) return { type: 'guess', code: st.typed }; } else if (/^\d$/.test(k) && st.typed.length < 4 && !st.typed.includes(k)) st.typed += k; return 'redraw'; } };
  };
  G['word-search'] = (v, active) => {
    const n = v.n; const on = new Set();
    for (const l of v.lines) { const [x0, y0, x1, y1] = [l.from % n, Math.floor(l.from / n), l.to % n, Math.floor(l.to / n)]; const dx = Math.sign(x1 - x0); const dy = Math.sign(y1 - y0); for (let k = 0; k <= Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); k++) on.add((y0 + dy * k) * n + x0 + dx * k); }
    return { html: `<div class="pz-grid wd-ws" style="--w:${n}">${v.g.map((c, i) => `<button class="wd-wc ${on.has(i) ? 'on' : ''} ${st.start === i ? 'sel' : ''}" data-at="${i}">${c}</button>`).join('')}</div><div class="wd-list">${v.words.map((w) => `<span class="${v.found.includes(w) ? 'got' : ''}">${w}</span>`).join('')}</div>`,
      hint: st.start !== null ? 'Now tap the word\'s last letter.' : 'Tap a word\'s first letter, then its last.',
      click(at) { const i = Number(at); if (st.start === null) { st.start = i; return 'redraw'; } if (st.start === i) { st.start = null; return 'redraw'; } const from = st.start; st.start = null; return { type: 'select', from, to: i }; } };
  };
  G.connections = (v, active) => {
    const COL = ['#f6dc8c', '#c8e6b0', '#b8d8f0', '#d8c0ec'];
    const found = v.found.map((g, k) => `<div class="wd-grp ${g.got ? '' : 'missed'}" style="background:${COL[k % 4]}"><b>${g.name}</b><span>${g.words.join(', ')}</span></div>`).join('');
    return { html: `${found}<div class="wd-cn">${v.left.map((w) => `<button class="wd-cw ${st.sel.includes(w) ? 'sel' : ''}" data-at="${w}">${w}</button>`).join('')}</div><p class="ly-note">Mistakes left: ${'●'.repeat(Math.max(0, 4 - v.mistakes))}${'○'.repeat(Math.min(4, v.mistakes))}</p>${active ? `<div class="ly-row"><button class="btn" data-key="clear" ${st.sel.length ? '' : 'disabled'}>Deselect</button><button class="btn primary" data-key="enter" ${st.sel.length === 4 ? '' : 'disabled'}>Submit</button></div>` : ''}`,
      hint: v.last === 'one away' ? 'One away…' : 'Pick four that belong together.',
      click(at) { if (st.sel.includes(at)) st.sel = st.sel.filter((x) => x !== at); else if (st.sel.length < 4) st.sel.push(at); return 'redraw'; },
      key(k) { if (k === 'clear') { st.sel = []; return 'redraw'; } if (k === 'enter' && st.sel.length === 4) { const words = st.sel; st.sel = []; return { type: 'submit', words }; } return null; } };
  };

  const TITLES = { wordle: 'Wordle', hangman: 'Hangman', 'bulls-and-cows': 'Bulls and Cows', 'word-search': 'Word Search', connections: 'Connections' };
  let keyHandler = null;
  function render(root, g, ctx) {
    const v = g.view; const b = v.mine; const K = Kit; const type = v.type;
    if (st.for !== `${g.id}:${v.moveNo}`) { if (!st.for || !st.for.startsWith(`${g.id}:`)) { st.typed = ''; st.count = null; } st.for = `${g.id}:${v.moveNo}`; st.sel = []; st.start = null; st.sure = false; }
    const active = v.status === 'active' && !v.myDone;
    const scr = G[type](b, active);
    root.innerHTML = `<section class="fc std ly pz wd wd-${type}">
      <header class="fc-top"><span class="fc-round">${TITLES[type]}</span><span>${v.myMoves} moves</span></header>
      ${v.players.length > 1 ? RaceKit.strip(ctx, v) : ''}
      <p class="fc-status ${active ? 'go' : ''}">${RaceKit.status(ctx, v, scr.hint)}</p>
      ${scr.html}
      ${active ? `<div class="fc-actions"><div class="group"><button class="btn ${st.sure ? 'danger' : ''}" data-act="finish">${st.sure ? 'Tap again: give up' : 'Give up'}</button></div></div>` : K.backToGames}
      ${K.drawer(ctx, v, [...b.rules, 'Race: everyone gets this exact puzzle.'])}
    </section>`;
    K.wire(root, g, ctx, 'words-race');
    const sec = root.querySelector('.wd');
    const send = (r) => { if (r === 'redraw') return ctx.redraw(); if (r && r.toast) { ctx.toast(r.toast); return ctx.redraw(); } if (r) ctx.move(r); };
    sec.addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const f = e.target.closest('[data-act="finish"]'); if (f) { if (!st.sure) { st.sure = true; return ctx.redraw(); } st.sure = false; return ctx.move({ type: 'finish' }); }
      if (!active) return;
      const k = e.target.closest('[data-key]'); if (k && scr.key) return send(scr.key(k.dataset.key));
      const el = e.target.closest('[data-at]'); if (el && scr.click) send(scr.click(el.dataset.at));
    });
    if (keyHandler) document.removeEventListener('keydown', keyHandler); keyHandler = null;
    if (active && scr.key && type !== 'connections') {
      keyHandler = (e) => { if (!document.body.contains(sec)) { document.removeEventListener('keydown', keyHandler); return; } if (e.target.closest && e.target.closest('input,textarea')) return; const k = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'back' : e.key.toLowerCase(); if (k.length === 1 || k === 'enter' || k === 'back') { e.preventDefault(); send(scr.key(k)); } };
      document.addEventListener('keydown', keyHandler);
    }
  }
  for (const t of Object.keys(G)) GameUI[t] = { render };
})();
