'use strict';
// Shared bits for the newer game screens: playing cards, the "Rules and recent moves" drawer with the
// delete button, seat score chips, and the round-results sheet.
window.Kit = (() => {
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const rank = (r) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] || String(r));
  const cardName = (c) => `${{ 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' }[c.r] || c.r} of ${SUIT_NAME[c.s]}`;
  const short = (c) => `${rank(c.r)}${SUIT[c.s]}`;

  function card(c, o = {}) {
    const cls = `card s-${c.s}${o.selected ? ' selected' : ''}${o.small ? ' small' : ''}${o.dim ? ' dim' : ''}${o.glow ? ' sp-glow' : ''}${o.cls ? ` ${o.cls}` : ''}`;
    const inner = `<span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span>`;
    return o.button ? `<button class="${cls}" data-card="${c.id}" aria-pressed="${!!o.selected}" aria-label="${cardName(c)}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${cardName(c)}">${inner}</span>`;
  }

  // The fold-out drawer under every game: rules (list of HTML strings), recent moves and Delete.
  function drawer(ctx, v, rules, extra = '') {
    return `<details class="fc-more kit-more"><summary>Rules and recent moves</summary>
        <ul class="fc-log">${rules.map((r) => `<li>${r}</li>`).join('')}</ul>
        ${extra}
        <ol class="fc-log">${(v.log || []).map((l) => `<li>${ctx.esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-kit="delete">Delete this game</button>
      </details>`;
  }
  // Wires the drawer (remembers open/closed per game type) and the two-tap delete.
  function wire(root, g, ctx, key) {
    const more = root.querySelector('.kit-more');
    if (more) {
      more.open = ctx.store.get(`${key}-more-open`, false);
      more.addEventListener('toggle', () => ctx.store.set(`${key}-more-open`, more.open));
    }
    const del = root.querySelector('[data-kit="delete"]');
    if (del) del.addEventListener('click', async () => {
      if (!del.dataset.sure) { del.dataset.sure = '1'; del.textContent = `Really delete it for ${g.view.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
      try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(ctx.me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
    });
  }
  // Score chips across the top. note(p) adds a small second line.
  function scores(ctx, v, scoreOf, o = {}) {
    const { esc, me } = ctx;
    const up = o.up || v.waitingOn || [v.turn];
    return `<div class="fc-scores">${v.players.map((p) => `<div class="score ${up.includes(p) ? 'active' : ''}"><span>${esc(ctx.label ? ctx.label(p) : p)}${p === me ? ' (you)' : o.partner === p ? ' (partner)' : ''}${o.dealer === p ? ' · deals' : ''}${o.note ? `<br><small>${o.note(p)}</small>` : ''}</span><b>${scoreOf(p)}</b></div>`).join('')}</div>`;
  }
  // A results sheet shown once per finished round. history[i] is a round; body(h) returns its HTML.
  function roundSheet(ctx, g, key, title, body) {
    const v = g.view;
    const hist = v.history || [];
    const seenKey = `${key}-seen-${g.id}`;
    const seen = Math.min(ctx.store.get(seenKey, hist.length ? hist.length - 1 : 0), hist.length);
    if (seen >= hist.length) return { html: '', seenKey, seen };
    const h = hist[seen];
    const last = seen === hist.length - 1;
    return {
      seenKey, seen,
      html: `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="${ctx.esc(title(h))}">
        <h2>${ctx.esc(title(h))}</h2>${body(h)}
        <button class="btn primary" data-kit="seen">${last && v.status === 'finished' ? 'See final score' : 'Keep going'}</button></div></div>`,
    };
  }
  function wireSheet(root, ctx, sheet) {
    const b = root.querySelector('[data-kit="seen"]');
    if (b) b.addEventListener('click', () => { ctx.store.set(sheet.seenKey, sheet.seen + 1); ctx.redraw(); });
  }
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  // A die face. o.button makes it tappable with data-die=i; o.held marks it picked; o.small shrinks it.
  function die(n, i, o = {}) {
    const dots = Array.from({ length: 9 }, (_, k) => `<i class="${n && PIPS[n].includes(k) ? 'on' : ''}"></i>`).join('');
    const cls = `die${o.held ? ' held' : ''}${o.small ? ' small' : ''}${o.cls ? ` ${o.cls}` : ''}${n ? '' : ' blank'}`;
    return o.button ? `<button class="${cls}" data-die="${i}" aria-pressed="${!!o.held}" aria-label="${n}${o.held ? ', picked' : ''}">${dots}</button>` : `<span class="${cls}" role="img" aria-label="${n || 'hidden'}">${dots}</span>`;
  }
  const backToGames = '<div class="fc-actions"><div class="group"><a class="btn primary" href="#/">Back to all games</a></div></div>';
  const who = (ctx, p) => (p === ctx.me ? 'You' : ctx.esc(p));

  return { SUIT, SUIT_NAME, rank, cardName, short, card, die, drawer, wire, scores, roundSheet, wireSheet, backToGames, who };
})();
