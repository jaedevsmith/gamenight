'use strict';
// Screen: Exploding Kittens.
(() => {
  const { st, frame, fresh } = ClassicCards;
  const INFO = { kitten: ['💣', 'Exploding Kitten', '#1d1a22'], defuse: ['🧯', 'Defuse', '#3a9a5a'], nope: ['🙅', 'Nope', '#c62f3b'], attack: ['⚔️', 'Attack', '#e8775a'], skip: ['⏭️', 'Skip', '#2a6ab8'], favor: ['🙏', 'Favor', '#5a4a8a'], shuffle: ['🔀', 'Shuffle', '#8a6a3a'], future: ['🔮', 'See the Future', '#b84a9a'], cat: ['🐱', 'Cat', '#7a7a7a'] };
  const CATE = { Tacocat: '🌮', Cattermelon: '🍉', 'Hairy Potato Cat': '🥔', 'Beard Cat': '🧔', 'Rainbow-Ralphing Cat': '🌈' };
  const card = (c, o = {}) => { const [e, n, col] = INFO[c.k]; const em = c.k === 'cat' ? CATE[c.cat] : e; const nm = c.k === 'cat' ? c.cat : n; return `<${o.button ? 'button' : 'div'} class="ek-card ${o.sel ? 'sel' : ''} ${o.small ? 'small' : ''}" style="--c:${col}" ${o.button ? `data-card="${c.id}"` : ''}><span>${em}</span>${o.small ? '' : `<b>${nm}</b>`}</${o.button ? 'button' : 'div'}>`; };
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active';
    const who = (q) => esc(q === me ? 'You' : q);
    const myTurn = active && !v.wait && v.turn === me;
    const W = v.wait; const sel = st.multi;
    const selCards = v.hand.filter((c) => sel.includes(c.id));
    const isPair = selCards.length === 2 && selCards.every((c) => c.k === 'cat' && c.cat === selCards[0].cat);
    const isAction = selCards.length === 1 && ['attack', 'skip', 'favor', 'shuffle', 'future'].includes(selCards[0].k);
    const needsTarget = isPair || (isAction && selCards[0].k === 'favor');
    const A = v.action;
    const status = !active ? (v.winners.includes(me) ? 'You survived!' : `${esc(v.winners[0])} survived.`)
      : v.out.includes(me) ? `You exploded. ${v.waitingOn.length ? `Waiting on ${esc(ctx.listNames(v.waitingOn))}.` : ''}`
      : W && W.k === 'defuse' && W.p === me ? 'You defused the kitten! Where do you hide it?'
      : W && W.k === 'favor' && W.p === me ? `Give ${who(W.to)} a card.`
      : W && W.k === 'nope' && v.waitingOn.includes(me) ? `${who(A.by)} played ${A.k === 'cat' ? 'a' : 'the'} ${A.label}${A.target ? ` on ${who(A.target)}` : ''}${A.nopes ? ` — Noped ${A.nopes}×` : ''}. ${v.canNope ? 'Nope it?' : 'OK?'}`
      : myTurn ? `Play cards, then draw to end your turn.${v.turnsLeft > 1 ? ` You have ${v.turnsLeft} turns.` : ''}`
      : `Waiting on ${esc(ctx.listNames(v.waitingOn))}.`;
    const seats = v.players.map((q) => `<div class="cp-seat ${v.out.includes(q) ? 'out' : ''} ${v.turn === q ? 'turn' : ''}"><div class="cp-who"><b>${who(q)}</b><small>${v.out.includes(q) ? '💥 out' : `${v.handCounts[q]} cards`}${v.turn === q && v.turnsLeft > 1 ? ` · ${v.turnsLeft} turns` : ''}</small></div></div>`).join('');
    const notes = [];
    if (v.future) notes.push(`Top of the deck: ${v.future.map((c) => card(c, { small: true })).join('')}`);
    if (v.stolen) notes.push(v.stolen.by === me ? `You stole ${card(v.stolen.card, { small: true })} from ${esc(v.stolen.from)}.` : `${esc(v.stolen.by)} stole ${card(v.stolen.card, { small: true })} from you.`);
    if (v.given) notes.push(v.given.to === me ? `${esc(v.given.by)} gave you ${card(v.given.card, { small: true })}.` : `You gave ${card(v.given.card, { small: true })}.`);
    let actions = '';
    if (W && W.k === 'defuse' && W.p === me) actions = `<div class="group ek-depth">${[0, 1, 2, 3].filter((d) => d <= v.deckCount).map((d) => `<button class="btn" data-depth="${d}">${d === 0 ? 'On top' : `${d + 1}${['', '', 'nd', 'rd', 'th'][d + 1] || 'th'} from top`}</button>`).join('')}<button class="btn" data-depth="${v.deckCount}">At the bottom</button><button class="btn" data-depth="random">Somewhere random</button></div>`;
    else if (W && W.k === 'nope' && v.waitingOn.includes(me)) actions = `<div class="group">${v.canNope ? '<button class="btn danger-btn" data-r="nope">🙅 Nope!</button>' : ''}<button class="btn primary" data-r="allow">${v.canNope ? 'Let it happen' : 'OK'}</button></div>`;
    else if (myTurn) {
      const targets = v.players.filter((q) => q !== me && !v.out.includes(q));
      actions = `<div class="group">${needsTarget ? targets.map((q) => `<button class="btn" data-t="${esc(q)}">${isPair ? 'Steal from' : 'Favor from'} ${esc(q)}</button>`).join('') : `<button class="btn" data-act="play" ${isAction && !needsTarget ? '' : 'disabled'}>Play</button>`}<button class="btn primary" data-act="draw">Draw (end turn)</button></div>`;
    }
    frame(root, g, ctx, {
      key: 'ek', title: 'Exploding Kittens', right: `${v.deckCount} in the deck · 💣 ${v.kittensLeft}`, go: myTurn || (v.waitingOn.includes(me) && active), status, cls: 'ek',
      top: `<div class="cp-seats">${seats}</div>${A && W && W.k === 'nope' ? '' : ''}${notes.map((n) => `<p class="rk-hint ek-note">${n}</p>`).join('')}${v.drew && myTurn ? '' : ''}`,
      hand: v.hand.map((c) => card(c, { button: myTurn || (W && W.k === 'favor' && W.p === me), sel: sel.includes(c.id) })).join(''),
      actions,
      rules: ['Play as many cards as you like, then draw a card to end your turn.', 'Draw an Exploding Kitten and you\'re out — unless you play a Defuse and hide the kitten back in the deck wherever you like.', 'Attack: end your turn without drawing; the next player takes two turns. Skip: end a turn without drawing. Favor: someone gives you a card of their choice. Shuffle. See the Future: look at the top three cards.', 'Two matching cats: steal a random card from someone.', 'Nope: stop any action except a Defuse or a kitten. A Nope can be Noped.', 'Last player alive wins.'],
      click(e) {
        const c = e.target.closest('.fc-hand [data-card]');
        if (c && W && W.k === 'favor' && W.p === me) return ctx.move({ type: 'give', cardId: Number(c.dataset.card) });
        if (c && myTurn) { const id = Number(c.dataset.card); st.multi = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id].slice(-2); return ctx.redraw(); }
        const d = e.target.closest('[data-depth]'); if (d) { const val = d.dataset.depth === 'random' ? Math.floor(Math.random() * (v.deckCount + 1)) : Number(d.dataset.depth); return ctx.move({ type: 'insert', depth: val }); }
        const r = e.target.closest('[data-r]'); if (r) return ctx.move({ type: r.dataset.r });
        const t = e.target.closest('[data-t]'); if (t && myTurn) { const ids = sel; st.multi = []; return ctx.move({ type: 'play', cardIds: ids, target: t.dataset.t }); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'draw' && myTurn) { st.multi = []; ctx.move({ type: 'draw' }); }
        else if (a === 'play' && myTurn) { const ids = sel; st.multi = []; ctx.move({ type: 'play', cardIds: ids }); }
      },
    });
  }
  GameUI['exploding-kittens'] = { render };
})();
