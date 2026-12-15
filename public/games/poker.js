'use strict';
// Texas Hold'em table, two to ten seats.
(() => {
  const R = PokerRules;
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const rank = (r) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] || String(r));
  const label = (c) => `${{ 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' }[c.r] || c.r} of ${SUIT_NAME[c.s]}`;
  const fmt = (x) => Number(x).toLocaleString('en-US');
  const ordinal = (k) => `${k}${k % 100 >= 11 && k % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[k % 10] || 'th'}`;
  let amt = null; // the raise amount on the slider
  let amtKey = '';
  let foldSure = false;

  function cardHtml(c, o = {}) {
    const cls = `card s-${c.s}${o.small ? ' small' : ''}${o.best ? ' pk-best' : ''}${o.fresh ? ' pk-fresh' : ''}`;
    return `<span class="${cls}" role="img" aria-label="${label(c)}"><span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span></span>`;
  }
  const backs = (k, small = true) => Array.from({ length: k }, () => `<span class="card back${small ? ' small' : ''}"></span>`).join('');

  function actionText(a, me) {
    if (!a) return '';
    const who = a.p === me ? 'You' : a.p ? a.p : '';
    const all = a.allIn ? ' (all in)' : '';
    return { fold: `${who} folded`, check: `${who} checked`, call: `${who} called ${fmt(a.amount)}${all}`, bet: `${who} bet ${fmt(a.amount)}${all}`, raise: `${who} raised to ${fmt(a.amount)}${all}` }[a.what] || '';
  }

  // A finished hand worth stopping for: cards were shown, or someone went out.
  const notable = (h) => h && h.board && (Object.keys(h.shown || {}).length > 1 || (h.busted || []).length);

  function handSheet(h, v, ctx, isLast) {
    const { esc, me } = ctx;
    const nm = (p) => (p === me ? 'You' : esc(p));
    const winnersAll = new Set((h.pots || []).flatMap((p) => p.winners));
    const best = new Set(Object.entries(h.shown || {}).filter(([p]) => winnersAll.has(p)).flatMap(([, s]) => s.best || []));
    const shown = Object.entries(h.shown || {}).sort(([a], [b]) => (winnersAll.has(b) ? 1 : 0) - (winnersAll.has(a) ? 1 : 0));
    const potLines = (h.pots || []).map((pot, i, all) => {
      const name = all.length === 1 ? 'Pot' : i === 0 ? 'Main pot' : `Side pot${all.length > 2 ? ` ${i}` : ''}`;
      const who = pot.winners.map(nm).join(' and ');
      return `<li><b>${name} ${fmt(pot.amount)}:</b> ${who} ${pot.winners.length > 1 ? 'split it' : pot.winners.includes(me) ? 'win' : 'wins'}${pot.hand ? ` with ${esc(pot.hand.toLowerCase())}` : ''}.</li>`;
    }).join('');
    const players = shown.map(([p, s]) => {
      const net = (h.net || {})[p] || 0;
      return `<div class="pk-show ${winnersAll.has(p) ? 'won' : ''}">
        <div class="pk-show-cards">${s.cards.map((c) => cardHtml(c, { small: true, best: best.has(c.id) && winnersAll.has(p) })).join('')}</div>
        <div><b>${nm(p)}</b><br><small>${esc(s.hand)}</small></div>
        <span class="pk-net ${net > 0 ? 'up' : net < 0 ? 'down' : ''}">${net > 0 ? '+' : ''}${fmt(net)}</span>
      </div>`;
    }).join('');
    const busted = (h.busted || []).map((p) => `<li>${nm(p)} ${p === me ? 'are' : 'is'} out of chips, ${ordinal(v.place[p])} place.</li>`).join('');
    return `<div class="overlay"><div class="sheet pk-sheet" role="dialog" aria-modal="true" aria-label="Hand ${h.hand + 1}">
      <h2>Hand ${h.hand + 1}</h2>
      <div class="pk-board small">${h.board.map((c) => cardHtml(c, { small: true, best: best.has(c.id) })).join('')}</div>
      ${players}
      <ul class="pk-pots">${potLines}${busted}</ul>
      <button class="btn primary" data-act="seen" data-hand="${h.hand}">${isLast && v.status === 'finished' ? 'See how it ended' : 'Next hand'}</button>
    </div></div>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const nm = (p) => (p === me ? 'You' : esc(p));
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const opps = ctx.othersAt(v.players);
    const inIt = v.inHand[me] && !v.folded[me];

    // Which finished hand to show: the oldest one you haven't seen that had a showdown or a bust.
    const seenKey = `pk-seen-${g.id}`;
    let seen = store.get(seenKey, null);
    if (seen === null) { seen = Math.max(0, v.handsDone - (v.status === 'finished' ? 1 : 0)); store.set(seenKey, seen); }
    const unseen = v.past.filter((h) => h.hand >= seen);
    let pending = unseen.find(notable) || null;
    if (!pending && unseen.length) { seen = v.handsDone; store.set(seenKey, seen); }
    const lastHand = v.past[v.past.length - 1];

    // The raise slider: keep its value for this decision, otherwise start at the minimum.
    const key = `${g.id}:${v.handNo}:${v.street}:${v.currentBet}`;
    if (key !== amtKey) { amtKey = key; amt = null; foldSure = false; }
    if (v.canRaise) {
      if (amt === null || amt < v.minRaiseTo || amt > v.maxRaiseTo) amt = v.minRaiseTo;
    }
    const step = Math.max(1, v.blinds ? v.blinds.sb : 1);

    // Your best hand so far, and which cards make it.
    let mine = '';
    let bestIds = new Set();
    if (v.hole.length === 2) {
      const cards = [...v.hole, ...v.board];
      if (cards.length >= 5) {
        const h = R.evaluate(cards);
        mine = R.describe(h);
        bestIds = new Set(R.bestFive(cards).map((c) => c.id));
      } else mine = v.hole[0].r === v.hole[1].r ? `Pair of ${R.WORD[v.hole[0].r]}${v.hole[0].r === 6 ? 'es' : 's'}` : `${rank(Math.max(v.hole[0].r, v.hole[1].r))}-${rank(Math.min(v.hole[0].r, v.hole[1].r))}${v.hole[0].s === v.hole[1].s ? ' suited' : ''}`;
    }

    const badges = (p) => `${p === v.button ? '<i class="pk-chip d" title="Dealer button">D</i>' : ''}${p === v.sb ? '<i class="pk-chip sb" title="Small blind">SB</i>' : ''}${p === v.bb ? '<i class="pk-chip bb" title="Big blind">BB</i>' : ''}`;
    const seatState = (p) => {
      if (!v.inHand[p] && !(v.chips[p] > 0)) return v.place[p] ? `Out · ${ordinal(v.place[p])}` : 'Out';
      if (v.folded[p]) return 'Folded';
      if (v.allIn[p]) return 'All in';
      if (v.lastAction && v.lastAction.p === p) return actionText({ ...v.lastAction, p: '' }, me).trim();
      return '';
    };
    const seat = (p) => {
      const out = !v.inHand[p] && !(v.chips[p] > 0);
      return `<div class="pk-seat ${v.turn === p ? 'active' : ''} ${v.folded[p] ? 'folded' : ''} ${out ? 'out' : ''}">
        <div class="pk-seat-top"><span class="pk-name" title="${esc(p)}">${esc(ctx.label(p))}</span></div>
        <div class="pk-seat-mid">${v.inHand[p] && !v.folded[p] ? backs(v.type === 'omaha' ? 4 : 2) : '<span class="pk-nocards"></span>'}<b>${fmt(v.chips[p])}</b></div>
        <div class="pk-seat-bot">${badges(p)}${v.bet[p] ? `<span class="pk-bet">${fmt(v.bet[p])}</span>` : ''}<small>${esc(seatState(p))}</small></div>
      </div>`;
    };

    let status;
    if (!active) status = v.winners[0] === me ? 'You have all the chips. You win!' : `${esc(v.winners[0])} has all the chips and wins.${v.place[me] ? ` You finished ${ordinal(v.place[me])}.` : ''}`;
    else if (!v.inHand[me] && !(v.chips[me] > 0)) status = `You're out, ${ordinal(v.place[me])} place. You can watch the rest.`;
    else if (myTurn) status = v.toCall ? `${fmt(v.toCall)} to call${v.toCall >= v.chips[me] ? ' (that\'s all your chips)' : ''}. Pot ${fmt(v.pot)}.` : `Your move. ${v.currentBet ? '' : 'Check or bet.'}`;
    else if (v.folded[me]) status = `You folded. Waiting on ${esc(ctx.label(v.turn || ''))}.`;
    else status = v.turn ? `Waiting on ${esc(ctx.label(v.turn))}.` : 'Dealing…';
    const last = v.lastAction && v.lastAction.p !== me ? actionText(v.lastAction, me) : '';
    const lastHandLine = !pending && lastHand && lastHand.pots && v.street === 'preflop' && !v.board.length
      ? (() => { const w = lastHand.pots[0].winners; const amtWon = lastHand.pots.reduce((a, p) => a + p.amount, 0); return `Last hand: ${w.map(nm).join(' and ')} took ${fmt(amtWon)}${lastHand.pots[0].hand ? ` with ${esc(lastHand.pots[0].hand.toLowerCase())}` : ''}.`; })() : '';

    const toCallAll = v.toCall >= v.chips[me];
    const raiseWord = v.currentBet ? 'Raise to' : 'Bet';
    const presets = v.canRaise ? (() => {
      const potRaise = (frac) => v.currentBet + v.toCall + Math.round((v.pot + v.toCall) * frac);
      const opts = [['Min', v.minRaiseTo], ['½ pot', potRaise(0.5)], ['Pot', potRaise(1)], ['All in', v.maxRaiseTo]];
      return opts.map(([t, x]) => {
        const val = Math.max(v.minRaiseTo, Math.min(v.maxRaiseTo, Math.round(x / step) * step));
        return `<button class="btn sm" data-amt="${t === 'All in' ? v.maxRaiseTo : val}">${t}</button>`;
      }).join('');
    })() : '';
    const controls = myTurn ? `<div class="pk-controls">
        <div class="group">
          <button class="btn ${foldSure ? 'danger' : ''}" data-act="fold">${foldSure ? 'Fold anyway?' : 'Fold'}</button>
          ${v.canCheck ? '<button class="btn primary" data-act="check">Check</button>' : `<button class="btn primary" data-act="call">${toCallAll ? `Call all in (${fmt(v.chips[me])})` : `Call ${fmt(v.toCall)}`}</button>`}
        </div>
        ${v.canRaise ? `<div class="pk-raise">
          <div class="group pk-presets">${presets}</div>
          <div class="pk-slider">
            <button class="btn sm" data-nudge="-1" aria-label="Less">−</button>
            <input type="range" min="${v.minRaiseTo}" max="${v.maxRaiseTo}" step="${step}" value="${amt}" aria-label="${raiseWord} amount">
            <button class="btn sm" data-nudge="1" aria-label="More">+</button>
          </div>
          <button class="btn primary pk-go" data-act="raise">${amt >= v.maxRaiseTo ? `All in (${fmt(amt)})` : `${raiseWord} ${fmt(amt)}`}</button>
        </div>` : ''}
      </div>` : '';

    const standings = v.players.slice().sort((a, b) => (v.place[a] || 0) - (v.place[b] || 0) || (v.chips[b] + (v.bet[b] || 0)) - (v.chips[a] + (v.bet[a] || 0)));
    const boardSlots = Array.from({ length: 5 }, (_, i) => (v.board[i] ? cardHtml(v.board[i], { best: bestIds.has(v.board[i].id) && inIt }) : '<span class="card empty"></span>')).join('');

    root.innerHTML = `<section class="fc std pk">
      <header class="fc-top"><span class="fc-round">${v.type === 'omaha' ? "Omaha Hold'em" : "Texas Hold'em"} · hand ${v.handNo + 1}${v.blinds ? ` · blinds ${fmt(v.blinds.sb)}/${fmt(v.blinds.bb)}` : ''}${active && v.nextBlinds ? ` · ${fmt(v.nextBlinds.sb)}/${fmt(v.nextBlinds.bb)} in ${v.handsToRise} hand${v.handsToRise === 1 ? '' : 's'}` : ''}</span></header>
      <div class="pk-seats n-${opps.length}">${opps.map(seat).join('')}</div>
      <div class="pk-felt">
        <div class="pk-board">${boardSlots}</div>
        <div class="pk-pot">${active ? `Pot <b>${fmt(v.pot)}</b>` : ''}</div>
        ${last ? `<p class="pk-last">${esc(last)}</p>` : lastHandLine ? `<p class="pk-last">${lastHandLine}</p>` : ''}
      </div>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      <div class="pk-me ${myTurn ? 'active' : ''} ${v.folded[me] ? 'folded' : ''}">
        <div class="pk-hole">${v.hole.length ? v.hole.map((c) => cardHtml(c, { best: bestIds.has(c.id) && !v.folded[me] })).join('') : ''}</div>
        <div class="pk-me-info">
          <div>${badges(me)} <b class="pk-stack">${fmt(v.chips[me])}</b> <small>chips</small></div>
          ${v.bet[me] ? `<div><span class="pk-bet">${fmt(v.bet[me])}</span> <small>in this round</small></div>` : ''}
          ${mine && v.hole.length && !v.folded[me] ? `<div class="pk-mine">${esc(mine)}</div>` : ''}
        </div>
      </div>
      ${controls}
      ${!active ? '<div class="fc-actions"><div class="group"><a class="btn primary" href="#/">Back to all games</a></div></div>' : ''}
      <details class="fc-more"><summary>Rules, chip counts and recent moves</summary>
        <table class="fc-sheet"><thead><tr><th>Player</th><th>Chips</th><th></th></tr></thead>
        <tbody>${standings.map((p) => `<tr><th>${esc(ctx.label(p))}</th><td>${fmt(v.chips[p] + (v.bet[p] || 0))}</td><td>${v.place[p] ? ordinal(v.place[p]) : ''}</td></tr>`).join('')}</tbody></table>
        <ul class="fc-log">
          <li>${v.type === 'omaha' ? "No-limit Omaha: four hole cards each, and your hand is exactly two of them plus exactly three from the board." : "No-limit Texas Hold'em."} Played until one player has every chip. Everyone started with ${fmt(v.start)}. Blinds: ${esc(v.rules.blinds.toLowerCase())}${v.rules.blinds === 'Never' ? ' go up' : ''}.</li>
          <li>You get two cards; five go face up in the middle (three on the flop, then the turn, then the river). Your best five out of all seven count.</li>
          <li>Each round you can fold, check (when there's nothing to call), call, or bet/raise. A raise has to be at least as big as the last bet or raise. Going all in for less doesn't let players who've already acted raise again.</li>
          <li>The dealer button moves left each hand. The two players after it post the small and big blinds. With two players left, the button posts the small blind and acts first before the flop.</li>
          <li>If someone is all in, the chips they can't match go in a side pot that only the others can win. Ties split the pot.</li>
          <li>Hands, best to worst: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, pair, high card.</li>
        </ul>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
      ${pending ? handSheet(pending, v, ctx, pending.hand === v.handsDone - 1) : ''}
    </section>`;

    const more = root.querySelector('.fc-more');
    more.open = store.get('pk-more-open', false);
    more.addEventListener('toggle', () => store.set('pk-more-open', more.open));

    const slider = root.querySelector('.pk-slider input');
    const go = root.querySelector('.pk-go');
    const setAmt = (x) => {
      amt = Math.max(v.minRaiseTo, Math.min(v.maxRaiseTo, x));
      if (slider) slider.value = amt;
      if (go) go.textContent = amt >= v.maxRaiseTo ? `All in (${fmt(amt)})` : `${raiseWord} ${fmt(amt)}`;
    };
    if (slider) slider.addEventListener('input', () => setAmt(Number(slider.value)));

    root.querySelector('.pk').addEventListener('click', async (e) => {
      const preset = e.target.closest('[data-amt]');
      if (preset) return setAmt(Number(preset.dataset.amt));
      const nudge = e.target.closest('[data-nudge]');
      if (nudge) return setAmt((amt || v.minRaiseTo) + Number(nudge.dataset.nudge) * Math.max(step * 2, v.blinds.bb));
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'fold') {
        if (v.canCheck && !foldSure) { foldSure = true; ctx.toast('You can check for free. Tap Fold again to fold anyway.'); return ctx.redraw(); }
        ctx.move({ type: 'fold' });
      } else if (act === 'check') ctx.move({ type: 'check' });
      else if (act === 'call') ctx.move({ type: 'call' });
      else if (act === 'raise') ctx.move(amt >= v.maxRaiseTo ? { type: 'allin' } : { type: 'raise', to: amt });
      else if (act === 'seen') { store.set(seenKey, Number(e.target.dataset.hand) + 1); ctx.redraw(); }
      else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${v.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }
  GameUI.poker = { render };
  GameUI.omaha = { render };
})();
