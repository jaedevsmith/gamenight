'use strict';
// Sichuan Mahjong: your hand along the bottom (tap a tile twice to discard), everyone's melds and
// discards, and the claim buttons when someone throws a tile you can use.
(() => {
  const st = { sel: null, for: null };
  const SUIT = { D: ['●', 'mj-blue', 'dots'], B: ['竹', 'mj-green', 'bamboo'], C: ['萬', 'mj-red', 'characters'] };
  const tile = (t, o = {}) => { if (t === '??') return '<span class="sc-t back"></span>'; const [sym, cls] = SUIT[t[0]]; return `<${o.btn ? 'button' : 'span'} class="sc-t ${o.cls || ''}" ${o.btn ? `data-t="${t}"` : ''}><b>${t[1]}</b><i class="${cls}">${sym}</i></${o.btn ? 'button' : 'span'}>`; };
  function render(root, g, ctx) {
    const v = g.view; const me = ctx.me; const esc = ctx.esc; const K = Kit;
    if (st.for !== `${g.id}:${v.moveNo}`) { st.for = `${g.id}:${v.moveNo}`; st.sel = null; }
    const active = v.status === 'active'; const myTurn = active && v.phase === 'turn' && v.current === me; const claimMine = v.claim && v.claim.mine.length;
    const nameOf = (p) => (p === me ? 'You' : esc(ctx.label ? ctx.label(p) : p));
    const seats = v.players.map((p) => { const x = v.seats[p]; return `<div class="sc-seat ${v.current === p ? 'turn' : ''}"><b>${nameOf(p)}</b> <small>${x.void ? (x.void === 'chosen' ? 'void chosen' : `void: ${SUIT[x.void][2]}`) : ''} · ${x.score >= 0 ? '+' : ''}${x.score}${x.won ? ` · won #${x.won.order} (${x.won.fan} fan)` : ` · ${x.count} tiles`}</small>
      <div class="sc-melds">${x.melds.map((m) => `<span class="sc-meld">${m.tiles.map((t) => tile(t)).join('')}</span>`).join('')}${x.hand && p !== me ? `<span class="sc-meld">${x.hand.map((t) => tile(t)).join('')}</span>` : ''}</div>
      <div class="sc-disc">${x.discards.map((t, i) => tile(t, { cls: v.claim && v.claim.from === p && i === x.discards.length - 1 ? 'hot' : '' })).join('')}</div></div>`; }).join('');
    const voidMust = v.void && v.hand.some((t) => t[0] === v.void);
    const hand = v.hand.map((t) => tile(t, { btn: true, cls: `${st.sel === t ? 'sel' : ''} ${t === v.drawn ? 'new' : ''} ${t[0] === v.void ? 'void' : ''}` })).join('');
    let act = ''; let status;
    if (v.phase === 'void' && !v.void && active) { status = 'Pick a suit to give up (you\'ll have to discard all of it before you can win).'; act = `<div class="ly-row">${Object.entries(SUIT).map(([k, [sym, cls, name]]) => `<button class="btn" data-void="${k}"><i class="${cls}">${sym}</i> ${name} (${v.hand.filter((t) => t[0] === k).length})</button>`).join('')}</div>`; }
    else if (claimMine) { status = `${nameOf(v.claim.from)} discarded ${tile(v.claim.tile)} — claim it?`; act = `<div class="ly-row">${v.claim.mine.map((o) => `<button class="btn primary" data-claim="${o}">${{ win: '🀄 Win!', pung: 'Pung', kong: 'Kong' }[o]}</button>`).join('')}<button class="btn" data-claim="pass">Pass</button></div>`; }
    else if (myTurn) { status = v.canWin ? 'You can win!' : voidMust ? 'Discard your void suit first.' : 'Your turn: tap a tile, then tap it again to discard.'; act = `<div class="ly-row">${v.canWin ? '<button class="btn primary" data-a="win">🀄 Win (self-drawn)</button>' : ''}${v.kongs.map((t) => `<button class="btn" data-kong="${t}">Kong ${tile(t)}</button>`).join('')}</div>`; }
    else status = !active ? `${v.winners.map(nameOf).join(' and ')} come${v.winners.length > 1 ? '' : 's'} out ahead.` : v.phase === 'void' ? 'Waiting for everyone to pick a void.' : v.phase === 'claim' ? 'Waiting on claims…' : `${nameOf(v.current)}'s turn.`;
    root.innerHTML = `<section class="fc std sc">
      <header class="fc-top"><span class="fc-round">Sichuan Mahjong</span><span>${v.wall} in the wall</span></header>
      <p class="fc-status ${myTurn || claimMine ? 'go' : ''}">${status}</p>
      ${act}
      <div class="sc-seats">${seats}</div>
      <div class="sc-hand">${hand}</div>
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['108 tiles: dots, bamboo and characters, 1–9, four of each. A winning hand is four sets (three of a kind or a run in one suit) and a pair — or seven pairs.', 'Pick a void suit at the start; you can\'t win while holding any of it. No chows: claim a discard only to pung, kong or win.', 'When someone wins, the rest play on until only one is left or the wall runs out.', 'Fan: 1 for a win, +1 all pungs, +2 one suit, +2 seven pairs, +1 per kong, +1 self-drawn. A win is worth 2^(fan−1): from the discarder, or from everyone still in on a self-draw.'])}
    </section>`;
    K.wire(root, g, ctx, 'sichuan');
    root.querySelector('.sc').addEventListener('click', (e) => {
      if (e.target.closest('.kit-more') || !active) return;
      const b = e.target.closest('[data-void],[data-claim],[data-a],[data-kong],[data-t]'); if (!b) return; const d = b.dataset;
      if (d.void) return ctx.move({ type: 'void', suit: d.void });
      if (d.claim) return ctx.move({ type: d.claim });
      if (d.a) return ctx.move({ type: 'win' });
      if (d.kong) return ctx.move({ type: 'kong', tile: d.kong });
      if (d.t && myTurn) { if (st.sel === d.t) { st.sel = null; return ctx.move({ type: 'discard', tile: d.t }); } st.sel = d.t; return ctx.redraw(); }
    });
  }
  GameUI['sichuan-mahjong'] = { render };
})();
