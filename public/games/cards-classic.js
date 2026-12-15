'use strict';
// Screens for the classic card games in games/cards.
(() => {
  const K = Kit;
  const S = {};
  const st = { sel: null, multi: [], for: null, extra: null };
  const fresh = (g, v) => { const k = `${g.id}:${v.moveNo ?? v.round ?? 0}:${(v.hand || []).length}`; if (st.for !== k) { st.sel = null; st.multi = []; st.extra = null; st.for = k; } };
  const SUITS = ['S', 'H', 'C', 'D'];
  const ORDER = { S: 0, H: 1, C: 2, D: 3 };
  const sortHand = (h) => [...h].sort((a, b) => ORDER[a.s] - ORDER[b.s] || a.r - b.r);
  const rankName = (r) => ({ 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' }[r] || String(r));
  const backs = (n, max = 12) => `<span class="cc-backs">${'<span class="card back mini"></span>'.repeat(Math.min(n, max))}${n > max ? `<small>+${n - max}</small>` : ''}</span>`;

  function frame(root, g, ctx, o) {
    const v = g.view;
    const active = v.status === 'active';
    root.innerHTML = `<section class="fc std cx ${o.cls || ''}">
      <header class="fc-top"><span class="fc-round">${o.title}</span>${o.right ? `<span>${o.right}</span>` : ''}</header>
      ${o.scores || ''}
      ${o.top || ''}
      <p class="fc-status ${o.go ? 'go' : ''}">${o.status}</p>
      ${o.middle || ''}
      ${o.hand !== undefined ? `<div class="fc-hand">${o.hand}</div>` : ''}
      ${active ? (o.actions ? `<div class="fc-actions">${o.actions}</div>` : '') : K.backToGames}
      ${K.drawer(ctx, v, o.rules, o.extraRules || '')}
      ${o.sheet || ''}
    </section>`;
    K.wire(root, g, ctx, o.key);
    root.querySelector('.cx').addEventListener('click', (e) => { if (e.target.closest('.kit-more')) return; o.click && o.click(e); });
  }
  const seatsRow = (ctx, v, value, note) => K.scores(ctx, v, value, { note });

  // ---------- Crazy Eights ----------
  S['crazy-eights'] = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const play = new Set(v.playable);
    const them = v.turn !== me ? v.turn : '';
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p]) : !my ? `Waiting on ${esc(them)}.` : !play.size ? 'Nothing fits. Draw a card.' : st.extra === 'suit' ? 'Name a suit for your eight.' : `Match ${K.SUIT[v.suit]} ${K.SUIT_NAME[v.suit]} or a ${rankName(v.top.r)}, or play an eight. Tap a card twice to play it.`;
    const sheet = K.roundSheet(ctx, g, 'c8', (h) => `Hand ${h.hand + 1}`, (h) => v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">Total ${h.results[p].total}</p></div>`).join(''));
    frame(root, g, ctx, {
      key: 'c8', title: `Crazy Eights${v.rules.length !== 'One hand' ? ' · to 100' : ''}`, right: `${v.pileCount} in the deck`, go: my, status,
      scores: v.rules.length !== 'One hand' ? seatsRow(ctx, v, (p) => v.scores[p], (p) => `${v.handCounts[p]} cards`) : '',
      top: `${ctx.oppsHtml(v, {})}<div class="cc-table">${K.card(v.top, { cls: 'big' })}<span class="cx-suit s-${v.suit}">${K.SUIT[v.suit]} ${K.SUIT_NAME[v.suit]}</span></div>${v.last && v.last.player !== me && v.last.card ? `<p class="rk-hint">${esc(v.last.player)} played the ${K.cardName(v.last.card)}${v.last.card.r === 8 ? ` and named ${K.SUIT_NAME[v.last.suit]}` : ''}.</p>` : ''}`,
      middle: st.extra === 'suit' ? `<div class="group cx-suits">${SUITS.map((s) => `<button class="btn tk-suit s-${s}" data-suit="${s}">${K.SUIT[s]} ${K.SUIT_NAME[s]}</button>`).join('')}</div>` : '',
      hand: sortHand(v.hand).map((c) => K.card(c, { button: true, selected: st.sel === c.id, dim: my && !play.has(c.id), glow: c.id === v.drawn })).join(''),
      actions: `<div class="group"><button class="btn" data-act="draw" ${my && !play.size ? '' : 'disabled'}>Draw</button><button class="btn primary" data-act="play" ${my && st.sel !== null && play.has(st.sel) ? '' : 'disabled'}>Play card</button></div>`,
      rules: ['Match the top card by suit or rank. Eights are wild: play one any time and name the suit.', 'Can\'t play? Draw until you can. If the deck runs out, you pass.', 'First to empty their hand wins. Over several hands, the winner scores the cards left in other hands: eights 50, faces 10, aces 1, the rest face value.'],
      sheet: sheet.html,
      click(e) {
        const s = e.target.closest('[data-suit]'); if (s && st.sel !== null) { const id = st.sel; st.sel = null; st.extra = null; return ctx.move({ type: 'play', cardId: id, suit: s.dataset.suit }); }
        const c = e.target.closest('.fc-hand [data-card]');
        const go = (id) => { const card = v.hand.find((x) => x.id === id); if (card.r === 8) { st.extra = 'suit'; return ctx.redraw(); } st.sel = null; return ctx.move({ type: 'play', cardId: id }); };
        if (c) { const id = Number(c.dataset.card); if (st.sel === id && my && play.has(id)) return go(id); st.sel = st.sel === id ? null : id; st.extra = null; return ctx.redraw(); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'draw') ctx.move({ type: 'draw' }); else if (a === 'play' && st.sel !== null) go(st.sel);
      },
    });
    K.wireSheet(root, ctx, sheet);
  };

  // ---------- Go Fish ----------
  S['go-fish'] = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const others = ctx.othersAt(v.players).filter((p) => v.handCounts[p] > 0);
    if (st.extra === null && others.length === 1) st.extra = others[0];
    const ranks = [...new Set(v.hand.map((c) => c.r))].sort((a, b) => a - b);
    const L = v.last;
    const lastLine = L ? `${K.who(ctx, L.player)} asked ${L.from === me ? 'you' : esc(L.from)} for ${rankName(L.rank)}s: ${L.got ? `got ${L.got}` : `go fish${L.lucky ? ', and drew one!' : '.'}`}` : '';
    const status = !active ? ctx.resultLine(v, (p) => v.books[p].length) : !my ? `Waiting on ${esc(v.turn)}.` : st.sel === null ? 'Your turn. Tap a card to ask for that rank.' : `Ask ${st.extra ? esc(st.extra) : 'someone'} for ${rankName(st.sel)}s?`;
    frame(root, g, ctx, {
      key: 'gf', title: 'Go Fish', right: `${v.pileCount} in the pond`, go: my, status,
      scores: seatsRow(ctx, v, (p) => `${v.books[p].length}📚`, (p) => `${v.handCounts[p]} cards`),
      top: lastLine ? `<p class="rk-hint">${lastLine}</p>` : '',
      middle: `${my && st.sel !== null && others.length > 1 ? `<div class="group">${others.map((p) => `<button class="btn ${st.extra === p ? 'primary' : ''}" data-from="${esc(p)}">Ask ${esc(p)}</button>`).join('')}</div>` : ''}
        <div class="gf-books">${v.books[me] && v.books[me].length ? `Your books: ${v.books[me].map(rankName).join(', ')}` : ''}</div>`,
      hand: sortHand(v.hand).sort((a, b) => a.r - b.r).map((c) => K.card(c, { button: true, selected: st.sel === c.r, glow: c.id === v.drawnId })).join(''),
      actions: `<div class="group"><button class="btn primary" data-act="ask" ${my && st.sel !== null && st.extra ? '' : 'disabled'}>Ask${st.sel !== null ? ` for ${rankName(st.sel)}s` : ''}</button></div>`,
      rules: ['Ask anyone for a rank you already hold. If they have any, they give you all of them and you go again.', 'If not, go fish: draw a card. Draw the rank you asked for and you go again.', 'Four of a kind is a book, laid down right away. When all 13 books are down, most books wins.'],
      click(e) {
        const c = e.target.closest('.fc-hand [data-card]'); if (c && my) { const r = v.hand.find((x) => x.id === Number(c.dataset.card)).r; st.sel = st.sel === r ? null : r; return ctx.redraw(); }
        const f = e.target.closest('[data-from]'); if (f) { st.extra = f.dataset.from; return ctx.redraw(); }
        if (e.target.closest('[data-act="ask"]') && st.sel !== null && st.extra) ctx.move({ type: 'ask', from: st.extra, rank: st.sel });
        void ranks;
      },
    });
  };

  // ---------- War ----------
  S.war = (root, g, ctx) => {
    const v = g.view; const { esc, me } = ctx; const active = v.status === 'active';
    const opp = v.players.find((p) => p !== me);
    const L = v.last;
    const battle = L ? L.shown.map(([a, b], i) => `<div class="war-pair">${K.card(v.players[0] === me ? a : b, {})}<small>${i ? 'war!' : 'vs'}</small>${K.card(v.players[0] === me ? b : a, {})}</div>`).join('') : '';
    const status = !active ? ctx.resultLine(v, (p) => v.counts[p]) : v.flipped[me] ? `Waiting on ${esc(opp)} to flip.` : L ? `${K.who(ctx, L.winner)} took ${L.won} cards${L.wars ? ` (${L.wars} war${L.wars > 1 ? 's' : ''})` : ''}. Flip again.` : 'Flip your top card.';
    frame(root, g, ctx, {
      key: 'war', title: `War · round ${v.round}`, go: active && !v.flipped[me], status,
      scores: seatsRow(ctx, v, (p) => v.counts[p], () => 'cards'),
      middle: `<div class="war-table"><div><small>${esc(opp)}</small>${backs(1)}</div>${battle || '<p class="rk-hint">Higher card takes both. Ties mean war.</p>'}<div><small>You</small>${backs(1)}</div></div>`,
      actions: `<div class="group"><button class="btn primary" data-act="flip" ${active && !v.flipped[me] ? '' : 'disabled'}>Flip</button></div>`,
      rules: ['Each round you both flip your top card. The higher card takes both (aces high).', 'A tie is war: each puts three cards face down and one up; the higher up-card takes the lot.', 'Win all the cards. After 300 rounds, whoever has more wins.'],
      click(e) { if (e.target.closest('[data-act="flip"]')) ctx.move({ type: 'flip' }); },
    });
  };

  // ---------- Old Maid ----------
  S['old-maid'] = (root, g, ctx) => {
    const v = g.view; const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const status = !active ? (v.loser === me ? 'You got stuck with the Old Maid!' : `${esc(v.loser)} got stuck with the Old Maid. You're safe!`) : !my ? `Waiting on ${esc(v.turn)}.` : `Pick a card from ${esc(v.from)}'s hand.`;
    const fromHand = my ? `<div class="om-from"><small>${esc(v.from)}'s cards</small><div>${Array.from({ length: v.handCounts[v.from] }, (_, i) => `<button class="card back om-pick" data-i="${i}" aria-label="Card ${i + 1}"></button>`).join('')}</div></div>` : '';
    frame(root, g, ctx, {
      key: 'om', title: 'Old Maid', go: my, status,
      scores: seatsRow(ctx, v, (p) => (v.out.includes(p) ? '✓' : v.handCounts[p]), (p) => (v.out.includes(p) ? 'safe' : 'cards')),
      top: v.last && v.last.player !== me ? `<p class="rk-hint">${esc(v.last.player)} took a card from ${v.last.from === me ? 'you' : esc(v.last.from)}${v.last.paired ? ' and made a pair' : ''}.</p>` : '',
      middle: fromHand,
      hand: sortHand(v.hand).sort((a, b) => a.r - b.r).map((c) => K.card(c, { glow: v.last && v.last.cardId === c.id && v.last.player === me })).join(''),
      rules: ['One queen is taken out of the deck, so one queen has no partner: the Old Maid.', 'Throw away pairs. On your turn take one card, unseen, from the player on your left, and pair it up if you can.', 'Run out of cards and you\'re safe. Whoever is left holding the Old Maid loses.'],
      click(e) { const b = e.target.closest('[data-i]'); if (b && my) ctx.move({ type: 'take', index: Number(b.dataset.i) }); },
    });
  };

  for (const [t, render] of Object.entries(S)) GameUI[t] = { render };
  window.ClassicCards = { S, st, frame, seatsRow, sortHand, rankName, backs, fresh };
})();
