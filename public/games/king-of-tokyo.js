'use strict';
// Screen: King of Tokyo.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const F = { 1: '1', 2: '2', 3: '3', claw: '👊', heart: '❤️', energy: '⚡' };
  const MON = ['🦖', '🦍', '🐙', '🤖', '🐉', '👽'];
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v); const { esc, me } = ctx; const active = v.status === 'active';
    const my = active && v.waitingOn.includes(me);
    const keep = st.multi;
    const icon = (p) => MON[v.players.indexOf(p) % MON.length];
    const mons = v.players.map((p) => { const m = v.mon[p]; return `<div class="kt-mon ${m.hp <= 0 ? 'out' : ''} ${v.turn === p ? 'turn' : ''} ${v.tokyo === p ? 'tokyo' : ''}"><span class="kt-face">${icon(p)}</span><div><b>${esc(p === me ? 'You' : p)}</b><small>${m.vp}★ · ${m.hp}/${v.maxHp[p]}❤️ · ${m.en}⚡</small>${m.cards.length ? `<small>${m.cards.map((id) => esc(v.cards.find((c) => c.id === id).name)).join(', ')}</small>` : ''}</div></div>`; }).join('');
    let status;
    if (!active) status = v.winners.includes(me) ? 'You are the King of Tokyo!' : `${esc(v.winners[0] || 'Nobody')} is the King of Tokyo.`;
    else if (v.phase === 'yield') status = my ? `${esc(v.attacker)} hit you in Tokyo. Stay, or leave and let them in?` : `Waiting on ${esc(v.waitingOn[0])} to decide about Tokyo.`;
    else if (!my) status = `Waiting on ${esc(v.turn)}.`;
    else if (v.phase === 'roll') status = !v.rolls ? 'Roll the dice.' : `Roll ${v.rolls} of ${v.maxRolls}. Tap dice to keep them, then reroll the rest, or take what you have.`;
    else status = 'Buy power cards with energy, or end your turn.';
    let actions = '';
    if (my && v.phase === 'yield') actions = '<div class="group"><button class="btn" data-a="yield">Leave Tokyo</button><button class="btn primary" data-a="stay">Stay</button></div>';
    else if (my && v.phase === 'roll') actions = `<div class="group">${v.rolls ? '<button class="btn" data-a="resolve">Take these</button>' : ''}<button class="btn primary" data-a="roll">${v.rolls ? `Reroll ${v.dice.length - keep.length}` : 'Roll'}</button></div>`;
    else if (my && v.phase === 'buy') actions = `<div class="kt-shop">${v.shop.map((c, i) => `<button class="kt-card ${c.keep ? 'keep' : ''}" data-buy="${i}" ${v.mon[me].en >= c.cost ? '' : 'disabled'}><b>${esc(c.name)}</b><small>${esc(c.text)}</small><i>${c.cost}⚡ · ${c.keep ? 'keep' : 'use now'}</i></button>`).join('')}</div><div class="group"><button class="btn sm" data-a="sweep" ${v.mon[me].en >= 2 ? '' : 'disabled'}>Sweep (2⚡)</button><button class="btn primary" data-a="end">End turn</button></div>`;
    frame(root, g, ctx, {
      key: 'kt', title: 'King of Tokyo', right: v.tokyo ? `${icon(v.tokyo)} ${esc(v.tokyo === me ? 'You' : v.tokyo)} in Tokyo` : 'Tokyo is empty', go: my, status, cls: 'kt',
      top: `<div class="kt-mons">${mons}</div>
        ${v.dice.length ? `<div class="kt-dice">${v.dice.map((f, i) => `<button class="kt-die ${keep.includes(i) ? 'kept' : ''} f-${f}" data-die="${i}" ${my && v.phase === 'roll' && v.rolls < v.maxRolls ? '' : 'disabled'}>${F[f]}</button>`).join('')}</div>` : ''}
        ${!(my && v.phase === 'buy') ? `<div class="kt-shop small">${v.shop.map((c) => `<div class="kt-card ${c.keep ? 'keep' : ''}"><b>${esc(c.name)}</b><i>${c.cost}⚡</i></div>`).join('')}</div>` : ''}`,
      actions,
      rules: ['Everyone starts with 10 health. Roll six dice up to three times, keeping any you like between rolls.', 'Three 1s, 2s or 3s score that many stars (+1 per extra matching die). ❤️ heals 1 (not in Tokyo). ⚡ is energy. 👊 deals 1 damage: to the monster in Tokyo if you\'re outside, or to everyone else if you\'re in Tokyo.', 'Hit in Tokyo? You may leave and let the attacker in. If Tokyo is empty after your roll, you move in (+1 star). Starting your turn in Tokyo is +2 stars.', 'Spend energy on power cards: some are used right away, some you keep. 2 energy sweeps the three for sale.', 'First to 20 stars, or the last monster standing, wins.'],
      click(e) {
        if (!my) return;
        const d = e.target.closest('[data-die]'); if (d) { const i = Number(d.dataset.die); st.multi = keep.includes(i) ? keep.filter((x) => x !== i) : [...keep, i]; return ctx.redraw(); }
        const b = e.target.closest('[data-buy]'); if (b) return ctx.move({ type: 'buy', slot: Number(b.dataset.buy) });
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
        if (a === 'roll') { const k = keep; st.multi = []; return ctx.move({ type: 'roll', keep: k }); }
        if (a === 'resolve') st.multi = [];
        ctx.move({ type: a });
      },
    });
  }
  GameUI['king-of-tokyo'] = { render };
})();
