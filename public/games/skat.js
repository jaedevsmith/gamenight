'use strict';
// Screen: Skat.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const GN = { C: '♣ Clubs (12)', S: '♠ Spades (11)', H: '♥ Hearts (10)', D: '♦ Diamonds (9)', G: 'Grand (24)', N: 'Null (23 / 35 hand)' };
  const SO = { C: 0, S: 1, H: 2, D: 3 };
  const RO = [14, 10, 13, 12, 9, 8, 7];
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const who = (q) => esc(q === me ? 'You' : q);
    const legal = new Set(v.legal);
    const hand = [...v.hand, ...(v.skat || [])].filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i).sort((a, b) => (a.r === 11 ? -10 + SO[a.s] : SO[a.s] * 10 + RO.indexOf(a.r)) - (b.r === 11 ? -10 + SO[b.s] : SO[b.s] * 10 + RO.indexOf(b.r)));
    const sel = st.multi;
    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (v.phase === 'bid') status = !my ? `Waiting on ${esc(v.turn)}.` : v.stage === 3 ? 'Both others passed. Play at 18, or throw the cards in?' : v.speaker === me ? `Call ${v.nextBid} to ${who(v.listener)}, or pass.` : `${who(v.speaker)} says ${v.bid}. Hold (yes) or pass?`;
    else if (v.phase === 'skat') status = my ? `You're the declarer at ${v.bid}. Pick up the skat, or play hand (worth more)?` : `Waiting on ${esc(v.turn)}.`;
    else if (v.phase === 'discard') status = 'Put two cards back in the skat (their points still count for you).';
    else if (v.phase === 'game') status = my ? `Name your game (it has to be worth at least ${v.bid}).` : `Waiting on ${esc(v.turn)} to name the game.`;
    else status = !my ? `Waiting on ${esc(v.turn)}.` : v.trick.length ? 'Follow suit if you can (jacks are trumps).' : 'Your lead.';
    const showing = v.trick.length ? v.trick : v.lastTrick ? v.lastTrick.cards : [];
    const trickHtml = v.phase === 'play' ? `<div class="sp-trick seats-3">${v.players.map((q) => { const t = showing.find((x) => x.p === q); return `<div class="sp-slot"><small>${who(q)}</small>${t ? K.card(t.card, {}) : '<span class="card empty"></span>'}</div>`; }).join('')}</div>${!v.trick.length && v.lastTrick ? `<p class="sp-took">${who(v.lastTrick.winner)} took that trick.</p>` : ''}` : '';
    let actions = '';
    if (my && v.phase === 'bid') actions = v.stage === 3 ? '<div class="group"><button class="btn primary" data-a="play18">Play at 18</button><button class="btn" data-a="pass">Throw in</button></div>' : v.speaker === me ? `<div class="group"><button class="btn primary" data-a="bid">${v.nextBid}</button><button class="btn" data-a="pass">Pass</button></div>` : '<div class="group"><button class="btn primary" data-a="hold">Yes</button><button class="btn" data-a="pass">Pass</button></div>';
    else if (my && v.phase === 'skat') actions = '<div class="group"><button class="btn primary" data-a="pickup">Pick up the skat</button><button class="btn" data-a="hand">Play hand</button></div>';
    else if (my && v.phase === 'discard') actions = `<div class="group"><button class="btn primary" data-a="discard" ${sel.length === 2 ? '' : 'disabled'}>Put these back</button></div>`;
    else if (my && v.phase === 'game') actions = `<div class="group sk-games">${['C', 'S', 'H', 'D', 'G', 'N'].map((x) => `<button class="btn" data-game="${x}">${GN[x]}</button>`).join('')}</div>`;
    const gname = v.game ? (v.game === 'G' ? 'Grand' : v.game === 'N' ? 'Null' : `${K.SUIT[v.game]} trump`) : '';
    const sheet = K.roundSheet(ctx, g, 'sk', (h) => `Round ${h.round + 1}`, (h) => `<p class="sub">${esc(h.note)}</p>${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>${h.results[p].points >= 0 ? '+' : ''}${h.results[p].points}</span></h3><p class="sub">Total ${h.results[p].total}</p></div>`).join('')}`);
    frame(root, g, ctx, {
      key: 'sk', title: `Skat · round ${Math.min(v.round + 1, Number(v.rules.rounds))} of ${v.rules.rounds}`, right: v.declarer ? `${esc(v.declarer)} · ${v.bid}${gname ? ` · ${gname}` : ''}${v.playHand ? ' hand' : ''}` : v.bid ? `bid ${v.bid}` : '', go: my, status,
      scores: K.scores(ctx, v, (p) => v.scores[p], { dealer: v.dealer, note: (p) => (v.declarer ? (p === v.declarer ? `declarer · ${v.cardPoints[p]} pts` : `defender · ${v.cardPoints[p]} pts`) : '') }),
      top: trickHtml,
      hand: hand.map((c) => K.card(c, { button: my && (v.phase === 'play' || v.phase === 'discard'), selected: v.phase === 'discard' ? sel.includes(c.id) : st.sel === c.id, dim: my && v.phase === 'play' && !legal.has(c.id), glow: v.skat && v.skat.some((x) => x.id === c.id) })).join(''),
      actions,
      rules: ['Three players, 32 cards (7 to ace). Ten each, two face down: the skat.', 'Bidding uses game values (18, 20, 22, 23, 24, 27 ...). Middlehand calls to forehand, who says yes or passes; then the dealer calls to whoever is left. The winner is the declarer and plays alone.', 'The declarer picks up the skat and puts two back, or plays hand (+1). Then names the game: a suit (♦9 ♥10 ♠11 ♣12) or grand (24), where the jacks (♣♠♥♦) are the top trumps; or null (23, hand 35), where you must lose every trick.', 'Value = base × (matadors + 1, plus 1 each for hand, schneider and schwarz). Matadors are the unbroken run of top trumps from the ♣ jack you have (or are missing). If the value is less than the bid, it\'s lost.', 'Card points: ace 11, ten 10, king 4, queen 3, jack 2. The declarer needs 61 of 120. Win: +value. Lose: −2 × value.'],
      sheet: sheet.html,
      click(e) {
        if (!my) return;
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'bid') return ctx.move({ type: 'bid', bid: v.nextBid });
        if (a === 'discard') { const ids = sel; st.multi = []; return ctx.move({ type: 'discard', cardIds: ids }); }
        if (a) return ctx.move({ type: a });
        const gm = e.target.closest('[data-game]'); if (gm) return ctx.move({ type: 'game', game: gm.dataset.game });
        const c = e.target.closest('.fc-hand [data-card]'); if (!c) return;
        const id = Number(c.dataset.card);
        if (v.phase === 'discard') { st.multi = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id].slice(-2); return ctx.redraw(); }
        if (v.phase === 'play') { if (st.sel === id && legal.has(id)) { st.sel = null; return ctx.move({ type: 'play', cardId: id }); } st.sel = id; if (!legal.has(id)) ctx.toast('Follow suit if you can. Jacks count as trump.'); ctx.redraw(); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  GameUI.skat = { render };
})();
