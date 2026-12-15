'use strict';
// Screen: Getaway.
(() => {
  const K = Kit;
  const { st, frame, sortHand, fresh } = ClassicCards;
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const legal = new Set(v.legal);
    const showing = v.trick.length ? v.trick : v.lastTrick ? v.lastTrick.cards : [];
    const LT = v.lastTrick;
    const note = !v.trick.length && LT ? (LT.taker ? `${K.who(ctx, LT.taker)} picked up the trick.` : 'That trick was thrown away.') : '';
    const status = !active ? (v.loser === me ? "You're left holding cards. You lose!" : v.away[0] === me ? 'You got away first. You win!' : `${esc(v.away[0])} got away first. ${esc(v.loser || 'Nobody')} is left holding cards.`)
      : v.away.includes(me) ? 'You got away! Waiting for the rest.'
      : !my ? `Waiting on ${esc(v.turn)}.`
      : v.first && !v.trick.length ? 'You have the ace of spades. Lead it.'
      : !v.trick.length ? 'Your lead. Tap a card twice to play it.'
      : `Follow ${K.SUIT_NAME[v.trick[0].card.s]} if you can. Tap a card twice to play it.`;
    frame(root, g, ctx, {
      key: 'ga', title: `Getaway${v.first ? ' · first trick' : ''}`, go: my, status,
      scores: K.scores(ctx, v, (p) => (v.away.includes(p) ? '✓' : v.handCounts[p]), { note: (p) => (v.away.includes(p) ? `got away #${v.away.indexOf(p) + 1}` : 'cards') }),
      top: `<div class="clb-trick">${showing.length ? `<div class="clb-cards ga-trick">${showing.map((t) => `<div class="ga-play"><small>${esc(t.p === me ? 'You' : t.p)}</small>${K.card(t.card, { small: true })}</div>`).join('')}</div>` : '<p class="rk-hint">Nothing played yet.</p>'}${note ? `<p class="rk-hint">${note}</p>` : ''}</div>`,
      hand: sortHand(v.hand).map((c) => K.card(c, { button: true, selected: st.sel === c.id, dim: my && !legal.has(c.id) })).join(''),
      rules: ['The whole deck is dealt. The ace of spades leads the first trick.', 'Follow suit if you can. If everyone follows, the trick is thrown away and the highest card leads next.', 'If you can\'t follow, play anything: the trick stops there, and whoever played the highest card of the suit led picks up the whole trick and leads.', 'On the first trick nobody picks up.', 'Play your last card without having to pick up and you get away. First away wins; the last player holding cards loses.'],
      click(e) {
        if (!my) return;
        const c = e.target.closest('.fc-hand [data-card]'); if (!c) return;
        const id = Number(c.dataset.card);
        if (st.sel === id && legal.has(id)) { st.sel = null; return ctx.move({ type: 'play', cardId: id }); }
        st.sel = id; if (!legal.has(id)) ctx.toast('Follow suit if you can.'); ctx.redraw();
      },
    });
  }
  GameUI.getaway = { render };
})();
