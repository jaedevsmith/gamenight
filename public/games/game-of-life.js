'use strict';
// The Game of Life: the road as a winding strip, everyone's car, money and family, and the spinner.
(() => {
  const CAR = ['#d0432b', '#1f6fd1', '#2e9b47', '#e8b100', '#7a3a8a', '#e8775a'];
  const ICON = { payday: '💵', gain: '＋', lose: '－', raise: '⬆', baby: '👶', stop: '⛔' };
  function render(root, g, ctx) {
    const v = g.view; const me = ctx.me; const esc = ctx.esc; const K = Kit;
    const active = v.status === 'active'; const my = active && v.turn === me;
    const nameOf = (p) => (p === me ? 'You' : esc(ctx.label ? ctx.label(p) : p));
    const road = v.road.map((k, i) => { const cars = v.players.filter((p) => v.ps[p].path === 'road' && v.ps[p].at === i).map((p) => `<i style="background:${CAR[v.players.indexOf(p)]}" title="${esc(p)}"></i>`).join(''); return `<span class="gl-sp k-${k}">${ICON[k] || ''}${cars ? `<b>${cars}</b>` : ''}</span>`; }).join('');
    const early = v.players.filter((p) => v.ps[p].path !== 'road').map((p) => `${nameOf(p)}: ${v.ps[p].path ? (v.ps[p].path === 'college' ? 'at college' : 'starting work') : 'at the start'}`).join(' · ');
    const cards = v.players.map((p, i) => { const pl = v.ps[p]; return `<div class="gl-p ${v.turn === p ? 'turn' : ''}"><b><i style="background:${CAR[i]}"></i>${nameOf(p)}${pl.retired ? ' 🏖️' : ''}</b><span>💰 ${pl.cash}${pl.loans ? ` · loans ${pl.loans * 50}` : ''}</span><span>${pl.job ? `${pl.job}, salary ${pl.salary}` : 'no job yet'}</span><span>${pl.married ? '💍 ' : ''}${pl.kids ? `${'👶'.repeat(Math.min(pl.kids, 6))} ` : ''}${pl.house ? `🏠 ${pl.house.name}` : ''}</span><small>${esc(pl.where || '')}</small><small>worth about ${pl.worth}</small></div>`; }).join('');
    let act = '';
    if (my && v.phase === 'path') act = `<div class="ly-row"><button class="btn primary" data-path="college">🎓 College (100 in loans, better careers)</button><button class="btn" data-path="career">💼 Straight to work</button></div>`;
    else if (my && v.phase === 'career') act = `<div class="ly-row">${v.offer.map((o, i) => `<button class="btn primary" data-career="${i}">${o.job}<br><small>salary ${o.salary}</small></button>`).join('')}</div>`;
    else if (my && v.phase === 'house') act = `<div class="ly-row">${v.offer.map((o, i) => `<button class="btn primary" data-house="${i}">🏠 ${o.name}<br><small>${o.price}</small></button>`).join('')}<button class="btn" data-house="none">Keep renting</button></div>`;
    else if (my) act = '<div class="ly-row"><button class="btn primary gl-spin" data-spin="1">🎡 Spin</button></div>';
    const status = !active ? `${v.winners.map(nameOf).join(' and ')} retire${v.winners.length > 1 ? '' : 's'} richest!` : my ? 'Your turn.' : `${nameOf(v.turn)}'s turn.`;
    root.innerHTML = `<section class="fc std gl">
      <header class="fc-top"><span class="fc-round">The Game of Life</span>${v.lastSpin ? `<span>${nameOf(v.lastSpin.by)} spun <b>${v.lastSpin.n}</b></span>` : ''}</header>
      <p class="fc-status ${my ? 'go' : ''}">${status}</p>
      ${act}
      <div class="gl-road">${road}<span class="gl-sp k-end">🏖️</span></div>
      ${early ? `<p class="ly-note">${early}</p>` : ''}
      <div class="gl-ps">${cards}</div>
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['Spin 1–10 and drive. College costs 100 in loans but opens better careers.', 'Paydays pay your salary when you land on or pass them. Marriage and the house are stops.', 'Run short and the bank lends 50 at a time; each loan costs 60 at the end.', 'At retirement: your cash, minus loans, plus your house\'s sale price, 50 per child and a bonus for retiring early (100/60/40/20). Richest wins.'])}
    </section>`;
    K.wire(root, g, ctx, 'life');
    root.querySelector('.gl').addEventListener('click', (e) => {
      if (!my || e.target.closest('.kit-more')) return;
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.path) return ctx.move({ type: 'path', path: d.path });
      if (d.career) return ctx.move({ type: 'career', pick: Number(d.career) });
      if (d.house) return ctx.move({ type: 'house', pick: d.house === 'none' ? null : Number(d.house) });
      if (d.spin) return ctx.move({ type: 'spin' });
    });
  }
  GameUI['game-of-life'] = { render };
})();
