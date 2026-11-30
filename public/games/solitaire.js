'use strict';
// Klondike solitaire. Tap a card to send it to the best place it fits, or drag it there yourself.
(() => {
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const RED = { H: true, D: true };
  const rank = (r) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const label = (c) => `${{ 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' }[c.r] || c.r} of ${SUIT_NAME[c.s]}`;

  const cardHtml = (c, src) => `<${src ? 'button' : 'span'} class="card s-${c.s}" ${src ? `data-mv='${JSON.stringify(src)}'` : 'role="img"'} aria-label="${label(c)}"><span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span></${src ? 'button' : 'span'}>`;

  function render(root, g, ctx) {
    const v = g.view;
    const { store } = ctx;
    const active = v.status === 'active';
    const topOf = (i) => { const p = v.tableau[i]; return p.up.length ? p.up[p.up.length - 1] : null; };
    const fitsF = (c) => (v.foundations[c.s] ? v.foundations[c.s].r : 0) === c.r - 1;
    const fitsT = (i, c) => { const p = v.tableau[i]; const t = topOf(i); return p.down + p.up.length === 0 ? c.r === 13 : !!t && !!RED[t.s] !== !!RED[c.s] && t.r === c.r + 1; };
    // The cards a source refers to, bottom card first.
    const cardsOf = (src) => (src.pile === 'waste' ? v.waste.slice(-1) : src.pile === 'foundation' ? [v.foundations[src.suit]] : v.tableau[src.index].up.slice(-src.count));

    const wasteHtml = v.waste.map((c, i) => cardHtml(c, active && i === v.waste.length - 1 ? { pile: 'waste' } : null)).join('');
    const foundHtml = ['S', 'H', 'D', 'C'].map((s) => `<div class="sol-slot sol-found" data-found="${s}" aria-label="${SUIT_NAME[s]} foundation">${v.foundations[s] ? cardHtml(v.foundations[s], active ? { pile: 'foundation', suit: s } : null) : `<span class="card empty s-${s}"><span class="c-pip">${SUIT[s]}</span></span>`}</div>`).join('');
    const colHtml = (p, i) => `<div class="sol-col" data-col="${i}">${'<span class="card back"></span>'.repeat(p.down)}${p.up.map((c, k) => cardHtml(c, active ? { pile: 'tableau', index: i, count: p.up.length - k } : null)).join('') || (p.down ? '' : '<span class="card empty"></span>')}</div>`;

    root.innerHTML = `<section class="sol std">
      <header class="fc-top"><span class="fc-round">Solitaire, ${v.home} of 52 home, ${v.moves} moves</span></header>
      ${active ? '' : `<div class="fc-out" role="status"><strong>Solved!</strong><span>${v.moves} moves.</span></div>`}
      <div class="sol-top">
        <button class="sol-slot sol-stock" data-act="draw" ${active && (v.stockCount || v.wasteCount) ? '' : 'disabled'} aria-label="${v.stockCount ? `Stock, ${v.stockCount} cards. Draw one` : 'Turn the waste pile back over'}">${v.stockCount ? '<span class="card back"></span>' : `<span class="card empty"><span class="c-pip">${v.wasteCount ? '↻' : ''}</span></span>`}</button>
        <div class="sol-waste">${wasteHtml}</div>
        ${foundHtml}
      </div>
      <div class="sol-tableau">${v.tableau.map(colHtml).join('')}</div>
      <div class="fc-actions">
        <div class="group">
          <button class="btn" data-act="undo" ${active && v.canUndo ? '' : 'disabled'}>Undo</button>
          <button class="btn" data-act="auto" ${active ? '' : 'disabled'}>Send up what fits</button>
          <button class="btn" data-act="new">${active ? 'Give up and deal again' : 'Deal again'}</button>
        </div>
      </div>
      <details class="fc-more"><summary>How to play</summary>
        <ul class="fc-log">
          <li>Tap a card to send it to the best spot it fits, or drag it where you want it.</li>
          <li>Columns build down in alternating colors. Only a king can start an empty column.</li>
          <li>The four piles at the top right build up from the ace, one suit each. Get all 52 cards there to win.</li>
          <li>Tap the stock to turn over one card. When it runs out, tap it again to go back through.</li>
          <li>Only you can see this game. It doesn't count on the win/loss record.</li>
        </ul>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
    </section>`;

    const more = root.querySelector('.fc-more');
    more.open = store.get('sol-more-open', false);
    more.addEventListener('toggle', () => store.set('sol-more-open', more.open));
    const sec = root.querySelector('.sol');

    // Where a tap sends a card: foundation first, then a column with cards, then an empty column.
    function bestMove(src) {
      const cards = cardsOf(src);
      if (src.pile === 'foundation') return null;
      if (cards.length === 1 && fitsF(cards[0])) return { pile: 'foundation' };
      const cols = v.tableau.map((p, i) => i).filter((i) => !(src.pile === 'tableau' && src.index === i) && fitsT(i, cards[0]));
      const filled = cols.find((i) => v.tableau[i].down + v.tableau[i].up.length > 0);
      if (filled !== undefined) return { pile: 'tableau', index: filled };
      // Moving a king that already sits at the bottom of its column to another empty column does nothing useful.
      const pointless = src.pile === 'tableau' && v.tableau[src.index].down === 0 && v.tableau[src.index].up.length === src.count;
      return cols.length && !pointless ? { pile: 'tableau', index: cols[0] } : null;
    }
    function dropTarget(x, y, src) {
      const cards = cardsOf(src);
      for (const el of sec.querySelectorAll('.sol-found')) {
        const r = el.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top - 10 && y <= r.bottom + 10) return cards.length === 1 && src.pile !== 'foundation' && fitsF(cards[0]) ? { pile: 'foundation' } : null;
      }
      const area = sec.querySelector('.sol-tableau').getBoundingClientRect();
      if (y < area.top - 10) return null;
      for (const el of sec.querySelectorAll('.sol-col')) {
        const r = el.getBoundingClientRect();
        const i = Number(el.dataset.col);
        if (x >= r.left - 3 && x <= r.right + 3) return !(src.pile === 'tableau' && src.index === i) && fitsT(i, cards[0]) ? { pile: 'tableau', index: i } : null;
      }
      return null;
    }

    let drag = null;
    sec.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-mv]');
      if (!el || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const src = JSON.parse(el.dataset.mv);
      const els = [el];
      if (src.pile === 'tableau') for (let n = el.nextElementSibling; n; n = n.nextElementSibling) els.push(n);
      drag = { src, els, el, id: e.pointerId, x: e.clientX, y: e.clientY, moving: false };
    });
    sec.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moving) {
        if (Math.hypot(dx, dy) < 8) return;
        drag.moving = true;
        try { drag.el.setPointerCapture(drag.id); } catch {}
        drag.els.forEach((x) => x.classList.add('dragging'));
      }
      drag.els.forEach((x) => (x.style.transform = `translate(${dx}px, ${dy}px)`));
    });
    const finish = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      d.els.forEach((x) => { x.classList.remove('dragging'); x.style.transform = ''; });
      if (e.type === 'pointercancel') return;
      const to = d.moving ? dropTarget(e.clientX, e.clientY, d.src) : bestMove(d.src);
      if (to) ctx.move({ type: 'move', from: d.src, to });
      else if (!d.moving && d.src.pile !== 'foundation') ctx.toast('That card has nowhere to go right now.');
    };
    sec.addEventListener('pointerup', finish);
    sec.addEventListener('pointercancel', finish);

    sec.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'draw' || act === 'undo' || act === 'auto') return ctx.move({ type: act });
      if (act === 'delete') {
        if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = 'Really delete it? Tap again to confirm.'; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(ctx.me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
        return;
      }
      if (act === 'new') {
        if (active && !btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = 'Tap again to throw this game away'; return; }
        try {
          await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(ctx.me)}`);
          const made = await GameNight.api('POST', '/api/games', { type: 'solitaire', player: ctx.me });
          location.hash = `#/game/${made.id}`;
        } catch (err) { ctx.toast(err.message); }
      }
    });
  }

  GameUI.solitaire = { render };
})();
