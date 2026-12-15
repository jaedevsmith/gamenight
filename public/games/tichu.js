'use strict';
// Screen: Tichu.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const SP = { mahjong: ['🀄', 'Mah Jong', '#3a8a5a'], dog: ['🐕', 'Dog', '#8a6a3a'], phoenix: ['🔥', 'Phoenix', '#c95a2a'], dragon: ['🐉', 'Dragon', '#c62f3b'] };
  const face = (c, o = {}) => (c.sp ? `<${o.button ? 'button' : 'span'} class="card ti-sp ${o.small ? 'small' : ''} ${o.selected ? 'selected' : ''}" style="--c:${SP[c.sp][2]}" ${o.button ? `data-card="${c.id}"` : ''}><span>${SP[c.sp][0]}</span>${o.small ? '' : `<b>${SP[c.sp][1]}</b>`}</${o.button ? 'button' : 'span'}>` : K.card(c, o));
  const KIND = { single: 'single', pair: 'pair', triple: 'three of a kind', full: 'full house', steps: 'steps', straight: 'straight', bomb4: 'four-of-a-kind bomb', bombsf: 'straight-flush bomb' };
  const RN = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active';
    const who = (q) => esc(q === me ? 'You' : q);
    const my = active && v.turn === me && v.phase === 'play';
    const order = (c) => (c.sp === 'dog' ? -1 : c.sp === 'mahjong' ? 0 : c.sp === 'phoenix' ? 15 : c.sp === 'dragon' ? 16 : c.r);
    const hand = [...v.hand].sort((a, b) => order(a) - order(b));
    const sel = st.multi; const t = v.trick;
    const picking = active && v.phase === 'pass' && !v.passed;
    const hasMJ = sel.some((id) => (v.hand.find((c) => c.id === id) || {}).sp === 'mahjong');
    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (v.phase === 'grand') status = v.passed ? `Waiting on ${esc(ctx.listNames(v.waitingOn))}.` : 'You have your first eight cards. Call Grand Tichu (200) before seeing the rest?';
    else if (v.phase === 'pass') status = v.passed ? `Waiting on ${esc(ctx.listNames(v.waitingOn))}.` : `Pick three cards to pass, in order: left (${sel[0] ? '✓' : '…'}), partner (${sel[1] ? '✓' : '…'}), right (${sel[2] ? '✓' : '…'}).`;
    else if (v.phase === 'dragon') status = v.turn === me ? 'You won the trick with the Dragon. Give it to an opponent.' : `Waiting on ${esc(v.turn)} to give away the Dragon trick.`;
    else status = !my ? `Waiting on ${esc(v.turn)}.` : v.mustWish ? `The wish is for a ${RN[v.wish] || v.wish}: you have to play it.` : !t ? 'Your lead.' : `Beat the ${KIND[t.combo.kind]}${t.combo.kind === 'straight' || t.combo.kind === 'steps' ? ` of ${t.combo.n}` : ''}, or pass.`;
    const showing = t ? t.cards : v.lastTrick ? [] : [];
    let actions = '';
    if (active && v.phase === 'grand' && !v.passed) actions = '<div class="group"><button class="btn danger-btn" data-a="grand">Grand Tichu!</button><button class="btn primary" data-a="nogrand">No</button></div>';
    else if (picking) actions = `<div class="group">${sel.length ? '<button class="btn sm" data-a="clear">Clear</button>' : ''}<button class="btn primary" data-a="give" ${sel.length === 3 ? '' : 'disabled'}>Pass these</button></div>`;
    else if (active && v.phase === 'dragon' && v.turn === me) actions = `<div class="group">${v.teams.find((tm) => !tm.includes(me)).map((q) => `<button class="btn" data-to="${esc(q)}">Give to ${esc(q)}</button>`).join('')}</div>`;
    else if (my) actions = `<div class="group">${sel.length ? '<button class="btn sm" data-a="clear">Clear</button>' : ''}${t && !v.mustWish ? '<button class="btn" data-a="pass">Pass</button>' : ''}<button class="btn primary" data-a="play" ${sel.length ? '' : 'disabled'}>Play ${sel.length || ''}</button></div>${hasMJ ? `<div class="group ti-wish"><small>Wish:</small>${[0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((r) => `<button class="btn sm ${Number(st.extra || 0) === r ? 'primary' : ''}" data-wish="${r}">${r === 0 ? 'none' : RN[r] || r}</button>`).join('')}</div>` : ''}`;
    if (active && v.canTichu && v.phase !== 'grand') actions += '<div class="group"><button class="btn danger-btn sm" data-a="tichu">Call Tichu (100)</button></div>';
    const sheet = K.roundSheet(ctx, g, 'ti', (h) => `Hand ${h.hand + 1}`, (h) => `<p class="sub">${esc(h.note)}</p>${v.teams.map((tm) => `<div class="sum-player"><h3>${esc(tm.join(' & '))}<span>${h.results[tm[0]].points >= 0 ? '+' : ''}${h.results[tm[0]].points}</span></h3><p class="sub">Total ${h.results[tm[0]].total}</p></div>`).join('')}`);
    const rec = v.received && v.phase === 'play' && v.handCounts[me] >= 13 ? `<p class="rk-hint ek-note">You got: ${face(v.received.left, { small: true })} from the left, ${face(v.received.partner, { small: true })} from your partner, ${face(v.received.right, { small: true })} from the right.</p>` : '';
    frame(root, g, ctx, {
      key: 'ti', title: `Tichu · hand ${v.handNo + 1} · to ${v.rules.target}`, right: v.wish ? `wish: ${RN[v.wish] || v.wish}` : '', go: my || picking || (active && v.waitingOn.includes(me)), status, cls: 'ti',
      scores: K.scores(ctx, v, (p) => v.scores[p], { partner: v.partner, note: (p) => `${v.out.includes(p) ? `out #${v.out.indexOf(p) + 1}` : `${v.handCounts[p]} cards`}${v.calls[p] ? ` · ${v.calls[p] === 'grand' ? 'GRAND TICHU' : 'TICHU'}` : ''} · ${v.trickPoints[p]} pts` }),
      top: `${rec}<div class="clb-trick">${t ? `<small>${who(t.by)}</small><div class="clb-cards">${showing.map((c) => face(c, {})).join('')}</div>` : v.lastTrick ? `<p class="rk-hint">${who(v.lastTrick.winner)} took the last trick.</p>` : '<p class="rk-hint">Nothing on the table.</p>'}</div>`,
      hand: hand.map((c) => face(c, { button: my || picking, selected: sel.includes(c.id) })).join(''),
      actions,
      rules: ['Partners sit across. 56 cards: 2 to ace in four suits, plus the Mah Jong, Dog, Phoenix and Dragon.', 'Eight cards first: you may call Grand Tichu (200). Then six more, and pass one card each to the left, your partner and the right. Tichu (100) can be called until you play your first card. Either bet is won if you go out first, lost otherwise.', 'Plays: single, pair, three of a kind, steps (2+ pairs in a row), full house, straight (5+). Follow with the same kind and size, higher, or pass (you can come back in). When everyone else passes, the last player takes the trick and leads.', 'Mah Jong (1) leads first, can start a straight, and can make a wish for a rank. Dog: led alone, passes the lead to your partner. Phoenix: wild in combinations (not bombs); alone it\'s half a rank above the last single; -25. Dragon: highest single, 25, but you give the trick to an opponent.', 'Bombs (four of a kind, or a straight flush of 5+) beat everything else. Here you play them on your turn.', 'Card points: 5s 5, 10s and kings 10. The last player out gives their tricks to the first out and their hand to the other team. Going out first and second together scores 200 instead.'],
      sheet: sheet.html,
      click(e) {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'grand' || a === 'nogrand' || a === 'tichu' || a === 'pass') return ctx.move({ type: a });
        if (a === 'clear') { st.multi = []; st.extra = null; return ctx.redraw(); }
        if (a === 'give' && sel.length === 3) { const ids = sel; st.multi = []; return ctx.move({ type: 'pass-cards', cardIds: ids }); }
        if (a === 'play') { const ids = sel; const wish = Number(st.extra || 0) || undefined; st.multi = []; st.extra = null; return ctx.move({ type: 'play', cardIds: ids, wish }); }
        const w = e.target.closest('[data-wish]'); if (w) { st.extra = Number(w.dataset.wish); return ctx.redraw(); }
        const to = e.target.closest('[data-to]'); if (to) return ctx.move({ type: 'give', to: to.dataset.to });
        const c = e.target.closest('.fc-hand [data-card]');
        if (c && (my || picking)) { const id = Number(c.dataset.card); st.multi = sel.includes(id) ? sel.filter((x) => x !== id) : picking ? [...sel, id].slice(0, 3) : [...sel, id]; return ctx.redraw(); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  GameUI.tichu = { render };
})();
