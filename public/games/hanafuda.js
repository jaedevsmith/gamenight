'use strict';
// Screen: Hanafuda (Koi-Koi).
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const MONTH = ['', '🌲', '🌺', '🌸', '💜', '🪻', '🌹', '🍀', '🌾', '🌼', '🍁', '🌧️', '🌳'];
  const COLOR = ['', '#2f6b3a', '#c94a6a', '#e89ab0', '#8a5ab8', '#5a6ab8', '#c62f3b', '#6a9a3a', '#c9a46a', '#e8b13a', '#c95a2a', '#3a5a6a', '#6a4a8a'];
  const ICON = { Crane: '🕊️', 'Bush warbler': '🐦', 'Cherry curtain': '🎏', Cuckoo: '🐦', Bridge: '🌉', Butterflies: '🦋', Boar: '🐗', Moon: '🌕', Geese: '🪿', 'Sake cup': '🍶', Deer: '🦌', 'Rain man': '☔', Swallow: '🐦', Phoenix: '🔥', Lightning: '⚡' };
  const TAG = { bright: '光', animal: '種', ribbon: '短', plain: '' };
  const card = (c, o = {}) => `<${o.button ? 'button' : 'div'} class="hf-card ${c.t} ${o.glow ? 'glow' : ''} ${o.sel ? 'sel' : ''} ${o.small ? 'small' : ''}" style="--c:${COLOR[c.m]}" ${o.button ? `data-card="${c.id}"` : ''} title="${c.name} · month ${c.m}"><span class="hf-m">${c.m}</span><span class="hf-i">${ICON[c.name] || (c.rib ? (c.rib === 'blue' ? '🟦' : '🟥') : MONTH[c.m])}</span>${o.small ? '' : `<small>${c.t === 'plain' ? MONTH[c.m] : c.name}</small>`}${TAG[c.t] ? `<b class="hf-t">${TAG[c.t]}</b>` : ''}</${o.button ? 'button' : 'div'}>`;
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const other = v.players.find((q) => q !== me);
    const sel = v.hand.find((c) => c.id === st.sel);
    const lit = new Set(sel ? v.field.filter((c) => c.m === sel.m).map((c) => c.id) : v.pending ? v.pending.choose : []);
    const L = v.last;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p])
      : !my ? `Waiting on ${esc(v.turn)}.${v.koi[other] ? ' They called Koi-Koi!' : ''}`
      : v.phase === 'koi' ? `Your sets are worth ${v.points[me]}. Stop and bank it, or call Koi-Koi and play on?`
      : v.phase === 'choose' ? 'Two cards match. Tap the one to take.'
      : sel ? (lit.size === 2 ? 'Two match: tap the one to take.' : lit.size ? 'Tap the card again to take the match.' : 'No match: tap again to lay it on the table.')
      : 'Play a card from your hand.';
    const pile = (q) => { const t = v.taken[q]; const groups = ['bright', 'animal', 'ribbon', 'plain'].map((k) => t.filter((c) => c.t === k)).filter((x) => x.length); return groups.map((gp) => `<div class="hf-stack">${gp.map((c) => card(c, { small: true })).join('')}</div>`).join('') || '<small class="rk-hint">nothing yet</small>'; };
    const yk = (q) => v.yaku[q].map((y) => `${y[0]} ${y[1]}`).join(', ');
    const sheet = K.roundSheet(ctx, g, 'hf', (h) => `Round ${h.round + 1}`, (h) => `<p class="sub">${esc(h.note)}</p>${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">Total ${h.results[p].total}</p></div>`).join('')}`);
    frame(root, g, ctx, {
      key: 'hf', title: `Hanafuda · Koi-Koi · round ${v.round + 1} of ${v.rules.rounds}`, right: `${v.deckCount} in the deck`, go: my, status, cls: 'hf',
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: (p) => `${v.points[p]} in sets${v.koi[p] ? ' · Koi-Koi!' : ''}` }),
      top: `<div class="hf-taken"><small>${esc(other)}${yk(other) ? ` · ${esc(yk(other))}` : ''} · ${v.otherCount} in hand</small><div class="hf-row">${pile(other)}</div></div>
        <div class="hf-field">${v.field.map((c) => card(c, { button: my && (v.phase === 'choose' || (sel && lit.size === 2)), glow: lit.has(c.id) })).join('')}</div>
        ${L && L.player !== me ? `<p class="rk-hint">${esc(L.player)} played ${card(L.played, { small: true })}${L.flipped ? ` and flipped ${card(L.flipped, { small: true })}` : ''}</p>` : ''}
        <div class="hf-taken"><small>You${yk(me) ? ` · ${esc(yk(me))}` : ''}</small><div class="hf-row">${pile(me)}</div></div>`,
      hand: v.hand.map((c) => card(c, { button: my && v.phase === 'play', sel: st.sel === c.id })).join(''),
      actions: my && v.phase === 'koi' ? '<div class="group"><button class="btn primary" data-act="stop">Stop and bank</button><button class="btn" data-act="koi">Koi-Koi!</button></div>' : '',
      rules: ['48 cards: twelve months of four. Eight in each hand, eight face up on the table.', 'Play a card: if a table card has the same month, take both (pick one if two match; take all four if three match). Otherwise it stays on the table. Then flip the top of the deck and do the same.', 'Sets: three brights (not the rain man) 5; four brights 8 (7 with the rain man); five brights 10. Boar, deer and butterflies 5. Three poem ribbons 5. Three blue ribbons 5. Sake cup with the moon 5, or with the cherry curtain 5. Five animals, five ribbons or ten plains 1, plus 1 for each extra.', 'When your sets go up you can stop and bank them, or call Koi-Koi and play on. If your opponent then scores first, their points double. 7 or more also doubles.', 'If the hands run out and nobody banked, nobody scores. Highest total after the last round wins.', 'On the cards: 光 bright, 種 animal, 短 ribbon.'],
      sheet: sheet.html,
      click(e) {
        if (!my) return;
        const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'stop' || a === 'koi') return ctx.move({ type: a });
        const f = e.target.closest('.hf-field [data-card]');
        if (f && v.phase === 'choose') return ctx.move({ type: 'pick', pick: Number(f.dataset.card) });
        if (f && sel && lit.has(Number(f.dataset.card))) { const id = sel.id; st.sel = null; return ctx.move({ type: 'play', cardId: id, pick: Number(f.dataset.card) }); }
        const h = e.target.closest('.fc-hand [data-card]');
        if (h && v.phase === 'play') {
          const id = Number(h.dataset.card);
          if (st.sel === id && lit.size !== 2) { st.sel = null; return ctx.move({ type: 'play', cardId: id }); }
          st.sel = id; return ctx.redraw();
        }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  GameUI.hanafuda = { render };
})();
