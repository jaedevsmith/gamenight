'use strict';
// Screen: Coup.
(() => {
  const { st, frame, fresh } = ClassicCards;
  const K = Kit;
  const E = { Duke: '👑', Assassin: '🗡️', Captain: '⚓', Ambassador: '📜', Contessa: '💃' };
  const COL = { Duke: '#8a4ab8', Assassin: '#3a3a3a', Captain: '#2a6ab8', Ambassador: '#3a9a5a', Contessa: '#c62f3b' };
  const ACT = { income: ['Income', '+1', null], aid: ['Foreign aid', '+2 · Duke blocks', null], coup: ['Coup', 'pay 7', null], tax: ['Tax', '+3', 'Duke'], assassinate: ['Assassinate', 'pay 3', 'Assassin'], steal: ['Steal', 'take 2', 'Captain'], exchange: ['Exchange', 'swap cards', 'Ambassador'] };
  const TARGET = new Set(['coup', 'assassinate', 'steal']);
  const inf = (c, o = {}) => (c.r ? `<${o.button ? 'button' : 'div'} class="cp-card ${c.up ? 'up' : ''} ${o.sel ? 'sel' : ''} ${o.small ? 'small' : ''}" style="--c:${COL[c.r]}" ${o.button ? `data-card="${o.id}"` : ''}><span>${E[c.r]}</span>${o.small ? '' : `<b>${c.r}</b>`}</${o.button ? 'button' : 'div'}>` : `<div class="cp-card back ${o.small ? 'small' : ''}"><span>?</span></div>`);
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active';
    const who = (q) => esc(q === me ? 'You' : q);
    const myTurn = active && !v.wait && v.turn === me;
    const losing = active && v.wait && v.wait.k === 'lose' && v.wait.p === me;
    const exchanging = active && v.drawn;
    const responding = active && v.options.length;
    const c = v.cur;
    let curLine = '';
    if (c && c.act !== 'income') {
      curLine = `${who(c.actor)}: ${ACT[c.act][0]}${c.target ? ` on ${who(c.target)}` : ''}${ACT[c.act][2] ? ` (claims the ${ACT[c.act][2]})` : ''}`;
      if (c.block) curLine += ` — blocked by ${who(c.block.by)} (claims the ${c.block.as})`;
      if (c.lastChallenge) curLine += ` — ${who(c.lastChallenge.by)} challenged: ${c.lastChallenge.real ? 'it was real' : 'a bluff!'}`;
    }
    const pending = st.extra && st.extra.act;
    const status = !active ? ctx.resultLine(v, (p) => (v.alive[p] ? 1 : 0))
      : !v.alive[me] ? `You're out. ${v.waitingOn.length ? `Waiting on ${esc(ctx.listNames(v.waitingOn))}.` : ''}`
      : losing ? 'You lose an influence. Pick a card to turn face up.'
      : exchanging ? `Keep ${v.mine.filter((x) => !x.up).length} of these cards.`
      : responding ? (c.stage === 'block' ? `${who(c.block.by)} claims the ${c.block.as} to block. Challenge it?` : `Challenge${v.options.includes('block') ? ', block' : ''} or allow?`)
      : myTurn ? (pending ? `Who do you ${ACT[st.extra.act][0].toLowerCase()}?` : v.coins[me] >= 10 ? 'You have 10 coins: you must coup.' : 'Your move. Claim any role — true or not.')
      : `Waiting on ${esc(ctx.listNames(v.waitingOn))}.`;
    const seats = v.players.map((q) => `<div class="cp-seat ${v.alive[q] ? '' : 'out'} ${v.turn === q ? 'turn' : ''}"><div class="cp-who"><b>${who(q)}</b><small>🪙 ${v.coins[q]}${v.waitingOn.includes(q) ? ' · deciding' : ''}</small></div><div class="cp-row">${v.table[q].map((x) => inf(x, { small: true })).join('')}</div></div>`).join('');
    let actions = '';
    if (losing) actions = '';
    else if (exchanging) actions = `<div class="group"><button class="btn primary" data-act="keep" ${st.multi.length === v.mine.filter((x) => !x.up).length ? '' : 'disabled'}>Keep these</button></div>`;
    else if (responding) actions = `<div class="group">${v.options.includes('challenge') ? '<button class="btn danger-btn" data-r="challenge">Challenge</button>' : ''}${v.options.includes('block') ? v.blockBy.map((r) => `<button class="btn" data-block="${r}">Block (${E[r]} ${r})</button>`).join('') : ''}<button class="btn primary" data-r="allow">Allow</button></div>`;
    else if (myTurn && pending) actions = `<div class="group">${v.players.filter((q) => q !== me && v.alive[q] && (st.extra.act !== 'steal' || v.coins[q] > 0)).map((q) => `<button class="btn" data-t="${esc(q)}">${esc(q)}</button>`).join('')}<button class="btn sm" data-act="cancel">Back</button></div>`;
    else if (myTurn) actions = `<div class="cp-acts">${Object.entries(ACT).map(([k, [n, d, role]]) => { const cost = { coup: 7, assassinate: 3 }[k] || 0; const ok = v.coins[me] >= cost && (v.coins[me] < 10 || k === 'coup'); return `<button class="btn ${role ? 'claim' : ''}" data-a="${k}" ${ok ? '' : 'disabled'} ${role ? `style="--c:${COL[role]}"` : ''}><b>${role ? E[role] + ' ' : ''}${n}</b><small>${d}</small></button>`; }).join('')}</div>`;
    const hand = exchanging ? [...v.mine.filter((x) => !x.up), ...v.drawn] : v.mine;
    frame(root, g, ctx, {
      key: 'cp', title: 'Coup', right: `${v.deckCount} in the court deck`, go: myTurn || losing || exchanging || responding, status, cls: 'cp',
      scores: '',
      top: `<div class="cp-seats">${seats}</div>${curLine ? `<p class="rk-hint">${curLine}</p>` : ''}`,
      hand: hand.map((x) => inf(x, { button: (losing && !x.up) || exchanging, id: x.id, sel: st.multi.includes(x.id) })).join(''),
      actions,
      rules: ['Two face-down influence cards each. Lose both and you\'re out; last one standing wins.', 'Income +1. Foreign aid +2 (any Duke can block). Coup: pay 7 to make someone lose an influence — you must at 10 coins.', 'Claim a role, true or not: Duke takes 3. Assassin pays 3 to kill an influence (a Contessa blocks). Captain steals 2 (a Captain or Ambassador blocks). Ambassador draws 2 and puts 2 back.', 'Anyone can challenge a claim, including a block. If it was true, the challenger loses an influence and the card is swapped; if it was a bluff, the bluffer loses one and it fails.', 'The court deck has three of each role.'],
      click(e) {
        const cd = e.target.closest('.fc-hand [data-card]');
        if (cd && losing) return ctx.move({ type: 'lose', cardId: Number(cd.dataset.card) });
        if (cd && exchanging) { const id = Number(cd.dataset.card); const n = v.mine.filter((x) => !x.up).length; st.multi = st.multi.includes(id) ? st.multi.filter((x) => x !== id) : [...st.multi, id].slice(-n); return ctx.redraw(); }
        if (e.target.closest('[data-act="keep"]')) { const keep = st.multi; st.multi = []; return ctx.move({ type: 'exchange', keep }); }
        const r = e.target.closest('[data-r]'); if (r) return ctx.move({ type: r.dataset.r });
        const b = e.target.closest('[data-block]'); if (b) return ctx.move({ type: 'block', as: b.dataset.block });
        const a = e.target.closest('[data-a]'); if (a && myTurn) { const act = a.dataset.a; if (TARGET.has(act)) { st.extra = { act }; return ctx.redraw(); } return ctx.move({ type: 'act', act }); }
        const t = e.target.closest('[data-t]'); if (t && pending) { const act = st.extra.act; st.extra = null; return ctx.move({ type: 'act', act, target: t.dataset.t }); }
        if (e.target.closest('[data-act="cancel"]')) { st.extra = null; ctx.redraw(); }
      },
    });
  }
  GameUI.coup = { render };
})();
