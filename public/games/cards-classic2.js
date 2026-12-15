'use strict';
// Screens: Blackjack, Gin Rummy, Thirty-One, Six-Card Golf.
(() => {
  const K = Kit;
  const { st, frame, seatsRow, sortHand, fresh } = ClassicCards;
  const S = {};

  // ---------- Blackjack ----------
  S.blackjack = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.waitingOn.includes(me);
    const hands = (p) => (v.seats[p] || []).map((h, i) => `<div class="bj-hand ${v.turn === p && (v.seats[p].active === i) ? 'up' : ''}"><div>${h.cards.map((c) => K.card(c, { small: true })).join('')}</div><small>${v.values[p][i].total}${v.values[p][i].soft && v.values[p][i].total < 21 ? ' soft' : ''} · bet ${h.bet}</small></div>`).join('');
    const L = v.last;
    const lastHtml = v.phase === 'bet' && L ? `<div class="bj-last"><p>Dealer: ${L.dealer.map((c) => K.card(c, { small: true })).join('')} <b>${L.dealerVal.total > 21 ? 'bust' : L.dealerVal.total}</b></p>${Object.entries(L.results).map(([p, r]) => `<p>${esc(p === me ? 'You' : p)}: ${r.outs.join(', ')} <b class="${r.net >= 0 ? 'up' : 'down'}">${r.net >= 0 ? '+' : ''}${r.net}</b></p>`).join('')}</div>` : '';
    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.chips[p]);
    else if (v.phase === 'bet') status = my ? `Hand ${v.handNo + 1} of ${v.total}. Place your bet.` : v.chips[me] < 10 ? "You're out of chips." : `Waiting on ${esc(ctx.listNames(v.waitingOn))} to bet.`;
    else status = my ? 'Hit, stand, double down or split?' : `Waiting on ${esc(v.turn)}.`;
    frame(root, g, ctx, {
      key: 'bj', cls: 'bj', title: `Blackjack · hand ${Math.min(v.handNo + 1, v.total)} of ${v.total}`, go: my, status,
      scores: seatsRow(ctx, v, (p) => v.chips[p], (p) => (v.bets[p] ? `bet ${v.bets[p]}` : 'chips')),
      top: v.phase === 'play' ? `<div class="bj-dealer"><small>Dealer</small><div>${v.dealer.map((c) => K.card(c, { small: true })).join('')}<span class="card back small"></span></div></div>` : lastHtml,
      middle: v.phase === 'play' ? `<div class="bj-seats">${Object.keys(v.seats).map((p) => `<div class="bj-seat"><small>${esc(p === me ? 'You' : ctx.label(p))}</small>${hands(p)}</div>`).join('')}</div>` : '',
      actions: my ? (v.phase === 'bet' ? `<div class="group">${[10, 25, 50, 100].map((b) => `<button class="btn ${b === 25 ? 'primary' : ''}" data-bet="${b}" ${b <= v.chips[me] ? '' : 'disabled'}>Bet ${b}</button>`).join('')}</div>`
        : `<div class="group"><button class="btn primary" data-act="hit">Hit</button><button class="btn" data-act="stand">Stand</button><button class="btn" data-act="double" ${v.seats[me][v.seats[me].active].cards.length === 2 ? '' : 'disabled'}>Double</button>${v.canSplit ? '<button class="btn" data-act="split">Split</button>' : ''}</div>`) : '',
      rules: ['Get closer to 21 than the dealer without going over. Aces count 1 or 11, faces 10.', 'Double down: double your bet on your first two cards and take exactly one more. Split a pair into two hands (once; split aces get one card each).', 'The dealer draws to 17 and stands on soft 17. Blackjack pays 3 to 2; ties push.', `Everyone starts with 500 chips. After ${v.total} hands, most chips wins.`],
      click(e) { const b = e.target.closest('[data-bet]'); if (b) return ctx.move({ type: 'bet', amount: Number(b.dataset.bet) }); const a = e.target.closest('[data-act]')?.dataset.act; if (a) ctx.move({ type: a }); },
    });
  };

  // ---------- Gin Rummy ----------
  S['gin-rummy'] = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const meldOf = new Map(); v.melds.forEach((m, k) => m.forEach((id) => meldOf.set(id, k)));
    // Melds first (grouped), then deadwood by suit and rank.
    const hand = [...v.hand].sort((a, b) => (meldOf.has(a.id) ? meldOf.get(a.id) : 99) - (meldOf.has(b.id) ? meldOf.get(b.id) : 99) || a.s.localeCompare(b.s) || a.r - b.r);
    const sel = st.sel !== null ? v.hand.find((c) => c.id === st.sel) : null;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p]) : !my ? `Waiting on ${esc(v.turn)}.` : v.phase === 'draw' ? 'Draw from the stock or take the discard.' : sel ? 'Discard it, or knock with it if your deadwood is 10 or less.' : `Pick a card to discard. Deadwood now: ${v.dead}.`;
    const sheet = K.roundSheet(ctx, g, 'gin', (h) => `Hand ${h.hand + 1}`, (h) => (h.how === 'wash' ? '<p class="sub">The stock ran out: no score.</p>' : `<p class="sub">${esc(h.knocker)} ${h.how === 'gin' ? 'went gin' : `knocked with ${h.kDead}`}; ${h.how === 'undercut' ? 'undercut! ' : ''}${esc(h.winner)} scores.</p>${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><div class="gin-show">${h.hands[p] ? h.hands[p].melds.map((m) => `<span class="gin-meld">${m.map((c) => K.card(c, { small: true })).join('')}</span>`).join('') + h.hands[p].deadwood.map((c) => K.card(c, { small: true, dim: true })).join('') : ''}</div><p class="sub">Total ${h.results[p].total}</p></div>`).join('')}`));
    frame(root, g, ctx, {
      key: 'gin', title: `Gin Rummy · to ${v.rules.target}`, right: `${v.stockCount} in the stock`, go: my, status,
      scores: seatsRow(ctx, v, (p) => v.scores[p]),
      top: `<div class="cc-table"><button class="cc-pile" data-act="stock" ${my && v.phase === 'draw' ? '' : 'disabled'}><span class="card back"></span><small>Stock</small></button>${v.top ? `<button class="gin-top" data-act="discard" ${my && v.phase === 'draw' ? '' : 'disabled'}>${K.card(v.top, { cls: 'big' })}</button>` : ''}</div>${v.last && v.last.player !== me ? `<p class="rk-hint">${esc(v.last.player)} ${v.last.tookDiscard ? 'took your discard and ' : ''}threw the ${K.cardName(v.last.discarded)}.</p>` : ''}`,
      hand: hand.map((c) => K.card(c, { button: true, selected: st.sel === c.id, glow: c.id === v.drawn, cls: meldOf.has(c.id) ? `gin-m m${meldOf.get(c.id) % 4}` : '' })).join(''),
      middle: `<p class="rk-hint">Colored underlines are your melds. Deadwood: <b>${v.dead}</b>.</p>`,
      actions: my && v.phase === 'discard' ? `<div class="group"><button class="btn primary" data-act="drop" ${sel ? '' : 'disabled'}>Discard</button><button class="btn" data-act="knock" ${sel ? '' : 'disabled'}>Knock</button><button class="btn" data-act="gin" ${sel ? '' : 'disabled'}>Gin!</button></div>` : '',
      rules: ['Ten cards each. Draw from the stock or take the top discard, then discard one.', 'Melds: three or four of a rank, or three or more in a row in one suit (ace is low). Anything else is deadwood: aces 1, faces 10.', 'With 10 or less deadwood you can knock. The other player lays off cards on your melds; lower deadwood scores the difference.', 'Gin (no deadwood) scores 25 more and allows no layoffs. If the defender ties or beats a knock, that\'s an undercut: 25 plus the difference to them.'],
      sheet: sheet.html,
      click(e) {
        const c = e.target.closest('.fc-hand [data-card]'); if (c) { const id = Number(c.dataset.card); st.sel = st.sel === id ? null : id; return ctx.redraw(); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'stock' || a === 'discard') ctx.move({ type: a });
        else if ((a === 'drop' || a === 'knock' || a === 'gin') && st.sel !== null) { const id = st.sel; ctx.move({ type: a, cardId: id }); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  };

  // ---------- Thirty-One ----------
  S['thirty-one'] = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const status = !active ? (v.winners.includes(me) ? 'You\'re the last one standing!' : `${esc(ctx.listNames(v.winners))} wins.`) : v.lives[me] <= 0 ? "You're out." : !my ? `Waiting on ${esc(v.turn)}.${v.knocker ? ` ${esc(v.knocker)} knocked.` : ''}` : v.phase === 'draw' ? `Your hand is worth ${v.myScore}. Take a card${v.knocker ? '' : ', or knock'}.` : 'Throw one card away.';
    const sheet = K.roundSheet(ctx, g, 't31', (h) => `Round ${h.round + 1}`, (h) => `<p class="sub">${h.thirtyOne ? `${esc(h.thirtyOne)} hit 31!` : `${esc(h.losers.join(' & '))} lost a life.`}</p>${Object.entries(h.hands).map(([p, cards]) => `<div class="sum-player"><h3>${esc(p)}<span>${h.scores[p]}</span></h3><div>${cards.map((c) => K.card(c, { small: true })).join('')}</div><p class="sub">${h.results[p].total} lives left</p></div>`).join('')}`);
    frame(root, g, ctx, {
      key: 't31', title: 'Thirty-One', right: v.knocker ? `${esc(v.knocker)} knocked` : '', go: my, status,
      scores: seatsRow(ctx, v, (p) => `${v.lives[p]}❤️`, () => 'lives'),
      top: `<div class="cc-table"><button class="cc-pile" data-act="stock" ${my && v.phase === 'draw' ? '' : 'disabled'}><span class="card back"></span><small>Stock</small></button>${v.top ? `<button class="gin-top" data-act="discard" ${my && v.phase === 'draw' ? '' : 'disabled'}>${K.card(v.top, { cls: 'big' })}</button>` : ''}</div>`,
      hand: sortHand(v.hand).map((c) => K.card(c, { button: true, selected: st.sel === c.id, glow: c.id === v.drawn })).join(''),
      middle: `<p class="rk-hint">Your best suit: <b>${v.myScore}</b></p>`,
      actions: my ? (v.phase === 'draw' ? `<div class="group"><button class="btn" data-act="knock" ${v.knocker ? 'disabled' : ''}>Knock</button></div>` : `<div class="group"><button class="btn primary" data-act="toss" ${st.sel !== null ? '' : 'disabled'}>Throw it away</button></div>`) : '',
      rules: ['Three cards each. Your score is the total of your best suit (aces 11, faces 10).', 'Take the stock or the top discard, then throw one away.', 'Think you\'re ahead? Knock instead of drawing: everyone else gets one more turn, then the lowest hand loses a life. A knocker who ends up lowest loses two.', 'Hit exactly 31 and everyone else loses a life. Three lives each; last one standing wins.'],
      sheet: sheet.html,
      click(e) {
        const c = e.target.closest('.fc-hand [data-card]'); if (c) { const id = Number(c.dataset.card); if (st.sel === id && my && v.phase === 'toss') { st.sel = null; return ctx.move({ type: 'toss', cardId: id }); } st.sel = st.sel === id ? null : id; return ctx.redraw(); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'stock' || a === 'discard' || a === 'knock') ctx.move({ type: a });
        else if (a === 'toss' && st.sel !== null) ctx.move({ type: 'toss', cardId: st.sel });
      },
    });
    K.wireSheet(root, ctx, sheet);
  };

  // ---------- Six-Card Golf ----------
  S['six-card-golf'] = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.waitingOn.includes(me);
    const gridHtml = (p, click) => `<div class="g6-grid">${v.grids[p].map((c, i) => `<${click ? 'button' : 'span'} class="g6-slot" ${click ? `data-i="${i}"` : ''}>${c ? K.card(c, { small: !click }) : `<span class="card back ${click ? '' : 'small'}"></span>`}</${click ? 'button' : 'span'}>`).join('')}</div>`;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p]) : v.phase === 'flip2' ? (my ? 'Turn up two of your cards.' : `Waiting on ${esc(ctx.listNames(v.waitingOn))} to turn up two cards.`) : !my ? `Waiting on ${esc(v.turn)}.${v.closer ? ' Last turns!' : ''}` : v.phase === 'draw' ? 'Take the stock or the discard.' : v.fromStock ? 'Tap one of your cards to swap this in, or throw it away and turn one up.' : 'Tap one of your cards to swap this in.';
    const sheet = K.roundSheet(ctx, g, 'g6', (h) => `Hole ${h.hole + 1}`, (h) => v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>${h.results[p].points}</span></h3><div class="g6-grid sm">${h.grids[p].map((c) => K.card(c, { small: true })).join('')}</div><p class="sub">Total ${h.results[p].total}</p></div>`).join(''));
    frame(root, g, ctx, {
      key: 'g6', title: `Six-Card Golf · hole ${Math.min(v.hole + 1, v.holes)} of ${v.holes}`, go: my, status,
      scores: seatsRow(ctx, v, (p) => v.scores[p], (p) => `showing ${v.showing[p]}`),
      top: `<div class="g6-others">${ctx.othersAt(v.players).map((p) => `<div><small>${esc(ctx.label(p))}</small>${gridHtml(p, false)}</div>`).join('')}</div>
        <div class="cc-table"><button class="cc-pile" data-act="stock" ${my && v.phase === 'draw' ? '' : 'disabled'}><span class="card back"></span><small>Stock</small></button>${v.top ? `<button class="gin-top" data-act="discard" ${my && v.phase === 'draw' ? '' : 'disabled'}>${K.card(v.top, { cls: 'big' })}</button>` : ''}${v.holding ? `<span class="g6-hold"><small>In hand</small>${K.card(v.holding, { cls: 'big', glow: true })}</span>` : ''}</div>`,
      middle: gridHtml(me, true),
      actions: my && v.phase === 'place' && v.fromStock ? '<div class="group"><button class="btn" data-act="tossmode">Throw it away instead</button></div>' : '',
      rules: ['Six cards face down in two rows of three. Start by turning two up.', 'Take the stock or the discard and swap it for one of your cards, or (stock only) throw it away and turn one of yours up.', 'Aces 1, 2s minus 2, jacks and queens 10, kings 0, others face value. A matching pair in a column scores 0.', 'When someone has all six face up, everyone else gets one last turn. Low total after all holes wins.'],
      sheet: sheet.html,
      click(e) {
        const s = e.target.closest('[data-i]');
        if (s && my) { const i = Number(s.dataset.i); if (v.phase === 'flip2') return ctx.move({ type: 'flip', index: i }); if (v.phase === 'place') return ctx.move({ type: st.extra === 'toss' ? 'toss' : 'swap', index: i }); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'stock' || a === 'discard') ctx.move({ type: a });
        else if (a === 'tossmode') { st.extra = st.extra === 'toss' ? null : 'toss'; ctx.toast(st.extra ? 'Now tap a face-down card to turn it up.' : 'Back to swapping.'); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  };

  for (const [t, render] of Object.entries(S)) GameUI[t] = { render };
})();
