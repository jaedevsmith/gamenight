'use strict';
// Screen: Sushi Go!
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const INFO = {
    tempura: ['🍤', 'Tempura', '5 per pair'], sashimi: ['🐟', 'Sashimi', '10 per three'], dumpling: ['🥟', 'Dumpling', '1·3·6·10·15'],
    maki1: ['🍣', 'Maki ×1', 'most rolls 6'], maki2: ['🍣', 'Maki ×2', 'most rolls 6'], maki3: ['🍣', 'Maki ×3', 'most rolls 6'],
    egg: ['🍳', 'Egg nigiri', '1'], salmon: ['🍥', 'Salmon nigiri', '2'], squid: ['🦑', 'Squid nigiri', '3'],
    wasabi: ['🟢', 'Wasabi', 'next nigiri ×3'], pudding: ['🍮', 'Pudding', 'end: most +6'], chopsticks: ['🥢', 'Chopsticks', 'take 2 later'],
  };
  const COLOR = { tempura: '#b48ad8', sashimi: '#9ad86b', dumpling: '#6bb8e8', maki1: '#e86b6b', maki2: '#e86b6b', maki3: '#e86b6b', egg: '#f2d36b', salmon: '#f2a06b', squid: '#f2c36b', wasabi: '#7bd88a', pudding: '#f2a6c8', chopsticks: '#8ad8d0' };
  const tile = (c, o = {}) => { const [e, n, d] = INFO[c.k]; return `<${o.button ? 'button' : 'div'} class="sg-card ${o.selected ? 'sel' : ''} ${o.small ? 'small' : ''} ${c.onWasabi ? 'wasabi' : ''}" style="--c:${COLOR[c.k]}" ${o.button ? `data-card="${c.id}"` : ''}><span class="sg-e">${e}</span>${o.small ? '' : `<b>${n}</b><small>${d}</small>`}</${o.button ? 'button' : 'div'}>`; };
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active';
    const picking = active && !v.picked;
    const sticks = v.played[me].some((c) => c.k === 'chopsticks');
    const sel = st.multi;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p])
      : v.picked ? `Waiting on ${esc(ctx.listNames(v.waitingOn))}.`
      : sticks ? 'Pick a card, or two using your chopsticks.' : 'Pick a card to keep. The rest pass on.';
    const tables = v.players.map((p) => `<div class="sg-table ${p === me ? 'mine' : ''}"><div class="sg-who"><b>${esc(p === me ? 'You' : p)}</b><small>${v.live[p]} so far · 🍣${v.maki[p]} · 🍮${v.puddings[p] + v.played[p].filter((c) => c.k === 'pudding').length}${v.waitingOn.includes(p) ? '' : ' · ✓'}</small></div><div class="sg-row">${v.played[p].map((c) => tile(c, { small: true })).join('') || '<small class="rk-hint">nothing yet</small>'}</div></div>`).join('');
    const sheet = K.roundSheet(ctx, g, 'sg', (h) => `Round ${h.round + 1}`, (h) => v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">${esc(h.results[p].why.join(', ') || 'nothing')} · total ${h.results[p].total}</p></div>`).join(''));
    frame(root, g, ctx, {
      key: 'sg', title: `Sushi Go! · round ${v.round + 1} of 3`, go: picking, status, cls: 'sg',
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: (p) => (v.waitingOn.includes(p) ? 'picking' : 'picked') }),
      top: `<div class="sg-tables">${tables}</div>`,
      hand: v.hand.map((c) => tile(c, { button: picking, selected: sel.includes(c.id) || (v.picked || []).includes(c.id) })).join(''),
      actions: picking ? `<div class="group"><button class="btn primary" data-act="pick" ${sel.length ? '' : 'disabled'}>${sel.length === 2 ? 'Take both (chopsticks)' : 'Keep it'}</button></div>` : '',
      rules: ['Everyone picks one card from their hand at the same time; then the hands pass left. Three rounds.', 'Tempura 5 per pair. Sashimi 10 per three. Dumplings 1, 3, 6, 10, 15 for one to five.', 'Maki rolls: most rolls scores 6, second most 3.', 'Nigiri: egg 1, salmon 2, squid 3, tripled on a wasabi you already played.', 'Chopsticks: on a later turn, take two cards and the chopsticks go back into the hand.', 'Pudding scores at the very end: most +6, fewest -6 (no penalty with two players).'],
      sheet: sheet.html,
      click(e) {
        if (!picking) return;
        const c = e.target.closest('.fc-hand [data-card]');
        if (c) { const id = Number(c.dataset.card); const max = sticks ? 2 : 1; st.multi = sel.includes(id) ? sel.filter((x) => x !== id) : max === 1 ? [id] : [...sel, id].slice(-2); return ctx.redraw(); }
        if (e.target.closest('[data-act="pick"]') && sel.length) { const [a, b] = sel; st.multi = []; ctx.move({ type: 'pick', cardId: a, second: b }); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  GameUI['sushi-go'] = { render };
})();
