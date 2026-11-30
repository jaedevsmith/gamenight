'use strict';
// Scrabble table. Tap a tile on your rack, then tap a square (or drag it there). Tap a tile you've put
// down to take it back. Nothing is sent until "Play"; the words and score show as you build.
(() => {
  const R = ScrabbleRules;
  const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
  const PREMIUM_TEXT = { TW: 'TRIPLE WORD', DW: 'DOUBLE WORD', TL: 'TRIPLE LETTER', DL: 'DOUBLE LETTER' };
  const PREMIUM_SHORT = { TW: '3W', DW: '2W', TL: '3L', DL: '2L' };
  let draft = null; // { scope, placed: [{ id, at, letter }], rack: [id] }
  let sel = null; // the rack tile picked up
  let swapping = null; // Set of rack ids marked to swap
  let picking = null; // { id, at }: a blank waiting for its letter

  const up = (s) => String(s).toUpperCase();
  const faceHtml = (l, blank) => `<b>${up(l)}</b>${blank ? '' : `<small>${R.value(l)}</small>`}`;

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const myTurn = v.turn === me && v.status === 'active';
    const seated = v.players.includes(me);
    const rackById = new Map(v.rack.map((t) => [t.id, t]));
    const scope = `${g.id}:${g.version}`;
    const draftKey = `sc-draft-${g.id}`;
    const orderKey = `sc-rack-${g.id}`;
    const freshDraft = () => ({ scope, placed: [], rack: ctx.placeNew(store.get(orderKey, []).filter((id) => rackById.has(id)), v.rack, null) });
    if (!draft || draft.scope !== scope || draft.game !== g.id) {
      const saved = store.get(draftKey);
      // A plan made while waiting survives the other player's move, as long as the squares are still free.
      const keep = saved && saved.game === g.id ? saved.placed.filter((p) => rackById.has(p.id) && !v.board[p.at]) : [];
      draft = freshDraft();
      draft.game = g.id;
      draft.placed = keep;
      draft.rack = draft.rack.filter((id) => !keep.some((p) => p.id === id));
      sel = null; swapping = null; picking = null;
    }
    const save = () => { store.set(draftKey, draft); store.set(orderKey, [...draft.rack, ...draft.placed.map((p) => p.id)]); };
    const commit = () => { save(); ctx.redraw(); };

    const pendingAt = new Map(draft.placed.map((p) => [p.at, p]));
    const placedForRules = draft.placed.map((p) => { const t = rackById.get(p.id); return { at: p.at, l: t.l === '?' ? p.letter : t.l, b: t.l === '?' }; });
    const preview = draft.placed.length ? R.evaluate(v.board, placedForRules) : null;
    const fresh = new Set(v.lastPlay ? v.lastPlay.cells : []);
    const drawn = new Set(v.lastDrawn || []);
    const lastWords = v.lastPlay ? v.lastPlay.words.map((w) => up(w.word)).join(', ') : '';

    let status;
    if (v.status === 'finished') {
      const iWon = v.winners.includes(me);
      status = `${esc(v.endNote || '')} ${v.winners.length > 1 ? `Tie game at ${v.scores[v.winners[0]]}.` : iWon ? `You win with ${v.scores[me]}!` : `${esc(v.winners[0])} wins with ${v.scores[v.winners[0]]}.`}`;
    } else if (swapping) status = v.canSwap ? `Tap the tiles to swap (${swapping.size} picked). You'll draw new ones and lose your turn.` : `The bag has fewer than ${R.RACK} tiles, so no swapping now.`;
    else if (preview) status = preview.ok ? `${preview.words.map((w) => `${up(w.word)} ${w.score}`).join(' + ')}${preview.bingo ? ` + ${R.BINGO} bingo` : ''} = <b>${preview.score} points</b>${myTurn ? '' : ` (wait for your turn)`}` : esc(preview.error);
    else if (!myTurn) status = `Waiting on ${esc(v.turn)}.${v.lastPlay && v.lastPlay.player === me ? ` You played ${esc(lastWords)} for ${v.lastPlay.score}.` : ''}`;
    else if (!v.board.some(Boolean)) status = 'Your turn. The first word has to cover the star.';
    else status = 'Your turn. Tap a tile, then tap a square. Or drag it.';

    const lastLine = v.lastPlay && v.status === 'active' ? `<p class="sc-last">${v.lastPlay.player === me ? 'You' : esc(v.lastPlay.player)} played <b>${esc(lastWords)}</b> for ${v.lastPlay.score}${v.lastPlay.bingo ? ' — bingo!' : ''}</p>` : '';

    const cell = (c, i) => {
      const pend = pendingAt.get(i);
      if (c) return `<div class="sq tile-on${fresh.has(i) ? ' fresh' : ''}${c.b ? ' blank' : ''}" data-sq="${i}" aria-label="${up(c.l)}${c.b ? ' (blank)' : ''}">${faceHtml(c.l, c.b)}</div>`;
      if (pend) { const t = rackById.get(pend.id); const bl = t.l === '?'; return `<button class="sq tile-on pending${bl ? ' blank' : ''}" data-sq="${i}" data-back="${pend.id}" aria-label="Your ${bl ? 'blank as ' : ''}${up(bl ? pend.letter : t.l)}, tap to take it back">${faceHtml(bl ? pend.letter : t.l, bl)}</button>`; }
      const pr = R.PREMIUM[i];
      const star = i === R.CENTER;
      return `<button class="sq ${pr ? `p-${pr}` : ''}${star ? ' star' : ''}" data-sq="${i}" aria-label="${star ? 'Center star, double word' : pr ? PREMIUM_TEXT[pr].toLowerCase() : 'empty square'}">${star ? '★' : pr ? `<span>${PREMIUM_SHORT[pr]}</span>` : ''}</button>`;
    };
    const rackHtml = draft.rack.map((id) => {
      const t = rackById.get(id);
      const bl = t.l === '?';
      const cls = `stile${sel === id ? ' selected' : ''}${swapping && swapping.has(id) ? ' swap' : ''}${drawn.has(id) ? ' drawn' : ''}${bl ? ' blank' : ''}`;
      return `<button class="${cls}" data-tile="${id}" aria-pressed="${sel === id || !!(swapping && swapping.has(id))}" aria-label="${bl ? 'Blank' : `${up(t.l)}, ${R.value(t.l)} points`}">${bl ? '<b> </b>' : faceHtml(t.l, false)}</button>`;
    }).join('');

    const canPlay = myTurn && preview && preview.ok && !swapping;
    const finalRacks = v.finalRacks ? `<p class="sc-left">${v.players.filter((p) => v.finalRacks[p].length).map((p) => `${esc(p)} was left with ${v.finalRacks[p].map((l) => (l === '?' ? '_' : up(l))).join(' ')}`).join('. ') || 'Every rack was empty.'}</p>` : '';
    const plays = [...v.plays].reverse().map((p) => `<li><b>${esc(p.player)}</b> ${p.kind === 'play' ? `${p.words.map((w) => esc(up(w.word))).join(', ')} <span class="pts">${p.score}${p.bingo ? ' bingo' : ''}</span>` : p.kind === 'swap' ? `swapped ${p.count}` : 'passed'}</li>`).join('');

    root.innerHTML = `<section class="sc">
      <header class="fc-top"><span class="fc-round">Scrabble, ${v.bagCount} in the bag</span>${v.rules && !v.rules.checkWords ? '<span class="sc-honor">Honor system</span>' : ''}</header>
      <div class="fc-scores">
        ${v.players.map((p) => `<div class="score ${v.turn === p ? 'active' : ''}${v.winners.includes(p) ? ' won' : ''}"><span>${esc(ctx.label ? ctx.label(p) : p)}${p === me ? ' (you)' : ''}</span><b>${v.points[p]}<small> · ${v.rackCounts[p]} tiles</small></b></div>`).join('')}
      </div>
      ${lastLine}
      <div class="sc-board-wrap"><div class="sc-board" role="grid" aria-label="Board">${v.board.map(cell).join('')}</div></div>
      ${finalRacks}
      <div class="rk-dock sc-dock">
        <p class="fc-status ${myTurn ? 'go' : ''}${preview && !preview.ok ? ' bad' : ''}">${status}</p>
        ${seated ? `<div class="sc-rack">${rackHtml || `<span class="rk-hint">${v.status === 'finished' ? 'Rack empty.' : 'All your tiles are on the board.'}</span>`}</div>` : ''}
        ${v.status === 'active' && seated ? (swapping ? `<div class="fc-actions"><div class="group">
            <button class="btn sm" data-act="swap-cancel">Cancel</button>
            <button class="btn primary" data-act="swap-go" ${myTurn && v.canSwap && swapping.size ? '' : 'disabled'}>Swap ${swapping.size || ''} tile${swapping.size === 1 ? '' : 's'}</button></div></div>` : `<div class="fc-actions">
          <div class="group">
            <button class="btn sm" data-act="shuffle">Shuffle</button>
            <button class="btn sm" data-act="recall" ${draft.placed.length ? '' : 'disabled'}>Take back</button>
            <button class="btn sm" data-act="swap" ${myTurn && v.canSwap ? '' : 'disabled'}>Swap</button>
            <button class="btn sm" data-act="pass" ${myTurn ? '' : 'disabled'}>Pass</button>
          </div>
          <div class="group"><button class="btn primary" data-act="play" ${canPlay ? '' : 'disabled'}>Play${canPlay ? ` ${preview.score}` : ''}</button></div>
        </div>`) : `<div class="fc-actions"><div class="group"><a class="btn primary" href="#/">Back to all games</a></div></div>`}
      </div>
      ${picking ? `<div class="sc-pick" role="dialog" aria-label="Pick a letter for your blank"><div class="sc-pick-box"><p>Your blank stands for…</p><div class="sc-letters">${[...LETTERS].map((l) => `<button class="stile" data-letter="${l}"><b>${up(l)}</b></button>`).join('')}</div><button class="btn sm" data-act="pick-cancel">Cancel</button></div></div>` : ''}
      <details class="fc-more"><summary>Plays so far, tiles left, look up a word</summary>
        <ol class="sc-plays">${plays || '<li>No plays yet.</li>'}</ol>
        ${v.unseen ? `<p class="sc-unseen"><b>Tiles you haven't seen</b> (the bag plus everyone else's racks, ${v.unseen.length}):<br><span>${[...v.unseen].map((l) => (l === '?' ? '_' : up(l))).join(' ')}</span></p>` : ''}
        <form class="sc-lookup"><label for="sc-word">Is it a word?</label><div><input id="sc-word" maxlength="15" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Type a word"><button class="btn sm">Check</button></div><p class="sc-answer" aria-live="polite"></p></form>
        <ul class="fc-log">
          <li>Tap a tile on your rack, then tap a square. Or drag it straight onto the board. Drag tiles along the rack to rearrange them.</li>
          <li>Tap a tile you've put down to take it back. "Take back" returns them all.</li>
          <li>Your words and score show as you build. You can plan while you wait; it's kept until your turn.</li>
          <li>2L/3L double or triple a letter, 2W/3W the whole word, only on the turn they're covered. Using all 7 tiles is a bingo: +${R.BINGO}.</li>
          <li>Blanks score nothing but can be any letter. Swapping needs ${R.RACK}+ tiles in the bag and uses your turn.</li>
          <li>Game ends when someone goes out with the bag empty (they collect what everyone else is holding), or after ${v.scorelessLimit} scoreless turns in a row.</li>
          ${v.rules && v.rules.checkWords ? `<li>Every word is checked against the dictionary (ENABLE, plus QI, ZA, KI, OI, OK, EW). A word that isn't in it is sent back, no penalty.</li>` : '<li>Honor system: words aren\'t checked. Settle it among yourselves.</li>'}
        </ul>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
    </section>`;

    const more = root.querySelector('.fc-more');
    more.open = store.get('sc-more-open', false);
    more.addEventListener('toggle', () => store.set('sc-more-open', more.open));

    const place = (id, at) => {
      if (v.board[at] || pendingAt.has(at)) return;
      const t = rackById.get(id);
      if (!t) return;
      if (t.l === '?') { picking = { id, at }; sel = null; return ctx.redraw(); }
      draft.rack = draft.rack.filter((x) => x !== id);
      draft.placed.push({ id, at });
      sel = null;
      commit();
    };
    const takeBack = (id) => {
      draft.placed = draft.placed.filter((p) => p.id !== id);
      if (!draft.rack.includes(id)) draft.rack.push(id);
      commit();
    };

    const rackEl = root.querySelector('.sc-rack');
    if (rackEl && v.status === 'active' && !swapping) {
      const targets = [...root.querySelectorAll('.sc-board button.sq:not(.pending)')].map((el) => ({ el, onDrop: (id) => place(id, Number(el.dataset.sq)) }));
      ctx.dragReorder(rackEl, '[data-tile]', (el) => Number(el.dataset.tile), (next) => { draft.rack = next; commit(); }, targets);
    }

    const lookup = root.querySelector('.sc-lookup');
    lookup.addEventListener('submit', async (e) => {
      e.preventDefault();
      const w = lookup.querySelector('input').value.trim().toLowerCase();
      const out = lookup.querySelector('.sc-answer');
      if (!/^[a-z]{2,15}$/.test(w)) { out.textContent = 'Letters only, 2 to 15 of them.'; return; }
      try {
        const r = await GameNight.api('GET', `/api/words/${w}`);
        out.textContent = r.word ? `Yes, ${up(w)} is a word.` : `No, ${up(w)} isn't in the dictionary.`;
        out.className = `sc-answer ${r.word ? 'yes' : 'no'}`;
      } catch (err) { out.textContent = err.message; }
    });

    root.querySelector('.sc').addEventListener('click', async (e) => {
      if (e.target.closest('.sc-lookup')) return;
      const letter = e.target.closest('[data-letter]');
      if (letter && picking) {
        const { id, at } = picking;
        picking = null;
        draft.rack = draft.rack.filter((x) => x !== id);
        draft.placed.push({ id, at, letter: letter.dataset.letter });
        return commit();
      }
      const tileEl = e.target.closest('[data-tile]');
      if (tileEl) {
        if (v.status !== 'active') return;
        const id = Number(tileEl.dataset.tile);
        if (swapping) { swapping.has(id) ? swapping.delete(id) : swapping.add(id); return ctx.redraw(); }
        sel = sel === id ? null : id;
        return ctx.redraw();
      }
      const back = e.target.closest('[data-back]');
      if (back) return takeBack(Number(back.dataset.back));
      const sq = e.target.closest('button.sq');
      if (sq) {
        if (v.status !== 'active' || swapping) return;
        if (sel === null) return ctx.toast('Tap a tile on your rack first, then the square.');
        return place(sel, Number(sq.dataset.sq));
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'shuffle') {
        for (let i = draft.rack.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [draft.rack[i], draft.rack[j]] = [draft.rack[j], draft.rack[i]]; }
        commit();
      } else if (act === 'recall') { for (const p of draft.placed) draft.rack.push(p.id); draft.placed = []; sel = null; commit(); }
      else if (act === 'pick-cancel') { picking = null; ctx.redraw(); }
      else if (act === 'swap') { for (const p of draft.placed) draft.rack.push(p.id); draft.placed = []; sel = null; swapping = new Set(); save(); ctx.redraw(); }
      else if (act === 'swap-cancel') { swapping = null; ctx.redraw(); }
      else if (act === 'swap-go') { const ids = [...swapping]; swapping = null; ctx.move({ type: 'exchange', ids }); }
      else if (act === 'pass') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = 'Really pass?'; return; }
        ctx.move({ type: 'pass' });
      } else if (act === 'play') ctx.move({ type: 'play', tiles: draft.placed.map((p) => ({ id: p.id, at: p.at, ...(p.letter ? { letter: p.letter } : {}) })) });
      else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${v.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }

  GameUI.scrabble = { render };
})();
