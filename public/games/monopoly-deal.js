'use strict';
// Monopoly Deal table. Tap a card in your hand to see what it can do. Sly Deal and Forced Deal ask you
// to tap the property you want. When someone hits you with rent or a deal, a box at the top asks you
// to pay (tap the cards to pay with) or say no.
(() => {
  const R = MonopolyDealRules;
  let scope = null;
  let sheet = null; // { card } hand card whose options are open, or { tableCard } a wildcard on your table
  let sheetMoves = [];
  let aim = null; // { kind: 'sly' | 'forced', card, take? }: picking properties on the table
  let paySel = new Set();
  let discSel = new Set();

  const M = (n) => `${n}M`;
  const short = (name) => name.replace(/ (Avenue|Place|Gardens|Railroad)$/, '').replace(/^St\. /, 'St ');
  const colorBand = (colors) => (colors.length > 2 ? 'linear-gradient(90deg,#d93a32,#f0912e,#f2d230,#2e9b57,#8fd0ef,#2a4fa8,#d95b9b)' : colors.length === 2 ? `linear-gradient(90deg, ${R.COLORS[colors[0]].hex} 0 50%, ${R.COLORS[colors[1]].hex} 50% 100%)` : R.COLORS[colors[0]].hex);
  const darkText = (c) => ['lightblue', 'yellow', 'utility', 'orange'].includes(c);

  function cardHtml(c, o = {}) {
    const cls = `md-card k-${c.kind}${o.sel ? ' sel' : ''}${o.fresh ? ' fresh' : ''}${o.drawn ? ' drawn' : ''}${o.pick ? ' pickable' : ''}${o.mini ? ' mini' : ''}`;
    const attrs = `${o.data || ''} aria-label="${o.label || c.name || M(c.value)}"`;
    const tag = o.button ? 'button' : 'div';
    let body;
    if (c.kind === 'money') body = `<span class="md-big">${M(c.value)}</span>`;
    else if (c.kind === 'property' || c.kind === 'wild') {
      const colors = c.kind === 'property' ? [c.color] : c.colors;
      const on = c.kind === 'wild' && c.colors.length === 2 && o.as ? o.as : null;
      const head = c.kind === 'property' ? short(c.name) : c.colors.length > 2 ? 'Any color' : 'Wild';
      const rents = c.kind === 'property' ? R.COLORS[c.color].rent.map((r, i) => `<i>${i + 1}</i>${M(r)}`).join(' ') : c.colors.length === 2 ? c.colors.map((x) => R.COLORS[x].name).join(' / ') : 'Any set';
      body = `<span class="md-band ${colors.length === 1 && darkText(colors[0]) ? 'dark' : ''}" style="background:${colorBand(on ? [on] : colors)}">${head}</span>${o.mini ? '' : `<span class="md-rents">${rents}</span>`}`;
    } else if (c.kind === 'rent') body = `<span class="md-rent-dot" style="background:${colorBand(c.colors)}"></span><span class="md-name">Rent</span>${o.mini ? '' : `<span class="md-sub">${c.colors.length > 2 ? 'Any color, one player' : c.colors.map((x) => R.COLORS[x].name).join(' / ')}</span>`}`;
    else body = `<span class="md-name">${R.ACTIONS[c.action].name}</span>${o.mini ? '' : `<span class="md-sub">${R.ACTIONS[c.action].text}</span>`}`;
    const val = c.value ? `<span class="md-val">${M(c.value)}</span>` : '';
    return `<${tag} class="${cls}" ${attrs}>${body}${val}</${tag}>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const nowScope = `${g.id}:${g.version}`;
    if (scope !== nowScope) { scope = nowScope; sheet = null; aim = null; paySel = new Set(); discSel = new Set(); }
    const seated = v.players.includes(me);
    const myTurn = v.turn === me && v.status === 'active' && !v.pending;
    const p = v.pending;
    const myAnswer = p && v.waitingOn.includes(me);
    const amTarget = myAnswer && p.targets[me] && p.targets[me].stage === 'target';
    const amActor = myAnswer && p.by === me;
    const jsno = v.hand.find((c) => c.action === 'justsayno');
    const opps = ctx.othersAt(v.players);
    const name = (q) => (q === me ? 'You' : esc(ctx.label ? ctx.label(q) : q));
    const recentIds = new Set(v.recent.length ? v.recent[v.recent.length - 1].cards : []);
    const drawn = new Set(v.lastDrawn || []);
    const bankTotal = (q) => R.cardsValue(v.banks[q]);
    const mySetsByColor = {};
    for (const s of v.sets[me] || []) (mySetsByColor[s.color] = mySetsByColor[s.color] || []).push(s);

    // ---- the box at the top: whatever's being asked of you, or what's going on ----
    let prompt = '';
    if (v.status === 'finished') {
      const w = v.winners;
      prompt = `<div class="md-prompt done">${w.includes(me) ? 'You win! Three complete sets.' : `${esc(w.join(' and '))} ${w.length > 1 ? 'tie' : 'wins'}.`}<div class="md-actions"><a class="btn primary" href="#/">Back to all games</a></div></div>`;
    } else if (amTarget) {
      const what = p.kind === 'pay' ? `${name(p.by)} wants <b>${M(p.amount)}</b> (${esc(p.label)}).` : p.kind === 'dealbreaker' ? `${name(p.by)} played <b>Deal Breaker</b> on your ${R.COLORS[p.color].name} set!` : p.kind === 'sly' ? `${name(p.by)} played <b>Sly Deal</b> on your ${esc(findCard(v, me, p.take)?.name || 'property')}.` : `${name(p.by)} played <b>Forced Deal</b>: your ${esc(findCard(v, me, p.take)?.name || 'property')} for their ${esc(findCard(v, p.by, p.give)?.name || 'property')}.`;
      const nos = p.targets[me].nos ? ` <small>(they said no back)</small>` : '';
      if (p.kind === 'pay') {
        const sel = [...v.banks[me], ...tableCards(v, me)].filter((c) => paySel.has(c.id));
        const total = R.cardsValue(sel);
        const all = R.cardsValue([...v.banks[me], ...tableCards(v, me)].filter(R.canPay));
        const enough = total >= p.amount || (total === all && all < p.amount);
        prompt = `<div class="md-prompt ask">${what}${nos}<p class="md-hint">Tap cards in your bank or on your table to pay. Selected: <b>${M(total)}</b>${all < p.amount ? ` (you only have ${M(all)}, so it all goes)` : ''}. No change is given.</p><div class="md-actions">
          ${jsno ? `<button class="btn" data-act="sayno">Just Say No!</button>` : ''}
          <button class="btn sm" data-act="pay-auto">Pick for me</button>
          <button class="btn primary" data-act="pay" ${enough ? '' : 'disabled'}>Pay ${M(total)}</button></div></div>`;
      } else {
        prompt = `<div class="md-prompt ask">${what}${nos}<div class="md-actions">${jsno ? `<button class="btn" data-act="sayno">Just Say No!</button>` : ''}<button class="btn primary" data-act="accept">Let it happen</button></div></div>`;
      }
    } else if (amActor) {
      const t = Object.keys(p.targets).find((x) => p.targets[x].stage === 'actor');
      prompt = `<div class="md-prompt ask">${name(t)} said <b>Just Say No</b> to your ${esc(p.label)}.<div class="md-actions">${jsno ? `<button class="btn" data-act="sayno-back" data-t="${esc(t)}">Just Say No back!</button>` : ''}<button class="btn primary" data-act="accept-no" data-t="${esc(t)}">OK</button></div></div>`;
    } else if (p) {
      const left = v.waitingOn.filter((x) => x !== me);
      prompt = `<div class="md-prompt">${esc(p.label)}${p.amount ? ` (${M(p.amount)})` : ''}: waiting on ${esc(ctx.listNames(left))}.</div>`;
    } else if (v.phase === 'discard' && v.turn === me) {
      const n = v.hand.length - v.handMax;
      prompt = `<div class="md-prompt ask">You're holding ${v.hand.length}. Tap ${n} card${n === 1 ? '' : 's'} to discard.<div class="md-actions"><button class="btn primary" data-act="discard" ${discSel.size === n ? '' : 'disabled'}>Discard ${discSel.size}/${n}</button></div></div>`;
    } else if (aim) {
      prompt = `<div class="md-prompt ask">${aim.kind === 'sly' ? 'Sly Deal: tap the property you want to steal.' : aim.take === undefined ? "Forced Deal: tap the property you want from someone else's table." : 'Now tap one of your properties to give in return.'}<p class="md-hint">Not from a complete set.</p><div class="md-actions"><button class="btn sm" data-act="aim-cancel">Cancel</button></div></div>`;
    } else if (myTurn) {
      prompt = `<div class="md-prompt go">Your turn: <b>${v.playsLeft}</b> play${v.playsLeft === 1 ? '' : 's'} left. Tap a card in your hand.${(v.sets[me] || []).some((s) => s.cards.some((c) => c.kind === 'wild')) ? ' Tap a wildcard on your table to move it (free).' : ''}<div class="md-actions"><button class="btn sm" data-act="end">End turn</button></div></div>`;
    } else prompt = `<div class="md-prompt">Waiting on ${esc(v.turn)}.</div>`;

    const last = v.recent.length ? `<p class="md-last">${esc(v.recent[v.recent.length - 1].text)}</p>` : '';

    // ---- tables ----
    const pickTake = aim && (aim.kind === 'sly' || aim.take === undefined);
    const pickGive = aim && aim.kind === 'forced' && aim.take !== undefined;
    const paying = amTarget && p.kind === 'pay';
    const setHtml = (q, s) => {
      const cards = s.cards.map((c) => {
        const pick = (q !== me && pickTake && !s.complete) || (q === me && pickGive && !s.complete) || (q === me && paying && R.canPay(c)) || (q === me && myTurn && !aim && c.kind === 'wild');
        const data = pick ? `data-tcard="${c.id}" data-owner="${esc(q)}"` : '';
        return cardHtml(c, { mini: true, button: pick, pick, sel: paySel.has(c.id) || (aim && aim.take === c.id), fresh: recentIds.has(c.id), as: s.color, data });
      }).join('');
      const blds = [s.house, s.hotel].filter(Boolean).map((b) => cardHtml(b, { mini: true, button: q === me && paying, pick: q === me && paying, sel: paySel.has(b.id), data: q === me && paying ? `data-tcard="${b.id}" data-owner="${esc(q)}"` : '' })).join('');
      return `<div class="md-set${s.complete ? ' complete' : ''}" style="--set:${R.COLORS[s.color].hex}"><div class="md-set-head">${R.COLORS[s.color].name} <span>${s.cards.length}/${R.COLORS[s.color].size} · rent ${M(s.rent)}</span></div><div class="md-set-cards">${cards}${blds}</div></div>`;
    };
    const bankHtml = (q) => {
      const cards = v.banks[q];
      if (q === me && paying) return `<div class="md-bank-cards">${cards.map((c) => cardHtml(c, { mini: true, button: true, pick: true, sel: paySel.has(c.id), data: `data-tcard="${c.id}" data-owner="${esc(q)}"` })).join('') || '<span class="md-empty">Empty</span>'}</div>`;
      return `<span class="md-bank-total">${M(bankTotal(q))}</span><span class="md-bank-n">${cards.length} card${cards.length === 1 ? '' : 's'}</span>`;
    };
    const playerHtml = (q) => {
      const done = v.complete[q].length;
      const up = v.waitingOn.includes(q);
      return `<section class="md-player${q === me ? ' me' : ''}${up ? ' up' : ''}">
        <header><b>${name(q)}</b><span class="md-meta">${done}/3 sets · ${q === me ? '' : `${v.handCounts[q]} in hand · `}bank ${M(bankTotal(q))}</span></header>
        <div class="md-sets">${v.sets[q].map((s) => setHtml(q, s)).join('') || '<span class="md-empty">No properties yet</span>'}</div>
        ${q === me ? `<div class="md-bank"><span class="md-bank-label">Bank</span>${bankHtml(q)}</div>` : ''}
      </section>`;
    };

    const handHtml = v.hand.map((c) => cardHtml(c, { button: true, sel: discSel.has(c.id) || (sheet && sheet.card === c.id), drawn: drawn.has(c.id), data: `data-hcard="${c.id}"` })).join('');

    // ---- the options for a tapped card ----
    let sheetHtml = '';
    sheetMoves = [];
    if (sheet && myTurn && !aim) {
      const opt = (label, mv, cls = '') => { sheetMoves.push(mv); return `<button class="btn ${cls}" data-opt="${sheetMoves.length - 1}">${label}</button>`; };
      let title = '';
      const buttons = [];
      if (sheet.card !== undefined) {
        const c = v.hand.find((x) => x.id === sheet.card);
        if (c) {
          title = c.name || M(c.value);
          const doubles = v.hand.filter((x) => x.action === 'doublerent');
          const opps2 = v.players.filter((q) => q !== me);
          if (c.kind === 'money') buttons.push(opt(`Bank it (${M(c.value)})`, { type: 'bank', card: c.id }, 'primary'));
          else if (c.kind === 'property') buttons.push(opt('Put it down', { type: 'property', card: c.id }, 'primary'));
          else if (c.kind === 'wild') for (const color of c.colors) { if (c.colors.length > 2 && !mySetsByColor[color]) continue; buttons.push(opt(`Put down as ${R.COLORS[color].name}`, { type: 'property', card: c.id, color })); }
          else if (c.kind === 'rent') {
            for (const color of c.colors) {
              if (!mySetsByColor[color]) continue;
              const amt = Math.max(...mySetsByColor[color].map((s) => s.rent));
              const targets = c.colors.length > 2 ? opps2 : [null];
              for (const t of targets) {
                const who = t ? esc(t) : 'everyone';
                buttons.push(opt(`${R.COLORS[color].name}: charge ${who} ${M(amt)}`, { type: 'rent', card: c.id, color, ...(t ? { target: t } : {}) }, 'primary'));
                if (doubles.length && v.playsLeft >= 2) buttons.push(opt(`…doubled: ${M(amt * 2)} (uses Double the Rent)`, { type: 'rent', card: c.id, color, ...(t ? { target: t } : {}), doubles: [doubles[0].id] }));
                if (doubles.length > 1 && v.playsLeft >= 3) buttons.push(opt(`…doubled twice: ${M(amt * 4)}`, { type: 'rent', card: c.id, color, ...(t ? { target: t } : {}), doubles: doubles.slice(0, 2).map((d) => d.id) }));
              }
            }
            if (!buttons.length) buttons.push(`<p class="md-hint">You don't have any of these colors on your table to charge rent on.</p>`);
          } else if (c.kind === 'action') {
            const a = c.action;
            if (a === 'passgo') buttons.push(opt('Play it: draw 2', { type: 'passgo', card: c.id }, 'primary'));
            if (a === 'birthday') buttons.push(opt(`Play it: everyone pays ${M(2)}`, { type: 'birthday', card: c.id }, 'primary'));
            if (a === 'debtcollector') for (const t of opps2) buttons.push(opt(`Collect ${M(5)} from ${esc(t)}`, { type: 'debt', card: c.id, target: t }, 'primary'));
            if (a === 'dealbreaker') { for (const t of opps2) for (const s of v.sets[t]) if (s.complete) buttons.push(opt(`Take ${esc(t)}'s ${R.COLORS[s.color].name} set`, { type: 'dealbreaker', card: c.id, target: t, color: s.color }, 'primary')); if (!buttons.length) buttons.push(`<p class="md-hint">Nobody has a complete set to take yet.</p>`); }
            if (a === 'slydeal' || a === 'forceddeal') buttons.push(`<button class="btn primary" data-act="aim" data-kind="${a === 'slydeal' ? 'sly' : 'forced'}" data-card="${c.id}">Play it: pick the property</button>`);
            if (a === 'house' || a === 'hotel') { for (const s of v.sets[me]) if (s.complete && !R.noBuildings(s.color) && (a === 'house' ? !s.house : s.house && !s.hotel)) buttons.push(opt(`Build on ${R.COLORS[s.color].name}`, { type: 'build', card: c.id, color: s.color }, 'primary')); if (!buttons.length) buttons.push(`<p class="md-hint">${a === 'house' ? 'Needs a complete set (not railroads or utilities).' : 'Needs a complete set with a house.'}</p>`); }
            if (a === 'doublerent') buttons.push(`<p class="md-hint">Play it from a rent card's options.</p>`);
            if (a === 'justsayno') buttons.push(`<p class="md-hint">Keep it: you'll be offered it when someone plays an action on you.</p>`);
          }
          if (c.kind === 'action' || c.kind === 'rent') buttons.push(opt(`Bank it as ${M(c.value)}`, { type: 'bank', card: c.id }));
          if (c.kind !== 'money' && c.kind !== 'property') title += `<small>${c.kind === 'action' ? esc(R.ACTIONS[c.action].text) : c.kind === 'rent' ? (c.colors.length > 2 ? 'Charge one player rent on any color you have.' : 'Charge everyone rent on one of these colors.') : ''}</small>`;
        }
      } else if (sheet.tableCard !== undefined) {
        const s = (v.sets[me] || []).find((x) => x.cards.some((c) => c.id === sheet.tableCard));
        const c = s && s.cards.find((x) => x.id === sheet.tableCard);
        if (c) { title = 'Move this wildcard'; for (const color of c.colors) if (color !== s.color) buttons.push(opt(`To ${R.COLORS[color].name}`, { type: 'move', card: c.id, color })); }
      }
      sheetHtml = `<div class="md-sheet" role="dialog"><div class="md-sheet-box"><p class="md-sheet-title">${title}</p><div class="md-sheet-btns">${buttons.join('')}</div><button class="link" data-act="sheet-close">Cancel</button></div></div>`;
    }

    root.innerHTML = `<section class="md">
      <header class="fc-top"><span class="fc-round">Monopoly Deal · ${v.deckCount} to draw</span><span>First to 3 sets</span></header>
      ${prompt}
      ${last}
      <div class="md-opps">${opps.map(playerHtml).join('')}</div>
      ${seated ? playerHtml(me) : ''}
      ${seated ? `<div class="md-hand-wrap${paying || aim || (amTarget && !paying) || amActor || v.status !== 'active' ? ' tucked' : ''}"><p class="md-hand-label">Your hand (${v.hand.length})</p><div class="md-hand">${handHtml || '<span class="md-empty">Empty. You draw 5 next turn.</span>'}</div></div>` : ''}
      ${sheetHtml}
      <details class="fc-more"><summary>Rules and recent moves</summary>
        <ul class="fc-log">
          <li>On your turn you draw 2 (5 if your hand is empty) and play up to 3 cards: money or actions into your bank, properties onto your table, or actions. Hold 7 at most when you end.</li>
          <li>Rent is set by how many of that color you have; houses (+3M) and hotels (+4M) go on complete sets. Double the Rent counts as a play.</li>
          <li>Pay debts from your bank and your table, never your hand. No change is given. Property you pay with goes to their table.</li>
          <li>Sly Deal and Forced Deal can't touch complete sets. Deal Breaker takes one. Just Say No stops any action, and can be said back.</li>
          <li>The any-color wildcards are worth nothing as money and need a real property in the set.</li>
        </ul>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
    </section>`;

    const more = root.querySelector('.fc-more');
    more.open = store.get('md-more-open', false);
    more.addEventListener('toggle', () => store.set('md-more-open', more.open));

    root.querySelector('.md').addEventListener('click', async (e) => {
      const optEl = e.target.closest('[data-opt]');
      if (optEl) { const mv = sheetMoves[Number(optEl.dataset.opt)]; sheet = null; return ctx.move(mv); }
      const h = e.target.closest('[data-hcard]');
      if (h) {
        const id = Number(h.dataset.hcard);
        if (v.phase === 'discard' && v.turn === me && !p) { discSel.has(id) ? discSel.delete(id) : discSel.add(id); return ctx.redraw(); }
        if (!myTurn) return ctx.toast(p ? 'Finish the action first.' : `It's ${v.turn}'s turn.`);
        aim = null;
        sheet = sheet && sheet.card === id ? null : { card: id };
        return ctx.redraw();
      }
      const t = e.target.closest('[data-tcard]');
      if (t) {
        const id = Number(t.dataset.tcard);
        const owner = t.dataset.owner;
        if (paying && owner === me) { paySel.has(id) ? paySel.delete(id) : paySel.add(id); return ctx.redraw(); }
        if (aim && aim.kind === 'sly' && owner !== me) { const mv = { type: 'sly', card: aim.card, target: owner, take: id }; aim = null; return ctx.move(mv); }
        if (aim && aim.kind === 'forced' && aim.take === undefined && owner !== me) { aim.take = id; aim.target = owner; return ctx.redraw(); }
        if (aim && aim.kind === 'forced' && aim.take !== undefined && owner === me) { const mv = { type: 'forced', card: aim.card, target: aim.target, take: aim.take, give: id }; aim = null; return ctx.move(mv); }
        if (myTurn && owner === me) { sheet = { tableCard: id }; return ctx.redraw(); }
        return;
      }
      const act = e.target.closest('[data-act]');
      if (!act) { if (sheet && e.target.closest('.md-sheet') && !e.target.closest('.md-sheet-box')) { sheet = null; ctx.redraw(); } return; }
      const a = act.dataset.act;
      if (a === 'sheet-close') { sheet = null; ctx.redraw(); }
      else if (a === 'aim') { sheet = null; aim = { kind: act.dataset.kind, card: Number(act.dataset.card) }; ctx.redraw(); }
      else if (a === 'aim-cancel') { aim = null; ctx.redraw(); }
      else if (a === 'end') {
        if (v.playsLeft > 0 && !act.dataset.sure) { act.dataset.sure = '1'; act.textContent = `End with ${v.playsLeft} play${v.playsLeft === 1 ? '' : 's'} left?`; return; }
        ctx.move({ type: 'end' });
      } else if (a === 'discard') ctx.move({ type: 'discard', cards: [...discSel] });
      else if (a === 'sayno') ctx.move({ type: 'sayno', card: jsno.id });
      else if (a === 'accept') ctx.move({ type: 'accept' });
      else if (a === 'pay') ctx.move({ type: 'pay', cards: [...paySel] });
      else if (a === 'pay-auto') { paySel = new Set(autoPay(v, me, p.amount)); ctx.redraw(); }
      else if (a === 'sayno-back') ctx.move({ type: 'sayno', card: jsno.id, target: act.dataset.t });
      else if (a === 'accept-no') ctx.move({ type: 'accept', target: act.dataset.t });
      else if (a === 'delete') {
        if (!act.dataset.sure) { act.dataset.sure = '1'; act.textContent = `Really delete it for ${v.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }

  function tableCards(v, q) { return (v.sets[q] || []).flatMap((s) => [...s.cards, s.house, s.hotel].filter(Boolean)); }
  function findCard(v, q, id) { return tableCards(v, q).find((c) => c.id === id); }
  // Same idea as Claude's: smallest overpay from the bank, else bank plus the least useful properties.
  function autoPay(v, me, amount) {
    const bank = v.banks[me].filter(R.canPay).sort((a, b) => b.value - a.value);
    if (R.cardsValue(bank) >= amount) {
      let best = null;
      const list = bank.slice(0, 14);
      for (let m = 1; m < 1 << list.length; m++) { let t = 0; for (let i = 0; i < list.length; i++) if (m & (1 << i)) t += list[i].value; if (t >= amount && (!best || t < best.t)) best = { t, m }; }
      return list.filter((_, i) => best.m & (1 << i)).map((c) => c.id);
    }
    const ids = bank.map((c) => c.id);
    let total = R.cardsValue(bank);
    const rest = (v.sets[me] || []).flatMap((s) => [...s.cards.map((c) => ({ c, k: c.value + (s.complete ? 20 : 0) + s.cards.length * 2 })), ...(s.hotel ? [{ c: s.hotel, k: 1 }] : []), ...(s.house ? [{ c: s.house, k: 1.5 }] : [])]).filter((x) => R.canPay(x.c)).sort((a, b) => a.k - b.k);
    for (const { c } of rest) { if (total >= amount) break; ids.push(c.id); total += c.value; }
    return ids;
  }

  GameUI['monopoly-deal'] = { render };
})();
