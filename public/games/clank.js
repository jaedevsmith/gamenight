'use strict';
// Clank!: the dungeon map (tap a neighbouring room to move), the dungeon row to buy from or fight,
// your hand and what it's given you this turn, and everyone's damage and clank.
(() => {
  const PC = ['#d0432b', '#1f6fd1', '#2e9b47', '#e8b100'];
  const fx = (c) => [c.skill ? `✨${c.skill}` : '', c.boots ? `👢${c.boots}` : '', c.swords ? `⚔${c.swords}` : '', c.clank ? `🔔${c.clank > 0 ? '+' : ''}${c.clank}` : '', c.gold ? `🪙${c.gold}` : '', c.draw ? `🃏+${c.draw}` : '', c.heal ? `❤️${c.heal}` : '', c.points ? `★${c.points}` : ''].filter(Boolean).join(' ');
  function render(root, g, ctx) {
    const v = g.view; const me = ctx.me; const esc = ctx.esc; const K = Kit;
    const active = v.status === 'active'; const my = active && v.turn === me;
    const nameOf = (p) => (p === me ? 'You' : esc(ctx.label ? ctx.label(p) : p));
    const pc = (p) => PC[v.players.indexOf(p)];
    const R = v.rooms; const exits = new Set(v.exits.map((x) => x.to));
    const tun = v.tunnels.map(([a, b, k]) => `<line x1="${R[a].x}" y1="${R[a].y}" x2="${R[b].x}" y2="${R[b].y}" class="ck-t ${k}"/>${k ? `<text x="${(R[a].x + R[b].x) / 2}" y="${(R[a].y + R[b].y) / 2 + 1}" class="ck-k">${k === 'steep' ? '👢👢' : '👹'}</text>` : ''}`).join('');
    const rooms = R.map((r, i) => { const here = v.players.filter((p) => v.seats[p].at === i && !v.seats[p].out); return `<g class="ck-r ${my && exits.has(i) ? 'go' : ''}" data-room="${i}"><circle cx="${r.x}" cy="${r.y}" r="4.2" class="d${r.depth}"/><text x="${r.x}" y="${r.y - 5.2}" class="ck-n">${r.name}</text>${r.art ? `<text x="${r.x}" y="${r.y + 1.2}" class="ck-a">🏆${r.art}</text>` : r.gold ? `<text x="${r.x}" y="${r.y + 1.2}" class="ck-a">🪙${r.gold}</text>` : r.heal ? `<text x="${r.x}" y="${r.y + 1.2}" class="ck-a">❤️</text>` : ''}${here.map((p, k) => `<circle cx="${r.x - 3 + k * 2}" cy="${r.y + 3.4}" r="1.1" fill="${pc(p)}" stroke="#000" stroke-width=".2"/>`).join('')}</g>`; }).join('');
    const seats = v.players.map((p) => { const x = v.seats[p]; return `<span class="mo-p ${v.turn === p ? 'turn' : ''} ${x.out ? 'out' : ''}"><i style="background:${pc(p)}"></i>${nameOf(p)}<small>❤️ ${10 - x.dmg}/10 · 🔔 ${v.area[p]} · 🪙 ${x.gold}${x.artifact ? ` · 🏆${x.artifact}` : ''}${x.out ? ` · ${x.out}` : x.turnsLeft !== null ? ` · ${x.turnsLeft} turns left` : ''}${x.score !== null ? ` · ${x.score} pts` : ''}</small></span>`; }).join('');
    const row = v.row.map((c, i) => `<button class="ck-c ${c.monster ? 'mon' : ''} ${c.dragon ? 'drg' : ''}" data-buy="${i}" ${my ? '' : 'disabled'}><b>${c.name}</b><small>${c.monster ? `⚔${c.monster[0]} → ${fx(c.monster[1])}` : `cost ✨${c.cost}`}</small><small>${fx(c)}</small>${c.dragon ? '<em>🐉</em>' : ''}</button>`).join('');
    const hand = v.hand.map((c, i) => `<button class="ck-c" data-play="${i}"><b>${c.name}</b><small>${fx(c)}</small></button>`).join('');
    const pl = v.seats[me];
    const status = !active ? `${v.winners.map(nameOf).join(' and ')} win${v.winners.length > 1 ? '' : 's'}!` : my ? (v.hand.length ? 'Play your cards.' : 'Buy, fight, move — then end your turn.') : `${nameOf(v.turn)}'s turn.`;
    root.innerHTML = `<section class="fc std ck">
      <header class="fc-top"><span class="fc-round">Clank!${v.countdown ? ' · countdown!' : ''}</span><span>🐉 rage ${v.rage} · bag ${v.bag}</span></header>
      <div class="mo-ps">${seats}</div>
      <p class="fc-status ${my ? 'go' : ''}">${status}</p>
      ${v.lastAttack ? `<p class="ly-note">Last dragon attack: ${Object.entries(v.lastAttack.hits).map(([p, h]) => `${nameOf(p)} −${h}`).join(', ') || 'missed everyone'}.</p>` : ''}
      <svg class="ck-map" viewBox="0 -3 100 83">${tun}${rooms}</svg>
      ${my ? `<div class="ly-row"><span class="ck-pool">✨ ${v.pool.skill} · 👢 ${v.pool.boots} · ⚔ ${v.pool.swords}</span>${v.hand.length ? '<button class="btn primary" data-a="play-all">Play all</button>' : ''}${pl && !pl.artifact && v.rooms[pl.at].art ? '<button class="btn primary" data-a="take">🏆 Take the artifact</button>' : ''}${pl && pl.at === 0 && (pl.artifact || pl.gold) ? '<button class="btn" data-a="leave">🚪 Leave the dungeon</button>' : ''}<button class="btn" data-a="end" ${v.hand.length ? 'disabled' : ''}>End turn</button></div>` : ''}
      <div class="ck-hand">${hand}</div>
      <h4 class="ck-h">Dungeon row <small>(${v.deckLeft} left)</small></h4><div class="ck-row">${row}</div>
      ${my ? `<p class="ly-note">Deck ${v.deckCount} · discard ${v.discardCount}</p>` : ''}
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['Play your cards for ✨ skill (buy cards from the row), 👢 boots (one per tunnel, two for steep ones) and ⚔ swords (fight monsters in the row, or get through 👹 tunnels without a wound).', '🔔 Clank puts your cubes in the dragon\'s reach. When a 🐉 card fills the row, and every countdown turn, the dragon draws cubes from the bag: each of yours is a wound.', 'Take one 🏆 artifact (the dragon gets angrier) and make it back to the Entrance: +20 for escaping with it. Ten wounds and you\'re out — keep your points only if you were near the surface.', 'When the first player is out, everyone else has four more turns. Score: artifact + gold + card stars.'])}
    </section>`;
    K.wire(root, g, ctx, 'clank');
    root.querySelector('.ck').addEventListener('click', (e) => {
      if (e.target.closest('.kit-more') || !my) return;
      const r = e.target.closest('[data-room]'); if (r) { const i = Number(r.dataset.room); if (exits.has(i)) return ctx.move({ type: 'go', to: i }); return; }
      const p = e.target.closest('[data-play]'); if (p) return ctx.move({ type: 'play', i: Number(p.dataset.play) });
      const b = e.target.closest('[data-buy]'); if (b) return ctx.move({ type: 'buy', i: Number(b.dataset.buy) });
      const a = e.target.closest('[data-a]'); if (a) return ctx.move({ type: a.dataset.a });
    });
  }
  GameUI.clank = { render };
})();
