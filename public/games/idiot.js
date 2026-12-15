'use strict';
// Screen: Idiot.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const P = (c) => (c.r === 2 ? 15 : c.r === 10 ? 16 : c.r);
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active';
    const swapping = active && v.phase === 'swap' && !v.ready[me];
    const my = active && v.phase === 'play' && v.turn === me;
    const play = new Set(v.playable); const sel = st.multi;
    const hand = [...v.hand].sort((a, b) => P(a) - P(b));
    const status = !active ? (v.idiot === me ? "You're the Idiot!" : `${esc(v.out[0] === me ? 'You' : v.out[0])} went out first. ${esc(v.idiot)} is the Idiot.`)
      : v.phase === 'swap' ? (swapping ? 'Swap: tap a hand card, then a face-up card. Tap Ready when you\'re set.' : `Waiting on ${esc(ctx.listNames(v.waitingOn))}.`)
      : v.out.includes(me) ? "You're out! Waiting for the rest."
      : !my ? `Waiting on ${esc(v.turn)}.`
      : v.source === 'down' ? 'Flip one of your face-down cards.'
      : play.size ? `Play ${v.top ? `${v.top.r === 2 ? 'anything (a 2 is on top)' : `a ${ClassicCards.rankName(v.top.r)} or higher`}` : 'anything'}${v.source === 'up' ? ' from your face-up cards' : ''}. Tap cards, then Play.` : "Nothing goes. Pick up the pile.";
    const table = (p) => `<div class="id-table">${v.up[p].map((c) => K.card(c, { small: true, button: p === me && (swapping || (my && v.source === 'up')), selected: sel.includes(c.id), dim: p === me && my && v.source === 'up' && !play.has(c.id) })).join('')}${Array.from({ length: Math.max(0, v.downCounts[p] - v.up[p].length) }, () => '<span class="card back small"></span>').join('')}<small>${v.downCounts[p]} down</small></div>`;
    const myDown = my && v.source === 'down' ? `<div class="group">${Array.from({ length: v.downCounts[me] }, (_, i) => `<button class="id-blind" data-blind="${i}"><span class="card back"></span></button>`).join('')}</div>` : '';
    frame(root, g, ctx, {
      key: 'id', title: 'Idiot', right: `${v.deckCount} in the deck · ${v.burned} burned`, go: my || swapping, status,
      scores: K.scores(ctx, v, (p) => (v.out.includes(p) ? '✓' : v.handCounts[p]), { note: (p) => (v.out.includes(p) ? `out #${v.out.indexOf(p) + 1}` : 'in hand') }),
      top: `<div class="id-opps">${v.players.filter((p) => p !== me).map((p) => `<div><small>${esc(p)}</small>${table(p)}</div>`).join('')}</div>
        <div class="clb-trick"><div class="clb-cards">${v.pile.map((c) => K.card(c, {})).join('') || '<p class="rk-hint">The pile is empty.</p>'}</div>${v.pileCount > 6 ? `<small>${v.pileCount} in the pile</small>` : ''}</div>`,
      middle: `<div class="id-mine"><small>Your table cards</small>${table(me)}</div>${myDown}`,
      hand: hand.map((c) => K.card(c, { button: true, selected: sel.includes(c.id), dim: my && v.source === 'hand' && !play.has(c.id) })).join(''),
      actions: swapping ? '<div class="group"><button class="btn primary" data-act="ready">Ready</button></div>' : my && v.source !== 'down' ? `<div class="group">${v.pileCount ? '<button class="btn" data-act="pickup">Pick up</button>' : ''}<button class="btn primary" data-act="play" ${sel.length ? '' : 'disabled'}>Play</button></div>` : my && v.pileCount ? '' : '',
      rules: ['Three face-down cards, three face-up on top, three in hand. Before play you can swap hand cards with your face-up ones.', 'Play one or more cards of one rank, the same as or higher than the top of the pile (aces high). Then draw back up to three.', '2s go on anything, and anything goes on a 2. A 10 (or four of a rank in a row) burns the pile, and you go again.', 'Can\'t play? Pick up the whole pile.', 'When your hand and the deck are empty, play your face-up cards, then your face-down cards blind. If a blind card doesn\'t go, you pick up the pile with it.', 'Get rid of everything to get out. The last player holding cards is the Idiot.'],
      click(e) {
        const c = e.target.closest('[data-card]');
        if (swapping && c) {
          const id = Number(c.dataset.card); const inHand = v.hand.some((x) => x.id === id);
          if (inHand) { st.sel = id; return ctx.redraw(); }
          if (st.sel !== null) { const h = st.sel; st.sel = null; return ctx.move({ type: 'swap', handId: h, upId: id }); }
          return;
        }
        if (e.target.closest('[data-act="ready"]')) return ctx.move({ type: 'ready' });
        if (!my) return;
        const b = e.target.closest('[data-blind]'); if (b) return ctx.move({ type: 'blind', index: Number(b.dataset.blind) });
        if (c) {
          const id = Number(c.dataset.card); const pool = v.source === 'hand' ? v.hand : v.up[me]; const card = pool.find((x) => x.id === id); if (!card) return;
          const same = sel.length && pool.find((x) => x.id === sel[0]).r !== card.r ? [] : sel;
          st.multi = same.includes(id) ? same.filter((x) => x !== id) : [...same, id]; return ctx.redraw();
        }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'pickup') { st.multi = []; ctx.move({ type: 'pickup' }); }
        else if (a === 'play') { const ids = sel; st.multi = []; ctx.move({ type: 'play', cardIds: ids }); }
      },
    });
    // Swap mode highlights the picked hand card.
    if (swapping && st.sel !== null) root.querySelector(`.fc-hand [data-card="${st.sel}"]`)?.classList.add('selected');
  }
  GameUI.idiot = { render };
})();
