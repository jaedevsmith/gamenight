'use strict';
// Screens: Beggar-my-Neighbour, Higher or Lower, Red Dog, Three Card Poker.
(() => {
  const K = Kit;
  const { frame } = ClassicCards;
  const S = {};
  const chipsRow = (ctx, v) => K.scores(ctx, v, (p) => v.chips[p], { note: () => 'chips' });

  S['beggar-my-neighbour'] = (root, g, ctx) => {
    const v = g.view; const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const L = v.last;
    const status = !active ? ctx.resultLine(v, (p) => v.counts[p]) : !my ? `Waiting on ${esc(v.turn)}.` : v.owed ? `${esc(v.claimer)} wants paying. Turn over ${v.owed} more card${v.owed > 1 ? 's' : ''}.` : 'Turn over your top card.';
    frame(root, g, ctx, {
      key: 'bmn', title: 'Beggar-my-Neighbour', right: `${v.pileCount} in the middle`, go: my, status,
      scores: K.scores(ctx, v, (p) => v.counts[p], { note: () => 'cards' }),
      top: `<div class="clb-trick"><div class="clb-cards">${v.pile.map((c) => K.card(c, {})).join('') || '<p class="rk-hint">Nothing in the middle.</p>'}</div>${L && L.took ? `<p class="rk-hint">${K.who(ctx, L.took)} took the pile.</p>` : ''}</div>`,
      actions: my ? '<div class="group"><button class="btn primary big" data-act="flip">Turn over</button></div>' : '',
      rules: ['The whole deck is dealt face down. Take turns turning your top card onto the middle.', 'Turn up a jack, queen, king or ace and the next player has to pay 1, 2, 3 or 4 cards onto the middle.', 'If one of the paid cards is a jack, queen, king or ace, the payment passes on to the next player. If not, whoever turned the last one takes the whole middle.', 'Run out of cards and you\'re out. Whoever ends up with every card wins.'],
      click(e) { if (my && e.target.closest('[data-act="flip"]')) ctx.move({ type: 'flip' }); },
    });
  };

  S['higher-or-lower'] = (root, g, ctx) => {
    const v = g.view; const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const L = v.last;
    const lastLine = L && L.guess ? `${esc(L.player === me ? 'You' : L.player)} guessed ${L.guess}: the ${K.cardName(L.card)}${L.right === null ? ' — same rank, free pass' : L.right ? ' — right!' : ' — wrong, streak lost'}.` : L && L.banked ? `${esc(L.player === me ? 'You' : L.player)} banked ${L.banked}.` : '';
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p]) : !my ? `Waiting on ${esc(v.turn)}.` : v.streak ? `Streak of ${v.streak}. Keep going or bank it?` : 'Higher or lower than this card?';
    frame(root, g, ctx, {
      key: 'hl', title: 'Higher or Lower', right: `${v.deckCount} left in the deck`, go: my, status,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: (p) => (p === v.turn && v.streak ? `streak ${v.streak}` : 'banked') }),
      top: `<div class="cc-table">${K.card(v.card, { cls: 'big' })}</div>${lastLine ? `<p class="rk-hint">${lastLine}</p>` : ''}`,
      actions: my ? `<div class="group"><button class="btn primary" data-g="higher">▲ Higher</button><button class="btn primary" data-g="lower">▼ Lower</button></div>${v.streak ? `<div class="group"><button class="btn" data-act="bank">Bank ${v.streak}</button></div>` : ''}` : '',
      rules: ['One deck for everyone. Guess whether the next card is higher or lower than the one showing. Aces are high; the same rank is a free pass.', 'Each right guess adds 1 to your streak. Bank it into your score whenever you like, which ends your turn.', 'A wrong guess loses the whole streak and ends your turn.', 'When the deck runs out, the highest score wins.'],
      click(e) { if (!my) return; const b = e.target.closest('[data-g]'); if (b) return ctx.move({ type: 'guess', guess: b.dataset.g }); if (e.target.closest('[data-act="bank"]')) ctx.move({ type: 'bank' }); },
    });
  };

  const lastHouse = (ctx, v, f) => (v.last ? `<p class="rk-hint">${ctx.esc(v.last.player === ctx.me ? 'You' : v.last.player)}: ${f(v.last)} ${v.last.won > 0 ? `<b class="pos">+${v.last.won}</b>` : v.last.won < 0 ? `<b class="neg">${v.last.won}</b>` : ''}</p>` : '');

  S['red-dog'] = (root, g, ctx) => {
    const v = g.view; const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const bet = Number(v.rules.bet);
    const PAY = { 1: 5, 2: 4, 3: 2 };
    const status = !active ? ctx.resultLine(v, (p) => v.chips[p]) : !my ? `Waiting on ${esc(v.turn)}.` : `The gap is ${v.gap}. A card in between pays ${PAY[v.gap] || 1} to 1. Double your ${bet} bet?`;
    frame(root, g, ctx, {
      key: 'rd', title: `Red Dog · round ${Math.min(v.round + 1, Number(v.rules.rounds))} of ${v.rules.rounds}`, go: my, status,
      scores: chipsRow(ctx, v),
      top: `${active ? `<div class="cc-table rd-cards">${K.card(v.cards[0], {})}<span class="rd-gap">${v.gap}</span>${K.card(v.cards[1], {})}</div>` : ''}${lastHouse(ctx, v, (l) => `${K.cardName(l.cards[0])} and ${K.cardName(l.cards[1])}${l.third ? `, then the ${K.cardName(l.third)}` : ''}. ${esc(l.note)}`)}`,
      actions: my ? `<div class="group"><button class="btn" data-act="stand">Stand (${bet})</button><button class="btn primary" data-act="raise">Double (${bet * 2})</button></div>` : '',
      rules: ['Everyone starts with 500 chips and plays against the house, one at a time.', 'Two cards are turned up. If they\'re next to each other it\'s a push. A pair: a third card is turned, and three of a kind pays 11 to 1.', 'Otherwise you see the gap and decide whether to double your bet. The third card has to land strictly between the two: a gap of 1 pays 5 to 1, 2 pays 4 to 1, 3 pays 2 to 1, more pays even money.', 'Most chips after the last round wins.'],
      click(e) { if (!my) return; const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'stand' || a === 'raise') ctx.move({ type: a }); },
    });
  };

  S['three-card-poker'] = (root, g, ctx) => {
    const v = g.view; const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const bet = Number(v.rules.bet);
    const status = !active ? ctx.resultLine(v, (p) => v.chips[p]) : !my ? `Waiting on ${esc(v.turn)}.` : `You have ${v.handName === 'high card' ? 'nothing special' : `a ${v.handName}`}. Play (another ${bet}) or fold your ${bet} ante?`;
    frame(root, g, ctx, {
      key: 'tcp', title: `Three Card Poker · round ${Math.min(v.round + 1, Number(v.rules.rounds))} of ${v.rules.rounds}`, go: my, status,
      scores: chipsRow(ctx, v),
      top: `${v.last ? `<div class="tcp-last"><div><small>${esc(v.last.player === me ? 'You' : v.last.player)}</small><div class="clb-cards">${v.last.hand.map((c) => K.card(c, { small: true })).join('')}</div></div><div><small>Dealer</small><div class="clb-cards">${v.last.dealer.map((c) => K.card(c, { small: true })).join('')}</div></div></div>` : ''}${lastHouse(ctx, v, (l) => esc(l.note))}`,
      hand: my ? v.hand.map((c) => K.card(c, {})).join('') : undefined,
      actions: my ? `<div class="group"><button class="btn" data-act="fold">Fold</button><button class="btn primary" data-act="play">Play (${bet})</button></div>` : '',
      rules: ['Everyone starts with 500 chips and plays against the dealer, one at a time.', 'Ante, look at your three cards, then play (bet the same again) or fold and lose the ante.', 'The dealer needs a queen high or better to qualify. If not, your ante pays even money and your play bet comes back.', 'If the dealer qualifies, the better hand wins both bets at even money.', 'Hands, best first: straight flush, three of a kind, straight, flush, pair, high card. A straight pays a 1 to 1 ante bonus, three of a kind 4 to 1, a straight flush 5 to 1.'],
      click(e) { if (!my) return; const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'play' || a === 'fold') ctx.move({ type: a }); },
    });
  };

  S['pai-gow-poker'] = (root, g, ctx) => {
    const v = g.view; const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const st = ClassicCards.st; if (!my) st.multi = [];
    const sel = st.multi; const bet = Number(v.rules.bet);
    const status = !active ? ctx.resultLine(v, (p) => v.chips[p]) : !my ? `Waiting on ${esc(v.turn)}.` : sel.length === 2 ? 'Those two are your low hand; the other five are your high hand.' : 'Pick two cards for your low hand. The other five make your high hand, which has to be stronger.';
    const L = v.last;
    const show = (o, lbl) => `<div><small>${lbl} · ${esc(o.name)}</small><div class="clb-cards">${o.hi.map((c) => K.card(c, { small: true })).join('')}<span class="pg-gap"></span>${o.lo.map((c) => K.card(c, { small: true })).join('')}</div></div>`;
    frame(root, g, ctx, {
      key: 'pg', title: `Pai Gow Poker · round ${Math.min(v.round + 1, Number(v.rules.rounds))} of ${v.rules.rounds}`, go: my, status,
      scores: chipsRow(ctx, v),
      top: `${L ? `<div class="tcp-last pg-last">${show(L.mine, esc(L.player === me ? 'You' : L.player))}${show(L.house, 'Dealer')}</div>` : ''}${lastHouse(ctx, v, (l) => esc(l.note))}`,
      hand: my ? v.hand.map((c) => K.card(c, { button: true, selected: sel.includes(c.id) })).join('') : undefined,
      actions: my ? `<div class="group"><button class="btn sm" data-act="suggest">Set it the house way</button><button class="btn primary" data-act="set" ${sel.length === 2 ? '' : 'disabled'}>Set hands (${bet})</button></div>` : '',
      rules: ['Everyone starts with 500 chips and plays against the dealer, one at a time.', 'You get seven cards. Pick two for your low hand; the other five are your high hand, and it has to beat your low hand.', 'Two-card hands: a pair beats any high cards. Five-card hands use the usual poker ranks.', 'Beat the dealer with both hands to win your bet. Win one each and it\'s a push. Lose both, and ties go to the dealer, and you lose.'],
      click(e) {
        if (!my) return;
        const c = e.target.closest('.fc-hand [data-card]'); if (c) { const id = Number(c.dataset.card); st.multi = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id].slice(-2); return ctx.redraw(); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'suggest') { st.multi = [...v.suggestion]; ctx.redraw(); }
        else if (a === 'set' && sel.length === 2) { const low = sel; st.multi = []; ctx.move({ type: 'set', low }); }
      },
    });
  };

  for (const [t, render] of Object.entries(S)) GameUI[t] = { render };
})();
