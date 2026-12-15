'use strict';
// Splendor table: the gem bank, patrons, three rows of cards, and everyone's gems and discounts.
(() => {
  const K = Kit;
  const NAMES = ['white', 'blue', 'green', 'red', 'black', 'gold'];
  const HEX = ['#f3f0e6', '#2f6fd6', '#2e9b47', '#d9332b', '#2b2731', '#f2b33d'];
  let take = [];
  let sel = null; // { tier, slot } | { reserved: i } | { tier, deck: true }
  let selFor = null;
  let give = [0, 0, 0, 0, 0, 0];

  const gem = (c, n, o = {}) => `<${o.btn ? 'button' : 'span'} class="gt-gem ${o.on ? 'on' : ''} ${o.small ? 'small' : ''}" style="--g:${HEX[c]}" ${o.btn ? `data-gem="${c}"` : ''} aria-label="${n} ${NAMES[c]}">${n}</${o.btn ? 'button' : 'span'}>`;
  const cardHtml = (c, o = {}) => (c.hidden ? `<div class="gt-card back t${c.tier}"><small>${['', 'I', 'II', 'III'][c.tier]}</small></div>`
    : `<${o.btn ? 'button' : 'div'} class="gt-card t${c.tier} ${o.sel ? 'sel' : ''} ${o.can ? 'can' : ''}" style="--g:${HEX[c.color]}" ${o.btn ? `data-tier="${o.tier}" data-slot="${o.slot}" ${o.reserved !== undefined ? `data-res="${o.reserved}"` : ''}` : ''}>
      <span class="gt-top"><b>${c.points || ''}</b><i class="gt-bonus"></i></span>
      <span class="gt-cost">${c.cost.map((n, col) => (n ? `<i style="--g:${HEX[col]};--t:${col ? '#fff' : '#17302f'}">${n}</i>` : '')).join('')}</span></${o.btn ? 'button' : 'div'}>`);

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    const m = v.me[me];
    const key = `${g.id}:${v.moveNo}:${v.phase}`;
    if (selFor !== key) { take = []; sel = null; give = [0, 0, 0, 0, 0, 0]; selFor = key; }
    const selCard = sel ? (sel.reserved !== undefined ? m.reserved[sel.reserved] : sel.deck ? null : v.table[sel.tier - 1][sel.slot]) : null;
    const selPrice = sel && v.prices ? (sel.reserved !== undefined ? v.prices.reserved[sel.reserved] : sel.deck ? null : v.prices.table[sel.tier - 1][sel.slot]) : null;
    const takeOk = (() => {
      if (!take.length) return false;
      if (take.length === 2 && take[0] === take[1]) return v.bank[take[0]] >= 4;
      const avail = [0, 1, 2, 3, 4].filter((c) => v.bank[c] > 0).length;
      return new Set(take).size === take.length && take.length === Math.min(3, avail);
    })();
    const held = m.gems.reduce((a, n) => a + n, 0);
    const giveN = give.reduce((a, n) => a + n, 0);

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.me[p].points);
    else if (!myTurn) status = `Waiting on ${esc(them)}.${v.lastRound ? ' Last round!' : ''}`;
    else if (v.phase === 'return') status = `You have ${held} gems. Tap ${held - 10 - giveN} more to give back (down to 10).`;
    else if (take.length) status = takeOk ? `Take ${take.map((c) => NAMES[c]).join(', ')}?` : 'Three different colors, or two of one color from a pile of 4 or more.';
    else if (sel) status = selCard ? (selPrice ? 'You can buy this, or reserve it.' : "You can't afford it yet. Reserve it?") : 'Reserve the top card of this deck, sight unseen?';
    else status = 'Your turn. Tap gems to take, or a card to buy or reserve.';

    const myRes = m.reserved.map((c, i) => cardHtml(c, { btn: myTurn && v.phase === 'play', reserved: i, sel: sel && sel.reserved === i, can: v.prices && v.prices.reserved[i] }));
    const playerBox = (p) => {
      const q = v.me[p];
      return `<div class="gt-player ${v.turn === p ? 'up' : ''}"><h3>${esc(p === me ? 'You' : ctx.label(p))} <b>${q.points}</b></h3>
        <div class="gt-row">${[0, 1, 2, 3, 4].map((c) => `<span class="gt-own" style="--g:${HEX[c]};--t:${c ? '#fff' : '#17302f'}"><i>${q.bonus[c]}</i>${q.gems[c]}</span>`).join('')}<span class="gt-own gold" style="--g:${HEX[5]}">${q.gems[5]}</span></div>
        ${p !== me && q.reserved.length ? `<small>${q.reserved.length} reserved</small>` : ''}${q.patrons.length ? ` <small>· ${q.patrons.length} patron${q.patrons.length > 1 ? 's' : ''}</small>` : ''}</div>`;
    };

    root.innerHTML = `<section class="fc std gt">
      <header class="fc-top"><span class="fc-round">Splendor · first to ${v.goal}${v.lastRound ? ' · last round' : ''}</span></header>
      <div class="gt-patrons">${v.patrons.map((pt) => `<div class="gt-patron"><b>3</b>${Object.entries(pt.need).map(([c, n]) => `<i style="--g:${HEX[c]};--t:${Number(c) ? '#fff' : '#17302f'}">${n}</i>`).join('')}</div>`).join('')}</div>
      ${[3, 2, 1].map((tier) => `<div class="gt-tier"><button class="gt-card back t${tier} ${sel && sel.deck && sel.tier === tier ? 'sel' : ''}" data-deck="${tier}" ${myTurn && v.phase === 'play' && v.deckCounts[tier - 1] ? '' : 'disabled'}><small>${['', 'I', 'II', 'III'][tier]}</small><span>${v.deckCounts[tier - 1]}</span></button>
        ${v.table[tier - 1].map((c, s) => (c ? cardHtml(c, { btn: myTurn && v.phase === 'play', tier, slot: s, sel: sel && sel.tier === tier && sel.slot === s && !sel.deck && sel.reserved === undefined, can: v.prices && v.prices.table[tier - 1][s] }) : '<div class="gt-card empty"></div>')).join('')}</div>`).join('')}
      <div class="gt-bank">${[0, 1, 2, 3, 4, 5].map((c) => gem(c, v.bank[c], { btn: myTurn && v.phase === 'play' && c < 5, on: take.includes(c) })).join('')}</div>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      ${myTurn && v.phase === 'return' ? `<div class="gt-bank">${[0, 1, 2, 3, 4, 5].map((c) => `<button class="gt-gem" style="--g:${HEX[c]}" data-give="${c}" ${m.gems[c] - give[c] > 0 ? '' : 'disabled'}>${m.gems[c] - give[c]}</button>`).join('')}</div>
        <div class="fc-actions"><div class="group"><button class="btn primary" data-act="give" ${held - giveN === 10 ? '' : 'disabled'}>Give back</button><button class="btn" data-act="reset">Start over</button></div></div>` : ''}
      ${myTurn && v.phase === 'play' && (take.length || sel) ? `<div class="fc-actions"><div class="group">
        ${take.length ? `<button class="btn primary" data-act="take" ${takeOk ? '' : 'disabled'}>Take gems</button>` : ''}
        ${sel && selCard ? `<button class="btn primary" data-act="buy" ${selPrice ? '' : 'disabled'}>Buy${selPrice && selPrice[5] ? ` (${selPrice[5]} gold)` : ''}</button>` : ''}
        ${sel && sel.reserved === undefined ? `<button class="btn" data-act="reserve" ${m.reserved.length < 3 ? '' : 'disabled'}>Reserve${v.bank[5] ? ' + gold' : ''}</button>` : ''}
        <button class="btn sm" data-act="clear">Cancel</button></div></div>` : ''}
      ${playerBox(me)}
      ${myRes.length ? `<div class="gt-reserved"><small>Your reserved cards</small>${myRes.join('')}</div>` : ''}
      <div class="gt-others">${ctx.othersAt(v.players).map(playerBox).join('')}</div>
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, [
        'On your turn: take three gems of different colors; or two of one color if that pile has 4 or more; or reserve a card (and take a gold, which is wild); or buy a card.',
        'Each card you own counts as a gem of its color forever: a permanent discount. Your discounts are the small numbers by your gems.',
        'Patrons (top) are worth 3 and visit whoever first owns enough cards in their colors.',
        'Hold no more than 10 gems. Keep up to 3 reserved cards; only you can buy them.',
        `Reach ${v.goal} points and the round finishes so everyone has had the same turns. Most points wins; fewest cards breaks a tie.`,
      ])}
    </section>`;
    K.wire(root, g, ctx, 'gt');
    root.querySelector('.gt').addEventListener('click', (e) => {
      const gm = e.target.closest('[data-gem]');
      if (gm && myTurn) {
        const c = Number(gm.dataset.gem);
        sel = null;
        if (take.length === 1 && take[0] === c && v.bank[c] >= 4) take = [c, c];
        else if (take.includes(c)) take = take.filter((x) => x !== c);
        else if (take.length < 3 && !(take.length === 2 && take[0] === take[1])) take = [...take, c];
        return ctx.redraw();
      }
      const card = e.target.closest('[data-slot]');
      if (card && myTurn) { take = []; sel = card.dataset.res !== undefined ? { reserved: Number(card.dataset.res) } : { tier: Number(card.dataset.tier), slot: Number(card.dataset.slot) }; return ctx.redraw(); }
      const dk = e.target.closest('[data-deck]');
      if (dk && myTurn) { take = []; sel = { tier: Number(dk.dataset.deck), deck: true }; return ctx.redraw(); }
      const gv = e.target.closest('[data-give]');
      if (gv) { const c = Number(gv.dataset.give); if (held - giveN > 10) give[c]++; return ctx.redraw(); }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'take') ctx.move({ type: 'take', colors: take });
      else if (act === 'buy') ctx.move(sel.reserved !== undefined ? { type: 'buy', reserved: sel.reserved } : { type: 'buy', tier: sel.tier, slot: sel.slot });
      else if (act === 'reserve') ctx.move({ type: 'reserve', tier: sel.tier, slot: sel.deck ? 'deck' : sel.slot });
      else if (act === 'clear') { take = []; sel = null; ctx.redraw(); }
      else if (act === 'give') ctx.move({ type: 'return', gems: give });
      else if (act === 'reset') { give = [0, 0, 0, 0, 0, 0]; ctx.redraw(); }
    });
  }
  GameUI['gem-trader'] = { render };
})();
