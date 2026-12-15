'use strict';
// Mahjong Solitaire screen: the turtle, drawn layer by layer. Tap a free tile, then its match.
(() => {
  const st = { for: null, sel: null, sure: false };
  const WIND = { E: '東', S: '南', W: '西', N: '北' };
  function face(t) {
    if (!t) return '';
    const n = t.slice(-1);
    if (t.startsWith('dot')) return `<b class="mj-dot">${n}</b><i class="mj-s mj-blue">●</i>`;
    if (t.startsWith('bam')) return `<b class="mj-green">${n}</b><i class="mj-s mj-green">竹</i>`;
    if (t.startsWith('char')) return `<b>${n}</b><i class="mj-s mj-red">萬</i>`;
    if (t.startsWith('wind')) return `<i class="mj-big">${WIND[n]}</i>`;
    if (t.startsWith('drag')) return n === 'R' ? '<i class="mj-big mj-red">中</i>' : n === 'G' ? '<i class="mj-big mj-green">發</i>' : '<i class="mj-big mj-white">白</i>';
    if (t.startsWith('flower')) return `<i class="mj-big mj-pink">花</i><b class="mj-sub">${n}</b>`;
    return `<i class="mj-big mj-orange">季</i><b class="mj-sub">${n}</b>`;
  }
  const group = (t) => (t.startsWith('flower') ? 'flower' : t.startsWith('season') ? 'season' : t);
  function render(root, g, ctx) {
    const v = g.view; const b = v.mine; const K = Kit;
    if (st.for !== `${g.id}:${v.myMoves}`) { st.for = `${g.id}:${v.myMoves}`; st.sel = null; st.sure = false; }
    const active = v.status === 'active' && !v.myDone;
    const tiles = [...b.tiles].sort((x, y) => x.z - y.z || x.x2 - y.x2 || x.y2 - y.y2);
    const sel = b.tiles.find((t) => t.i === st.sel);
    const html = tiles.map((t) => `<button class="mj-t ${t.free ? 'free' : ''} ${st.sel === t.i ? 'sel' : ''} ${sel && t.free && t.i !== sel.i && t.t && group(t.t) === group(sel.t) ? 'hint' : ''}" style="left:calc(${t.x2 / 2} * var(--tw) + ${t.z} * var(--dz));top:calc(${t.y2 / 2} * var(--th) - ${t.z} * var(--dz));z-index:${t.z * 1000 + t.x2 * 10 + t.y2}" data-at="${t.i}" ${active && t.free ? '' : 'tabindex="-1"'}>${face(t.t)}</button>`).join('');
    root.innerHTML = `<section class="fc std ly mj">
      <header class="fc-top"><span class="fc-round">Mahjong Solitaire</span><span>${b.removed}/144 · ${v.myMoves} moves</span></header>
      ${v.players.length > 1 ? RaceKit.strip(ctx, v) : ''}
      <p class="fc-status ${active ? 'go' : ''}">${RaceKit.status(ctx, v, sel ? 'Now its match (highlighted if it\'s free).' : `${b.moves} matching pair${b.moves === 1 ? '' : 's'} free. Tap a bright tile.`)}</p>
      <div class="mj-wrap"><div class="mj-board">${html}</div></div>
      ${active ? `<div class="fc-actions"><div class="group"><button class="btn" data-act="shuffle" ${b.shuffles ? '' : 'disabled'}>Shuffle (${b.shuffles} left)</button><button class="btn ${st.sure ? 'danger' : ''}" data-act="finish">${st.sure ? 'Tap again: stop here' : "I'm done"}</button></div></div>` : K.backToGames}
      ${K.drawer(ctx, v, [...b.rules, 'Race: everyone gets this exact layout.'])}
    </section>`;
    K.wire(root, g, ctx, 'mahjong');
    root.querySelector('.mj').addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const act = e.target.closest('[data-act]');
      if (act) { if (act.dataset.act === 'finish') { if (!st.sure) { st.sure = true; return ctx.redraw(); } st.sure = false; return ctx.move({ type: 'finish' }); } return ctx.move({ type: 'shuffle' }); }
      if (!active) return;
      const el = e.target.closest('[data-at]'); if (!el) return; const i = Number(el.dataset.at); const t = b.tiles.find((x) => x.i === i);
      if (!t.free) { ctx.toast('That tile isn\'t free yet.'); return; }
      if (st.sel === null || st.sel === i) { st.sel = st.sel === i ? null : i; return ctx.redraw(); }
      if (group(t.t) !== group(sel.t)) { st.sel = i; return ctx.redraw(); }
      const a = st.sel; st.sel = null; ctx.move({ type: 'pair', a, b: i });
    });
  }
  GameUI['mahjong-solitaire'] = { render };
})();
