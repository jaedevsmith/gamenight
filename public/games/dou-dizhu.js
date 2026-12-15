'use strict';
// Screen: Dou Dizhu.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const R = (v) => (v <= 10 ? v + 3 : v === 11 ? 14 : 2);
  const face = (c, o = {}) => (c.v >= 13 ? `<${o.button ? 'button' : 'span'} class="card ddz-joker ${c.v === 14 ? 'big' : ''} ${o.small ? 'small' : ''} ${o.selected ? 'selected' : ''}" ${o.button ? `data-card="${c.id}"` : ''}><b>JOKER</b><span>🃏</span></${o.button ? 'button' : 'span'}>` : K.card({ id: c.id, r: R(c.v), s: c.s }, o));
  const KIND = { single: 'single', pair: 'pair', triple: 'triple', triple1: 'triple + one', triple2: 'triple + pair', straight: 'straight', pairs: 'pair run', plane: 'airplane', plane1: 'airplane with singles', plane2: 'airplane with pairs', four2: 'four + two', four22: 'four + two pairs', bomb: 'bomb', rocket: 'rocket' };
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const who = (q) => esc(q === me ? 'You' : q);
    const sel = st.multi;
    const hand = [...v.hand].sort((a, b) => a.v - b.v || (a.s || '').localeCompare(b.s || ''));
    const t = v.trick;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p])
      : v.phase === 'bid' ? (my ? `Bid to be the landlord.${v.high ? ` ${who(v.high.p)} bid ${v.high.bid}.` : ''}` : `Waiting on ${esc(v.turn)} to bid.`)
      : !my ? `Waiting on ${esc(v.turn)}.`
      : !t ? 'Your lead: play anything.' : `Beat the ${KIND[t.combo.kind]}${['straight', 'pairs', 'plane', 'plane1', 'plane2'].includes(t.combo.kind) ? ` of ${t.combo.n}` : ''}, or pass.`;
    const role = (q) => (v.landlord ? (q === v.landlord ? '👑 landlord' : '🌾 peasant') : v.bids[q] !== undefined ? (v.bids[q] ? `bid ${v.bids[q]}` : 'passed') : '');
    const sheet = K.roundSheet(ctx, g, 'ddz', (h) => `Hand ${h.hand + 1}`, (h) => `<p class="sub">${esc(h.landlord)} was the landlord. ${esc(h.winner)} went out. Stake ${h.stake}.</p>${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>${h.results[p].points >= 0 ? '+' : ''}${h.results[p].points}</span></h3><p class="sub">Total ${h.results[p].total}</p></div>`).join('')}`);
    frame(root, g, ctx, {
      key: 'ddz', title: `Dou Dizhu · hand ${Math.min(v.handNo + 1, Number(v.rules.hands))} of ${v.rules.hands}`, right: v.landlord ? `stake ${v.stake}${v.bombs ? ` (${v.bombs} bomb${v.bombs > 1 ? 's' : ''})` : ''}` : '', go: my, status,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: (p) => `${v.handCounts[p]} cards · ${role(p)}` }),
      top: `${v.kitty ? `<div class="ll-aside"><small>Landlord's extra cards:</small>${v.kitty.map((c) => face(c, { small: true })).join('')}</div>` : ''}<div class="clb-trick">${t ? `<small>${who(t.by)}</small><div class="clb-cards">${t.cards.map((c) => face(c, {})).join('')}</div>` : '<p class="rk-hint">Nothing on the table.</p>'}</div>`,
      hand: hand.map((c) => face(c, { button: my && v.phase === 'play', selected: sel.includes(c.id) })).join(''),
      actions: my ? (v.phase === 'bid' ? `<div class="group">${[1, 2, 3].map((n) => `<button class="btn" data-bid="${n}" ${v.high && n <= v.high.bid ? 'disabled' : ''}>${n}</button>`).join('')}<button class="btn" data-act="pass">Pass</button></div>` : `<div class="group">${sel.length ? '<button class="btn sm" data-act="clear">Clear</button>' : ''}${t ? '<button class="btn" data-act="pass">Pass</button>' : ''}<button class="btn primary" data-act="play" ${sel.length ? '' : 'disabled'}>Play ${sel.length || ''}</button></div>`) : '',
      rules: ['Three players, 54 cards with two jokers; 17 each and 3 extra.', 'Bid 1, 2 or 3 to be the landlord (3 ends the bidding; all pass: redeal). The landlord takes the extra cards and plays alone against the two peasants.', 'Ranks: 3 up to A, then 2, small joker, big joker.', 'Plays: single, pair, triple, triple + one, triple + pair, straight of 5+ (no 2s or jokers), run of 3+ pairs, airplane (2+ triples in a row, bare or with a single or pair each), four + two, bomb (four of a kind), rocket (both jokers).', 'Beat the table with the same kind and size, higher. Bombs beat anything but a higher bomb or the rocket. After two passes the last player leads anything.', 'First out wins for their side. Stake = the bid, doubled for every bomb or rocket. The landlord wins or pays the stake to each peasant.'],
      sheet: sheet.html,
      click(e) {
        if (!my) return;
        const b = e.target.closest('[data-bid]'); if (b) return ctx.move({ type: 'bid', bid: Number(b.dataset.bid) });
        const c = e.target.closest('.fc-hand [data-card]'); if (c) { const id = Number(c.dataset.card); st.multi = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]; return ctx.redraw(); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'clear') { st.multi = []; ctx.redraw(); }
        else if (a === 'pass') { st.multi = []; ctx.move({ type: 'pass' }); }
        else if (a === 'play') { const ids = sel; st.multi = []; ctx.move({ type: 'play', cardIds: ids }); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  GameUI['dou-dizhu'] = { render };
})();
