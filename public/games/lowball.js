'use strict';
// Screen: Lowball.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const face = (c, o = {}) => (c.joker ? `<${o.button ? 'button' : 'span'} class="card ddz-joker ${o.small ? 'small' : ''} ${o.selected ? 'selected' : ''}" ${o.button ? `data-card="${c.id}"` : ''}><b>JOKER</b><span>🃏</span></${o.button ? 'button' : 'span'}>` : K.card(c, o));
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const sel = st.multi; const inIt = v.inHand[me] && !v.folded[me];
    const low = (c) => (c.joker ? 0 : c.r === 14 ? 1 : c.r);
    const hand = [...v.hand].sort((a, b) => low(a) - low(b));
    const street = ['before the draw', 'the draw', 'after the draw'][v.street] || '';
    const status = !active ? ctx.resultLine(v, (p) => v.chips[p])
      : !inIt ? `You're out of this hand. Waiting on ${esc(v.turn || '…')}.`
      : !my ? `Waiting on ${esc(v.turn)} (${street}).`
      : v.phase === 'draw' ? `Throw away up to three, or stand pat. You have ${esc(v.handName)}.`
      : v.owe ? `${v.owe} to call. You have ${esc(v.handName)}.` : `Check or bet. You have ${esc(v.handName)}.`;
    const seats = v.players.map((q) => `<div class="cp-seat ${!v.inHand[q] || v.folded[q] ? 'out' : ''} ${v.turn === q ? 'turn' : ''}"><div class="cp-who"><b>${esc(q === me ? 'You' : q)}${q === v.dealer ? ' · D' : ''}</b><small>${v.chips[q]}</small></div><small class="lb-note">${v.folded[q] && v.inHand[q] ? 'folded' : v.bet[q] ? `bet ${v.bet[q]}` : ''}${v.drawn[q] ? ` · ${v.drawn[q] === 'pat' ? 'pat' : `drew ${v.drawn[q]}`}` : ''}</small></div>`).join('');
    const LS = v.lastShow;
    let actions = '';
    if (my && v.phase === 'draw') actions = `<div class="group"><button class="btn primary" data-act="draw">${sel.length ? `Draw ${sel.length}` : 'Stand pat'}</button></div>`;
    else if (my) {
      const canRaise = v.raises < 3 && v.chips[me] > v.owe;
      actions = `<div class="group">${v.owe ? '<button class="btn" data-act="fold">Fold</button>' : ''}<button class="btn primary" data-act="${v.owe ? 'call' : 'check'}">${v.owe ? `Call ${Math.min(v.owe, v.chips[me])}` : 'Check'}</button></div>${canRaise ? `<div class="group">${v.sizes.map((n) => `<button class="btn sm" data-size="${n}">${v.currentBet ? 'Raise' : 'Bet'} ${n}</button>`).join('')}</div>` : ''}`;
    }
    frame(root, g, ctx, {
      key: 'lb', title: `Lowball · hand ${Math.min(v.handNo + 1, Number(v.rules.hands))} of ${v.rules.hands}`, right: `pot ${v.pot}`, go: my, status,
      top: `<div class="cp-seats">${seats}</div>${LS && LS.results.length ? `<p class="rk-hint">Last hand: ${LS.results.map((r) => `${esc(r.winners.join(' & '))} won ${r.pot}${r.hand ? ` with ${esc(r.hand)}` : ''}`).join('; ')}.</p>${Object.keys(LS.shown).length ? `<div class="lb-shown">${Object.entries(LS.shown).map(([q, x]) => `<div><small>${esc(q)}</small><div class="clb-cards">${x.cards.map((c) => face(c, { small: true })).join('')}</div></div>`).join('')}</div>` : ''}` : ''}`,
      hand: inIt ? hand.map((c) => face(c, { button: my && v.phase === 'draw', selected: sel.includes(c.id) })).join('') : undefined,
      actions,
      rules: ['Ace-to-five lowball. Everyone starts with 1,000 chips and antes 25 each hand.', 'Five cards each; the deck has one joker. Betting, then one draw (throw away up to three and take new ones), then betting again.', 'Bets and raises are 25, 50, 75 or 100, with one bet and up to three raises per round.', 'Lowest hand wins: aces are low, straights and flushes don\'t count, no pair beats any pair, and the joker is the lowest card you\'re missing. 5-4-3-2-A is the best.', 'The house keeps 2% of each pot, up to 3 chips. Most chips after the last hand wins.'],
      click(e) {
        if (!my) return;
        const c = e.target.closest('.fc-hand [data-card]'); if (c && v.phase === 'draw') { const id = Number(c.dataset.card); st.multi = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id].slice(-3); return ctx.redraw(); }
        const z = e.target.closest('[data-size]'); if (z) return ctx.move({ type: v.currentBet ? 'raise' : 'bet', amount: Number(z.dataset.size) });
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'draw') { const ids = sel; st.multi = []; ctx.move({ type: 'draw', cardIds: ids }); }
        else if (a) ctx.move({ type: a });
      },
    });
  }
  GameUI.lowball = { render };
})();
