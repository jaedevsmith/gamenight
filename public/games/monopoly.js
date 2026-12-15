'use strict';
// Monopoly: the board as a ring of 40 squares (tap one for its card), dice and actions in the middle,
// your properties with build / sell / mortgage, and a trade form.
(() => {
  const COL = { brown: '#8b4a2b', 'light-blue': '#aee0f6', pink: '#d63c8e', orange: '#f39a1e', red: '#e03a2e', yellow: '#f5e13a', green: '#22a04b', 'dark-blue': '#1f4fa8' };
  const TOK = ['#d0432b', '#1f6fd1', '#2e9b47', '#e8b100', '#7a3a8a', '#e8775a'];
  const ICON = { go: '➡️', chest: '📦', chance: '❓', tax: '💸', rail: '🚂', util: '💡', jail: '🚔', free: '🅿️', gotojail: '👮' };
  const st = { sq: null, trade: false, to: null, give: [], get: [], cash: 0, ask: 0 };
  const short = (n) => n.replace(' Avenue', ' Ave').replace('Railroad', 'RR').replace('North Carolina', 'N. Carolina').replace('Pennsylvania', 'Penn.').replace('Community Chest', 'Chest').replace('Jail / Just Visiting', 'Jail').replace('Electric Company', 'Electric').replace(' Place', ' Pl').replace('Free Parking', 'Parking').replace('Go To Jail', 'Go to jail').replace('Income Tax', 'Income tax').replace('Luxury Tax', 'Luxury tax');
  function cell(i) { if (i < 10) return [11, 11 - i]; if (i < 20) return [11 - (i - 10), 1]; if (i < 30) return [1, 1 + (i - 20)]; return [1 + (i - 30), 11]; }
  function render(root, g, ctx) {
    const v = g.view; const me = ctx.me; const esc = ctx.esc; const K = Kit;
    const active = v.status === 'active'; const my = active && v.turn === me;
    const nameOf = (p) => (p === me ? 'You' : esc(ctx.label ? ctx.label(p) : p));
    const pc = (p) => TOK[v.players.indexOf(p)];
    const squares = v.board.map((sq, i) => {
      const [r, c] = cell(i); const toks = v.players.filter((p) => !v.ps[p].out && v.ps[p].at === i).map((p) => `<i style="background:${pc(p)}"></i>`).join('');
      return `<button class="mo-sq ${st.sq === i ? 'sel' : ''} ${sq.mort ? 'mort' : ''}" style="grid-row:${r};grid-column:${c};${sq.owner ? `box-shadow: inset 0 0 0 3px ${pc(sq.owner)}` : ''}" data-sq="${i}">${sq.group ? `<span class="mo-bar" style="background:${COL[sq.group]}">${sq.houses ? (sq.houses === 5 ? '🏨' : '🏠'.repeat(sq.houses)) : ''}</span>` : `<span class="mo-ic">${ICON[sq.kind] || ''}</span>`}<span class="mo-nm">${short(sq.name)}</span>${sq.price ? `<small>$${sq.price}</small>` : ''}<span class="mo-tk">${toks}</span></button>`;
    }).join('');
    const s = st.sq !== null ? v.board[st.sq] : null;
    const detail = s ? `<div class="mo-card"><b>${s.name}</b>${s.group ? `<span class="mo-bar" style="background:${COL[s.group]}"></span>` : ''}${s.price ? `<p>Price $${s.price}${s.hc ? ` · building $${s.hc}` : ''}</p>` : ''}${s.rent ? `<p class="mo-rents">Rent ${s.rent[0]} · ${s.rent.slice(1, 5).map((r, k) => `${k + 1}🏠 ${r}`).join(' · ')} · 🏨 ${s.rent[5]}</p>` : s.kind === 'rail' ? '<p>Rent 25 / 50 / 100 / 200 for 1–4 railroads</p>' : s.kind === 'util' ? '<p>Rent 4× dice, or 10× with both utilities</p>' : ''}${s.owner ? `<p>Owner: ${nameOf(s.owner)}${s.mort ? ' (mortgaged)' : ''}${s.rentNow !== null && s.kind === 'street' ? ` · rent now $${s.rentNow}` : ''}</p>` : s.price ? '<p>Unowned</p>' : ''}</div>` : '';
    const pl = v.ps[me] || {};
    let act = '';
    if (my && v.phase === 'trade') { const t = v.trade; act = `<div class="mo-act"><b>${nameOf(t.from)} offers:</b> ${[...t.give.map((i) => v.board[i].name), t.cash ? `$${t.cash}` : ''].filter(Boolean).join(', ') || 'nothing'}<br><b>for your:</b> ${[...t.get.map((i) => v.board[i].name), t.ask ? `$${t.ask}` : ''].filter(Boolean).join(', ') || 'nothing'}<div class="ly-row"><button class="btn primary" data-a="accept">Accept</button><button class="btn" data-a="decline">Decline</button></div></div>`; }
    else if (my && v.phase === 'buy') { const sq = v.board[pl.at]; act = `<div class="mo-act">Buy <b>${sq.name}</b> for $${sq.price}? (Pass and it stays with the bank.)<div class="ly-row"><button class="btn primary" data-a="buy">Buy</button><button class="btn" data-a="pass">Pass</button></div></div>`; }
    else if (my && v.phase === 'debt') act = `<div class="mo-act">You owe <b>$${v.debt.amount}</b>. Sell buildings or mortgage below to raise it.<div class="ly-row"><button class="btn danger" data-a="bankrupt" ${pl.liquid >= v.debt.amount ? 'disabled' : ''}>Declare bankruptcy</button></div></div>`;
    else if (my && v.phase === 'roll') act = `<div class="mo-act"><div class="ly-row">${pl.jail ? `<button class="btn" data-a="pay-jail" ${pl.cash >= 50 ? '' : 'disabled'}>Pay $50</button>${pl.free ? '<button class="btn" data-a="card-jail">Use Get Out of Jail Free</button>' : ''}` : ''}<button class="btn primary" data-a="roll">🎲 Roll${pl.jail ? ' for doubles' : v.dice && v.dice.d ? ' again (doubles)' : ''}</button></div></div>`;
    else if (my && v.phase === 'post') act = '<div class="mo-act"><div class="ly-row"><button class="btn primary" data-a="end">End turn</button></div></div>';
    const mine = v.board.map((x, i) => i).filter((i) => v.board[i].owner === me);
    const manage = mine.length && my && (v.phase === 'post' || v.phase === 'roll' || v.phase === 'debt') ? `<div class="mo-mine">${mine.map((i) => { const x = v.board[i]; return `<div class="mo-row"><span class="mo-dot" style="background:${x.group ? COL[x.group] : '#999'}"></span><span>${x.name}${x.houses ? ` · ${x.houses === 5 ? 'hotel' : `${x.houses}🏠`}` : ''}${x.mort ? ' · mortgaged' : ''}</span>${v.canBuild.includes(i) ? `<button class="btn" data-m="build" data-i="${i}">+🏠 $${x.hc}</button>` : ''}${v.canSell.includes(i) ? `<button class="btn" data-m="sell" data-i="${i}">−🏠</button>` : ''}${!x.mort && !x.houses ? `<button class="btn" data-m="mortgage" data-i="${i}">Mortgage +$${x.price / 2}</button>` : ''}${x.mort ? `<button class="btn" data-m="unmortgage" data-i="${i}">Pay off $${Math.ceil(x.price * 0.55)}</button>` : ''}</div>`; }).join('')}</div>` : '';
    const others = v.players.filter((p) => p !== me && !v.ps[p].out);
    st.to = others.includes(st.to) ? st.to : others[0];
    const tradeForm = my && st.trade && (v.phase === 'post' || v.phase === 'roll') ? `<div class="mo-trade"><b>Trade with</b> <select data-to>${others.map((p) => `<option value="${esc(p)}" ${p === st.to ? 'selected' : ''}>${nameOf(p)}</option>`).join('')}</select>
      <div class="mo-cols"><div><h4>You give</h4>${mine.filter((i) => !v.board[i].houses).map((i) => `<label><input type="checkbox" data-give="${i}" ${st.give.includes(i) ? 'checked' : ''}> ${v.board[i].name}</label>`).join('')}<label>Cash $<input type="number" min="0" step="10" data-cash value="${st.cash}"></label></div>
      <div><h4>You get</h4>${v.board.map((x, i) => i).filter((i) => v.board[i].owner === st.to && !v.board[i].houses).map((i) => `<label><input type="checkbox" data-get="${i}" ${st.get.includes(i) ? 'checked' : ''}> ${v.board[i].name}</label>`).join('')}<label>Cash $<input type="number" min="0" step="10" data-ask value="${st.ask}"></label></div></div>
      <div class="ly-row"><button class="btn primary" data-a="offer">Send offer</button><button class="btn" data-a="trade-x">Cancel</button></div></div>` : (my && (v.phase === 'post' || v.phase === 'roll') && others.length ? '<div class="ly-row"><button class="btn" data-a="trade">Propose a trade…</button></div>' : '');
    const status = !active ? `${v.winners.map(nameOf).join(' and ')} win${v.winners.length > 1 ? '' : 's'}!` : my ? (v.phase === 'trade' ? 'A trade offer for you.' : 'Your turn.') : `${nameOf(v.turn)}${v.phase === 'trade' ? ' is considering a trade' : "'s turn"}.`;
    root.innerHTML = `<section class="fc std mo">
      <header class="fc-top"><span class="fc-round">Monopoly · round ${v.round}${v.rules.rounds !== 'No limit' ? ` of ${parseInt(v.rules.rounds, 10)}` : ''}</span></header>
      <div class="mo-ps">${v.players.map((p) => `<span class="mo-p ${v.turn === p ? 'turn' : ''} ${v.ps[p].out ? 'out' : ''}"><i style="background:${pc(p)}"></i>${nameOf(p)} <b>$${v.ps[p].cash}</b>${v.ps[p].jail ? ' 🚔' : ''}<small>worth $${v.ps[p].worth}</small></span>`).join('')}</div>
      <p class="fc-status ${my ? 'go' : ''}">${status}</p>
      <div class="mo-board">${squares}<div class="mo-mid">${v.dice ? `<div class="mo-dice">${['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'][v.dice.a - 1]}${['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'][v.dice.b - 1]}</div>` : '<div class="mo-logo">MONOPOLY</div>'}${v.card ? `<p class="mo-cardtxt">${v.card.deck === 'chance' ? '❓' : '📦'} ${esc(v.card.text)}</p>` : ''}${detail}</div></div>
      ${act}${manage}${tradeForm}
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['Roll and move; doubles roll again, three doubles in a row is jail. Pass GO: $200.', 'Land on an unowned property: buy it, or pass and it stays with the bank (no auctions here).', 'Owning a whole color set doubles its base rent; build houses evenly (a hotel after four).', 'Mortgage for half the price; paying it off costs 10% more. Can\'t pay a debt even after selling everything? You\'re bankrupt.', 'With a round limit, the richest (cash + property + buildings) wins at the end.'])}
    </section>`;
    K.wire(root, g, ctx, 'monopoly');
    const sec = root.querySelector('.mo');
    sec.addEventListener('change', (e) => {
      const t = e.target; if (t.matches('[data-to]')) { st.to = t.value; st.get = []; return ctx.redraw(); }
      if (t.matches('[data-give]')) { const i = Number(t.dataset.give); st.give = t.checked ? [...st.give, i] : st.give.filter((x) => x !== i); }
      if (t.matches('[data-get]')) { const i = Number(t.dataset.get); st.get = t.checked ? [...st.get, i] : st.get.filter((x) => x !== i); }
      if (t.matches('[data-cash]')) st.cash = Number(t.value) || 0; if (t.matches('[data-ask]')) st.ask = Number(t.value) || 0;
    });
    sec.addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const sqb = e.target.closest('[data-sq]'); if (sqb) { const i = Number(sqb.dataset.sq); st.sq = st.sq === i ? null : i; return ctx.redraw(); }
      if (!my) return;
      const m = e.target.closest('[data-m]'); if (m) return ctx.move({ type: m.dataset.m, sq: Number(m.dataset.i) });
      const a = e.target.closest('[data-a]'); if (!a) return; const k = a.dataset.a;
      if (k === 'trade') { st.trade = true; st.give = []; st.get = []; st.cash = 0; st.ask = 0; return ctx.redraw(); }
      if (k === 'trade-x') { st.trade = false; return ctx.redraw(); }
      if (k === 'offer') { st.trade = false; return ctx.move({ type: 'offer', to: st.to, give: st.give, get: st.get, cash: st.cash, ask: st.ask }); }
      if (k === 'accept' || k === 'decline') return ctx.move({ type: 'answer', accept: k === 'accept' });
      return ctx.move({ type: k });
    });
  }
  GameUI.monopoly = { render };
})();
