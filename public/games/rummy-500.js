'use strict';
// Screen: Rummy 500.
(() => {
  const K = Kit;
  const { st, frame, sortHand, fresh } = ClassicCards;
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const drawing = my && v.phase === 'draw'; const playing = my && v.phase === 'play';
    const sel = st.multi;
    const must = v.mustUse !== null ? v.hand.find((c) => c.id === v.mustUse) : null;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p])
      : !my ? `Waiting on ${esc(v.turn)}.`
      : drawing ? 'Draw from the stock, or tap a discard to take it and every card on top of it.'
      : must ? `You have to meld the ${K.cardName(must)} this turn.`
      : 'Pick cards and meld, or pick one and tap a meld to add it. Discard to end your turn.';
    const sheet = K.roundSheet(ctx, g, 'r5', (h) => `Hand ${h.hand + 1}`, (h) => `<p class="sub">${esc(h.why)}</p>${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>${h.results[p].points >= 0 ? '+' : ''}${h.results[p].points}</span></h3><p class="sub">Melded ${h.results[p].melded}, ${h.results[p].left} left in hand · total ${h.results[p].total}</p></div>`).join('')}`);
    const one = sel.length === 1 ? sel[0] : null;
    const melds = v.melds.map((m, i) => `<button class="r5-meld ${one !== null && playing ? 'can' : ''}" data-meld="${i}" ${playing ? '' : 'disabled'}>${m.cards.map((c) => K.card(c, { small: true, cls: m.by[c.id] === me ? 'mine' : '' })).join('')}</button>`).join('');
    frame(root, g, ctx, {
      key: 'r5', title: `Rummy 500 · to ${v.target}`, right: `${v.stockCount} in the stock`, go: my, status, cls: 'r5',
      scores: K.scores(ctx, v, (p) => v.scores[p], { dealer: v.dealer, note: (p) => `${v.handCounts[p]} cards · ${v.meldPoints[p]} melded` }),
      top: `<div class="r5-piles"><button class="btn ${drawing ? 'primary' : ''}" data-act="stock" ${drawing ? '' : 'disabled'}>Draw from stock</button></div>
        <div class="r5-discard">${v.discard.map((c, i) => `<button class="r5-d" data-di="${i}" ${drawing ? '' : 'disabled'}>${K.card(c, { small: true })}</button>`).join('') || '<p class="rk-hint">The discard pile is empty.</p>'}</div>
        <div class="r5-melds">${melds || '<p class="rk-hint">No melds on the table yet.</p>'}</div>`,
      hand: sortHand(v.hand).map((c) => K.card(c, { button: true, selected: sel.includes(c.id), glow: c.id === v.mustUse })).join(''),
      actions: playing ? `<div class="group"><button class="btn" data-act="meld" ${sel.length >= 3 ? '' : 'disabled'}>Meld${sel.length ? ` ${sel.length}` : ''}</button><button class="btn primary" data-act="discard" ${one !== null && !must ? '' : 'disabled'}>Discard</button></div>` : '',
      rules: ['Two players get 13 cards; three or four get 7.', 'Draw from the stock, or take any card from the discard pile together with every card on top of it. If you take more than one, you have to meld the bottom one that turn.', 'Melds: 3 or 4 of a rank, or 3+ in a row in one suit (ace high or low). You can add cards to anyone\'s melds.', 'Discard to end your turn. Going out ends the hand, or it ends when the stock runs out.', 'Score what you melded and lose what\'s still in your hand: aces 15, tens and faces 10, the rest 5. First to the target wins.'],
      sheet: sheet.html,
      click(e) {
        if (!my) return;
        if (e.target.closest('[data-act="stock"]')) return ctx.move({ type: 'draw', from: 'stock' });
        const d = e.target.closest('[data-di]'); if (d && drawing) return ctx.move({ type: 'draw', from: 'discard', index: Number(d.dataset.di) });
        const c = e.target.closest('.fc-hand [data-card]');
        if (c && playing) { const id = Number(c.dataset.card); st.multi = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]; return ctx.redraw(); }
        const m = e.target.closest('[data-meld]'); if (m && one !== null) { st.multi = []; return ctx.move({ type: 'layoff', cardId: one, meld: Number(m.dataset.meld) }); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'meld') { const ids = sel; st.multi = []; ctx.move({ type: 'meld', cardIds: ids }); }
        else if (a === 'discard' && one !== null) { st.multi = []; ctx.move({ type: 'discard', cardId: one }); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  GameUI['rummy-500'] = { render };
})();
