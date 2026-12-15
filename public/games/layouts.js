'use strict';
// Screens for the layout solitaires: TriPeaks, Pyramid, Golf, Clock, Addiction, Black Hole, Elevens,
// Aces Up, Monte Carlo and Poker Squares. All are races: the same deal for everyone.
(() => {
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const rank = (r) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const name = (c) => `${{ 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' }[c.r] || c.r} of ${SUIT_NAME[c.s]}`;
  const top = (a) => a[a.length - 1];
  const st = { sel: [], for: null, sure: false };
  function card(c, o = {}) {
    const at = o.at !== undefined && o.at !== null ? ` data-at="${o.at}"` : '';
    const style = o.style ? ` style="${o.style}"` : '';
    if (!c) return `<${at ? 'button' : 'span'} class="card empty${o.cls ? ` ${o.cls}` : ''}"${at}${style}>${o.mark ? `<span class="c-pip">${o.mark}</span>` : ''}</${at ? 'button' : 'span'}>`;
    if (c.up === false) return `<span class="card back${o.cls ? ` ${o.cls}` : ''}"${style}></span>`;
    const cls = `card s-${c.s}${o.sel ? ' selected' : ''}${o.dim ? ' dim' : ''}${o.cls ? ` ${o.cls}` : ''}`;
    const inner = `<span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span>`;
    return at ? `<button class="${cls}"${at}${style} aria-label="${name(c)}">${inner}</button>` : `<span class="${cls}"${style} role="img" aria-label="${name(c)}">${inner}</span>`;
  }
  const stockBtn = (n, label, ok) => `<button class="pt-slot" data-act="${label}" ${ok ? '' : 'disabled'} aria-label="Stock, ${n} cards">${n ? '<span class="card back"></span>' : '<span class="card empty"></span>'}<small>${n} left</small></button>`;
  const pile = (cards) => `<div class="pt-waste">${cards.map((c) => card(c)).join('') || card(null)}</div>`;

  // ---- one screen per game: returns { html, hint, click(at) } ----
  const G = {};
  G.tripeaks = (v, active) => {
    const X = []; const Y = [];
    for (let p = 0; p < 3; p++) { X[p] = p * 3 + 1.5; Y[p] = 0; for (let q = 0; q < 2; q++) { X[3 + p * 2 + q] = p * 3 + q + 1; Y[3 + p * 2 + q] = 1; } }
    for (let j = 0; j < 9; j++) { X[9 + j] = j + 0.5; Y[9 + j] = 2; } for (let j = 0; j < 10; j++) { X[18 + j] = j; Y[18 + j] = 3; }
    const cards = v.peaks.map((c, i) => (c ? card(c, { at: active && c.up ? i : null, cls: 'ly-abs', style: `left:calc(${X[i]} * var(--cw2));top:calc(${Y[i]} * var(--rh))` }) : '')).join('');
    return { html: `<div class="ly-peaks" style="--cols:10">${cards}</div><div class="ly-row">${stockBtn(v.stock, 'draw', active && v.stock)}${pile(v.waste)}</div>`,
      hint: 'Tap an uncovered card one higher or lower than the waste card. Tap the stock when you\'re stuck.', click: (at) => ({ type: 'play', i: Number(at) }) };
  };
  G.pyramid = (v, active) => {
    const cards = v.pyr.map((c, i) => { if (!c) return ''; const r = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2); const col = i - (r * (r + 1)) / 2;
      return card(c, { at: active && c.free ? `p${i}` : null, sel: st.sel.includes(`p${i}`), dim: !c.free, cls: 'ly-abs', style: `left:calc(${(6 - r) / 2 + col} * var(--cw2));top:calc(${r} * var(--rh))` }); }).join('');
    const w = top(v.waste);
    return { html: `<div class="ly-pyr" style="--cols:7">${cards}</div><div class="ly-row">${stockBtn(v.stock, 'draw', active && (v.stock || (v.waste.length && v.passesLeft > 0)))}<div class="pt-waste">${v.waste.slice(0, -1).map((c) => card(c)).join('')}${w ? card(w, { at: active ? 'w' : null, sel: st.sel.includes('w') }) : card(null)}</div><small class="ly-note">${v.passesLeft} redeal${v.passesLeft === 1 ? '' : 's'} left</small></div>`,
      hint: st.sel.length ? 'Now a card that makes 13 with it.' : 'Pick two free cards that add up to 13 (a king goes alone).',
      click(at) {
        const cOf = (w) => (w === 'w' ? top(v.waste) : v.pyr[Number(w.slice(1))]);
        if (st.sel.includes(at)) { st.sel = []; return 'redraw'; }
        if (cOf(at).r === 13) { st.sel = []; return { type: 'remove', a: at }; }
        if (st.sel.length) { const a = st.sel[0]; st.sel = []; return { type: 'remove', a, b: at }; }
        st.sel = [at]; return 'redraw';
      } };
  };
  G['golf-solitaire'] = (v, active) => ({
    html: `<div class="pt-tab ly-golf" style="--cols:7">${v.cols.map((col, i) => `<div class="pt-col">${col.map((c, j) => card(c, { at: active && j === col.length - 1 ? i : null })).join('') || card(null)}</div>`).join('')}</div><div class="ly-row">${stockBtn(v.stock, 'draw', active && v.stock)}${pile(v.waste)}</div>`,
    hint: 'Tap a column\'s top card if it\'s one higher or lower than the waste card. Nothing goes on a king.', click: (at) => ({ type: 'play', col: Number(at) }),
  });
  G['clock-solitaire'] = (v, active) => {
    const pos = (i) => { if (i === 12) return 'left:50%;top:50%'; const ang = ((i + 1) / 12) * 2 * Math.PI; return `left:${50 + 40 * Math.sin(ang)}%;top:${50 - 40 * Math.cos(ang)}%`; };
    const piles = v.piles.map((p, i) => `<div class="ly-clk ${v.at === i && active ? 'at' : ''}" style="${pos(i)}">${p.up.length ? card(top(p.up), { cls: v.last && v.last.card && top(p.up).id === v.last.card.id ? 'sp-glow' : '' }) : p.down ? '<span class="card back"></span>' : card(null)}<small>${p.down ? `${p.down}▾ ` : ''}${p.up.length ? `${p.up.length}▴` : ''}</small></div>`).join('');
    return { html: `<div class="ly-clock">${piles}</div>${active ? '<div class="ly-row"><button class="btn primary" data-act="flip">Turn the next card</button></div>' : ''}`,
      hint: v.last ? `Turned the ${name(v.last.card)}. Next from the ${v.at === 12 ? 'middle (kings)' : `${rank(v.at + 1)} pile`}.` : 'Tap to turn the first card from the middle pile.' };
  };
  G.addiction = (v, active) => {
    const sel = st.sel[0];
    const cells = v.grid.map((c, i) => (c ? card(c, { at: active ? `c${i}` : null, sel: sel === `c${i}`, cls: (i % 13) < v.inOrder[Math.floor(i / 13)] ? 'ly-ok' : '' }) : card(null, { at: active ? `g${i}` : null, cls: 'ly-gap' }))).join('');
    return { html: `<div class="ly-gaps">${cells}</div>${active && v.redeals ? `<div class="ly-row"><button class="btn" data-act="redeal">Redeal what's out of order (${v.redeals} left)</button></div>` : ''}`,
      hint: sel ? 'Now tap the gap it goes in.' : 'Tap a gap to fill it with the card that follows its left neighbour (any 2 for a gap at the far left).',
      click(at) {
        const i = Number(at.slice(1));
        if (at[0] === 'c') { if (sel === at) { st.sel = []; return 'redraw'; } st.sel = [at]; return 'redraw'; }
        if (sel) { st.sel = []; return { type: 'move', from: Number(sel.slice(1)), to: i }; }
        // A gap: work out which card belongs there.
        const col = i % 13;
        if (col === 0) { const twos = v.grid.map((c, j) => (c && c.r === 2 && j % 13 ? j : -1)).filter((j) => j >= 0); if (twos.length === 1) return { type: 'move', from: twos[0], to: i }; return { toast: twos.length ? 'Tap the 2 you want first, then the gap.' : 'No 2 is free to move here.' }; }
        const left = v.grid[i - 1]; if (!left) return { toast: 'The card to the left is a gap too.' }; if (left.r === 13) return { toast: 'Nothing goes after a king.' };
        const j = v.grid.findIndex((c) => c && c.s === left.s && c.r === left.r + 1); if (j < 0) return { toast: 'That card is in another gap\'s way… nothing to move.' };
        return { type: 'move', from: j, to: i };
      } };
  };
  G['black-hole'] = (v, active) => ({
    html: `<div class="ly-row"><div class="ly-hole">${card(v.hole)}<small>${v.inHole} in the hole</small></div></div><div class="ly-fans">${v.fans.map((f, i) => `<div class="ly-fan">${f.map((c, j) => card(c, { at: active && j === f.length - 1 ? i : null })).join('') || '<span class="ly-done">✓</span>'}</div>`).join('')}</div>`,
    hint: 'Tap a fan\'s top card if it\'s one higher or lower than the card in the hole.', click: (at) => ({ type: 'play', fan: Number(at) }),
  });
  G.elevens = (v, active) => ({
    html: `<div class="ly-grid3">${v.grid.map((c, i) => card(c, { at: active && c ? i : null, sel: st.sel.includes(String(i)) })).join('')}</div><p class="ly-note">${v.stock} left in the stock</p>`,
    hint: 'Pick two cards that make 11, or a jack, queen and king.',
    click(at) {
      if (st.sel.includes(at)) { st.sel = st.sel.filter((x) => x !== at); return 'redraw'; }
      st.sel.push(at); const rs = st.sel.map((x) => v.grid[Number(x)].r).sort((a, b) => a - b);
      if ((rs.length === 2 && rs[1] <= 10 && rs[0] + rs[1] === 11) || (rs.length === 3 && rs.join() === '11,12,13')) { const cells = st.sel.map(Number); st.sel = []; return { type: 'remove', cells }; }
      if (rs.length >= 3 || (rs.length === 2 && rs[1] <= 10)) { st.sel = [at]; }
      return 'redraw';
    },
  });
  G['aces-up'] = (v, active) => {
    const AV = (r) => (r === 1 ? 14 : r);
    const can = (i) => { const c = top(v.piles[i]); return c && v.piles.some((p, j) => j !== i && p.length && top(p).s === c.s && AV(top(p).r) > AV(c.r)); };
    return { html: `<div class="pt-tab ly-aces" style="--cols:4">${v.piles.map((p, i) => `<div class="pt-col">${p.map((c, j) => card(c, { at: active && j === p.length - 1 ? i : null, cls: j === p.length - 1 && active && can(i) ? 'sp-glow' : '' })).join('') || card(null)}</div>`).join('')}</div><div class="ly-row">${stockBtn(v.stock, 'deal', active && v.stock)}<small class="ly-note">${v.score} discarded</small></div>`,
      hint: 'Tap a glowing card to discard it. With an empty pile, tap any top card to move it there. Tap the stock to deal four more.',
      click(at) { const i = Number(at); if (can(i)) return { type: 'discard', pile: i }; const e = v.piles.findIndex((p) => !p.length); if (e >= 0 && v.piles[i].length > 1) return { type: 'move', pile: i, to: e }; return { toast: 'No higher card of that suit is showing.' }; } };
  };
  G['monte-carlo'] = (v, active) => ({
    html: `<div class="ly-grid5">${v.grid.map((c, i) => card(c, { at: active && c ? i : null, sel: st.sel.includes(String(i)) })).join('')}</div><p class="ly-note">${v.stock} left in the stock</p>`,
    hint: st.sel.length ? 'Now a card of the same rank touching it.' : 'Pick two touching cards of the same rank.',
    click(at) { if (st.sel.includes(at)) { st.sel = []; return 'redraw'; } if (st.sel.length) { const a = Number(st.sel[0]); st.sel = []; return { type: 'pair', a, b: Number(at) }; } st.sel = [at]; return 'redraw'; },
  });
  G['poker-squares'] = (v, active) => {
    const rows = [0, 1, 2, 3, 4].map((r) => `${[0, 1, 2, 3, 4].map((c) => { const i = r * 5 + c; return v.grid[i] ? card(v.grid[i]) : card(null, { at: active && v.next ? i : null, cls: 'ly-sq' }); }).join('')}<b class="ly-ln">${v.grid.slice(r * 5, r * 5 + 5).every(Boolean) ? v.lines[r] : ''}</b>`).join('');
    const colScores = [0, 1, 2, 3, 4].map((c) => `<b class="ly-ln">${[0, 1, 2, 3, 4].every((r) => v.grid[r * 5 + c]) ? v.lines[5 + c] : ''}</b>`).join('');
    return { html: `${v.next ? `<div class="ly-row"><span class="ly-note">Next card</span>${card(v.next, { cls: 'sp-glow' })}</div>` : ''}<div class="ly-ps">${rows}${colScores}<b class="ly-ln tot">${v.placed === 25 ? v.score : ''}</b></div>`,
      hint: v.next ? 'Tap a square for this card. Rows and columns score as poker hands.' : `Final: ${v.score} points.`, click: (at) => ({ type: 'place', cell: Number(at) }) };
  };

  function render(root, g, ctx) {
    const v = g.view; const b = v.mine; const K = Kit;
    const k = `${g.id}:${v.moveNo}`; if (st.for !== k) { st.sel = []; st.for = k; st.sure = false; }
    const active = v.status === 'active' && !v.myDone;
    const scr = G[b.game](b, active);
    const title = { tripeaks: 'TriPeaks', pyramid: 'Pyramid', 'golf-solitaire': 'Golf Solitaire', 'clock-solitaire': 'Clock', addiction: 'Addiction', 'black-hole': 'Black Hole', elevens: 'Elevens', 'aces-up': 'Aces Up', 'monte-carlo': 'Monte Carlo', 'poker-squares': 'Poker Squares' }[b.game];
    const status = RaceKit.status(ctx, v, scr.hint);
    root.innerHTML = `<section class="fc std ly ly-${b.game}">
      <header class="fc-top"><span class="fc-round">${title}</span><span>${b.game === 'poker-squares' ? `${b.placed}/25 placed` : `${b.score} of ${b.total}`} · ${v.myMoves} moves</span></header>
      ${v.players.length > 1 ? RaceKit.strip(ctx, v) : ''}
      <p class="fc-status ${active ? 'go' : ''}">${status}</p>
      ${scr.html}
      ${active ? `<div class="fc-actions"><div class="group"><button class="btn ${st.sure ? 'danger' : ''}" data-act="finish">${st.sure ? 'Tap again: stop here' : "I'm done"}</button></div></div>` : K.backToGames}
      ${K.drawer(ctx, v, [...b.rules, 'Race: everyone plays this exact deal. Best result wins; a tie goes to fewer moves. You\'re finished automatically when there\'s nothing left to do.'])}
    </section>`;
    K.wire(root, g, ctx, 'layouts');
    root.querySelector('.ly').addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const act = e.target.closest('[data-act]');
      if (act) { const a = act.dataset.act; if (a === 'finish') { if (!st.sure) { st.sure = true; return ctx.redraw(); } st.sure = false; return ctx.move({ type: 'finish' }); } st.sel = []; return ctx.move({ type: a }); }
      const el = e.target.closest('[data-at]'); if (!el || !active || !scr.click) return;
      const r = scr.click(el.dataset.at);
      if (r === 'redraw') return ctx.redraw();
      if (r && r.toast) { ctx.toast(r.toast); return ctx.redraw(); }
      if (r) ctx.move(r);
    });
  }
  for (const t of Object.keys(G)) GameUI[t] = { render };
})();
