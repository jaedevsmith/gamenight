'use strict';
// Screen: Pinochle.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const P = { 14: 6, 10: 5, 13: 4, 12: 3, 11: 2, 9: 1 };
  const SO = { S: 0, H: 1, C: 2, D: 3 };
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const who = (q) => esc(q === me ? 'You' : q);
    const legal = new Set(v.legal);
    const hand = [...v.hand].sort((a, b) => SO[a.s] - SO[b.s] || P[b.r] - P[a.r]);
    const min = v.high ? v.high.bid + 1 : 20;
    if (st.extra === null || st.extra === undefined || typeof st.extra !== 'number' || st.extra < min) st.extra = min;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p])
      : v.phase === 'bid' ? (my ? `Your bid (at least ${min}).` : `Waiting on ${esc(v.turn)} to bid.`)
      : v.phase === 'trump' ? (my ? `You won the bid at ${v.high.bid}. Name trump.` : `Waiting on ${esc(v.turn)} to name trump.`)
      : !my ? `Waiting on ${esc(v.turn)}.` : v.trick.length ? 'Follow suit and beat the high card if you can; trump if you can\'t follow.' : 'Your lead.';
    const showing = v.trick.length ? v.trick : v.lastTrick ? v.lastTrick.cards : [];
    const trickHtml = v.phase === 'play' ? `<div class="sp-trick seats-4">${v.players.map((q) => { const t = showing.find((x) => x.p === q); return `<div class="sp-slot"><small>${who(q)}</small>${t ? K.card(t.card, {}) : '<span class="card empty"></span>'}</div>`; }).join('')}</div>${!v.trick.length && v.lastTrick ? `<p class="sp-took">${who(v.lastTrick.winner)} took that trick.</p>` : ''}` : '';
    const melds = v.melds ? `<div class="pn-melds">${v.teams.map((t) => `<div><b>${esc(t.join(' & '))}: ${t.reduce((a, q) => a + v.melds[q].total, 0)} meld</b>${t.map((q) => `<small>${who(q)}: ${v.melds[q].parts.map((x) => `${esc(x[0])} ${x[1]}`).join(', ') || 'nothing'}</small>`).join('')}</div>`).join('')}</div>` : '';
    let actions = '';
    if (my && v.phase === 'bid') actions = `<div class="group"><button class="btn sm" data-step="-1" ${st.extra <= min ? 'disabled' : ''}>−</button><button class="btn primary" data-act="bid">Bid ${st.extra}</button><button class="btn sm" data-step="1">+</button><button class="btn" data-act="pass">Pass</button></div>${v.myMeld ? `<p class="rk-hint">Your meld if trump were: ${['S', 'H', 'D', 'C'].map((x) => `${K.SUIT[x]} ${v.myMeld[x]}`).join(' · ')}</p>` : ''}`;
    else if (my && v.phase === 'trump') actions = `<div class="group">${['S', 'H', 'C', 'D'].map((x) => `<button class="btn tk-suit s-${x}" data-suit="${x}">${K.SUIT[x]} ${K.SUIT_NAME[x]}${v.myMeld ? ` (${v.myMeld[x]})` : ''}</button>`).join('')}</div>`;
    const sheet = K.roundSheet(ctx, g, 'pn', (h) => `Hand ${h.hand + 1}`, (h) => `<p class="sub">${esc(h.note)}</p>${v.teams.map((t) => `<div class="sum-player"><h3>${esc(t.join(' & '))}<span>${h.results[t[0]].points >= 0 ? '+' : ''}${h.results[t[0]].points}</span></h3><p class="sub">Total ${h.results[t[0]].total}</p></div>`).join('')}`);
    frame(root, g, ctx, {
      key: 'pn', title: `Pinochle · hand ${v.handNo + 1} · to ${v.rules.target}${v.trump ? ` · trump ${K.SUIT[v.trump]}` : ''}`, go: my, status,
      scores: K.scores(ctx, v, (p) => v.scores[p], { partner: v.partner, dealer: v.dealer, note: (p) => (v.phase === 'bid' ? (v.passed[p] ? 'passed' : v.bids[p] ? `bid ${v.bids[p]}` : '…') : `${v.high && v.high.p === p ? `bid ${v.high.bid} · ` : ''}${v.counters[p]} counters`) }),
      top: `${melds}${trickHtml}`,
      hand: hand.map((c) => K.card(c, { button: my && v.phase === 'play', selected: st.sel === c.id, dim: my && v.phase === 'play' && !legal.has(c.id) })).join(''),
      actions,
      rules: ['Two against two, partners across. 48 cards: two of each 9, J, Q, K, 10, A in every suit. Card order A, 10, K, Q, J, 9. Twelve each.', 'Bid how many points your team will make (meld plus counters), 20 or more. A pass is final; if everyone passes the dealer is stuck at 20. The high bidder names trump.', 'Meld: run in trump (A 10 K Q J) 15, royal marriage (K Q of trump) 4, marriage 2, pinochle (Q♠ J♦) 4, double pinochle 30, nine of trump 1, aces around 10, kings 8, queens 6, jacks 4.', 'Follow suit and beat the winning card if you can. Can\'t follow? Trump. Of two identical cards, the first one played wins.', 'Counters: each ace, ten and king taken is 1, plus 1 for the last trick. Bidders who reach their bid score their meld plus counters; otherwise they lose the bid. Defenders always score theirs.'],
      sheet: sheet.html,
      click(e) {
        if (!my) return;
        const sp = e.target.closest('[data-step]'); if (sp) { st.extra = Math.max(min, st.extra + Number(sp.dataset.step)); return ctx.redraw(); }
        const su = e.target.closest('[data-suit]'); if (su) return ctx.move({ type: 'trump', suit: su.dataset.suit });
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'bid') return ctx.move({ type: 'bid', bid: st.extra });
        if (a === 'pass') return ctx.move({ type: 'pass' });
        const c = e.target.closest('.fc-hand [data-card]');
        if (c && v.phase === 'play') { const id = Number(c.dataset.card); if (st.sel === id && legal.has(id)) { st.sel = null; return ctx.move({ type: 'play', cardId: id }); } st.sel = id; if (!legal.has(id)) ctx.toast("That card isn't allowed: follow suit and beat if you can, or trump."); ctx.redraw(); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  GameUI.pinochle = { render };
})();
