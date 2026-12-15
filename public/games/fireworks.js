'use strict';
// Hanabi table: the five stacks, tokens, everyone else's cards (which you can see), and your own
// (which you can't, except for what you've been told).
(() => {
  const K = Kit;
  const COLORS = ['R', 'Y', 'G', 'B', 'W'];
  const NAME = { R: 'red', Y: 'yellow', G: 'green', B: 'blue', W: 'white' };
  let mineSel = null;
  let theirSel = null; // { p, id }

  const face = (c, o = {}) => `<${o.btn ? 'button' : 'span'} class="fw-card fw-${c.c}${o.sel ? ' sel' : ''}${o.glow ? ' glow' : ''}" ${o.btn ? `data-their="${o.p}" data-id="${c.id}"` : ''} aria-label="${NAME[c.c]} ${c.n}${c.hint && (c.hint.c || c.hint.n) ? ', they know some of this' : ''}"><b>${c.n}</b>${c.hint ? `<i class="fw-know">${c.hint.c ? '●' : ''}${c.hint.n ? c.hint.n : ''}</i>` : ''}</${o.btn ? 'button' : 'span'}>`;
  const hidden = (c, o = {}) => {
    const h = c.hint;
    const cls = h.c ? `fw-${h.c}` : 'fw-unk';
    const nots = [...h.notC.map((x) => NAME[x][0].toUpperCase()), ...h.notN].join(' ');
    return `<button class="fw-card mine ${cls}${o.sel ? ' sel' : ''}${o.glow ? ' glow' : ''}" data-mine="${c.id}" aria-label="Your card: ${h.c ? NAME[h.c] : 'unknown color'}, ${h.n || 'unknown number'}"><b>${h.n || '?'}</b>${nots ? `<i class="fw-not">not ${nots}</i>` : ''}</button>`;
  };

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    if (mineSel !== null && !v.hand.some((c) => c.id === mineSel)) mineSel = null;
    if (theirSel && !(v.hands[theirSel.p] || []).some((c) => c.id === theirSel.id)) theirSel = null;
    if (!myTurn) { mineSel = null; theirSel = null; }
    const glowIds = new Set(v.last && v.last.hint ? v.last.hint.ids : []);
    const tc = theirSel ? v.hands[theirSel.p].find((c) => c.id === theirSel.id) : null;

    let status;
    if (!active) status = v.final === 25 ? 'A perfect show: 25 of 25!' : `The show's over: ${v.final} of 25.`;
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (tc) status = `Tell ${esc(theirSel.p)} about this card's color or its number. Every matching card in their hand gets pointed out.`;
    else if (mineSel !== null) status = 'Play this card, or discard it?';
    else status = `Your turn. Tap one of your cards to play or discard it${v.hints ? ', or tap a teammate\'s card to give a hint' : ''}.`;
    const lastLine = v.last && v.last.player !== me ? (v.last.hint ? `${esc(v.last.player)} told ${v.last.hint.to === me ? 'you' : esc(v.last.hint.to)}: ${v.last.hint.ids.length === 1 ? 'this one is' : 'these are'} ${esc(v.last.hint.what)} (glowing).`
      : v.last.play ? `${esc(v.last.player)} played a ${NAME[v.last.play.c]} ${v.last.play.n}${v.last.play.ok ? '.' : ': it didn\'t fit!'}` : `${esc(v.last.player)} discarded a ${NAME[v.last.discard.c]} ${v.last.discard.n}.`) : '';

    const discards = COLORS.map((c) => `<span class="fw-dline"><i class="fw-dot fw-${c}"></i>${v.discards.filter((d) => d.c === c).map((d) => d.n).sort().join(' ') || '—'}</span>`).join('');
    root.innerHTML = `<section class="fc std fw">
      <header class="fc-top"><span class="fc-round">Hanabi · score ${v.score} of 25</span><span>${v.deckCount} in the deck${v.finalTurns !== null ? ' · last turns' : ''}</span></header>
      <div class="fw-stacks">${COLORS.map((c) => `<div class="fw-stack fw-${c}"><b>${v.stacks[c] || ''}</b><small>${NAME[c]}</small></div>`).join('')}</div>
      <div class="fw-tokens"><span title="Hint tokens">${Array.from({ length: v.maxHints }, (_, i) => `<i class="fw-hint ${i < v.hints ? 'on' : ''}"></i>`).join('')}</span><span title="Fuses left">${Array.from({ length: 3 }, (_, i) => `<i class="fw-fuse ${i < v.fuses ? 'on' : ''}">✹</i>`).join('')}</span></div>
      ${lastLine ? `<p class="rk-hint">${lastLine}</p>` : ''}
      ${ctx.othersAt(v.players).map((p) => `<div class="fw-hand"><h3 class="${v.turn === p ? 'up' : ''}">${esc(ctx.label(p))}</h3><div class="fw-cards">${v.hands[p].map((c) => face(c, { btn: myTurn && v.hints > 0, p: esc(p), sel: theirSel && theirSel.id === c.id, glow: glowIds.has(c.id) })).join('')}</div></div>`).join('')}
      ${tc ? `<div class="fc-actions"><div class="group"><button class="btn fw-btn fw-${tc.c}" data-hint="color">Tell ${esc(theirSel.p)}: ${NAME[tc.c]}</button><button class="btn" data-hint="number">Tell ${esc(theirSel.p)}: ${tc.n}s</button><button class="btn sm" data-act="cancel">Cancel</button></div></div>` : ''}
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      <div class="fw-hand mine"><h3>Your cards (newest on the left)</h3><div class="fw-cards">${v.hand.map((c) => hidden(c, { sel: mineSel === c.id, glow: glowIds.has(c.id) })).join('')}</div></div>
      ${mineSel !== null ? `<div class="fc-actions"><div class="group"><button class="btn primary" data-act="play">Play it</button><button class="btn" data-act="discard" ${v.hints < v.maxHints ? '' : 'disabled'}>Discard it</button><button class="btn sm" data-act="cancel">Cancel</button></div></div>` : ''}
      ${active ? '' : K.backToGames}
      <details class="fw-discards"><summary>Discarded and misplayed</summary><div>${discards}</div></details>
      ${K.drawer(ctx, v, [
        'A team game: everyone wins or loses together. You can see everyone\'s cards except your own.',
        'Build each color up from 1 to 5. Each color has three 1s, two each of 2, 3 and 4, and just one 5, so be careful what you throw away.',
        'On your turn: give a hint (costs a blue token) pointing out every card of one color or one number in a teammate\'s hand; or discard a card (gets a token back); or play a card. A card that doesn\'t fit burns a fuse. Three and it\'s over.',
        'Finishing a color with its 5 earns a token back. When the deck runs out, everyone gets one more turn. Score: the total of the stacks, out of 25.',
        'Claude\'s habits: its hints mostly point at cards you can play now (or a 5 you shouldn\'t throw away); it discards its oldest card nobody has hinted.',
      ])}
    </section>`;
    K.wire(root, g, ctx, 'fw');
    root.querySelector('.fw').addEventListener('click', (e) => {
      const m = e.target.closest('[data-mine]');
      if (m && myTurn) { const id = Number(m.dataset.mine); mineSel = mineSel === id ? null : id; theirSel = null; return ctx.redraw(); }
      const t = e.target.closest('[data-their]');
      if (t && myTurn) { const id = Number(t.dataset.id); theirSel = theirSel && theirSel.id === id ? null : { p: t.dataset.their, id }; mineSel = null; return ctx.redraw(); }
      const h = e.target.closest('[data-hint]');
      if (h && tc) { const p = theirSel.p; theirSel = null; return ctx.move(h.dataset.hint === 'color' ? { type: 'hint', to: p, color: tc.c } : { type: 'hint', to: p, number: tc.n }); }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'cancel') { mineSel = null; theirSel = null; ctx.redraw(); }
      else if (act === 'play' || act === 'discard') { const id = mineSel; mineSel = null; ctx.move({ type: act, cardId: id }); }
    });
  }
  GameUI.fireworks = { render };
})();
