'use strict';
// Screen: Love Letter.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const N = { 1: 'Guard', 2: 'Priest', 3: 'Baron', 4: 'Handmaid', 5: 'Prince', 6: 'King', 7: 'Countess', 8: 'Princess' };
  const E = { 1: '🛡️', 2: '🙏', 3: '⚖️', 4: '🧹', 5: '🤴', 6: '👑', 7: '💃', 8: '👸' };
  const D = { 1: 'Name a card (not Guard). If they have it, they\'re out.', 2: 'Look at another player\'s hand.', 3: 'Compare hands; the lower card is out.', 4: 'Nobody can target you until your next turn.', 5: 'Someone (maybe you) discards and draws again.', 6: 'Trade hands with another player.', 7: 'Must be played if you hold the King or a Prince.', 8: 'If you discard her, you\'re out.' };
  const TARGETED = new Set([1, 2, 3, 5, 6]);
  const card = (v, o = {}) => `<${o.button ? 'button' : 'div'} class="ll-card ${o.selected ? 'sel' : ''} ${o.small ? 'small' : ''}" ${o.button ? `data-card="${o.id}"` : ''}><span class="ll-v">${v}</span><span class="ll-e">${E[v]}</span>${o.small ? '' : `<b>${N[v]}</b><small>${D[v]}</small>`}</${o.button ? 'button' : 'div'}>`;
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const selCard = v.hand.find((c) => c.id === st.sel);
    const targets = v.players.filter((q) => !v.out[q] && !v.protected[q] && (selCard && selCard.v === 5 ? true : q !== me));
    const step = st.extra || {};
    const L = v.last;
    let lastLine = '';
    if (L) {
      const who = (q) => esc(q === me ? 'You' : q);
      lastLine = `${who(L.player)} played the ${N[L.card]}${L.target ? ` on ${L.target === L.player ? 'themselves' : who(L.target)}` : ''}`;
      if (L.card === 1 && L.target) lastLine += `, guessing ${N[L.guess]}${L.hit ? ' — right!' : ' — wrong'}`;
      if (L.seen) lastLine += ` and saw the ${N[L.seen.card]}`;
      if (L.baron && L.baron[me] !== undefined) lastLine += `: ${Object.entries(L.baron).map(([q, x]) => `${who(q)} ${N[x]}`).join(' vs ')}`;
      if (L.discarded) lastLine += `, who discarded the ${N[L.discarded]}`;
      lastLine += '.';
    }
    const status = !active ? ctx.resultLine(v, (p) => v.tokens[p])
      : v.out[me] ? `You're out this round. Waiting on ${esc(v.turn)}.`
      : !my ? `Waiting on ${esc(v.turn)}.`
      : !selCard ? 'Pick a card to play.'
      : TARGETED.has(selCard.v) && targets.length && !step.target ? `Who do you use the ${N[selCard.v]} on?`
      : selCard.v === 1 && targets.length && !step.guess ? `Guess ${esc(step.target)}'s card.`
      : `Play the ${N[selCard.v]}?`;
    const seats = v.players.map((q) => `<div class="ll-seat ${v.out[q] ? 'out' : ''} ${v.turn === q ? 'turn' : ''}"><div class="ll-who"><b>${esc(q === me ? 'You' : q)}</b><small>${'♥'.repeat(v.tokens[q])}${v.protected[q] ? ' · 🧹 safe' : ''}${v.out[q] ? ' · out' : ''}${v.knows[q] && q !== me ? ` · you know: ${N[v.knows[q]]}` : ''}</small></div><div class="ll-discards">${v.discards[q].map((c) => card(c.v, { small: true })).join('')}</div></div>`).join('');
    let actions = '';
    if (my && selCard) {
      if (TARGETED.has(selCard.v) && targets.length && !step.target) actions = `<div class="group">${targets.map((q) => `<button class="btn" data-t="${esc(q)}">${esc(q === me ? 'Me' : q)}</button>`).join('')}</div>`;
      else if (selCard.v === 1 && targets.length && !step.guess) actions = `<div class="group ll-guess">${[2, 3, 4, 5, 6, 7, 8].map((x) => `<button class="btn sm" data-g="${x}">${E[x]} ${N[x]}${v.unseen[x] > 0 ? '' : ' (all seen)'}</button>`).join('')}</div>`;
      else actions = `<div class="group"><button class="btn" data-act="back">Back</button><button class="btn primary" data-act="go">Play it</button></div>`;
    }
    frame(root, g, ctx, {
      key: 'll', title: `Love Letter · round ${v.round + 1} · first to ${v.need}♥`, right: `${v.deckCount} in the deck`, go: my, status, cls: 'll',
      scores: K.scores(ctx, v, (p) => `${v.tokens[p]}♥`, { note: (p) => (v.out[p] ? 'out' : 'in') }),
      top: `${v.aside.length ? `<div class="ll-aside"><small>Set aside:</small>${v.aside.map((c) => card(c.v, { small: true })).join('')}</div>` : ''}<div class="ll-seats">${seats}</div>${lastLine ? `<p class="rk-hint">${lastLine}</p>` : ''}${v.reveal && v.history.length && !v.discards[me].length ? `<p class="rk-hint">Last round: ${Object.entries(v.history[v.history.length - 1].hands).map(([q, x]) => `${esc(q)} ${N[x]}`).join(', ')}.</p>` : ''}`,
      hand: v.hand.map((c) => card(c.v, { button: my, id: c.id, selected: st.sel === c.id })).join(''),
      actions,
      rules: ['16 cards. Hold one; on your turn draw a second and play one of them.', 'Guard ×5 (1), Priest ×2 (2), Baron ×2 (3), Handmaid ×2 (4), Prince ×2 (5), King (6), Countess (7), Princess (8). Each card\'s effect is printed on it.', 'The round ends when only one player is left, or the deck runs out (highest card wins; a tie goes to the bigger discard pile).', 'Each round won earns a token. First to 7 tokens (two players), 5 (three) or 4 (four) wins. The short game is first to 3.'],
      click(e) {
        if (!my) return;
        const c = e.target.closest('.fc-hand [data-card]'); if (c) { st.sel = Number(c.dataset.card); st.extra = {}; return ctx.redraw(); }
        const t = e.target.closest('[data-t]'); if (t) { st.extra = { ...step, target: t.dataset.t }; return ctx.redraw(); }
        const gs = e.target.closest('[data-g]'); if (gs) { st.extra = { ...step, guess: Number(gs.dataset.g) }; return ctx.redraw(); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'back') { st.sel = null; st.extra = {}; ctx.redraw(); }
        else if (a === 'go' && selCard) { const m = { type: 'play', cardId: selCard.id, target: step.target ?? null, guess: step.guess }; st.sel = null; st.extra = {}; ctx.move(m); }
      },
    });
  }
  GameUI['love-letter'] = { render };
})();
