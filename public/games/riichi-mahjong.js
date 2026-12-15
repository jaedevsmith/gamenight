'use strict';
// Riichi Mahjong: your hand (tap a tile twice to discard), the four seats with discards and melds,
// claim buttons, riichi, and the hand result with its yaku.
(() => {
  const st = { sel: null, riichi: false, for: null };
  const Z = { z1: ['東', ''], z2: ['南', ''], z3: ['西', ''], z4: ['北', ''], z5: ['白', 'mj-white'], z6: ['發', 'mj-green'], z7: ['中', 'mj-red'] };
  const S = { m: ['萬', 'mj-red'], p: ['●', 'mj-blue'], s: ['竹', 'mj-green'] };
  const tile = (t, o = {}) => { const inner = t[0] === 'z' ? `<i class="mj-big ${Z[t][1]}">${Z[t][0]}</i>` : `<b>${t[1]}</b><i class="${S[t[0]][1]}">${S[t[0]][0]}</i>`; return o.btn ? `<button class="sc-t ${o.cls || ''}" data-t="${t}">${inner}</button>` : `<span class="sc-t ${o.cls || ''}">${inner}</span>`; };
  const meldTiles = (m) => (m.kind === 'chi' ? [0, 1, 2].map((k) => `${m.t[0]}${Number(m.t[1]) + k}`) : Array(m.kind === 'kan' ? 4 : 3).fill(m.t));
  function render(root, g, ctx) {
    const v = g.view; const me = ctx.me; const esc = ctx.esc; const K = Kit;
    if (st.for !== `${g.id}:${v.moveNo}`) { st.for = `${g.id}:${v.moveNo}`; st.sel = null; }
    const active = v.status === 'active'; const myTurn = active && v.phase === 'turn' && v.current === me; const claimMine = v.claim && v.claim.mine.length;
    const nameOf = (p) => (p === me ? 'You' : esc(ctx.label ? ctx.label(p) : p));
    const seats = v.players.map((p) => { const x = v.seats[p]; return `<div class="sc-seat ${v.current === p && v.phase !== 'next' ? 'turn' : ''}"><b>${x.wind[0]} · ${nameOf(p)}</b> <small>${x.points.toLocaleString()}${x.riichi ? ' · 🔔 riichi' : ''} · ${x.count} tiles</small>
      <div class="sc-melds">${x.melds.map((m) => `<span class="sc-meld">${meldTiles(m).map((t) => tile(t)).join('')}</span>`).join('')}${x.hand && p !== me ? `<span class="sc-meld">${x.hand.map((t) => tile(t)).join('')}</span>` : ''}</div>
      <div class="sc-disc">${x.discards.map((t, i) => tile(t, { cls: v.claim && v.claim.from === p && i === x.discards.length - 1 ? 'hot' : '' })).join('')}</div></div>`; }).join('');
    const hand = v.hand.map((t) => tile(t, { btn: true, cls: `${st.sel === t ? 'sel' : ''} ${t === v.drawn ? 'new' : ''} ${st.riichi && !v.riichiOk.includes(t) ? 'dim' : ''}` })).join('');
    let act = ''; let status;
    const w = v.lastWin;
    if (v.phase === 'next') {
      status = w ? `${nameOf(w.winner)} won ${w.from ? `on ${nameOf(w.from)}'s discard` : 'by self-draw'}: ${w.points.toLocaleString()} points.` : `Draw. Ready: ${(v.lastDraw && v.lastDraw.tenpai.map(nameOf).join(', ')) || 'nobody'}.`;
      act = `${w ? `<div class="mo-act">${w.yaku.map(([n, h]) => `<span class="rm-y">${n} <b>${h}</b></span>`).join(' ')} · ${w.han} han ${w.fu} fu<div>${w.hand.map((t) => tile(t)).join('')}</div></div>` : ''}${v.ready.includes(me) ? '<p class="ly-note">Waiting for the others…</p>' : '<div class="ly-row"><button class="btn primary" data-a="ready">Next hand</button></div>'}`;
    } else if (claimMine) { status = `${nameOf(v.claim.from)} discarded ${tile(v.claim.tile)}.`; act = `<div class="ly-row">${v.claim.mine.map((o) => `<button class="btn primary" data-claim='${JSON.stringify(o)}'>${o.type === 'ron' ? '🀄 Ron!' : o.type === 'chi' ? `Chi ${[0, 1, 2].map((k) => `${o.start[0]}${Number(o.start[1]) + k}`).map((t) => tile(t)).join('')}` : o.type === 'pon' ? 'Pon' : 'Kan'}</button>`).join('')}<button class="btn" data-claim='{"type":"pass"}'>Pass</button></div>`; }
    else if (myTurn) { status = v.canTsumo ? 'You can win!' : v.riichi ? 'Riichi: discard the tile you drew (or win).' : st.riichi ? 'Riichi: pick the discard (only ready-making tiles shown bright).' : 'Your turn: tap a tile, then tap it again to discard.'; act = `<div class="ly-row">${v.canTsumo ? '<button class="btn primary" data-a="tsumo">🀄 Tsumo!</button>' : ''}${v.riichiOk.length ? `<button class="btn ${st.riichi ? 'primary' : ''}" data-a="riichi">🔔 Riichi${st.riichi ? ' (on)' : ''}</button>` : ''}${v.kans.map((t) => `<button class="btn" data-kan="${t}">Kan ${tile(t)}</button>`).join('')}</div>`; }
    else status = !active ? `${v.winners.map(nameOf).join(' and ')} finish${v.winners.length > 1 ? '' : 'es'} on top.` : v.phase === 'claim' ? 'Waiting on calls…' : `${nameOf(v.current)}'s turn.`;
    root.innerHTML = `<section class="fc std sc rm">
      <header class="fc-top"><span class="fc-round">Riichi · East ${v.players.indexOf(v.dealer) + 1}${v.honba ? ` · ${v.honba} honba` : ''}${v.sticks ? ` · ${v.sticks}🔔 on the table` : ''}</span><span>Dora ${v.dora.map((t) => tile(t)).join('')} · ${v.wall} left</span></header>
      <p class="fc-status ${myTurn || claimMine ? 'go' : ''}">${status}</p>
      ${act}
      <div class="sc-seats">${seats}</div>
      <div class="sc-hand">${hand}</div>
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['Win with four sets (runs or three of a kind) and a pair, or seven pairs — and at least one yaku: riichi, closed self-draw, all simples (no 1s, 9s or honors), a pon of dragons or your wind, pinfu, seven pairs, all pons, mixed/pure one suit, straight 1-9, same run in three suits, two identical runs.', 'The dora indicator shows the dora: the next tile in sequence. Each dora in your winning hand adds a han.', 'Riichi: with a closed hand one tile from winning, declare it for 1,000 points; then you must discard every tile you draw unless it wins. You can\'t ron on a tile you\'ve already discarded yourself (furiten).', 'Points: fu × 2^(han+2), capped at mangan for 5 han (2,000 base). Ron is paid by the discarder (×4, dealer ×6); tsumo by everyone. Fu is simplified to 30.'])}
    </section>`;
    K.wire(root, g, ctx, 'riichi');
    root.querySelector('.rm').addEventListener('click', (e) => {
      if (e.target.closest('.kit-more') || !active) return;
      const c = e.target.closest('[data-claim]'); if (c) return ctx.move(JSON.parse(c.dataset.claim));
      const a = e.target.closest('[data-a]'); if (a) { if (a.dataset.a === 'riichi') { st.riichi = !st.riichi; return ctx.redraw(); } return ctx.move({ type: a.dataset.a }); }
      const k = e.target.closest('[data-kan]'); if (k) return ctx.move({ type: 'kan', tile: k.dataset.kan });
      const t = e.target.closest('[data-t]'); if (t && myTurn) { if (st.sel === t.dataset.t) { const r = st.riichi; st.riichi = false; st.sel = null; return ctx.move({ type: 'discard', tile: t.dataset.t, riichi: r }); } st.sel = t.dataset.t; return ctx.redraw(); }
    });
  }
  GameUI['riichi-mahjong'] = { render };
})();
