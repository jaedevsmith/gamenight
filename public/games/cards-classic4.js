'use strict';
// Screens: Kings in the Corners, Durak, Spite and Malice.
(() => {
  const K = Kit;
  const { st, frame, seatsRow, sortHand, fresh } = ClassicCards;
  const S = {};
  const face = (c, o = {}) => (c ? K.card({ ...c, r: c.r === 1 ? 14 : c.r }, o) : '');

  // ---------- Kings in the Corners ----------
  S['kings-in-the-corners'] = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const targets = st.sel !== null ? new Set(v.targets[st.sel] || []) : new Set();
    const pileHtml = (i) => {
      const pl = v.piles[i]; const top = pl[pl.length - 1];
      const can = targets.has(i) || (st.extra !== null && st.extra !== undefined && st.extra !== i);
      return `<button class="kc-pile ${i >= 4 ? 'corner' : ''} ${can ? 'can' : ''} ${st.extra === i ? 'sel' : ''}" data-pile="${i}" ${my ? '' : 'disabled'}>${top ? `${pl.length > 1 ? `<small>${face(pl[0], { small: true })}…</small>` : ''}${face(top, { small: true })}` : `<span class="kc-empty">${i >= 4 ? 'K' : ''}</span>`}</button>`;
    };
    // 3 x 3 layout: corners at the corners, sides between, the deck in the middle.
    const layout = [4, 0, 5, 3, 'deck', 1, 7, 2, 6].map((i) => (i === 'deck' ? `<div class="kc-deck"><span class="card back small"></span><small>${v.stockCount}</small></div>` : pileHtml(i))).join('');
    const status = !active ? (v.winners.includes(me) ? 'You win!' : `${esc(ctx.listNames(v.winners))} wins.`) : !my ? `Waiting on ${esc(v.turn)}.` : st.extra !== null && st.extra !== undefined ? 'Tap the pile to move it onto.' : st.sel !== null ? 'Tap a glowing pile.' : 'Tap a card, then a pile. Tap a side pile to move the whole pile. End your turn when you\'re done.';
    frame(root, g, ctx, {
      key: 'kc', title: 'Kings in the Corners', go: my, status,
      scores: seatsRow(ctx, v, (p) => v.handCounts[p], () => 'cards'),
      top: `<div class="kc-grid">${layout}</div>`,
      hand: sortHand(v.hand).map((c) => face(c, { button: true, selected: st.sel === c.id, glow: c.id === v.drawnId, dim: my && !(v.targets[c.id] || []).length })).join(''),
      actions: my ? '<div class="group"><button class="btn primary" data-act="end">End turn</button></div>' : '',
      rules: ['You draw a card at the start of each turn, then play as many as you like.', 'Build down in alternating colors: a red 7 on a black 8. Kings start the empty corner piles; any card can start an empty side pile.', 'You can move a whole side pile onto another pile when its bottom card fits. That opens a space.', 'First to play every card wins.'],
      click(e) {
        const c = e.target.closest('.fc-hand [data-card]'); if (c && my) { const id = Number(c.dataset.card); st.sel = st.sel === id ? null : id; st.extra = null; return ctx.redraw(); }
        const pile = e.target.closest('[data-pile]');
        if (pile && my) {
          const i = Number(pile.dataset.pile);
          if (st.sel !== null) { const id = st.sel; st.sel = null; return ctx.move({ type: 'play', cardId: id, to: i }); }
          if (st.extra !== null && st.extra !== undefined) { const from = st.extra; st.extra = null; return ctx.move({ type: 'shift', from, to: i }); }
          if (i < 4 && v.piles[i].length) { st.extra = i; return ctx.redraw(); }
          return;
        }
        if (e.target.closest('[data-act="end"]')) ctx.move({ type: 'end' });
      },
    });
  };

  // ---------- Durak ----------
  S.durak = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const ORDER = (c) => (c.s === v.trump ? 100 : 0) + c.r + ({ S: 0, H: 20, C: 40, D: 60 }[c.s]);
    const status = !active ? (v.durak === me ? "You're the durak!" : `${esc(v.durak || 'Nobody')} is the durak. You're safe.`) : v.out.includes(me) ? "You're out of cards and safe." : !my ? `${esc(v.attacker)} is attacking ${esc(v.defender)}. Waiting on ${esc(v.turn)}.` : v.phase === 'attack' ? (v.table.length ? 'Add a card of a rank on the table, or say you\'re done.' : `Attack ${esc(v.defender)}: tap a card twice.`) : 'Beat the open card (higher same suit, or a trump), or pick everything up.';
    frame(root, g, ctx, {
      key: 'du', title: 'Durak', right: `${v.deckCount} in the deck`, go: my, status,
      scores: seatsRow(ctx, v, (p) => (v.out.includes(p) ? '✓' : v.handCounts[p]), (p) => (p === v.attacker ? 'attacking' : p === v.defender ? 'defending' : v.out.includes(p) ? 'safe' : 'cards')),
      top: `<div class="du-trump">Trump: <b class="s-${v.trump}">${K.SUIT[v.trump]} ${K.SUIT_NAME[v.trump]}</b>${v.trumpCard ? ` ${K.card(v.trumpCard, { small: true })}` : ''}</div>
        <div class="du-table">${v.table.map((t) => `<div class="du-pair">${K.card(t.att, { small: true })}${t.def ? `<span class="du-over">${K.card(t.def, { small: true })}</span>` : ''}</div>`).join('') || '<p class="rk-hint">Nothing on the table.</p>'}</div>`,
      hand: [...v.hand].sort((a, b) => ORDER(a) - ORDER(b)).map((c) => K.card(c, { button: true, selected: st.sel === c.id, glow: c.s === v.trump })).join(''),
      actions: my ? `<div class="group">${v.phase === 'attack' && v.table.length ? '<button class="btn" data-act="done">Done</button>' : ''}${v.phase === 'defend' ? '<button class="btn danger-btn" data-act="take">Pick up</button>' : ''}<button class="btn primary" data-act="go" ${st.sel !== null ? '' : 'disabled'}>${v.phase === 'attack' ? 'Attack' : 'Beat it'}</button></div>` : '',
      rules: ['36 cards (6 through ace). The bottom card of the deck sets trump.', 'The attacker leads a card. The defender beats it with a higher card of the same suit, or any trump over a plain card, or picks up everything on the table.', 'The attacker can keep adding cards of ranks already on the table, up to six. Beat them all and you attack next; pick up and you\'re skipped.', 'Everyone refills to six while the deck lasts. Run out once the deck is gone and you\'re safe. The last player with cards is the durak (the fool).'],
      click(e) {
        const c = e.target.closest('.fc-hand [data-card]'); if (c && my) { const id = Number(c.dataset.card); if (st.sel === id) { st.sel = null; return ctx.move({ type: v.phase === 'attack' ? 'attack' : 'defend', cardId: id }); } st.sel = id; return ctx.redraw(); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'done' || a === 'take') ctx.move({ type: a });
        else if (a === 'go' && st.sel !== null) ctx.move({ type: v.phase === 'attack' ? 'attack' : 'defend', cardId: st.sel });
      },
    });
  };

  // ---------- Spite and Malice ----------
  S['spite-and-malice'] = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const opp = v.players.find((p) => p !== me);
    const NEED = ['', 'ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen'];
    const src = st.extra; // { hand: id } | { payoff: true } | { discard: i }
    const isSel = (o) => src && JSON.stringify(src) === JSON.stringify(o);
    const dpiles = (p, click) => `<div class="sm-discards">${v.discards[p].map((pl, i) => `<${click ? 'button' : 'div'} class="sm-dp ${click && isSel({ discard: i }) ? 'sel' : ''}" ${click ? `data-dp="${i}"` : ''}>${pl.length ? `${pl.length > 1 ? `<small>${pl.length}</small>` : ''}${face(pl[pl.length - 1], { small: true })}` : '<span class="kc-empty"></span>'}</${click ? 'button' : 'div'}>`).join('')}</div>`;
    const status = !active ? (v.winners.includes(me) ? 'Your pay-off pile is empty. You win!' : `${esc(opp)} wins.`) : !my ? `Waiting on ${esc(opp)}.` : src ? 'Tap a building pile to play it there.' : 'Play onto the middle from your pay-off pile, hand or discard piles. End by putting a hand card on a discard pile.';
    frame(root, g, ctx, {
      key: 'smal', title: 'Spite and Malice', right: `${v.stockCount} in the stock`, go: my, status,
      scores: seatsRow(ctx, v, (p) => v.payoff[p].count, () => 'pay-off left'),
      top: `<div class="sm-side"><small>${esc(opp)}</small><div class="sm-row">${v.payoff[opp].top ? face(v.payoff[opp].top, { small: true }) : ''}${dpiles(opp, false)}</div></div>
        <div class="sm-builds">${v.builds.map((b, i) => `<button class="sm-build ${src ? 'can' : ''}" data-build="${i}" ${my ? '' : 'disabled'}>${b.top ? face(b.top, { small: true }) : '<span class="kc-empty"></span>'}<small>needs ${NEED[b.need] || '—'}</small></button>`).join('')}</div>`,
      middle: `<div class="sm-side mine"><small>You</small><div class="sm-row"><button class="sm-pay ${isSel({ payoff: true }) ? 'sel' : ''}" data-pay ${my ? '' : 'disabled'}>${v.payoff[me].top ? face(v.payoff[me].top, {}) : ''}<small>${v.payoff[me].count} left</small></button>${dpiles(me, my)}</div></div>`,
      hand: sortHand(v.hand).map((c) => face(c, { button: true, selected: isSel({ hand: c.id }) })).join(''),
      actions: my ? `<div class="group">${src && src.hand !== undefined ? '<small class="rk-hint">Or tap one of your discard piles to end your turn with it.</small>' : ''}${!v.hand.length ? '<button class="btn" data-act="end">End turn</button>' : ''}</div>` : '',
      rules: ['Get rid of your pay-off pile (the top card is face up) to win.', 'The middle has up to four building piles, each ace up to queen. Kings are wild. A pile that reaches the queen is cleared.', 'Play onto the middle from your hand, the top of your pay-off pile, or the tops of your four discard piles.', 'You start each turn with five cards. If you play them all, you draw five more. End your turn by putting a hand card on one of your discard piles.', 'If the game stalls (150 turns each), the smaller pay-off pile wins.'],
      click(e) {
        if (!my) return;
        const c = e.target.closest('.fc-hand [data-card]'); if (c) { const id = Number(c.dataset.card); st.extra = isSel({ hand: id }) ? null : { hand: id }; return ctx.redraw(); }
        if (e.target.closest('[data-pay]')) { st.extra = isSel({ payoff: true }) ? null : { payoff: true }; return ctx.redraw(); }
        const dp = e.target.closest('[data-dp]');
        if (dp) { const i = Number(dp.dataset.dp); if (src && src.hand !== undefined) { const id = src.hand; st.extra = null; return ctx.move({ type: 'discard', cardId: id, to: i }); } st.extra = isSel({ discard: i }) ? null : { discard: i }; return ctx.redraw(); }
        const b = e.target.closest('[data-build]'); if (b && src) { const from = src; st.extra = null; return ctx.move({ type: 'build', from, to: Number(b.dataset.build) }); }
        if (e.target.closest('[data-act="end"]')) ctx.move({ type: 'end' });
      },
    });
  };

  for (const [t, render] of Object.entries(S)) GameUI[t] = { render };
})();
