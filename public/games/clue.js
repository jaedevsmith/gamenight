'use strict';
// Clue: the mansion, your cards, a detective's notebook, and the suggestion and accusation forms.
(() => {
  const st = { accuse: false, s: null, w: null };
  const PAWN = { 'Miss Scarlett': '#c0392b', 'Colonel Mustard': '#d4a017', 'Mrs. White': '#f4f4f4', 'Mr. Green': '#2e8b3a', 'Mrs. Peacock': '#1f5fbf', 'Professor Plum': '#7a3a8a' };
  const GRID = [['Kitchen', 'Ballroom', 'Conservatory'], ['Dining Room', 'stairs', 'Billiard Room'], [null, null, 'Library'], ['Lounge', 'Hall', 'Study']];
  function render(root, g, ctx) {
    const v = g.view; const me = ctx.me; const esc = ctx.esc; const K = Kit;
    const active = v.status === 'active'; const my = active && v.turn === me;
    const nameOf = (p) => (p === me ? 'You' : esc(ctx.label ? ctx.label(p) : p));
    const marks = ctx.store.get(`clue-notes-${g.id}`, {});
    const auto = (c) => (v.hand.includes(c) ? 'mine' : v.seen.some((x) => x.card === c) ? 'seen' : null);
    const room = (r) => {
      if (r === 'stairs') return '<div class="cl-room cl-mid">🕯️<small>?</small></div>'; if (!r) return '<div class="cl-gap"></div>';
      const pawns = v.players.filter((p) => v.where[p] === r).map((p) => `<span class="cl-pawn" style="background:${PAWN[v.pawn[p]]}" title="${esc(p)}">${esc(p[0])}</span>`).join('');
      const tokens = Object.entries(v.tokens).filter(([s, at]) => at === r && !v.players.some((p) => v.pawn[p] === s)).map(([s]) => `<span class="cl-pawn ghost" style="background:${PAWN[s]}" title="${s}"></span>`).join('');
      const weps = Object.entries(v.weaponAt).filter(([, at]) => at === r).map(([w]) => `<small>${w}</small>`).join('');
      const pass = v.passages[r] ? `<em class="cl-pass">↗ ${v.passages[r]}</em>` : '';
      return `<div class="cl-room ${v.where[me] === r ? 'here' : ''} ${v.heading[me] === r ? 'going' : ''}"><b>${r}</b><div>${pawns}${tokens}</div>${weps}${pass}</div>`;
    };
    const board = `<div class="cl-board">${GRID.flat().map(room).join('')}</div>`;
    const where = v.where[me] ? `You're in the ${v.where[me]}.` : v.heading[me] ? `Heading for the ${v.heading[me]}, ${v.left[me]} squares to go.` : 'You\'re in the hallway.';
    const sg = v.suggestion;
    const sgLine = sg ? `<p class="cl-sg">${nameOf(sg.by)} suggested <b>${sg.s}</b> with the <b>${sg.w}</b> in the <b>${sg.r}</b>. ${sg.passed.length ? `${sg.passed.map(nameOf).join(', ')} couldn't show anything. ` : ''}${sg.shownBy ? `${nameOf(sg.shownBy)} showed ${sg.by === me ? 'you' : 'a card'}${sg.card ? `: <b>${sg.card}</b>` : '.'}` : sg.asking ? `Waiting on ${nameOf(sg.asking)} to show a card.` : ''}</p>` : '';
    const sel = (id, list, val) => `<select data-sel="${id}">${list.map((x) => `<option ${x === val ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
    st.s = st.s || v.SUSPECTS[0]; st.w = st.w || v.WEAPONS[0]; st.r = st.r || v.ROOMS[0];
    let actions = '';
    if (my && st.accuse) actions = `<div class="cl-form"><b>Accuse:</b>${sel('s', v.SUSPECTS, st.s)}${sel('w', v.WEAPONS, st.w)}${sel('r', v.ROOMS, st.r)}<button class="btn danger" data-a="accuse-go">Accuse — if wrong you're out</button><button class="btn" data-a="accuse-cancel">Cancel</button></div>`;
    else if (my && v.phase === 'show') actions = `<div class="cl-form"><b>Show ${nameOf(sg.by)} one card:</b>${sg.canShow.map((c) => `<button class="btn primary" data-show="${c}">${c}</button>`).join('')}</div>`;
    else if (my && v.phase === 'move') actions = `<div class="cl-form"><b>${v.roll ? '' : 'Head for a room (you\'ll roll two dice):'}</b><div class="cl-rooms">${v.ROOMS.filter((r) => r !== v.where[me]).map((r) => `<button class="btn ${v.heading[me] === r ? 'primary' : ''}" data-go="${r}">${r} <small>${v.where[me] && v.passages[v.where[me]] === r ? 'secret passage' : v.distances[r]}</small></button>`).join('')}</div>${v.movedIn && v.where[me] ? `<button class="btn primary" data-a="stay">Stay in the ${v.where[me]}</button>` : ''}<button class="btn" data-a="accuse">Make an accusation…</button></div>`;
    else if (my && v.phase === 'suggest') actions = `<div class="cl-form"><b>Suggest, in the ${v.where[me]}:</b>${sel('s', v.SUSPECTS, st.s)} with the ${sel('w', v.WEAPONS, st.w)}<button class="btn primary" data-a="suggest">Suggest</button><button class="btn" data-a="skip">No suggestion</button></div>`;
    else if (my && v.phase === 'accuse') actions = `<div class="cl-form"><button class="btn primary" data-a="end">End my turn</button><button class="btn" data-a="accuse">Make an accusation…</button></div>`;
    const note = (c) => { const a = auto(c); const m = marks[c] || ''; const from = v.seen.find((x) => x.card === c); return `<button class="cl-n ${a || ''} m${m}" data-note="${c}">${c}<i>${a === 'mine' ? 'yours' : a === 'seen' ? `from ${esc(from.from)}` : m === 'x' ? '✗' : m === '?' ? '?' : m === '!' ? '!' : ''}</i></button>`; };
    const status = !active ? (v.winners.length ? `${v.winners.map(nameOf).join(' and ')} solved it!` : 'Nobody solved it.') : my ? (v.phase === 'show' ? 'Show a card.' : `Your turn. ${where}`) : v.phase === 'show' ? `Waiting on ${nameOf(v.turn)} to show a card.` : `${nameOf(v.turn)} is investigating.`;
    root.innerHTML = `<section class="fc std cl">
      <header class="fc-top"><span class="fc-round">Clue</span>${v.roll ? `<span>🎲 ${v.roll}</span>` : ''}</header>
      <p class="fc-status ${my ? 'go' : ''}">${status}</p>
      ${v.envelope ? `<p class="cl-sg">The envelope: <b>${v.envelope.suspect}</b> with the <b>${v.envelope.weapon}</b> in the <b>${v.envelope.room}</b>.</p>` : ''}
      ${sgLine}
      ${actions}
      ${board}
      <div class="cl-hand"><b>Your cards:</b> ${v.hand.map((c) => `<span class="cl-card">${c}</span>`).join('')}</div>
      <details class="cl-book" open><summary>Notebook <small>(tap to mark ✗ / ? / !)</small></summary>
        <div class="cl-cols"><div><h4>Suspects</h4>${v.SUSPECTS.map(note).join('')}</div><div><h4>Weapons</h4>${v.WEAPONS.map(note).join('')}</div><div><h4>Rooms</h4>${v.ROOMS.map(note).join('')}</div></div></details>
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['One suspect, one weapon and one room are in the envelope. Everything else is dealt out.', 'On your turn pick a room to head for and roll two dice; longer walks take more than one turn. Kitchen↔Study and Conservatory↔Lounge have secret passages.', 'In a room, suggest a suspect and weapon: the players after you, in order, must show you one of those cards if they have one (only you see it).', 'Accuse any time on your turn. Right: you win. Wrong: you\'re out, but you still show cards.'], `<ol class="fc-log">${v.history.slice(-12).map((h) => `<li>${esc(h.by)}: ${h.s}, ${h.w}, ${h.r} — ${h.shownBy ? `${esc(h.shownBy)} showed a card` : 'nobody showed anything'}</li>`).join('')}</ol>`)}
    </section>`;
    K.wire(root, g, ctx, 'clue');
    const sec = root.querySelector('.cl');
    sec.addEventListener('change', (e) => { const s = e.target.closest('[data-sel]'); if (s) st[s.dataset.sel] = s.value; });
    sec.addEventListener('click', (e) => {
      if (e.target.closest('.kit-more')) return;
      const n = e.target.closest('[data-note]'); if (n) { const c = n.dataset.note; const cyc = { '': 'x', x: '?', '?': '!', '!': '' }; marks[c] = cyc[marks[c] || '']; ctx.store.set(`clue-notes-${g.id}`, marks); return ctx.redraw(); }
      if (!my) return;
      const go = e.target.closest('[data-go]'); if (go) return ctx.move({ type: 'go', room: go.dataset.go });
      const sh = e.target.closest('[data-show]'); if (sh) return ctx.move({ type: 'show', card: sh.dataset.show });
      const a = e.target.closest('[data-a]'); if (!a) return; const k = a.dataset.a;
      if (k === 'accuse') { st.accuse = true; return ctx.redraw(); }
      if (k === 'accuse-cancel') { st.accuse = false; return ctx.redraw(); }
      if (k === 'accuse-go') { st.accuse = false; return ctx.move({ type: 'accuse', suspect: st.s, weapon: st.w, room: st.r }); }
      if (k === 'suggest') return ctx.move({ type: 'suggest', suspect: st.s, weapon: st.w });
      return ctx.move({ type: k });
    });
  }
  GameUI.clue = { render };
})();
