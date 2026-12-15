'use strict';
// Screens: Scopa, Escoba and Casino (fishing games).
(() => {
  const K = Kit;
  const { st, frame, sortHand, fresh } = ClassicCards;
  const NAMES = { scopa: 'Scopa', escoba: 'Escoba', casino: 'Casino' };
  const SWEEP = { scopa: 'scopa', escoba: 'escoba', casino: 'sweep' };
  const RULES = {
    scopa: ['40 cards: ace to 7, then jack (8), queen (9) and king (10).', 'Play a card to take a table card of the same value. If none matches, you can take cards that add up to it. A single match comes first. If you can take, you must.', 'If you can\'t take, your card goes on the table. Clearing the table is a scopa: 1 point (not on the last play).', 'At the end, the last player to take something gets what\'s left. Points: most cards, most diamonds (coins), the 7 of diamonds (settebello), most 7s (primiera), and each scopa. First to 11.'],
    escoba: ['40 cards: ace to 7, then jack (8), queen (9) and king (10).', 'Take table cards that add up to 15 together with the card you play. You don\'t have to.', 'Clearing the table is an escoba: 1 point (not on the last play).', 'At the end, the last player to take something gets what\'s left. Points: most cards, most diamonds, the 7 of diamonds, most 7s (all four: 2 more), and each escoba. First to 21.'],
    casino: ['Four cards each, four on the table. Aces are 1.', 'Play a number card to take table cards of the same rank and any groups that add up to it. Face cards only take the same face card. Or lay a card down.', 'Clearing the table is a sweep: 1 point.', 'At the end, the last player to take something gets what\'s left. Points: most cards 3, most spades 1, Big Casino (10♦) 2, Little Casino (2♠) 1, each ace 1, each sweep 1. First to 21.'],
  };

  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const name = NAMES[v.type];
    const byId = new Map(v.table.map((c) => [c.id, c]));
    const opts = st.sel !== null ? (v.captures[st.sel] || []) : [];
    const lit = new Set(opts.flat());
    const label = (ids) => ids.map((id) => K.cardName(byId.get(id))).join(' + ');
    const lastLine = v.last && v.last.player !== me ? `${esc(v.last.player)} played the ${K.cardName(v.last.card)}${v.last.took.length ? ` and took ${v.last.took.map((c) => K.cardName(c)).join(', ')}${v.last.sweep ? ` — ${SWEEP[v.type]}!` : ''}` : ' onto the table'}.` : '';
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p])
      : !my ? `Waiting on ${esc(v.turn)}.`
      : st.sel === null ? 'Tap a card to play.'
      : opts.length ? (opts.length > 1 ? 'Pick what to take.' : 'Take the glowing cards?') : 'Nothing to take: it goes on the table.';
    const sheet = K.roundSheet(ctx, g, 'fish', (h) => `Hand ${h.hand + 1}`, (h) => `<p class="sub">${h.notes.map(esc).join('<br>') || 'No points.'}</p>${(v.teams || v.players.map((p) => [p])).map((t) => `<div class="sum-player"><h3>${esc(t.join(' & '))}<span>+${h.results[t[0]].points}</span></h3><p class="sub">Total ${h.results[t[0]].total}</p></div>`).join('')}`);
    const buttons = my && st.sel !== null ? `<div class="group fish-opts">${opts.map((ids, i) => `<button class="btn primary" data-take="${i}">Take ${esc(label(ids))}</button>`).join('')}${!opts.length || !v.mustCapture ? `<button class="btn" data-act="trail">Lay it down</button>` : ''}</div>` : '';
    frame(root, g, ctx, {
      key: 'fish', title: `${name} · to ${v.target}`, right: `${v.deckCount} in the deck`, go: my, status, cls: 'fish',
      scores: K.scores(ctx, v, (p) => v.scores[p], { partner: v.partner, dealer: v.dealer, note: (p) => `${v.takenCounts[p]} taken${v.sweeps[p] ? ` · ${v.sweeps[p]} ${SWEEP[v.type]}${v.sweeps[p] > 1 ? 's' : ''}` : ''}` }),
      top: `${ctx.oppsHtml(v, { partner: v.partner, turn: v.turn, note: (p) => `${v.handCounts[p]} in hand` })}<div class="fish-table">${v.table.map((c) => K.card(c, { glow: lit.has(c.id) })).join('') || '<p class="rk-hint">The table is empty.</p>'}</div>${lastLine ? `<p class="rk-hint">${lastLine}</p>` : ''}`,
      hand: sortHand(v.hand).map((c) => K.card(c, { button: true, selected: st.sel === c.id })).join(''),
      actions: buttons,
      rules: RULES[v.type],
      sheet: sheet.html,
      click(e) {
        if (!my) return;
        const c = e.target.closest('.fc-hand [data-card]');
        if (c) { const id = Number(c.dataset.card); st.sel = st.sel === id ? null : id; return ctx.redraw(); }
        const t = e.target.closest('[data-take]');
        if (t) { const id = st.sel; const take = opts[Number(t.dataset.take)]; st.sel = null; return ctx.move({ type: 'play', cardId: id, take }); }
        if (e.target.closest('[data-act="trail"]')) { const id = st.sel; st.sel = null; ctx.move({ type: 'play', cardId: id, trail: true }); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  for (const t of Object.keys(NAMES)) GameUI[t] = { render };
})();
