'use strict';
// The race solitaires (FreeCell, Spider, Yukon and friends): one screen for every variant of the
// patience engine. Everyone plays the same deal on their own; the strip at the top shows how the others
// are doing. Tap a card (and everything on top of it comes along), then tap where it goes. Tap the
// same card again to send it to the best place it fits.
(() => {
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const RED = { H: 1, D: 1 };
  const rank = (r) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const name = (c) => `${{ 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' }[c.r] || c.r} of ${SUIT_NAME[c.s]}`;
  const top = (a) => a[a.length - 1];
  const st = { sel: null, for: null, sure: false };

  function cardHtml(c, o = {}) {
    if (!c) return `<span class="card empty${o.cls ? ` ${o.cls}` : ''}"${o.at ? ` data-at="${o.at}"` : ''}>${o.mark ? `<span class="c-pip">${o.mark}</span>` : ''}</span>`;
    if (c.up === false) return `<span class="card back"${o.at ? ` data-at="${o.at}"` : ''}></span>`;
    const cls = `card s-${c.s}${o.sel ? ' selected' : ''}${o.cls ? ` ${o.cls}` : ''}`;
    const inner = `<span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span>`;
    return o.at ? `<button class="${cls}" data-at="${o.at}" aria-label="${name(c)}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${name(c)}">${inner}</span>`;
  }

  // Everyone's progress, shared by every race game.
  window.RaceKit = {
    strip(ctx, v) {
      return `<div class="rc-strip">${v.players.map((p) => { const pr = v.progress[p]; const won = v.status !== 'active' && (v.winners || []).includes(p);
        return `<div class="rc-p${p === ctx.me ? ' me' : ''}${pr.done ? ' done' : ''}${won ? ' won' : ''}"><b>${p === ctx.me ? 'You' : ctx.esc(ctx.label ? ctx.label(p) : p)}${won ? ' 🏆' : ''}</b><span>${ctx.esc(pr.result || pr.text)}</span><small>${pr.moves} moves${pr.done ? ' · done' : ''}</small></div>`; }).join('')}</div>`;
    },
    status(ctx, v, still) {
      if (v.status !== 'active') {
        const w = v.winners || [];
        if (v.players.length === 1) return v.progress[ctx.me] ? `Done: ${ctx.esc(v.progress[ctx.me].result || v.progress[ctx.me].text)}.` : 'Done.';
        return w.includes(ctx.me) ? (w.length > 1 ? 'You tied for the win!' : 'You win!') : `${ctx.esc(ctx.listNames ? ctx.listNames(w) : w.join(' and '))} ${w.length > 1 ? 'win' : 'wins'}.`;
      }
      if (v.myDone) { const left = v.waitingOn.filter((p) => p !== ctx.me); return `You're done. Waiting on ${ctx.esc(ctx.listNames ? ctx.listNames(left) : left.join(' and '))}.`; }
      return still;
    },
  };

  function render(root, g, ctx) {
    const v = g.view; const b = v.mine; const K = Kit;
    const k = `${g.id}:${v.moveNo}`; if (st.for !== k) { st.sel = null; st.for = k; st.sure = false; }
    const myTurn = !v.turnBased || v.turn === ctx.me;
    const active = v.status === 'active' && !v.myDone && myTurn;
    const nameOf = { klondike: v.turnBased ? 'Double Solitaire' : 'Solitaire', freecell: 'FreeCell', 'eight-off': 'Eight Off', 'seahaven-towers': 'Seahaven Towers', 'bakers-dozen': "Baker's Dozen", 'beleaguered-castle': 'Beleaguered Castle', 'forty-thieves': 'Forty Thieves', yukon: 'Yukon', 'russian-solitaire': 'Russian Solitaire', scorpion: 'Scorpion', spider: 'Spider', canfield: 'Canfield', crescent: 'Crescent', 'la-belle-lucie': 'La Belle Lucie' }[b.variant] || 'Solitaire';

    // ---- what a picked-up group may go on (the server checks again) ----
    const fits = (under, c) => {
      if (!under || under.up === false) return false;
      if (b.build === 'updown') return under.s === c.s && Math.abs(under.r - c.r) === 1;
      const down = under.r === c.r + 1 || (b.wrap && under.r === 1 && c.r === 13);
      if (!down) return false;
      if (b.build === 'alt') return !RED[under.s] !== !RED[c.s];
      if (b.build === 'suit') return under.s === c.s;
      return true;
    };
    const fitsFound = (c) => {
      if (b.found === 'runs') return false;
      return b.foundations.some((f, i) => {
        if (b.found === 'crescent') { if (!f) return false; const upPile = i < b.foundations.length / 2; return f.s === c.s && (upPile ? c.r === f.r + 1 : c.r === f.r - 1); }
        if (b.found === 'base') return f ? f.s === c.s && (f.r % 13) + 1 === c.r : c.r === b.base;
        return f ? f.s === c.s && f.r + 1 === c.r : c.r === 1;
      });
    };
    const picked = () => {
      if (!st.sel) return [];
      const s = st.sel.from;
      if (s[0] === 't') return b.tableau[Number(s.slice(1))].slice(-st.sel.n);
      if (s[0] === 'c') return [b.cells[Number(s.slice(1))]];
      if (s === 'w') return [top(b.waste)];
      if (s === 'r') return [b.reserve];
      return [];
    };
    const canEmpty = (c) => b.empty === 'any' || (b.empty === 'king' && c.r === 13);
    function bestFor(sel) {
      const cards = picked(); const c = cards[0]; if (!c) return null;
      if (cards.length === 1 && fitsFound(c)) return 'f';
      const cols = b.tableau.map((col, i) => i).filter((i) => `t${i}` !== sel.from);
      const onto = cols.find((i) => b.tableau[i].length && fits(top(b.tableau[i]), c));
      if (onto !== undefined) return `t${onto}`;
      const whole = sel.from[0] === 't' && b.tableau[Number(sel.from.slice(1))].length === sel.n;
      const empty = cols.find((i) => !b.tableau[i].length && canEmpty(c));
      if (empty !== undefined && !whole) return `t${empty}`;
      if (cards.length === 1 && sel.from[0] !== 'c') { const ci = b.cells.indexOf(null); if (ci >= 0) return `c${ci}`; }
      return null;
    }
    const send = (to) => { const s = st.sel; st.sel = null; ctx.move({ type: 'move', from: s.from, n: s.n, to }); };

    // ---- the layout ----
    const selAt = (from, n) => st.sel && st.sel.from === from && n <= st.sel.n;
    const stock = b.hasStock ? `<button class="pt-slot" data-act="draw" ${active && (b.stock || (b.stockKind === 'waste' && b.waste.length && b.passesLeft > 0)) ? '' : 'disabled'} aria-label="${b.stock ? `Stock, ${b.stock} cards` : 'Turn the waste back over'}">${b.stock ? '<span class="card back"></span>' : `<span class="card empty"><span class="c-pip">${b.waste.length && b.passesLeft > 0 ? '↻' : ''}</span></span>`}<small>${b.stock}</small></button>` : '';
    const waste = b.stockKind === 'waste' ? `<div class="pt-waste">${b.waste.map((c, i) => cardHtml(c, { at: active && i === b.waste.length - 1 ? 'w' : '', sel: i === b.waste.length - 1 && selAt('w', 1) })).join('') || cardHtml(null)}</div>` : '';
    const reserve = b.reserveCount ? `<div class="pt-slot pt-res">${cardHtml(b.reserve, { at: active ? 'r' : '', sel: selAt('r', 1) })}<small>reserve ${b.reserveCount}</small></div>` : (b.empty === 'reserve' ? `<div class="pt-slot pt-res">${cardHtml(null)}<small>reserve 0</small></div>` : '');
    const cells = b.cells.length ? `<div class="pt-cells">${b.cells.map((c, i) => cardHtml(c, { at: active ? `c${i}` : '', sel: c && selAt(`c${i}`, 1), cls: c ? '' : 'pt-cell', mark: '' })).join('')}</div>` : '';
    const found = b.found === 'runs'
      ? `<div class="pt-runs"><b>${b.runs}</b> of ${b.total / 13} runs cleared</div>`
      : `<div class="pt-found">${b.foundations.map((c, i) => cardHtml(c, { at: active ? 'f' : '', cls: 'pt-f', mark: b.found === 'base' ? rank(b.base) : 'A' })).join('')}</div>`;
    const cols = b.tableau.length;
    const fan = b.fans || b.build === 'updown';
    const colHtml = (col, i) => {
      const cards = col.map((c, j) => {
        const n = col.length - j;
        const can = active && c.up !== false && (b.groups !== 'one' || n === 1) && (!fan || n === 1);
        return cardHtml(c, { at: can ? `t${i}:${n}` : '', sel: selAt(`t${i}`, n) });
      }).join('');
      return `<div class="pt-col" data-col="t${i}">${cards || cardHtml(null, { at: active ? `t${i}:0` : '' })}</div>`;
    };
    const status = v.turnBased && v.status === 'active' && !myTurn ? `Waiting on ${ctx.esc(ctx.label ? ctx.label(v.turn) : v.turn)}. Turning a card from the stock ends a turn.` : RaceKit.status(ctx, v, st.sel ? 'Tap where it goes, or tap it again to send it to the best spot.' : `${b.home} of ${b.total} home. Tap a card to pick it up.`);
    const canDone = active;
    root.innerHTML = `<section class="fc std pt ${fan ? 'pt-fans' : ''} ${v.turnBased ? 'pt-dbl' : ''}" style="--cols:${fan ? Math.min(cols, 6) : cols}">
      <header class="fc-top"><span class="fc-round">${nameOf}${b.variant === 'spider' && v.rules.suits ? ` · ${v.rules.suits} suit${v.rules.suits === '1' ? '' : 's'}` : ''}</span><span>${v.myMoves} moves</span></header>
      ${v.players.length > 1 ? RaceKit.strip(ctx, v) : ''}
      <p class="fc-status ${active ? 'go' : ''}">${status}</p>
      ${v.theirs ? `<p class="ly-note">${ctx.esc(v.players.find((p) => p !== ctx.me) || '')}'s layout: ${v.theirs.tableau.map((col) => { const t = col[col.length - 1]; return t ? (t.up === false ? '▮' : `${rank(t.r)}${SUIT[t.s]}`) : '—'; }).join(' ')} · waste ${v.theirs.waste[0] ? `${rank(v.theirs.waste[0].r)}${SUIT[v.theirs.waste[0].s]}` : '—'} · stock ${v.theirs.stock}</p>` : ''}
      <div class="pt-top">${stock}${waste}${reserve}${cells}${found}</div>
      <div class="pt-tab">${b.tableau.map(colHtml).join('')}</div>
      ${active ? `<div class="fc-actions"><div class="group">
        ${b.canRedeal ? `<button class="btn" data-act="redeal" ${b.redealsLeft ? '' : 'disabled'}>${b.variant === 'crescent' ? 'Shuffle the piles' : 'Gather and redeal'} (${b.redealsLeft} left)</button>` : ''}
        ${b.stockKind === 'row' || b.stockKind === 'three' ? `<button class="btn" data-act="draw" ${b.stock ? '' : 'disabled'}>Deal from the stock (${b.stock})</button>` : ''}
        <button class="btn" data-act="auto">Send up what fits</button>
        ${v.turnBased ? '<button class="btn" data-act="pass">Pass</button>' : `<button class="btn ${canDone && st.sure ? 'danger' : ''}" data-act="finish">${st.sure ? 'Tap again: stop here' : "I'm done"}</button>`}
      </div></div>` : K.backToGames}
      ${K.drawer(ctx, v, [...b.rules, 'Race: everyone plays this exact deal. Most cards home wins; a tie goes to fewer moves. Tap "I\'m done" when you\'re stuck.'])}
    </section>`;
    K.wire(root, g, ctx, 'patience');

    root.querySelector('.pt').addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.dataset.act;
        if (a === 'finish') { if (!st.sure) { st.sure = true; return ctx.redraw(); } st.sure = false; return ctx.move({ type: 'finish' }); }
        if (a === 'auto') {
          // One safe-looking card at a time: the first top card that fits a foundation.
          const srcs = [...b.tableau.map((col, i) => [`t${i}`, top(col)]), ...b.cells.map((c, i) => [`c${i}`, c]), ['w', top(b.waste)], ['r', b.reserve]];
          const hit = srcs.find(([, c]) => c && c.up !== false && fitsFound(c));
          if (!hit) return ctx.toast('Nothing fits a foundation right now.');
          return ctx.move({ type: 'move', from: hit[0], n: 1, to: 'f' });
        }
        st.sel = null; return ctx.move({ type: a });
      }
      const el = e.target.closest('[data-at]');
      const colEl = e.target.closest('[data-col]');
      if (!el && !colEl) { if (st.sel) { st.sel = null; ctx.redraw(); } return; }
      const at = el ? el.dataset.at : `${colEl.dataset.col}:0`;
      if (!at) {
        // A card you can't pick up: treat it as its column for a drop.
        if (st.sel && colEl) return send(colEl.dataset.col);
        return;
      }
      const [where, nStr] = at.split(':'); const n = Number(nStr) || 1;
      if (st.sel) {
        if (where === 'f') return send('f');
        if (st.sel.from === where && (where[0] !== 't' || st.sel.n === n)) { const to = bestFor(st.sel); if (!to) { st.sel = null; ctx.toast('That has nowhere to go right now.'); return ctx.redraw(); } return send(to); }
        if (where[0] === 'c' && !b.cells[Number(where.slice(1))]) return send(where);
        if (where[0] === 't' && where !== st.sel.from) return send(where);
      }
      if (where === 'f' || (where[0] === 'c' && !b.cells[Number(where.slice(1))]) || (where[0] === 't' && nStr === '0')) return;
      st.sel = { from: where, n }; st.sure = false; ctx.redraw();
    });
  }

  window.PatienceUI = { render };
  GameUI['double-solitaire'] = { render };
  for (const t of ['freecell', 'eight-off', 'seahaven-towers', 'bakers-dozen', 'beleaguered-castle', 'forty-thieves', 'yukon', 'russian-solitaire', 'scorpion', 'spider', 'canfield', 'crescent', 'la-belle-lucie']) GameUI[t] = { render };
})();
