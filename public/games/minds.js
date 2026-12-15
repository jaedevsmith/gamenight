'use strict';
// Screens: Mastermind, Guess Who?, Bingo, Boggle.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const who = (ctx, q) => ctx.esc(q === ctx.me ? 'You' : q);
  const PEG = ['#e2443a', '#3a7bd5', '#3fae5a', '#f2c230', '#8a4ab8', '#f28a3a'];
  const peg = (c, o = '') => `<i class="mm-peg ${o}" style="--c:${c === null || c === undefined ? 'transparent' : PEG[c]}"></i>`;

  GameUI.mastermind = { render(root, g, ctx) {
    const v = g.view; fresh(g, v); const active = v.status === 'active';
    const my = active && v.waitingOn.includes(ctx.me);
    if (!Array.isArray(st.extra)) st.extra = [null, null, null, null];
    const cur = st.extra; const slot = cur.indexOf(null);
    const rows = v.guesses.map((gg) => `<div class="mm-row">${gg.code.map((c) => peg(c)).join('')}<span class="mm-mark">${'<b class="blk"></b>'.repeat(gg.mark[0])}${'<b class="wht"></b>'.repeat(gg.mark[1])}</span></div>`).join('');
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p]) : v.phase === 'set' ? (my ? 'Make a secret code for the other player to crack.' : `Waiting on ${ctx.esc(v.maker)} to set a code.`) : my ? `Crack the code: guess ${v.guesses.length + 1} of 10.` : `${ctx.esc(v.breaker)} is trying to crack your code (${v.guesses.length} of 10).`;
    frame(root, g, ctx, {
      key: 'mm', title: `Mastermind · code ${Math.min(v.round + 1, Number(v.rules.rounds) * 2)} of ${Number(v.rules.rounds) * 2}`, go: my, status,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: (p) => (p === v.maker ? 'code maker' : 'code breaker') }),
      top: `${v.code ? `<div class="mm-row secret"><small>${v.phase === 'set' ? '' : 'Secret: '}</small>${v.code.map((c) => peg(c)).join('')}</div>` : v.phase === 'guess' ? '<div class="mm-row secret"><small>Secret:</small>' + '<i class="mm-peg hid"></i>'.repeat(4) + '</div>' : ''}<div class="mm-board">${rows}</div>${v.lastCode && v.phase === 'set' ? `<p class="rk-hint">Last code was ${v.lastCode.map((c) => peg(c)).join('')}</p>` : ''}`,
      middle: my ? `<div class="mm-row cur">${cur.map((c, i) => `<button class="mm-slot" data-slot="${i}">${peg(c, c === null ? 'empty' : '')}</button>`).join('')}</div><div class="group mm-pal">${PEG.map((c, i) => `<button class="mm-pick" data-c="${i}">${peg(i)}</button>`).join('')}</div>` : '',
      actions: my ? `<div class="group"><button class="btn sm" data-a="clear">Clear</button><button class="btn primary" data-a="go" ${slot === -1 ? '' : 'disabled'}>${v.phase === 'set' ? 'Set this code' : 'Guess'}</button></div>` : '',
      rules: ['Take turns: one player sets a secret code of four pegs from six colors (repeats allowed), the other has ten guesses to crack it.', 'Each guess is marked: a black peg for each right color in the right spot, a white peg for each right color in the wrong spot.', 'The code maker scores a point per guess, plus one more if the code is never cracked. Most points after everyone has made their codes wins.'],
      click(e) {
        if (!my) return;
        const c = e.target.closest('[data-c]'); if (c) { const i = slot === -1 ? 3 : slot; cur[i] = Number(c.dataset.c); return ctx.redraw(); }
        const sl = e.target.closest('[data-slot]'); if (sl) { cur[Number(sl.dataset.slot)] = null; return ctx.redraw(); }
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'clear') { st.extra = [null, null, null, null]; return ctx.redraw(); }
        if (a === 'go' && slot === -1) { const code = cur.slice(); st.extra = [null, null, null, null]; ctx.move({ type: v.phase === 'set' ? 'set' : 'guess', code }); }
      },
    });
  } };

  const HAIR = { black: '#2a2020', brown: '#7a4a2a', blonde: '#e8c86a', red: '#c8502a', white: '#e8e8e8' };
  const face = (p, o = {}) => `<${o.button ? 'button' : 'div'} class="gw-face ${o.down ? 'down' : ''} ${o.sel ? 'sel' : ''}" ${o.button ? `data-n="${p.name}"` : ''}><svg viewBox="0 0 40 44"><circle cx="20" cy="24" r="13" fill="#f2c9a0"/>${p.extra.includes('bald') ? '' : `<path d="M7 22a13 13 0 0 1 26 0c0-${p.g === 'f' ? 2 : 6}-6-12-13-12S7 16 7 22z" fill="${HAIR[p.hair]}"/>${p.g === 'f' ? `<path d="M7 20c-2 10 0 16 3 18M33 20c2 10 0 16-3 18" stroke="${HAIR[p.hair]}" stroke-width="4" fill="none"/>` : ''}`}<circle cx="15" cy="24" r="1.8" fill="${p.eyes === 'blue' ? '#3a7bd5' : '#5a3418'}"/><circle cx="25" cy="24" r="1.8" fill="${p.eyes === 'blue' ? '#3a7bd5' : '#5a3418'}"/>${p.extra.includes('glasses') ? '<circle cx="15" cy="24" r="4" fill="none" stroke="#333"/><circle cx="25" cy="24" r="4" fill="none" stroke="#333"/><line x1="19" y1="24" x2="21" y2="24" stroke="#333"/>' : ''}${p.extra.includes('mustache') ? '<path d="M14 31q6-3 12 0" stroke="#5a3418" stroke-width="2" fill="none"/>' : ''}${p.extra.includes('beard') ? '<path d="M9 28q11 16 22 0" fill="#7a5a3a" opacity=".8"/>' : ''}${p.extra.includes('hat') ? '<rect x="8" y="6" width="24" height="7" rx="2" fill="#3a5a8a"/><rect x="4" y="12" width="32" height="3" rx="1" fill="#3a5a8a"/>' : ''}${p.extra.includes('earrings') ? '<circle cx="7" cy="29" r="1.6" fill="#f2b33d"/><circle cx="33" cy="29" r="1.6" fill="#f2b33d"/>' : ''}<path d="M16 34q4 2 8 0" stroke="#a04040" stroke-width="1.2" fill="none"/></svg><small>${p.name}</small></${o.button ? 'button' : 'div'}>`;
  GameUI['guess-who'] = { render(root, g, ctx) {
    const v = g.view; fresh(g, v); const active = v.status === 'active'; const my = active && v.turn === ctx.me;
    const asked = new Set(v.asked.map((a) => a.q)); const up = new Set(v.up);
    const me = v.people.find((p) => p.name === v.mine);
    const L = v.last;
    frame(root, g, ctx, {
      key: 'gw', title: 'Guess Who?', go: my,
      status: !active ? (v.winners.includes(ctx.me) ? `You win! It was ${ctx.esc(v.theirs)}.` : `${ctx.esc(v.winners[0])} wins. It was ${ctx.esc(v.theirs)}.`) : my ? (st.sel ? `Guess ${ctx.esc(st.sel)}? Wrong loses the game.` : 'Ask a question, or tap a face to guess who it is.') : `Waiting on ${ctx.esc(v.turn)}.`,
      scores: K.scores(ctx, v, (p) => (p === ctx.me ? v.up.length : v.theirUp), { note: () => 'faces left' }),
      top: `${L ? `<p class="rk-hint">${who(ctx, L.player)}: ${L.q ? `"${ctx.esc(L.q)}" — <b>${L.yes ? 'yes' : 'no'}</b>` : `guessed ${ctx.esc(L.guess)} — ${L.right ? 'right!' : 'wrong'}`}</p>` : ''}<div class="gw-grid">${v.people.map((p) => face(p, { button: my, down: !up.has(p.name), sel: st.sel === p.name })).join('')}</div>${me ? `<div class="gw-mine"><small>Your secret person</small>${face(me)}</div>` : ''}`,
      actions: my ? (st.sel ? `<div class="group"><button class="btn" data-a="cancel">Cancel</button><button class="btn danger-btn" data-a="guess">It's ${ctx.esc(st.sel)}!</button></div>` : `<div class="group gw-qs">${Object.entries(v.questions).filter(([k]) => !asked.has(k)).map(([k, q]) => `<button class="btn sm" data-q="${k}">${ctx.esc(q)}</button>`).join('')}</div>`) : '',
      rules: ['You each have a secret person from the same 24 faces.', 'On your turn ask one yes-or-no question about the other player\'s person. Faces that don\'t fit the answer are flipped down for you.', 'Or name the person instead: right and you win, wrong and you lose.'],
      click(e) {
        if (!my) return;
        const q = e.target.closest('[data-q]'); if (q) return ctx.move({ type: 'ask', q: q.dataset.q });
        const n = e.target.closest('[data-n]'); if (n) { st.sel = n.dataset.n; return ctx.redraw(); }
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'cancel') { st.sel = null; ctx.redraw(); } else if (a === 'guess' && st.sel) { const name = st.sel; st.sel = null; ctx.move({ type: 'guess', name }); }
      },
    });
  } };

  GameUI.bingo = { render(root, g, ctx) {
    const v = g.view; const active = v.status === 'active'; const my = active && v.turn === ctx.me;
    const called = new Set([0, ...v.called]); const L = v.last;
    const card = (c, big) => `<div class="bg-card ${big ? 'big' : ''}">${'BINGO'.split('').map((x) => `<b>${x}</b>`).join('')}${c.map((n) => `<span class="${called.has(n) ? 'hit' : ''}">${n === 0 ? '★' : n}</span>`).join('')}</div>`;
    frame(root, g, ctx, {
      key: 'bingo', title: `Bingo · ${v.called.length} called`, go: my,
      status: !active ? (v.winners.includes(ctx.me) ? 'BINGO! You win!' : `${ctx.esc(ctx.listNames(v.winners))} got BINGO.`) : my ? 'Call the next ball.' : `Waiting on ${ctx.esc(v.turn)} to call.`,
      scores: K.scores(ctx, v, (p) => v.near[p], { note: () => 'to go' }),
      top: `${L ? `<div class="bg-ball">${'BINGO'[Math.floor((L.ball - 1) / 15)]}<br>${L.ball}</div>` : ''}${v.card ? card(v.card, true) : ''}<p class="rk-hint">Called: ${v.called.slice(-15).join(', ') || '—'}</p>${v.cards ? `<div class="bg-all">${v.players.map((p) => `<div><small>${who(ctx, p)}</small>${card(v.cards[p])}</div>`).join('')}</div>` : ''}`,
      actions: my ? '<div class="group"><button class="btn primary" data-a="call">Call a ball</button></div>' : '',
      rules: ['Everyone has a 5 × 5 card: B 1-15, I 16-30, N 31-45 (free middle), G 46-60, O 61-75.', 'Players take turns calling the next ball; matching numbers are marked automatically.', 'First to complete a row, column or diagonal wins.'],
      click(e) { if (my && e.target.closest('[data-a]')) ctx.move({ type: 'call' }); },
    });
  } };

  GameUI.boggle = { render(root, g, ctx) {
    const v = g.view; const active = v.status === 'active'; const mine = active && !v.sent;
    const H = v.history[v.history.length - 1];
    const draft = (g.id && ctx.store.get(`bg-${g.id}-${v.board}`, '')) || '';
    frame(root, g, ctx, {
      key: 'bog', title: `Boggle · board ${Math.min(v.board + 1, Number(v.rules.boards))} of ${v.rules.boards}`, go: mine,
      status: !active ? ctx.resultLine(v, (p) => v.scores[p]) : mine ? 'Find words of 3+ letters by chaining neighboring dice. Type them below, then tap Done.' : `Sent! Waiting on ${ctx.esc(ctx.listNames(v.waitingOn))}.`,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: (p) => (v.waitingOn.includes(p) ? 'searching' : 'done') }),
      top: `<div class="bog-grid">${v.grid.map((l) => `<span>${l === 'QU' ? 'Qu' : l}</span>`).join('')}</div>${mine ? `<textarea class="bog-in" rows="5" placeholder="words, separated by spaces or new lines">${ctx.esc(draft)}</textarea>` : ''}
        ${H ? `<details class="bog-last" ${active ? '' : 'open'}><summary>Board ${H.board + 1} results</summary>${v.players.map((p) => `<p><b>${who(ctx, p)} +${H.results[p].pts}</b>: ${H.results[p].words.map((w) => (H.results[p].scored.includes(w) ? `<b>${w}</b>` : `<s>${w}</s>`)).join(', ') || '—'}${H.results[p].bad.length ? ` <small>(not allowed: ${H.results[p].bad.join(', ')})</small>` : ''}</p>`).join('')}<p class="rk-hint">${H.total} words were on that board. Longest: ${H.longest.join(', ')}.</p></details>` : ''}`,
      actions: mine ? '<div class="group"><button class="btn primary" data-a="done">Done</button></div>' : '',
      rules: ['Everyone gets the same 4 × 4 grid. Find words of three or more letters by chaining dice that touch (across, down or diagonally), using each die once per word. "Qu" counts as two letters.', 'Words more than one player found cancel out. The rest score: 3-4 letters 1, 5 letters 2, 6 letters 3, 7 letters 5, 8+ letters 11.', 'Most points after the last board wins. Take as long as you like — the board waits.'],
      click(e) {
        if (!mine) return;
        if (e.target.closest('[data-a="done"]')) { const words = root.querySelector('.bog-in').value; ctx.store.set(`bg-${g.id}-${v.board}`, ''); ctx.move({ type: 'words', words }); }
      },
    });
    const ta = root.querySelector('.bog-in'); if (ta) ta.addEventListener('input', () => ctx.store.set(`bg-${g.id}-${v.board}`, ta.value));
  } };
})();
