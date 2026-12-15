'use strict';
// Risk: a schematic world map (tap territories), cards, and the controls for each phase.
(() => {
  const XY = { Alaska: [6, 10], 'Northwest Territory': [16, 9], Greenland: [36, 5], Alberta: [14, 16], Ontario: [23, 17], Quebec: [31, 16], 'Western United States': [15, 24], 'Eastern United States': [24, 25], 'Central America': [17, 32],
    Venezuela: [24, 38], Peru: [23, 46], Brazil: [31, 43], Argentina: [26, 54], Iceland: [43, 10], Scandinavia: [52, 8], 'Great Britain': [42, 17], 'Northern Europe': [50, 18], 'Western Europe': [43, 25], 'Southern Europe': [52, 25], Ukraine: [60, 14],
    'North Africa': [46, 35], Egypt: [55, 32], 'East Africa': [60, 41], Congo: [52, 44], 'South Africa': [55, 52], Madagascar: [64, 51], Ural: [69, 12], Siberia: [76, 8], Yakutsk: [84, 6], Kamchatka: [93, 8], Irkutsk: [82, 14], Mongolia: [84, 21], Japan: [94, 22],
    Afghanistan: [67, 22], China: [77, 27], 'Middle East': [62, 30], India: [70, 34], Siam: [79, 37], Indonesia: [81, 45], 'New Guinea': [90, 44], 'Western Australia': [84, 54], 'Eastern Australia': [93, 54] };
  const CT = { 'North America': '#f6e6a8', 'South America': '#f6c8c0', Europe: '#c8d8f0', Africa: '#f0d0a8', Asia: '#c8e6c0', Australia: '#e0c8ec' };
  const PC = ['#d0432b', '#1f6fd1', '#2e9b47', '#e8b100', '#7a3a8a', '#555'];
  const st = { sel: null, to: null, n: 1, cards: [], for: null };
  function render(root, g, ctx) {
    const v = g.view; const me = ctx.me; const esc = ctx.esc; const K = Kit;
    if (st.for !== `${g.id}:${v.phase}:${v.turn}`) { st.for = `${g.id}:${v.phase}:${v.turn}`; st.sel = null; st.to = null; st.cards = []; }
    const active = v.status === 'active'; const my = active && v.turn === me;
    const nameOf = (p) => (p === me ? 'You' : esc(ctx.label ? ctx.label(p) : p));
    const col = (p) => PC[v.players.indexOf(p)];
    const cont = Object.fromEntries(Object.entries(v.continents).flatMap(([c, x]) => x.ts.map((t) => [t, c])));
    const lines = []; const seen = new Set();
    for (const [a, list] of Object.entries(v.adj)) for (const b of list) { const k = [a, b].sort().join('|'); if (seen.has(k)) continue; seen.add(k); if (k === 'Alaska|Kamchatka') { lines.push('<line x1="6" y1="10" x2="0" y2="9" class="rk-e w"/><line x1="93" y1="8" x2="100" y2="9" class="rk-e w"/>'); continue; } lines.push(`<line x1="${XY[a][0]}" y1="${XY[a][1]}" x2="${XY[b][0]}" y2="${XY[b][1]}" class="rk-e"/>`); }
    const hot = new Set(st.sel ? v.adj[st.sel] : []);
    const nodes = Object.keys(XY).map((t) => { const [x, y] = XY[t]; const cls = [st.sel === t ? 'sel' : '', st.to === t ? 'to' : '', hot.has(t) && v.own[t] !== me && v.phase === 'attack' ? 'tgt' : ''].join(' ');
      return `<g class="rk-t ${cls}" data-t="${esc(t)}"><circle cx="${x}" cy="${y}" r="3.9" fill="${CT[cont[t]]}"/><circle cx="${x}" cy="${y}" r="2.7" fill="${col(v.own[t])}"/><text x="${x}" y="${y + 1}" text-anchor="middle">${v.army[t]}</text></g>`; }).join('');
    const counts = v.players.map((p) => `<span class="mo-p ${v.turn === p ? 'turn' : ''} ${v.out.includes(p) ? 'out' : ''}"><i style="background:${col(p)}"></i>${nameOf(p)}<small>${v.counts[p].t} lands · ${v.counts[p].a} armies · ${v.handCounts[p]} cards</small></span>`).join('');
    let act = ''; let hint = '';
    if (my && v.phase === 'reinforce') { hint = `Place ${v.reserve} armies: tap your territories.`; act = `<div class="ly-row"><div class="seg"><button class="btn ${st.n === 1 ? 'primary' : ''}" data-n="1">+1 per tap</button><button class="btn ${st.n === 5 ? 'primary' : ''}" data-n="5">+5</button><button class="btn ${st.n === 99 ? 'primary' : ''}" data-n="99">All</button></div></div>`; }
    else if (my && v.phase === 'attack') { hint = st.sel ? (st.to ? `Attack ${st.to} from ${st.sel}?` : 'Now tap an enemy neighbour.') : 'Tap one of your territories to attack from.'; act = `<div class="ly-row">${st.sel && st.to ? '<button class="btn primary" data-a="roll">🎲 Roll once</button><button class="btn primary" data-a="blitz">⚡ Blitz (until it falls or you run low)</button>' : ''}<button class="btn" data-a="end-attack">Stop attacking</button></div>`; }
    else if (my && v.phase === 'occupy') { const m = v.pendingMove; const max = v.army[m.from] - 1; hint = `You took ${m.to}! Move armies in (${m.min}–${max}).`; act = `<div class="ly-row">${[...new Set([m.min, Math.ceil((m.min + max) / 2), max])].map((n) => `<button class="btn primary" data-occ="${n}">Move ${n}</button>`).join('')}</div>`; }
    else if (my && v.phase === 'fortify') { hint = st.sel ? (st.to ? `Move armies from ${st.sel} to ${st.to}:` : 'Tap where they go (connected through your land).') : 'Fortify: tap a territory to move armies from, or end your turn.'; const max = st.sel ? v.army[st.sel] - 1 : 0; act = `<div class="ly-row">${st.sel && st.to && max > 0 ? [...new Set([1, Math.ceil(max / 2), max])].map((n) => `<button class="btn primary" data-fort="${n}">Move ${n}</button>`).join('') : ''}<button class="btn" data-a="end">End turn</button></div>`; }
    const lb = v.lastBattle; const battle = lb ? `<p class="ly-note">${nameOf(lb.by)}: ${esc(lb.from)} ⚔ ${esc(lb.to)} — 🎲 ${lb.ra.join(' ')} vs ${lb.rd.join(' ')}</p>` : '';
    const hand = v.hand.length ? `<div class="rk-hand">${v.hand.map((c, i) => `<button class="rk-card ${st.cards.includes(i) ? 'sel' : ''}" data-card="${i}">${{ Infantry: '🪖', Cavalry: '🐎', Artillery: '💣', Wild: '⭐' }[c.kind]}<small>${c.t ? esc(c.t) : 'Wild'}</small></button>`).join('')}${my && v.phase === 'reinforce' ? `<button class="btn" data-a="trade" ${st.cards.length === 3 ? '' : 'disabled'}>Trade in (+${v.nextTrade})</button>` : ''}</div>` : '';
    const status = !active ? `${v.winners.map(nameOf).join(' and ')} win${v.winners.length > 1 ? '' : 's'}!` : my ? hint : `${nameOf(v.turn)}'s turn (${v.phase}).`;
    root.innerHTML = `<section class="fc std rk">
      <header class="fc-top"><span class="fc-round">Risk · round ${v.round}${v.rules.rounds !== 'World domination' ? ` of ${parseInt(v.rules.rounds, 10)}` : ''}</span>${my && v.phase === 'reinforce' ? `<span>${v.reserve} to place</span>` : ''}</header>
      <div class="mo-ps">${counts}</div>
      <p class="fc-status ${my ? 'go' : ''}">${status}</p>
      ${act}
      <svg class="rk-map" viewBox="0 0 100 60">${lines.join('')}${nodes}</svg>
      ${st.sel ? `<p class="ly-note">${esc(st.sel)} (${esc(cont[st.sel])}) · ${v.army[st.sel]} armies · ${nameOf(v.own[st.sel])}</p>` : ''}
      ${battle}${hand}
      <p class="ly-note">${Object.entries(v.continents).map(([c, x]) => `<span class="rk-ct" style="background:${CT[c]}">${c} +${x.bonus}</span>`).join(' ')}</p>
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['Reinforcements: your territories ÷ 3 (at least 3), plus a bonus for each whole continent, plus card trades (4, 6, 8, 10, 12, 15, then +5 each).', 'Attack a neighbour with up to 3 dice (you need one army left behind); the defender rolls up to 2. Highest dice compare, ties go to the defender.', 'Conquer at least one territory in a turn to earn a card. Five or more cards: trade a set before placing.', 'End with one fortifying move between connected territories of yours.'])}
    </section>`;
    K.wire(root, g, ctx, 'risk');
    const sec = root.querySelector('.rk');
    sec.addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const card = e.target.closest('[data-card]'); if (card) { const i = Number(card.dataset.card); st.cards = st.cards.includes(i) ? st.cards.filter((x) => x !== i) : [...st.cards, i].slice(-3); return ctx.redraw(); }
      const t = e.target.closest('[data-t]');
      if (t) {
        const name = t.dataset.t;
        if (!my) { st.sel = st.sel === name ? null : name; return ctx.redraw(); }
        if (v.phase === 'reinforce') { if (v.own[name] !== me) { st.sel = name; return ctx.redraw(); } return ctx.move({ type: 'place', t: name, n: st.n }); }
        if (v.phase === 'attack') { if (v.own[name] === me) { st.sel = name; st.to = null; } else if (st.sel && v.adj[st.sel].includes(name)) st.to = name; else st.sel = name; return ctx.redraw(); }
        if (v.phase === 'fortify') { if (v.own[name] !== me) return; if (st.sel && st.sel !== name) st.to = name; else { st.sel = name; st.to = null; } return ctx.redraw(); }
        st.sel = name; return ctx.redraw();
      }
      if (!my) return;
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.n) { st.n = Number(d.n); return ctx.redraw(); }
      if (d.occ) return ctx.move({ type: 'occupy', n: Number(d.occ) });
      if (d.fort) return ctx.move({ type: 'fortify', from: st.sel, to: st.to, n: Number(d.fort) });
      if (d.a === 'roll' || d.a === 'blitz') return ctx.move({ type: 'attack', from: st.sel, to: st.to, blitz: d.a === 'blitz' });
      if (d.a === 'trade') { const c = st.cards; st.cards = []; return ctx.move({ type: 'trade', cards: c }); }
      if (d.a) return ctx.move({ type: d.a });
    });
  }
  GameUI.risk = { render };
})();
