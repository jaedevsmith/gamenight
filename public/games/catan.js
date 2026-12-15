'use strict';
// Catan: the island as an SVG (tap corners, sides or hexes depending on what you're doing), your cards,
// build buttons, bank trades and development cards.
(() => {
  const RC = { wood: '#2e7b3a', brick: '#b5532b', sheep: '#9bd36a', wheat: '#f2cf2e', ore: '#8a8a9a', desert: '#e8d4a0' };
  const RI = { wood: '🌲', brick: '🧱', sheep: '🐑', wheat: '🌾', ore: '⛰️' };
  const PC = ['#d0432b', '#1f6fd1', '#f4f4f4', '#e8901a'];
  const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const st = { mode: null, give: 'wood', get: 'ore', dis: {}, r1: 'ore', r2: 'wheat', for: null };
  function render(root, g, ctx) {
    const v = g.view; const me = ctx.me; const esc = ctx.esc; const K = Kit;
    if (st.for !== `${g.id}:${v.phase}:${v.turn}`) { st.for = `${g.id}:${v.phase}:${v.turn}`; st.mode = null; st.dis = {}; }
    const active = v.status === 'active'; const my = active && v.turn === me;
    const nameOf = (p) => (p === me ? 'You' : esc(ctx.label ? ctx.label(p) : p));
    const pc = (p) => PC[v.players.indexOf(p)];
    const mode = v.phase === 'setup-settlement' ? 'settle' : v.phase === 'setup-road' ? 'road' : v.phase === 'robber' ? 'robber' : v.free ? 'road' : st.mode;
    const hexes = v.hexes.map((h, i) => `<g class="ct-h ${my && mode === 'robber' && i !== v.robber ? 'pick' : ''}" data-hex="${i}"><polygon points="${h.corners.map((c) => `${v.V[c].x},${v.V[c].y}`).join(' ')}" fill="${RC[h.res]}"/>${h.num ? `<circle cx="${h.x}" cy="${h.y}" r=".36" class="ct-num"/><text x="${h.x}" y="${h.y + 0.13}" class="ct-nt ${h.num === 6 || h.num === 8 ? 'red' : ''}">${h.num}</text>` : ''}${i === v.robber ? `<text x="${h.x}" y="${h.y + (h.num ? -0.42 : 0.15)}" class="ct-rob">🥷</text>` : ''}</g>`).join('');
    const ports = v.ports.map((p) => { const e = v.E[p.edge]; const mx = (v.V[e.a].x + v.V[e.b].x) / 2; const my2 = (v.V[e.a].y + v.V[e.b].y) / 2; const L = Math.hypot(mx, my2); const px = mx / L * (L + 0.45); const py = my2 / L * (L + 0.45); return `<line x1="${v.V[e.a].x}" y1="${v.V[e.a].y}" x2="${px}" y2="${py}" class="ct-pl"/><line x1="${v.V[e.b].x}" y1="${v.V[e.b].y}" x2="${px}" y2="${py}" class="ct-pl"/><circle cx="${px}" cy="${py}" r=".3" class="ct-port"/><text x="${px}" y="${py + 0.1}" class="ct-pt">${p.kind === 'any' ? '3:1' : `${RI[p.kind]}`}</text>`; }).join('');
    const roads = v.E.map((e, i) => { const o = v.roads[i]; const pick = my && mode === 'road' && o === undefined; if (!o && !pick) return ''; return `<line x1="${v.V[e.a].x}" y1="${v.V[e.a].y}" x2="${v.V[e.b].x}" y2="${v.V[e.b].y}" class="ct-r ${o ? '' : 'pick'}" ${o ? `stroke="${pc(o)}"` : ''} data-e="${i}"/>`; }).join('');
    const corners = v.V.map((c, i) => { const b = v.bld[i]; if (b) return `<g data-v="${i}" class="ct-b ${my && mode === 'city' && b.p === me && !b.city ? 'pick' : ''}">${b.city ? `<rect x="${c.x - 0.2}" y="${c.y - 0.2}" width=".4" height=".4" fill="${pc(b.p)}"/>` : `<circle cx="${c.x}" cy="${c.y}" r=".16" fill="${pc(b.p)}"/>`}</g>`; return my && mode === 'settle' ? `<circle cx="${c.x}" cy="${c.y}" r=".14" class="ct-v" data-v="${i}"/>` : ''; }).join('');
    const seats = v.players.map((p) => { const x = v.seats[p]; return `<span class="mo-p ${v.current === p ? 'turn' : ''}"><i style="background:${pc(p)}"></i>${nameOf(p)} <b>${x.vp} VP</b><small>🃏${x.cards} · 📜${x.dev} · ⚔${x.knights}${x.army ? '🏅' : ''} · 🛤${x.road}${x.longest ? '🏅' : ''}</small></span>`; }).join('');
    const res = v.res ? RES.map((r) => `<span class="ct-res" style="background:${RC[r]}">${RI[r]} <b>${v.res[r]}</b><small>${v.rates[r]}:1</small></span>`).join('') : '';
    let act = ''; let hint = '';
    if (v.phase === 'discard' && v.discardNeed) { const n = Object.values(st.dis).reduce((a, b) => a + b, 0); hint = `A 7! Discard ${v.discardNeed} cards.`; act = `<div class="ly-row">${RES.map((r) => `<span class="ct-dis">${RI[r]} ${st.dis[r] || 0}<button class="btn" data-dis="${r}" ${v.res[r] > (st.dis[r] || 0) ? '' : 'disabled'}>+</button></span>`).join('')}<button class="btn primary" data-a="discard" ${n === v.discardNeed ? '' : 'disabled'}>Discard ${n}/${v.discardNeed}</button><button class="btn" data-a="dis-clear">Reset</button></div>`; }
    else if (my && v.phase.startsWith('setup')) hint = v.phase === 'setup-settlement' ? 'Tap a corner for your settlement.' : 'Tap a side next to it for your road.';
    else if (my && v.phase === 'robber') hint = 'Move the robber: tap a hex.';
    else if (my && v.phase === 'roll') { hint = 'Roll the dice.'; act = `<div class="ly-row"><button class="btn primary" data-a="roll">🎲 Roll</button>${!v.played && v.dev.includes('knight') ? '<button class="btn" data-play="knight">Play Knight first</button>' : ''}</div>`; }
    else if (my && v.phase === 'main') {
      hint = v.free ? `Road Building: place ${v.free} free road${v.free > 1 ? 's' : ''}.` : mode ? `Tap where to build the ${mode === 'settle' ? 'settlement' : mode}.` : 'Build, trade, or end your turn.';
      const dev = !v.played ? [...new Set(v.dev.filter((c) => c !== 'vp'))].map((c) => `<button class="btn" data-play="${c}">${{ knight: '⚔ Knight', roads: '🛤 Road Building', plenty: '🎁 Year of Plenty', monopoly: '💰 Monopoly' }[c]}</button>`).join('') : '';
      act = `<div class="ly-row"><button class="btn ${mode === 'road' ? 'primary' : ''}" data-mode="road">🛤 Road</button><button class="btn ${mode === 'settle' ? 'primary' : ''}" data-mode="settle">🏠 Settlement</button><button class="btn ${mode === 'city' ? 'primary' : ''}" data-mode="city">🏙 City</button><button class="btn" data-a="buy-dev">📜 Buy dev card</button><button class="btn primary" data-a="end">End turn</button></div>
        <div class="ly-row"><span>Bank trade:</span><select data-give>${RES.map((r) => `<option ${st.give === r ? 'selected' : ''} value="${r}">give ${v.rates[r]} ${r}</option>`).join('')}</select><select data-get>${RES.map((r) => `<option ${st.get === r ? 'selected' : ''} value="${r}">get 1 ${r}</option>`).join('')}</select><button class="btn" data-a="trade">Trade</button></div>
        ${dev ? `<div class="ly-row">${dev}<select data-r1>${RES.map((r) => `<option ${st.r1 === r ? 'selected' : ''}>${r}</option>`).join('')}</select><select data-r2>${RES.map((r) => `<option ${st.r2 === r ? 'selected' : ''}>${r}</option>`).join('')}</select><small class="ly-note">(picks for Year of Plenty / Monopoly)</small></div>` : ''}`;
    }
    const status = !active ? `${v.winners.map(nameOf).join(' and ')} win${v.winners.length > 1 ? '' : 's'}!` : my || (v.phase === 'discard' && v.discardNeed) ? hint : v.phase === 'discard' ? 'Waiting for discards…' : `${nameOf(v.current)}'s turn.`;
    root.innerHTML = `<section class="fc std ct">
      <header class="fc-top"><span class="fc-round">Catan</span>${v.dice ? `<span>🎲 ${v.dice[0]} + ${v.dice[1]} = <b>${v.dice[0] + v.dice[1]}</b></span>` : ''}</header>
      <div class="mo-ps">${seats}</div>
      <p class="fc-status ${my ? 'go' : ''}">${status}</p>
      <svg class="ct-map" viewBox="-5 -4.6 10 9.2">${ports}${hexes}${roads}${corners}</svg>
      <div class="ly-row ct-hand">${res}${v.dev.length || v.newDev.length || v.vpCards ? `<span class="ly-note">Dev: ${[...v.dev, ...v.newDev.map((c) => `${c} (new)`)].join(', ')}${v.vpCards ? ` · ${v.vpCards} VP card${v.vpCards > 1 ? 's' : ''}` : ''}</span>` : ''}</div>
      ${act}
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['Costs: road = wood + brick; settlement = wood + brick + sheep + wheat; city = 2 wheat + 3 ore; development card = sheep + wheat + ore.', 'Settlements need two corners of space and must touch your road (except during setup). Cities upgrade settlements and produce double.', 'A 7: anyone with more than 7 cards discards half, then the roller moves the robber and steals a card from someone next to it.', 'Longest Road (5+) and Largest Army (3+ knights) are worth 2 points each. First to 10 points wins. Bank trades are 4:1, or 3:1 / 2:1 at your ports.'])}
    </section>`;
    K.wire(root, g, ctx, 'catan');
    const sec = root.querySelector('.ct');
    sec.addEventListener('change', (e) => { const t = e.target; if (t.matches('[data-give]')) st.give = t.value; if (t.matches('[data-get]')) st.get = t.value; if (t.matches('[data-r1]')) st.r1 = t.value; if (t.matches('[data-r2]')) st.r2 = t.value; });
    sec.addEventListener('click', (e) => {
      if (e.target.closest('.kit-more') || !active) return;
      const dis = e.target.closest('[data-dis]'); if (dis) { st.dis[dis.dataset.dis] = (st.dis[dis.dataset.dis] || 0) + 1; return ctx.redraw(); }
      const a = e.target.closest('[data-a]');
      if (a && a.dataset.a === 'discard') { const cards = st.dis; st.dis = {}; return ctx.move({ type: 'discard', cards }); }
      if (a && a.dataset.a === 'dis-clear') { st.dis = {}; return ctx.redraw(); }
      if (!my) return;
      const md = e.target.closest('[data-mode]'); if (md) { st.mode = st.mode === md.dataset.mode ? null : md.dataset.mode; return ctx.redraw(); }
      const pl = e.target.closest('[data-play]'); if (pl) return ctx.move({ type: 'play', card: pl.dataset.play, r1: st.r1, r2: st.r2 });
      if (a) { const k = a.dataset.a; if (k === 'trade') return ctx.move({ type: 'trade', give: st.give, get: st.get }); return ctx.move({ type: k }); }
      const ed = e.target.closest('[data-e]'); if (ed && mode === 'road') return ctx.move({ type: 'road', e: Number(ed.dataset.e) });
      const vx = e.target.closest('[data-v]'); if (vx && (mode === 'settle' || mode === 'city')) return ctx.move({ type: mode, v: Number(vx.dataset.v) });
      const hx = e.target.closest('[data-hex]'); if (hx && mode === 'robber') return ctx.move({ type: 'robber', hex: Number(hx.dataset.hex) });
    });
  }
  GameUI.catan = { render };
})();
