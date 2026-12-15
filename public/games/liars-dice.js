'use strict';
// Liar's Dice table.
(() => {
  const K = Kit;
  let qty = null;
  let face = null;
  let forKey = null;

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    const key = `${g.id}:${v.roundNo}:${v.bids.length}`;
    const higher = (q, f) => !v.bid || q > v.bid.qty || (q === v.bid.qty && f > v.bid.face);
    if (forKey !== key) {
      forKey = key;
      qty = v.bid ? v.bid.qty : 1;
      face = v.bid ? v.bid.face : 2;
      if (!higher(qty, face)) { if (face < 6) face++; else { qty++; face = 2; } }
    }
    const ok = higher(qty, face);

    let status;
    if (!active) status = v.winners.includes(me) ? 'You win! Last one with dice.' : `${esc(ctx.listNames(v.winners))} wins.`;
    else if (!v.counts[me]) status = `You're out. Watching ${esc(them)}.`;
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else status = v.bid ? `${K.who(ctx, v.bid.player)} bid ${v.bid.qty} × ${v.bid.face}s. Raise it, or call liar.` : 'You open the bidding.';

    const rv = v.reveal;
    const revealHtml = rv ? `<div class="ld-reveal"><p><b>${K.who(ctx, rv.caller)}</b> called liar on ${K.who(ctx, rv.bid.player)}'s ${rv.bid.qty} × ${rv.bid.face}s. There were <b>${rv.actual}</b>. ${K.who(ctx, rv.loser)} lost a die.</p>
      ${Object.entries(rv.cups).map(([p, cup]) => `<div class="ld-cup"><small>${esc(p === me ? 'You' : p)}</small>${cup.map((d) => K.die(d, 0, { small: true, cls: d === rv.bid.face || d === 1 ? 'count' : 'dull' })).join('')}</div>`).join('')}</div>` : '';

    root.innerHTML = `<section class="fd ld">
      <header class="fc-top"><span class="fc-round">Liar's Dice · round ${v.roundNo} · ${v.total} dice on the table</span></header>
      ${K.scores(ctx, v, (p) => `${v.counts[p]}🎲`)}
      ${revealHtml}
      ${v.bid ? `<p class="ld-bid">Current bid: <b>${v.bid.qty} × ${K.die(v.bid.face, 0, { small: true })}</b> by ${esc(v.bid.player === me ? 'you' : v.bid.player)}</p>` : ''}
      <div class="ld-mine"><small>Your cup (1s are wild)</small><div class="fd-dice">${v.cup.map((d) => K.die(d, 0)).join('') || '<p class="rk-hint">No dice left.</p>'}</div></div>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      ${myTurn ? `<div class="ld-pick">
          <div class="stepper"><button data-q="-1" aria-label="Fewer">−</button><b aria-live="polite">${qty}</b><button data-q="1" aria-label="More" ${qty < v.total ? '' : 'disabled'}>+</button></div>
          <span>×</span>
          <div class="ld-faces">${[2, 3, 4, 5, 6].map((f) => `<button class="ld-face ${f === face ? 'on' : ''}" data-f="${f}" aria-label="${f}s">${K.die(f, 0, { small: true })}</button>`).join('')}</div>
        </div>
        <div class="fc-actions"><div class="group"><button class="btn primary" data-act="bid" ${ok ? '' : 'disabled'}>Bid ${qty} × ${face}s</button>${v.bid ? '<button class="btn danger-btn" data-act="liar">Liar!</button>' : ''}</div></div>` : active ? '' : K.backToGames}
      ${v.bids.length ? `<p class="rk-hint">This round: ${v.bids.map((b) => `${esc(b.player === me ? 'you' : b.player)} ${b.qty}×${b.face}`).join(' → ')}</p>` : ''}
      ${K.drawer(ctx, v, [
        'Everyone has five dice under a cup and sees only their own.',
        'Take turns bidding how many of one face are on the whole table, counting everyone\'s dice. 1s are wild: they count as any face, so you can\'t bid on 1s.',
        'Each bid must be more dice, or the same number of a higher face.',
        'Or call "Liar!" on the last bid. Everyone shows. If there are at least that many, the caller loses a die; if not, the bidder does. The loser starts the next round.',
        'Lose all five and you\'re out. Last one with dice wins.',
      ])}
    </section>`;
    K.wire(root, g, ctx, 'ld');
    root.querySelector('.ld').addEventListener('click', (e) => {
      const q = e.target.closest('[data-q]');
      if (q) { qty = Math.max(1, Math.min(v.total, qty + Number(q.dataset.q))); return ctx.redraw(); }
      const f = e.target.closest('[data-f]');
      if (f) { face = Number(f.dataset.f); return ctx.redraw(); }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'bid') ctx.move({ type: 'bid', qty, face });
      else if (act === 'liar') ctx.move({ type: 'liar' });
    });
  }
  GameUI['liars-dice'] = { render };
})();
