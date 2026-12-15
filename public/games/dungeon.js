'use strict';
// Screens for Scoundrel and Dungeon Bounty.
(() => {
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const rank = (r) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const val = (c) => (c.r === 1 ? 14 : c.r);
  const st = { for: null, sel: null, snares: [], sure: false };
  const card = (c, o = {}) => `<${o.at !== undefined ? 'button' : 'span'} class="card s-${c.s}${o.sel ? ' selected' : ''}${o.cls ? ` ${o.cls}` : ''}" ${o.at !== undefined ? `data-at="${o.at}"` : ''}><span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span>${o.tag ? `<em class="dg-tag">${o.tag}</em>` : ''}</${o.at !== undefined ? 'button' : 'span'}>`;

  function scoundrel(v, active) {
    const mon = (c) => c.s === 'C' || c.s === 'S';
    const canW = (c) => v.weapon && (v.lastKill === null || val(c) < v.lastKill);
    const tag = (c) => (mon(c) ? `monster ${val(c)}` : c.s === 'D' ? 'weapon' : v.potionUsed ? 'wasted' : `heal ${c.r}`);
    const sel = v.room.find((c) => c.id === st.sel);
    return {
      html: `<div class="dg-bar"><span>♥ ${v.hp} / 20</span><i style="width:${Math.max(0, v.hp) * 5}%"></i></div>
        <div class="ly-row"><div class="dg-slot"><small>Weapon</small>${v.weapon ? card(v.weapon) : '<span class="card empty"></span>'}${v.lastKill !== null ? `<small>only below ${v.lastKill}</small>` : ''}</div><div class="dg-slot"><small>Dungeon</small><span class="card back"></span><small>${v.left} left</small></div></div>
        <div class="dg-room">${v.room.map((c) => card(c, { at: active ? c.id : undefined, sel: st.sel === c.id, tag: tag(c) })).join('')}</div>
        ${active && sel ? `<div class="ly-row">${canW(sel) ? `<button class="btn primary" data-fight="w">Fight with weapon (lose ${Math.max(0, val(sel) - v.weapon.r)})</button>` : ''}<button class="btn" data-fight="b">Bare-handed (lose ${val(sel)})</button></div>` : ''}
        ${active ? `<div class="ly-row"><button class="btn" data-run="1" ${v.canRun ? '' : 'disabled'}>Run from this room</button><small class="ly-note">${3 - v.played} more to play here</small></div>` : ''}`,
      hint: sel ? 'How do you fight it?' : 'Pick a card to play — three per room.',
      click(at) {
        const c = v.room.find((x) => x.id === Number(at)); if (!c) return null;
        if (!mon(c)) { st.sel = null; return { type: 'play', card: c.id }; }
        if (!v.weapon) { st.sel = null; return { type: 'play', card: c.id, bare: true }; }
        st.sel = st.sel === c.id ? null : c.id; return 'redraw';
      },
      extra(e) {
        const f = e.target.closest('[data-fight]'); if (f && st.sel !== null) { const id = st.sel; st.sel = null; return { type: 'play', card: id, bare: f.dataset.fight === 'b' }; }
        if (e.target.closest('[data-run]')) return { type: 'avoid' };
        return null;
      },
    };
  }

  function bounty(v, active) {
    const out = v.up.find((c) => c.r > 10);
    const tools = v.pack.filter((c) => c.s === 'C');
    const sv = (s) => s.r * (tools.some((t) => t.r === s.r && v.grit >= t.r) ? 2 : 1);
    const extra = v.pack.filter((c) => st.snares.includes(c.id)).reduce((s, c) => s + sv(c), 0);
    const grp = (s, label) => { const cs = v.pack.filter((c) => c.s === s); return `<div class="dg-grp"><small>${label}</small><div>${cs.map((c) => card(c, { at: active ? `p${c.id}` : undefined, sel: st.snares.includes(c.id) || st.sel === `p${c.id}`, cls: s === 'C' && v.grit < c.r ? 'dim' : '' })).join('') || '<span class="ly-note">—</span>'}</div></div>`; };
    const want3rd = st.sel && st.sel.startsWith('u') && tools.length >= 2 && v.up.find((c) => `u${c.id}` === st.sel && c.s === 'C');
    return {
      html: `<div class="dg-bar grit"><span>Grit ${v.grit} / 10</span><i style="width:${v.grit * 10}%"></i></div>
        <div class="ly-row"><span class="ly-note">Trip ${v.trip} · ${v.deck} in the deck · caught ${v.caught.map((c) => rank(c.r)).join(' ') || 'none yet'} · ${v.score} points</span></div>
        <div class="dg-room">${v.up.map((c) => card(c, { at: active && !out ? `u${c.id}` : undefined, sel: st.sel === `u${c.id}`, cls: c.r > 10 ? 'sp-glow' : '', tag: c.r > 10 ? `needs ${v.cost}` : c.s === 'C' ? 'tool' : c.s === 'S' ? 'snare' : c.s === 'D' ? 'jewel' : '' })).join('')}</div>
        ${out && active ? `<p class="ly-note">Your tools: ${v.power}${extra ? ` + snares ${extra}` : ''} = <b>${v.power + extra}</b> of ${v.cost}. Tap snares in your pack to add them.</p><div class="ly-row"><button class="btn primary" data-b="face" ${v.power + extra >= v.cost ? '' : 'disabled'}>Catch it</button><button class="btn" data-b="payoff" ${st.sel && st.sel.startsWith('p') ? '' : 'disabled'}>Pay off with the selected card</button><button class="btn" data-b="letgo">Let it go (−1 grit)</button></div>` : ''}
        ${!out && active && v.up.length === 1 ? '<div class="ly-row"><button class="btn" data-b="leave">Leave it</button></div>' : ''}
        ${want3rd ? `<div class="ly-row"><span class="ly-note">Two tools max — leave behind:</span>${tools.map((t) => `<button class="btn" data-drop="${t.id}">${rank(t.r)}♣</button>`).join('')}</div>` : ''}
        <div class="dg-pack">${grp('C', 'Tools (max 2)')}${grp('S', 'Snares')}${grp('D', 'Jewels')}</div>`,
      hint: out ? `An outlaw! It takes ${v.cost} to catch.` : v.up.length === 1 ? 'Take it or leave it.' : 'Keep one card for your pack.',
      click(at) {
        if (at[0] === 'u') { const c = v.up.find((x) => `u${x.id}` === at); if (c.s === 'C' && tools.length >= 2) { st.sel = at; return 'redraw'; } st.sel = null; return { type: 'keep', card: c.id }; }
        const id = Number(at.slice(1)); const c = v.pack.find((x) => x.id === id);
        if (out && c.s === 'S') { st.snares = st.snares.includes(id) ? st.snares.filter((x) => x !== id) : [...st.snares, id]; }
        st.sel = st.sel === at ? null : at; return 'redraw';
      },
      extra(e) {
        const d = e.target.closest('[data-drop]'); if (d && st.sel) { const id = Number(st.sel.slice(1)); st.sel = null; return { type: 'keep', card: id, drop: Number(d.dataset.drop) }; }
        const b = e.target.closest('[data-b]'); if (!b) return null; const k = b.dataset.b;
        if (k === 'face') { const s = st.snares; st.snares = []; return { type: 'face', snares: s }; }
        if (k === 'payoff') { const id = Number(st.sel.slice(1)); st.sel = null; st.snares = []; return { type: 'payoff', card: id }; }
        st.sel = null; st.snares = []; return { type: k };
      },
    };
  }

  function render(root, g, ctx) {
    const v = g.view; const b = v.mine; const K = Kit;
    const key = `${g.id}:${v.myMoves}`; if (st.for !== key) { st.for = key; st.sel = null; st.snares = []; st.sure = false; }
    const active = v.status === 'active' && !v.myDone;
    const scr = b.game === 'scoundrel' ? scoundrel(b, active) : bounty(b, active);
    root.innerHTML = `<section class="fc std ly dg dg-${b.game}">
      <header class="fc-top"><span class="fc-round">${b.game === 'scoundrel' ? 'Scoundrel' : 'Dungeon Bounty'}</span><span>${v.myMoves} moves</span></header>
      ${v.players.length > 1 ? RaceKit.strip(ctx, v) : ''}
      <p class="fc-status ${active ? 'go' : ''}">${RaceKit.status(ctx, v, scr.hint)}</p>
      ${scr.html}
      ${active ? `<div class="fc-actions"><div class="group"><button class="btn ${st.sure ? 'danger' : ''}" data-act="finish">${st.sure ? 'Tap again: stop here' : 'Stop here'}</button></div></div>` : K.backToGames}
      ${K.drawer(ctx, v, [...b.rules, 'Race: everyone gets the same deck order. Highest score wins.'])}
    </section>`;
    K.wire(root, g, ctx, 'dungeon');
    root.querySelector('.dg').addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const f = e.target.closest('[data-act="finish"]'); if (f) { if (!st.sure) { st.sure = true; return ctx.redraw(); } st.sure = false; return ctx.move({ type: 'finish' }); }
      if (!active) return;
      const x = scr.extra(e); if (x) return ctx.move(x);
      const el = e.target.closest('[data-at]'); if (!el) return;
      const r = scr.click(el.dataset.at); if (r === 'redraw') return ctx.redraw(); if (r) ctx.move(r);
    });
  }
  GameUI.scoundrel = { render }; GameUI['dungeon-bounty'] = { render };
})();
