'use strict';
// Screens: Switch and Dirty Sevens.
(() => {
  const K = Kit;
  const { st, frame, sortHand, fresh } = ClassicCards;
  const NAMES = { switch: 'Switch', 'dirty-sevens': 'Dirty Sevens' };
  const RULES = {
    switch: ['Seven cards each. Match the top card by suit or rank, or draw one (you can play it if it fits).', 'Aces are wild: play one any time and name the suit.', '2: the next player picks up 2, unless they play a 2 and pass it on (it adds up).', '8: the next player misses a turn. Jack: play reverses direction.', 'Down to one card? Tap the "last card" button before anyone catches you.', 'First to empty their hand wins. In the longer game, leftover cards count against you (ace 1, faces 10) and reaching 100 knocks you out.'],
    'dirty-sevens': ['Seven cards each. Match the top card by suit or rank, or draw one (you can play it if it fits).', '7: the next player picks up 4 and misses their turn, unless they play a 7 and pass it on (it adds up).', 'Jacks are wild: name the suit. A jack can\'t stop a 7.', 'Ace: skips the next player. 3: you may play another card that matches it, or stop.', 'First to empty their hand wins. In the longer game, leftover cards count against you (ace 1, faces 10) and reaching 100 knocks you out.'],
  };
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const play = new Set(v.playable);
    const pick = st.extra && st.extra.suitFor !== undefined;
    const status = !active ? ctx.resultLine(v, (p) => (v.rules.length === 'One hand' ? -v.handCounts[p] : -v.scores[p]))
      : !my ? `Waiting on ${esc(v.turn)}.${v.pending ? ` They have to pick up ${v.pending} or pass it on.` : ''}`
      : pick ? 'Name a suit.'
      : v.pending ? (play.size ? `Pass the penalty on, or pick up ${v.pending}.` : `Pick up ${v.pending}.`)
      : v.phase === 'again' ? 'You played a 3: play another card that matches it, or stop.'
      : v.drawn !== null ? (play.size ? 'You drew one that fits. Play it or pass.' : 'Pass.')
      : play.size ? 'Tap a card twice to play it, or draw.' : 'Nothing fits. Draw a card.';
    const sheet = K.roundSheet(ctx, g, 'shed', (h) => `Hand ${h.hand + 1}`, (h) => `<p class="sub">${esc(h.winner)} went out.</p>${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">Total ${h.results[p].total}${v.out.includes(p) ? ' · out' : ''}</p></div>`).join('')}`);
    const last = v.last && v.last.player !== me ? (v.last.card ? `${esc(v.last.player)} played the ${K.cardName(v.last.card)}${v.last.suit ? ` and named ${K.SUIT_NAME[v.last.suit]}` : ''}.` : v.last.drew !== undefined ? `${esc(v.last.player)} picked up ${v.last.drew}.` : '') : '';
    let actions = '';
    if (my) {
      if (pick) actions = `<div class="group">${['S', 'H', 'C', 'D'].map((s) => `<button class="btn tk-suit s-${s}" data-suit="${s}">${K.SUIT[s]} ${K.SUIT_NAME[s]}</button>`).join('')}</div>`;
      else actions = `<div class="group">${v.phase === 'again' || v.drawn !== null ? '<button class="btn" data-act="pass">Pass</button>' : `<button class="btn ${play.size ? '' : 'primary'}" data-act="draw">${v.pending ? `Pick up ${v.pending}` : 'Draw'}</button>`}</div>`;
    }
    frame(root, g, ctx, {
      key: 'shed', title: `${NAMES[v.type]}${v.rules.length === 'One hand' ? '' : ' · to 100'}`, right: `${v.pileCount} in the deck · ${v.dir === 1 ? '↻' : '↺'}`, go: my, status,
      scores: K.scores(ctx, v, (p) => (v.rules.length === 'One hand' ? v.handCounts[p] : v.scores[p]), { note: (p) => (v.out.includes(p) ? 'out' : v.rules.length === 'One hand' ? 'cards' : `${v.handCounts[p]} cards`) }),
      top: `<div class="cc-table">${K.card(v.top, { cls: 'big' })}<span class="cx-suit s-${v.suit}">${K.SUIT[v.suit]} ${K.SUIT_NAME[v.suit]}</span>${v.pending ? `<span class="shed-pen">+${v.pending}</span>` : ''}</div>${last ? `<p class="rk-hint">${last}</p>` : ''}`,
      hand: sortHand(v.hand).map((c) => K.card(c, { button: true, selected: st.sel === c.id, dim: my && !play.has(c.id) })).join(''),
      actions, rules: RULES[v.type], sheet: sheet.html,
      click(e) {
        if (!my) return;
        const s = e.target.closest('[data-suit]'); if (s && pick) { const id = st.extra.suitFor; st.extra = null; st.sel = null; return ctx.move({ type: 'play', cardId: id, suit: s.dataset.suit }); }
        const c = e.target.closest('.fc-hand [data-card]');
        if (c) {
          const id = Number(c.dataset.card); const card = v.hand.find((x) => x.id === id);
          if (st.sel === id && play.has(id)) { if (card.r === v.wild && v.phase !== 'again' && !v.pending) { st.extra = { suitFor: id }; return ctx.redraw(); } st.sel = null; return ctx.move({ type: 'play', cardId: id }); }
          st.sel = id; return ctx.redraw();
        }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'draw' || a === 'pass') ctx.move({ type: a });
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  for (const t of Object.keys(NAMES)) GameUI[t] = { render };
})();
