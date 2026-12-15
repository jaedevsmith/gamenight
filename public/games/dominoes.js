'use strict';
// Dominoes table: the line of play, your tiles, and the ends to play on.
(() => {
  const K = Kit;
  let sel = null;
  const half = (n) => `<i class="pip-${n}">${n}</i>`;
  const dom = (a, b, o = {}) => {
    const cls = `dom${a === b ? ' double' : ''}${o.selected ? ' selected' : ''}${o.dim ? ' dim' : ''}${o.fresh ? ' do-fresh' : ''}${o.drawn ? ' just-drawn' : ''}`;
    return o.id !== undefined ? `<button class="${cls}" data-tile="${o.id}" aria-pressed="${!!o.selected}" aria-label="${a} and ${b}">${half(a)}${half(b)}</button>` : `<span class="${cls}" role="img" aria-label="${a} and ${b}">${half(a)}${half(b)}</span>`;
  };

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    const playable = v.playable || {};
    const canPlay = Object.keys(playable).length > 0;
    if (sel !== null && !v.hand.some((t) => t.id === sel)) sel = null;
    const sides = sel !== null ? playable[sel] || [] : [];

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (!v.line.length) status = 'You set the first tile: tap the glowing one.';
    else if (!canPlay) status = v.boneyardCount ? `Nothing fits ${v.ends.join(' or ')}. Draw a tile.` : 'Nothing fits and the boneyard is empty. Pass.';
    else if (sel === null) status = `Your turn. The ends are ${v.ends[0]} and ${v.ends[1]}. Tap a tile${v.drew ? ' (you drew until one fit)' : ''}.`;
    else status = sides.length > 1 ? 'Play it on the left end or the right end?' : sides.length ? 'Tap it again, or tap the end, to play it.' : "That tile doesn't fit.";

    const lastId = v.last ? v.last.tile : null;
    const lineHtml = v.line.length ? v.line.map((q) => dom(q.a, q.b, { fresh: q.tile.id === lastId })).join('') : '<p class="rk-hint">The line starts here.</p>';
    const endBtn = (side) => (myTurn && sides.includes(side) && v.line.length ? `<button class="btn sm primary do-end" data-side="${side}">Play ${side === 'left' ? `on the ${v.ends[0]} end (left)` : `on the ${v.ends[1]} end (right)`}</button>` : '');

    const sheet = K.roundSheet(ctx, g, 'do', (h) => `Round ${h.round + 1}`, (h) => `<p class="sub">${h.how === 'out' ? `${esc(h.winner)} went out.` : h.winner ? `Blocked. ${esc(h.winner)} had the lightest hand.` : 'Blocked, tied for lightest. No score.'}</p>
      ${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">${h.results[p].left} pips left · total ${h.results[p].total}</p></div>`).join('')}`);

    root.innerHTML = `<section class="fc std do">
      <header class="fc-top"><span class="fc-round">${v.rules.f3 ? 'Fives and Threes' : 'Dominoes'} · round ${v.roundNo + 1} · to ${v.rules.target}${v.rules.fives ? ' · All Fives' : ''}</span><span>${v.boneyardCount} in the boneyard</span></header>
      ${K.scores(ctx, v, (p) => v.scores[p], { note: (p) => `${v.handCounts[p]} tile${v.handCounts[p] === 1 ? '' : 's'}` })}
      <div class="fc-table">
        ${ctx.oppsHtml(v, { back: 'tile' })}
        <div class="do-line" aria-label="The line of play">${lineHtml}</div>
        ${(v.rules.fives || v.rules.f3) && v.line.length ? `<p class="rk-hint">Ends add up to ${v.endCount}${v.rules.f3 ? ((v.endCount % 5 === 0 || v.endCount % 3 === 0) ? ' — scores!' : '') : v.endCount % 5 === 0 ? ' — scores!' : ''}.${v.last && v.last.scored ? ` ${K.who(ctx, v.last.player)} scored ${v.last.scored}.` : ''}</p>` : ''}
        <div class="group do-ends">${endBtn('left')}${endBtn('right')}</div>
        <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
        <div class="mt-tiles do-hand">${v.hand.map((t) => dom(t.a, t.b, { id: t.id, selected: sel === t.id, dim: myTurn && !playable[t.id], drawn: t.id === v.opener })).join('')}</div>
        ${active ? `<div class="fc-actions"><div class="group"><button class="btn ${myTurn && !canPlay ? 'primary' : ''}" data-act="draw" ${myTurn && !canPlay ? '' : 'disabled'}>${v.boneyardCount ? 'Draw a tile' : 'Pass'}</button></div></div>` : K.backToGames}
      </div>
      ${K.drawer(ctx, v, [
        'Match a tile to either end of the line. Doubles go in line like any other tile.',
        'Nothing fits? Draw from the boneyard until something does. When it\'s empty, you pass.',
        'Go out first and you score every pip left in the other hands. If nobody can play, the lightest hand scores the others\' pips less its own.',
        v.rules.f3 ? 'Fives and Threes: whenever the two ends add up to a multiple of 5 or 3 (a double on an end counts both halves), you score a point per five and a point per three — 15 scores 8. Going out scores a point per five pips left in the other hands. First to 61.' : v.rules.fives ? 'All Fives: whenever the two ends add up to 5, 10, 15 or 20 (a double on an end counts both halves), you score that many on the spot. Round scores round to the nearest 5.' : 'All Fives scoring is off in this game.',
        `First to ${v.rules.target} wins.`,
      ])}
      ${sheet.html}
    </section>`;
    K.wire(root, g, ctx, 'do');
    K.wireSheet(root, ctx, sheet);
    const line = root.querySelector('.do-line');
    if (line) line.scrollLeft = line.scrollWidth;

    root.querySelector('.do').addEventListener('click', (e) => {
      const tile = e.target.closest('[data-tile]');
      if (tile) {
        const id = Number(tile.dataset.tile);
        const ok = playable[id] || [];
        if (sel === id && myTurn && ok.length === 1) { sel = null; return ctx.move({ type: 'play', tileId: id, side: ok[0] }); }
        sel = sel === id ? null : id;
        if (myTurn && !ok.length) ctx.toast("That one doesn't fit.");
        return ctx.redraw();
      }
      const side = e.target.closest('[data-side]');
      if (side && sel !== null) { const id = sel; sel = null; return ctx.move({ type: 'play', tileId: id, side: side.dataset.side }); }
      if (e.target.closest('[data-act="draw"]')) ctx.move({ type: 'draw' });
    });
  }
  GameUI.dominoes = { render };
  GameUI['fives-and-threes'] = { render };
})();
