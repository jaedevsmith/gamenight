'use strict';
// Screen: Contract Bridge.
(() => {
  const K = Kit;
  const { st, frame, fresh, sortHand } = ClassicCards;
  const SN = { C: '♣', D: '♦', H: '♥', S: '♠', N: 'NT' };
  const red = (x) => x === 'H' || x === 'D';
  const callText = (c) => (c.type === 'bid' ? `<span class="${red(c.strain) ? 'red' : ''}">${c.level}${SN[c.strain]}</span>` : c.type === 'pass' ? 'Pass' : c.type === 'double' ? 'X' : 'XX');
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const who = (q) => esc(q === me ? 'You' : q);
    const C = v.contract;
    const myTeam = v.teams.find((t) => t.includes(me));
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p])
      : v.phase === 'auction' ? (my ? 'Your call.' : `Waiting on ${esc(v.turn)} to call.`)
      : !my ? `Waiting on ${esc(v.turn)}${v.seatTurn !== v.turn ? ` (playing dummy)` : ''}.`
      : v.playingDummy ? 'Play a card from dummy (above).' : (v.trick.length ? `Follow ${K.SUIT_NAME[v.trick[0].card.s]} if you can.` : 'Your lead.');
    // Auction grid, columns in seat order starting with the dealer.
    const order = [0, 1, 2, 3].map((k) => v.players[(v.players.indexOf(v.dealer) + k) % 4]);
    const rows = []; v.calls.forEach((c, i) => { const r = Math.floor(i / 4); (rows[r] = rows[r] || []).push(c); });
    const auction = `<table class="br-auction"><thead><tr>${order.map((q) => `<th>${who(q)}${v.vul[v.players.indexOf(q) % 2] ? ' <i>vul</i>' : ''}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${callText(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    // Bidding box.
    let box = '';
    if (my && v.phase === 'auction') {
      const lc = v.legalCalls; const ok = (l, s) => lc.some((c) => c.type === 'bid' && c.level === l && c.strain === s);
      box = `<div class="br-box">${[1, 2, 3, 4, 5, 6, 7].map((l) => `<div class="br-row">${['C', 'D', 'H', 'S', 'N'].map((s) => `<button class="btn sm ${red(s) ? 'red' : ''}" data-bid="${l}${s}" ${ok(l, s) ? '' : 'disabled'}>${l}${SN[s]}</button>`).join('')}</div>`).join('')}<div class="br-row"><button class="btn" data-call="pass">Pass</button>${lc.some((c) => c.type === 'double') ? '<button class="btn danger-btn" data-call="double">Double</button>' : ''}${lc.some((c) => c.type === 'redouble') ? '<button class="btn danger-btn" data-call="redouble">Redouble</button>' : ''}</div></div>`;
    }
    const legal = new Set(v.legal);
    const dummyHtml = v.dummy ? `<div class="br-dummy"><small>Dummy · ${who(v.dummy.seat)}</small><div class="br-dummy-cards">${['S', 'H', 'D', 'C'].map((s) => `<div class="br-suit">${v.dummy.cards.filter((c) => c.s === s).sort((a, b) => b.r - a.r).map((c) => K.card(c, { small: true, button: v.playingDummy, dim: v.playingDummy && !legal.has(c.id) })).join('')}</div>`).join('')}</div></div>` : '';
    const showing = v.trick.length ? v.trick : v.lastTrick ? v.lastTrick.cards : [];
    const trickHtml = v.phase === 'play' ? `<div class="sp-trick seats-4">${v.players.map((q) => { const t = showing.find((x) => x.p === q); return `<div class="sp-slot"><small>${who(q)}</small>${t ? K.card(t.card, {}) : '<span class="card empty"></span>'}</div>`; }).join('')}</div>${!v.trick.length && v.lastTrick ? `<p class="sp-took">${who(v.lastTrick.winner)} won that trick.</p>` : ''}` : '';
    const contractLine = C ? `<p class="br-contract">${C.level}${SN[C.strain]}${['', ' doubled', ' redoubled'][C.doubled]} by ${who(C.declarer)}${C.vul ? ' (vulnerable)' : ''} · tricks: ${esc(v.teams[0].join(' & '))} ${v.tricks[0]}, ${esc(v.teams[1].join(' & '))} ${v.tricks[1]}</p>` : '';
    const sheet = K.roundSheet(ctx, g, 'br', (h) => `Deal ${h.deal + 1}`, (h) => `<p class="sub">${esc(h.note || 'Passed out.')}</p>${v.teams.map((t) => `<div class="sum-player"><h3>${esc(t.join(' & '))}<span>+${h.results[t[0]].points}</span></h3><p class="sub">Total ${h.results[t[0]].total}</p></div>`).join('')}`);
    frame(root, g, ctx, {
      key: 'br', title: `Bridge · deal ${Math.min(v.dealNo + 1, Number(v.rules.deals))} of ${v.rules.deals}`, right: `${esc(myTeam.join(' & '))} ${v.scores[me]}`, go: my, status, cls: 'br',
      scores: K.scores(ctx, v, (p) => v.scores[p], { partner: v.partner, dealer: v.dealer, note: (p) => (C ? (p === C.declarer ? 'declarer' : p === C.dummy ? 'dummy' : 'defender') : '') }),
      top: `${v.phase === 'auction' || !C ? auction : ''}${contractLine}${dummyHtml}${trickHtml}`,
      middle: box,
      hand: sortHand(v.hand).map((c) => K.card(c, { button: my && v.phase === 'play' && !v.playingDummy, selected: st.sel === c.id, dim: my && v.phase === 'play' && !v.playingDummy && !legal.has(c.id) })).join(''),
      rules: ['Two against two, partners across. 13 cards each.', 'The auction: bid a number of tricks over six (1-7) and a trump suit or notrump. Each bid must be higher (♣ < ♦ < ♥ < ♠ < NT). You can double the other side\'s bid, or redouble a double of yours. Three passes end it.', 'The first player on the winning side to name the strain declares. The player on their left leads; then dummy (the declarer\'s partner) lays their cards face up and the declarer plays them too.', 'Follow suit if you can. Making the contract scores trick points (♣♦ 20, ♥♠ 30, NT 40 then 30), plus game (100+ trick points: 300, or 500 vulnerable) or part-score (50) bonus, slam bonuses and overtricks. Going down gives the defenders 50 a trick (100 vulnerable), more when doubled.', 'Chicago: four deals, vulnerability goes none, dealer\'s side, dealer\'s side, both. Highest total wins.'],
      sheet: sheet.html,
      click(e) {
        if (!my) return;
        const b = e.target.closest('[data-bid]'); if (b) { const x = b.dataset.bid; return ctx.move({ type: 'bid', level: Number(x[0]), strain: x[1] }); }
        const c = e.target.closest('[data-call]'); if (c) return ctx.move({ type: c.dataset.call });
        const d = e.target.closest('.br-dummy [data-card]');
        if (d && v.playingDummy) { const id = Number(d.dataset.card); if (st.sel === id) { st.sel = null; return ctx.move({ type: 'play', cardId: id }); } st.sel = id; d.classList.add('selected'); return; }
        const h = e.target.closest('.fc-hand [data-card]');
        if (h && v.phase === 'play' && !v.playingDummy) { const id = Number(h.dataset.card); if (st.sel === id && legal.has(id)) { st.sel = null; return ctx.move({ type: 'play', cardId: id }); } st.sel = id; if (!legal.has(id)) ctx.toast('Follow suit.'); ctx.redraw(); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  GameUI.bridge = { render };
})();
