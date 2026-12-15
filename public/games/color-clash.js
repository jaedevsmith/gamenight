'use strict';
// UNO table.
(() => {
  const K = Kit;
  const NAME = { R: 'red', Y: 'yellow', G: 'green', B: 'blue' };
  const SYM = { skip: '⊘', rev: '⇄', draw2: '+2', wild: '★', wild4: '+4' };
  const label = (c) => `${c.c === 'W' ? '' : `${NAME[c.c]} `}${{ skip: 'Skip', rev: 'Reverse', draw2: 'Draw Two', wild: 'Wild', wild4: 'Wild Draw Four' }[c.v] ?? c.v}`;
  let sel = null;
  let wildFor = null; // card id waiting for a color

  const card = (c, o = {}) => {
    const sym = SYM[c.v] ?? c.v;
    const cls = `cc-card cc-${c.c}${o.selected ? ' selected' : ''}${o.dim ? ' dim' : ''}${o.fresh ? ' fresh' : ''}${o.big ? ' big' : ''}`;
    const inner = `<span class="cc-corner">${sym}</span><span class="cc-oval">${sym}</span>${c.c === 'W' ? '<span class="cc-wheel"></span>' : ''}`;
    return o.button ? `<button class="${cls}" data-card="${c.id}" aria-label="${label(c)}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${label(c)}">${inner}</span>`;
  };

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    const playable = new Set(v.playable);
    if (sel !== null && !v.hand.some((c) => c.id === sel)) sel = null;
    if (wildFor !== null && !playable.has(wildFor)) wildFor = null;
    const fresh = new Set(v.newCards || []);
    const ORDER = { R: 0, Y: 1, G: 2, B: 3, W: 4 };
    const rankOf = (c) => (typeof c.v === 'number' ? c.v : { skip: 10, rev: 11, draw2: 12, wild: 13, wild4: 14 }[c.v]);
    const sortMode = store.get('cc-sort', 'color');
    const hand = [...v.hand].sort((a, b) => (sortMode === 'color' ? ORDER[a.c] - ORDER[b.c] || rankOf(a) - rankOf(b) : rankOf(a) - rankOf(b) || ORDER[a.c] - ORDER[b.c]));

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (v.drawn !== null) status = 'You drew one that fits. Play it, or pass.';
    else if (!playable.size) status = `Nothing matches ${NAME[v.color]} or ${SYM[v.top.v] ?? v.top.v}. Draw a card.`;
    else status = 'Your turn. Tap a card, then tap it again to play it.';
    const lastLine = v.last && v.last.player !== me && v.last.card ? `${esc(v.last.player)} played ${label(v.last.card)}${v.last.card.c === 'W' ? `, picked ${NAME[v.last.color]}` : ''}${v.last.note ? ` (${esc(v.last.note)})` : ''}.` : v.last && v.last.player !== me && v.last.drew ? `${esc(v.last.player)} drew a card.` : '';

    const sheet = K.roundSheet(ctx, g, 'cc', (h) => `Hand ${h.hand + 1}`, (h) => `<p class="sub">${esc(h.winner)} went out.</p>${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">${h.results[p].left} cards left · total ${h.results[p].total}</p></div>`).join('')}`);

    root.innerHTML = `<section class="fc std cc">
      <header class="fc-top"><span class="fc-round">UNO${v.target ? ` · hand ${v.handNo + 1}, first to ${v.target}` : ''}</span><span>Play goes ${v.dir > 0 ? 'clockwise ↻' : 'counterclockwise ↺'}</span></header>
      ${v.target ? K.scores(ctx, v, (p) => v.scores[p], { note: (p) => `${v.handCounts[p]} cards` }) : ''}
      ${ctx.oppsHtml(v, { always: v.players.length > 2 })}
      <div class="cc-table">
        <button class="cc-pile" data-act="draw" ${myTurn && v.drawn === null ? '' : 'disabled'} aria-label="Draw a card"><span class="card back"></span><small>${v.pileCount}</small></button>
        ${card(v.top, { big: true })}
        <span class="cc-now cc-${v.color}" title="Color to match">${NAME[v.color]}</span>
      </div>
      ${lastLine ? `<p class="rk-hint">${lastLine}</p>` : ''}
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      <div class="cc-hand">${hand.map((c) => card(c, { button: true, selected: sel === c.id, dim: myTurn && !playable.has(c.id), fresh: fresh.has(c.id) })).join('')}</div>
      ${active ? `<div class="fc-actions"><div class="group"><button class="btn sm" data-act="sort-color">By color</button><button class="btn sm" data-act="sort-rank">By number</button></div>
        <div class="group">${v.drawn !== null && myTurn ? '<button class="btn" data-act="pass">Pass</button>' : `<button class="btn" data-act="draw" ${myTurn ? '' : 'disabled'}>Draw</button>`}<button class="btn primary" data-act="play" ${myTurn && sel !== null && playable.has(sel) ? '' : 'disabled'}>Play card</button></div></div>` : K.backToGames}
      ${wildFor !== null ? `<div class="overlay"><div class="sheet" role="dialog" aria-label="Pick a color"><h2>Pick a color</h2><div class="cc-colors">${['R', 'Y', 'G', 'B'].map((c) => `<button class="cc-pick cc-${c}" data-color="${c}">${NAME[c]}</button>`).join('')}</div><button class="btn" data-act="no-wild">Never mind</button></div></div>` : ''}
      ${K.drawer(ctx, v, [
        'Match the top card by color, number or symbol, or play a Wild and pick the color.',
        'Can\'t, or don\'t want to? Draw one. If it fits you can play it right away; otherwise your turn ends.',
        'Skip ⊘: the next player misses a turn. Reverse ⇄: play turns around (with two players, you go again). Draw Two +2 and Wild Draw Four +4: the next player draws and misses a turn.',
        'Down to one card? Tap-tap to let everyone know.',
        `Out of cards wins the hand and scores everyone else's cards: numbers at face value, action cards 20, wilds 50.${v.target ? ` First to ${v.target} wins.` : ' This game is one hand.'}`,
      ])}
      ${sheet.html}
    </section>`;
    K.wire(root, g, ctx, 'cc');
    K.wireSheet(root, ctx, sheet);

    const play = (id) => {
      const c = v.hand.find((x) => x.id === id);
      if (c.c === 'W') { wildFor = id; return ctx.redraw(); }
      sel = null;
      ctx.move({ type: 'play', cardId: id });
    };
    root.querySelector('.cc').addEventListener('click', (e) => {
      const el = e.target.closest('.cc-hand [data-card]');
      if (el) {
        const id = Number(el.dataset.card);
        if (sel === id && myTurn && playable.has(id)) return play(id);
        sel = sel === id ? null : id;
        if (myTurn && !playable.has(id)) ctx.toast(v.drawn !== null ? 'You can only play the card you drew.' : "That one doesn't match.");
        return ctx.redraw();
      }
      const col = e.target.closest('[data-color]');
      if (col && wildFor !== null) { const id = wildFor; wildFor = null; sel = null; return ctx.move({ type: 'play', cardId: id, color: col.dataset.color }); }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'draw') ctx.move({ type: 'draw' });
      else if (act === 'pass') ctx.move({ type: 'pass' });
      else if (act === 'play' && sel !== null) play(sel);
      else if (act === 'no-wild') { wildFor = null; ctx.redraw(); }
      else if (act === 'sort-color' || act === 'sort-rank') { store.set('cc-sort', act === 'sort-color' ? 'color' : 'rank'); ctx.redraw(); }
    });
  }
  GameUI['color-clash'] = { render };
})();
