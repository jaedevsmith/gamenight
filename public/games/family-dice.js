'use strict';
// Screens: Pig, Shut the Box, Ship Captain and Crew, Left Center Right, Bunco, Coin Flip,
// Rock Paper Scissors, Roulette.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const FACE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const die = (n, o = {}) => `<span class="fd-die ${o.cls || ''}">${typeof n === 'number' ? FACE[n] : n}</span>`;
  const S = {};
  const who = (ctx, q) => ctx.esc(q === ctx.me ? 'You' : q);

  S.pig = (root, g, ctx) => {
    const v = g.view; const active = v.status === 'active'; const my = active && v.turn === ctx.me; const L = v.last;
    const lastLine = L ? (L.banked ? `${who(ctx, L.player)} banked ${L.banked}.` : L.bust !== undefined ? `${who(ctx, L.player)} rolled a 1 and lost ${L.bust}.` : `${who(ctx, L.player)} rolled a ${L.roll}.`) : '';
    frame(root, g, ctx, {
      key: 'pig', title: `Pig · first to ${v.target}`, go: my,
      status: !active ? ctx.resultLine(v, (p) => v.scores[p]) : my ? (v.pot ? `This turn: ${v.pot}. Roll again or hold?` : 'Roll the die.') : `Waiting on ${ctx.esc(v.turn)}${v.pot ? ` (${v.pot} this turn)` : ''}.`,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: (p) => (p === v.turn && v.pot ? `+${v.pot} this turn` : 'banked') }),
      top: `<div class="fd-row">${v.rolls.map((r) => die(r)).join('') || (L && L.roll ? die(L.roll, { cls: L.bust !== undefined ? 'bad' : '' }) : '')}</div>${lastLine ? `<p class="rk-hint">${lastLine}</p>` : ''}`,
      actions: my ? `<div class="group"><button class="btn" data-a="hold" ${v.pot ? '' : 'disabled'}>Hold (${v.pot})</button><button class="btn primary" data-a="roll">Roll</button></div>` : '',
      rules: ['Roll one die as many times as you like, adding it up. Roll a 1 and you lose everything from this turn.', 'Hold to bank your total and pass the die. First to the target wins.'],
      click(e) { const a = e.target.closest('[data-a]')?.dataset.a; if (my && a) ctx.move({ type: a }); },
    });
  };

  S['shut-the-box'] = (root, g, ctx) => {
    const v = g.view; fresh(g, v); const active = v.status === 'active'; const my = active && v.turn === ctx.me;
    const sel = st.multi; const sum = sel.reduce((a, b) => a + b, 0);
    const okTiles = new Set(v.options.flat());
    const status = !active ? ctx.resultLine(v, (p) => -v.scores[p]) : !my ? `Waiting on ${ctx.esc(v.turn)}.` : !v.roll ? 'Roll the dice.' : `You rolled ${v.roll}. Shut tiles that add up to ${v.roll}${sel.length ? ` (${sum} so far)` : ''}.`;
    frame(root, g, ctx, {
      key: 'stb', title: `Shut the Box · round ${Math.min(v.round + 1, Number(v.rules.rounds))} of ${v.rules.rounds}`, go: my, status,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: () => 'points (low wins)' }),
      top: `<div class="stb-box">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => `<button class="stb-t ${v.tiles.includes(t) ? '' : 'shut'} ${sel.includes(t) ? 'sel' : ''} ${v.roll && okTiles.has(t) ? 'ok' : ''}" data-t="${t}" ${my && v.roll && v.tiles.includes(t) ? '' : 'disabled'}>${t}</button>`).join('')}</div><div class="fd-row">${(v.dice || []).map((d) => die(d)).join('')}</div>`,
      actions: my ? (!v.roll ? `<div class="group"><button class="btn primary" data-a="roll">Roll two dice</button>${v.canOne ? '<button class="btn" data-a="one">Roll one die</button>' : ''}</div>` : `<div class="group"><button class="btn sm" data-a="clear">Clear</button><button class="btn primary" data-a="shut" ${sum === v.roll ? '' : 'disabled'}>Shut ${sel.join(' + ') || ''}</button></div>`) : '',
      rules: ['Tiles 1 to 9 start open. Roll two dice (just one once 7, 8 and 9 are shut, if you like).', 'Shut any open tiles that add up to the roll, then roll again. When you can\'t, your turn ends and your open tiles count against you.', 'Shut them all and you score 0. Lowest total after the rounds wins.'],
      click(e) {
        if (!my) return; const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'roll' || a === 'one') return ctx.move({ type: 'roll', one: a === 'one' });
        if (a === 'clear') { st.multi = []; return ctx.redraw(); }
        if (a === 'shut') { const tiles = sel; st.multi = []; return ctx.move({ type: 'shut', tiles }); }
        const t = e.target.closest('[data-t]'); if (t) { const n = Number(t.dataset.t); st.multi = sel.includes(n) ? sel.filter((x) => x !== n) : [...sel, n]; ctx.redraw(); }
      },
    });
  };

  S['ship-captain-crew'] = (root, g, ctx) => {
    const v = g.view; const active = v.status === 'active'; const my = active && v.turn === ctx.me;
    const got = `${v.have.ship ? '🚢' : '·'} ${v.have.cap ? '🧑‍✈️' : '·'} ${v.have.crew ? '👥' : '·'}`;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p]) : !my ? `Waiting on ${ctx.esc(v.turn)}.` : !v.rolled ? 'Roll five dice.' : v.have.crew ? `Cargo ${v.cargo}. ${v.rollsLeft ? `Keep it, or reroll the cargo (${v.rollsLeft} left)?` : ''}` : `${v.rollsLeft} roll${v.rollsLeft === 1 ? '' : 's'} left to find ${!v.have.ship ? 'a 6 (ship)' : !v.have.cap ? 'a 5 (captain)' : 'a 4 (crew)'}.`;
    frame(root, g, ctx, {
      key: 'scc', title: `Ship, Captain and Crew · round ${Math.min(v.round + 1, Number(v.rules.rounds))} of ${v.rules.rounds}`, go: my, status,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: () => 'cargo' }),
      top: `<p class="scc-got">${got}</p><div class="fd-row">${(v.have.ship ? [die(6, { cls: 'kept' })] : []).concat(v.have.cap ? [die(5, { cls: 'kept' })] : [], v.have.crew ? [die(4, { cls: 'kept' })] : [], v.dice.map((d) => die(d))).join('')}</div>`,
      actions: my ? `<div class="group">${v.have.crew && v.rolled ? `<button class="btn" data-a="stop">Keep ${v.cargo}</button>` : ''}<button class="btn primary" data-a="roll" ${v.rollsLeft ? '' : 'disabled'}>Roll${v.rolled ? ' again' : ''}</button></div>` : '',
      rules: ['Five dice, three rolls. You need a 6 (the ship), then a 5 (the captain), then a 4 (the crew), in that order; they\'re set aside as you get them.', 'Once you have all three, the other two dice are your cargo. Keep it or reroll both with any rolls left.', 'No full crew by the end: 0. Most cargo after the rounds wins.'],
      click(e) { const a = e.target.closest('[data-a]')?.dataset.a; if (my && a) ctx.move({ type: a }); },
    });
  };

  S['left-center-right'] = (root, g, ctx) => {
    const v = g.view; const active = v.status === 'active'; const my = active && v.turn === ctx.me; const L = v.last;
    frame(root, g, ctx, {
      key: 'lcr', title: 'Left Center Right', right: `pot ${v.center}`, go: my,
      status: !active ? ctx.resultLine(v, (p) => v.chips[p]) : my ? `Roll ${Math.min(3, v.chips[ctx.me])} ${Math.min(3, v.chips[ctx.me]) === 1 ? 'die' : 'dice'}.` : `Waiting on ${ctx.esc(v.turn)}.`,
      scores: K.scores(ctx, v, (p) => `${v.chips[p]}🪙`, { note: () => 'chips' }),
      top: `${L ? `<p class="rk-hint">${who(ctx, L.player)} rolled</p><div class="fd-row">${L.dice.map((d) => die(d, { cls: 'lcr' })).join('')}</div>` : ''}`,
      actions: my ? '<div class="group"><button class="btn primary" data-a="roll">Roll</button></div>' : '',
      rules: ['Three chips each. On your turn roll one die per chip you have, up to three.', 'L: pass a chip to the left. R: pass one to the right. C: one goes in the middle. A dot: keep it.', 'With no chips you skip your roll but stay in — someone may pass you one. Last player with chips wins the pot.'],
      click(e) { if (my && e.target.closest('[data-a]')) ctx.move({ type: 'roll' }); },
    });
  };

  S.bunco = (root, g, ctx) => {
    const v = g.view; const active = v.status === 'active'; const my = active && v.turn === ctx.me; const L = v.last;
    frame(root, g, ctx, {
      key: 'bunco', title: `Bunco · round ${v.round}: roll ${v.round}s`, go: my,
      status: !active ? ctx.resultLine(v, (p) => v.scores[p]) : my ? 'Roll three dice.' : `Waiting on ${ctx.esc(v.turn)}.`,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: (p) => `${v.roundPts[p]} this round${v.buncos[p] ? ` · ${v.buncos[p]} Bunco` : ''}` }),
      top: `${L ? `<p class="rk-hint">${who(ctx, L.player)}: ${L.pts ? `+${L.pts}${L.note ? ` (${L.note})` : ''}` : 'nothing — turn over'}</p><div class="fd-row">${L.dice.map((d) => die(d, { cls: d === v.round ? 'kept' : '' })).join('')}</div>` : ''}`,
      actions: my ? '<div class="group"><button class="btn primary" data-a="roll">Roll</button></div>' : '',
      rules: ['Six rounds. In round 1 you want 1s, in round 2 you want 2s, and so on.', 'Roll three dice: 1 point for each die showing the round\'s number. All three: Bunco! 21 points. Any other three of a kind: 5.', 'Keep rolling while you score. The round ends when someone reaches 21 in it. Most points after six rounds wins.'],
      click(e) { if (my && e.target.closest('[data-a]')) ctx.move({ type: 'roll' }); },
    });
  };

  S['coin-flip'] = (root, g, ctx) => {
    const v = g.view; const active = v.status === 'active'; const mine = active && !v.called && v.waitingOn.includes(ctx.me);
    frame(root, g, ctx, {
      key: 'coin', title: `Coin Flip · first to ${v.target}`, go: mine,
      status: !active ? ctx.resultLine(v, (p) => v.scores[p]) : mine ? 'Call it: heads or tails?' : `You called ${v.called === 'H' ? 'heads' : 'tails'}. Waiting on ${ctx.esc(ctx.listNames(v.waitingOn))}.`,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: () => 'right' }),
      top: `<div class="coin-big">${v.last ? (v.last.flip === 'H' ? '🙂' : '🦅') : '🪙'}</div>${v.last ? `<p class="rk-hint">${v.last.flip === 'H' ? 'Heads' : 'Tails'}! ${Object.entries(v.last.picks).map(([q, c]) => `${who(ctx, q)} ${c === v.last.flip ? '✓' : '✗'}`).join(' · ')}</p>` : ''}<p class="rk-hint">Recent: ${v.flips.join(' ') || '—'}</p>`,
      actions: mine ? '<div class="group"><button class="btn primary" data-c="H">Heads</button><button class="btn primary" data-c="T">Tails</button></div>' : '',
      rules: ['Everyone calls heads or tails, then the coin is flipped. Every right call scores a point.', 'First to 5 wins (ties keep flipping). It\'s pure luck — Claude can\'t do better than you here.'],
      click(e) { const c = e.target.closest('[data-c]'); if (mine && c) ctx.move({ type: 'call', call: c.dataset.c }); },
    });
  };

  S['rock-paper-scissors'] = (root, g, ctx) => {
    const v = g.view; const active = v.status === 'active'; const mine = active && !v.picked && v.waitingOn.includes(ctx.me);
    const E = { rock: '✊', paper: '✋', scissors: '✌️' };
    const L = v.last;
    frame(root, g, ctx, {
      key: 'rps', title: `Rock Paper Scissors · best of ${v.rules.bestOf}`, go: mine,
      status: !active ? ctx.resultLine(v, (p) => v.scores[p]) : mine ? 'Throw!' : `You threw ${E[v.picked]}. Waiting on ${ctx.esc(ctx.listNames(v.waitingOn))}.`,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: () => 'wins' }),
      top: L ? `<div class="rps-last">${v.players.map((q) => `<div><small>${who(ctx, q)}</small><b>${E[L.picks[q]]}</b></div>`).join('<span>vs</span>')}</div><p class="rk-hint">${L.winner ? `${who(ctx, L.winner)} won that one.` : 'A tie.'}</p>` : '',
      actions: mine ? `<div class="group">${Object.entries(E).map(([k, e]) => `<button class="btn primary big" data-h="${k}">${e}</button>`).join('')}</div>` : '',
      rules: ['Both players pick at the same time. Rock blunts scissors, scissors cut paper, paper covers rock.', 'First to win a majority of the best-of wins. Ties don\'t count.'],
      click(e) { const h = e.target.closest('[data-h]'); if (mine && h) ctx.move({ type: 'throw', hand: h.dataset.h }); },
    });
  };

  S.roulette = (root, g, ctx) => {
    const v = g.view; fresh(g, v); const active = v.status === 'active'; const my = active && v.turn === ctx.me; const L = v.last;
    const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    const amt = st.extra && st.extra.amt ? st.extra.amt : 25; const num = st.extra && st.extra.n !== undefined ? st.extra.n : null;
    const col = (n) => (n === 0 ? 'z' : REDS.has(n) ? 'r' : 'b');
    const bets = [['red', 'Red'], ['black', 'Black'], ['odd', 'Odd'], ['even', 'Even'], ['low', '1–18'], ['high', '19–36']];
    frame(root, g, ctx, {
      key: 'rou', title: `Roulette · spin ${Math.min(v.round + 1, Number(v.rules.rounds))} of ${v.rules.rounds}`, go: my,
      status: !active ? ctx.resultLine(v, (p) => v.chips[p]) : my ? `Pick a stake (${amt}) and a bet.` : `Waiting on ${ctx.esc(v.turn)}.`,
      scores: K.scores(ctx, v, (p) => v.chips[p], { note: () => 'chips' }),
      top: `${L ? `<div class="rou-ball ${col(L.n)}">${L.n}</div><p class="rk-hint">${who(ctx, L.player)} bet ${L.amount} on ${L.bet.kind === 'number' ? L.bet.n : L.bet.kind === 'dozen' ? `dozen ${L.bet.n}` : L.bet.kind}: ${L.won > 0 ? `<b class="pos">+${L.won}</b>` : `<b class="neg">${L.won}</b>`}</p>` : ''}<p class="rk-hint">Recent: ${v.spins.map((n) => `<span class="rou-n ${col(n)}">${n}</span>`).join(' ') || '—'}</p>`,
      actions: my ? `<div class="group">${[10, 25, 50, 100].map((a) => `<button class="btn sm ${a === amt ? 'primary' : ''}" data-amt="${a}" ${a <= v.chips[ctx.me] ? '' : 'disabled'}>${a}</button>`).join('')}</div>
        <div class="group rou-bets">${bets.map(([k, l]) => `<button class="btn" data-k="${k}">${l}</button>`).join('')}${[1, 2, 3].map((d) => `<button class="btn" data-k="dozen" data-n="${d}">${d === 1 ? '1st' : d === 2 ? '2nd' : '3rd'} 12</button>`).join('')}</div>
        <div class="rou-grid">${Array.from({ length: 37 }, (_, n) => `<button class="rou-n ${col(n)} ${num === n ? 'sel' : ''}" data-num="${n}">${n}</button>`).join('')}</div>
        ${num !== null ? `<div class="group"><button class="btn primary" data-k="number" data-n="${num}">Bet ${amt} on ${num} (35 to 1)</button></div>` : ''}` : '',
      rules: ['European wheel: 0 to 36, one green zero. Everyone starts with 500 and plays against the house.', 'On your turn pick a stake and a bet, then the wheel spins. Red/black, odd/even and 1–18/19–36 pay 1 to 1; a dozen pays 2 to 1; a single number pays 35 to 1.', 'Zero loses every bet except a bet on zero. Most chips after the last spin wins.'],
      click(e) {
        if (!my) return;
        const a = e.target.closest('[data-amt]'); if (a) { st.extra = { ...(st.extra || {}), amt: Number(a.dataset.amt) }; return ctx.redraw(); }
        const nb = e.target.closest('[data-num]'); if (nb) { st.extra = { ...(st.extra || {}), amt, n: Number(nb.dataset.num) }; return ctx.redraw(); }
        const k = e.target.closest('[data-k]'); if (k) { const m = { type: 'bet', kind: k.dataset.k, n: k.dataset.n !== undefined ? Number(k.dataset.n) : undefined, amount: amt }; st.extra = { amt }; ctx.move(m); }
      },
    });
  };

  for (const [t, render] of Object.entries(S)) GameUI[t] = { render };
})();
