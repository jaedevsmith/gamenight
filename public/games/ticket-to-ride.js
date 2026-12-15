'use strict';
// Ticket to Ride: the USA map (tap a route to claim it), the five face-up cards and the deck, your hand
// and tickets.
(() => {
  const HEX = { red: '#d9332b', orange: '#f08a24', yellow: '#f2cf2e', green: '#3aa04a', blue: '#2a6fd1', pink: '#e87ab8', white: '#f4f4f4', black: '#2a2a2a', gray: '#9a9a9a', loco: 'url(#rainbow)' };
  const PC = ['#c0392b', '#1f5fbf', '#2e9b47', '#e8b100', '#7a3a8a'];
  const st = { route: null, pick: [], for: null, color: null };
  function render(root, g, ctx) {
    const v = g.view; const me = ctx.me; const esc = ctx.esc; const K = Kit;
    if (st.for !== `${g.id}:${v.moveNo}`) { st.for = `${g.id}:${v.moveNo}`; st.route = null; st.color = null; if (!v.offer.length) st.pick = []; }
    const active = v.status === 'active'; const my = active && v.turn === me;
    const nameOf = (p) => (p === me ? 'You' : esc(ctx.label ? ctx.label(p) : p));
    const pc = (p) => PC[v.players.indexOf(p)];
    const C = v.cities;
    const lines = v.routes.map((r) => {
      const twin = v.routes.find((x) => x.id !== r.id && x.a === r.a && x.b === r.b); const off = twin ? (r.id < twin.id ? -0.7 : 0.7) : 0;
      const [x1, y1] = C[r.a]; const [x2, y2] = C[r.b]; const dx = x2 - x1; const dy = y2 - y1; const L = Math.hypot(dx, dy); const nx = -dy / L * off; const ny = dx / L * off;
      const seg = (L - 3) / r.len;
      return `<line class="tt-r ${st.route === r.id ? 'sel' : ''} ${r.owner ? 'own' : ''} ${r.blocked ? 'blk' : ''}" data-r="${r.id}" x1="${x1 + nx}" y1="${y1 + ny}" x2="${x2 + nx}" y2="${y2 + ny}" stroke="${r.owner ? pc(r.owner) : HEX[r.color]}" stroke-dasharray="${r.owner ? 'none' : `${(seg - 0.5).toFixed(2)} 0.5`}" stroke-dashoffset="-1.5"/>`;
    }).join('');
    const cities = Object.entries(C).map(([n, [x, y]]) => `<circle cx="${x}" cy="${y}" r="1" class="tt-c"/><text x="${x}" y="${y - 1.6}" class="tt-n">${n}</text>`).join('');
    const hand = Object.entries(v.cards.reduce((m, c) => ({ ...m, [c]: (m[c] || 0) + 1 }), {})).map(([c, n]) => `<span class="tt-card" style="background:${c === 'loco' ? 'linear-gradient(90deg,#d9332b,#f2cf2e,#3aa04a,#2a6fd1,#e87ab8)' : HEX[c]}"><b>${n}</b>${c === 'loco' ? '🚂' : ''}</span>`).join('');
    const market = v.market.map((c, i) => `<button class="tt-card big" data-draw="${i}" style="background:${c === 'loco' ? 'linear-gradient(90deg,#d9332b,#f2cf2e,#3aa04a,#2a6fd1,#e87ab8)' : HEX[c]}" ${my && (v.phase === 'turn' || (v.phase === 'draw2' && c !== 'loco')) ? '' : 'disabled'}>${c === 'loco' ? '🚂' : ''}</button>`).join('');
    const r = st.route !== null ? v.routes[st.route] : null;
    const colorsFor = r && r.color === 'gray' ? [...new Set(v.cards.filter((c) => c !== 'loco'))] : [];
    const routeBox = r ? `<div class="mo-act"><b>${r.a} – ${r.b}</b> · ${r.len} ${r.color} · ${{ 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15 }[r.len]} points${r.owner ? ` · ${nameOf(r.owner)}'s` : r.blocked ? ' · closed' : ''}${my && v.phase === 'turn' && !r.owner && !r.blocked ? `<div class="ly-row">${r.color === 'gray' ? colorsFor.map((c) => `<button class="btn" data-claim="${c}" style="border-color:${HEX[c]}">Pay with ${c}</button>`).join('') + (v.cards.includes('loco') && !colorsFor.length ? '<button class="btn" data-claim="red">Pay with locomotives</button>' : '') : `<button class="btn primary" data-claim="${r.color}">Claim it</button>`}</div>` : ''}</div>` : '';
    const offer = v.offer.length ? `<div class="mo-act"><b>Keep at least ${v.phase === 'setup' ? 2 : 1}:</b>${v.offer.map((t) => `<label class="tt-tk"><input type="checkbox" data-tk="${t.id}" ${st.pick.includes(t.id) ? 'checked' : ''}> ${t.a} → ${t.b} <b>${t.pts}</b></label>`).join('')}<button class="btn primary" data-keep="1">Keep these</button></div>` : '';
    const seats = v.players.map((p) => `<span class="mo-p ${v.current === p && v.phase !== 'setup' ? 'turn' : ''}"><i style="background:${pc(p)}"></i>${nameOf(p)} <b>${v.seats[p].score}</b><small>🚃 ${v.seats[p].trains} · 🃏 ${v.seats[p].cards} · 🎫 ${v.seats[p].tickets}${v.seats[p].longest ? ' · longest' : ''}</small></span>`).join('');
    const status = !active ? `${v.winners.map(nameOf).join(' and ')} win${v.winners.length > 1 ? '' : 's'}!` : v.phase === 'setup' ? (v.offer.length ? 'Choose your destination tickets.' : 'Waiting for the others to choose tickets.') : my ? (v.phase === 'draw2' ? 'Draw your second card.' : v.phase === 'tickets' ? 'Choose new tickets.' : 'Your turn: draw cards, tap a route to claim, or take tickets.') : `${nameOf(v.current)}'s turn.`;
    root.innerHTML = `<section class="fc std tt">
      <header class="fc-top"><span class="fc-round">Ticket to Ride${v.lastRound ? ' · last round!' : ''}</span><span>${v.deck} in the deck</span></header>
      <div class="mo-ps">${seats}</div>
      <p class="fc-status ${my || v.offer.length ? 'go' : ''}">${status}</p>
      ${offer}
      <svg class="tt-map" viewBox="0 0 100 80"><defs><linearGradient id="rainbow"><stop offset="0" stop-color="#d9332b"/><stop offset=".5" stop-color="#3aa04a"/><stop offset="1" stop-color="#2a6fd1"/></linearGradient></defs>${lines}${cities}</svg>
      ${routeBox}
      <div class="tt-market">${market}<button class="tt-card big deck" data-draw="deck" ${my && (v.phase === 'turn' || v.phase === 'draw2') && v.deck ? '' : 'disabled'}>🂠</button>${my && v.phase === 'turn' ? `<button class="btn" data-tix="1" ${v.ticketsLeft ? '' : 'disabled'}>🎫 Draw tickets</button>` : ''}</div>
      <div class="tt-hand">${hand || '<span class="ly-note">No cards</span>'}</div>
      <div class="tt-tix">${v.tickets.map((t) => `<span class="tt-t ${t.done ? 'done' : ''}">${t.done ? '✅' : '🎫'} ${t.a} → ${t.b} <b>${t.pts}</b></span>`).join('')}</div>
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['On your turn do one: draw two train cards (a face-up locomotive counts as both), claim a route by paying that many cards of its color (gray: any one color; locomotives are wild), or draw three tickets and keep at least one.', 'Routes score 1, 2, 4, 7, 10, 15 for lengths 1–6. Completed tickets add their points; unfinished ones subtract them. Longest continuous route: +10.', 'With 2 or 3 players only one track of a double route can be used.', 'When someone has two trains or fewer left, everyone gets one final turn.'])}
    </section>`;
    K.wire(root, g, ctx, 'ttr');
    const sec = root.querySelector('.tt');
    sec.addEventListener('change', (e) => { const t = e.target.closest('[data-tk]'); if (t) { const id = Number(t.dataset.tk); st.pick = t.checked ? [...st.pick, id] : st.pick.filter((x) => x !== id); } });
    sec.addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const rl = e.target.closest('[data-r]'); if (rl) { const id = Number(rl.dataset.r); st.route = st.route === id ? null : id; return ctx.redraw(); }
      if (e.target.closest('[data-keep]')) { const ids = st.pick; return ctx.move({ type: 'keep', ids }); }
      if (!my) return;
      const d = e.target.closest('[data-draw]'); if (d) return ctx.move({ type: 'draw', from: d.dataset.draw });
      const c = e.target.closest('[data-claim]'); if (c) return ctx.move({ type: 'claim', route: st.route, color: c.dataset.claim });
      if (e.target.closest('[data-tix]')) return ctx.move({ type: 'tickets' });
    });
  }
  GameUI['ticket-to-ride'] = { render };
})();
