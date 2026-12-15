'use strict';
// Spelling Bee: seven letters in a honeycomb, the middle one in every word.
(() => {
  const K = Kit;
  let typed = '';
  let order = null;
  let orderFor = null;

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const playing = active && !v.done[me];
    if (orderFor !== g.id) { order = [...v.letters]; orderFor = g.id; }
    const mine = (v.found[me] || []).slice().sort();
    const all = [v.center, ...v.letters];
    const isPangram = (w) => all.every((l) => w.includes(l));
    // Hex layout: center plus six around it.
    const pos = [[0, -1], [0.87, -0.5], [0.87, 0.5], [0, 1], [-0.87, 0.5], [-0.87, -0.5]];
    const hex = (ch, x, y, mid) => `<button class="wh-cell ${mid ? 'mid' : ''}" data-ch="${ch}" style="left:calc(50% + ${x} * var(--wh-r));top:calc(50% + ${y} * var(--wh-r))" aria-label="${ch}">${ch.toUpperCase()}</button>`;
    const hive = `<div class="wh-hive">${hex(v.center, 0, 0, true)}${order.map((ch, i) => hex(ch, pos[i][0], pos[i][1], false)).join('')}</div>`;

    let status;
    if (!active) status = v.players.length > 1 ? ctx.resultLine(v, (p) => v.scores[p]) : `Finished: ${v.scores[me]} of ${v.max} points (${v.ranks[me]}).`;
    else if (!playing) status = `You're done. Waiting on ${esc(ctx.listNames(v.waitingOn))}.`;
    else status = `${v.ranks[me]}: ${v.scores[me]} points, ${mine.length} of ${v.total} words${v.pangrams ? ` (${v.pangrams} pangram${v.pangrams > 1 ? 's' : ''} hidden)` : ''}.`;

    const wordList = (list, cls = '') => `<ul class="wh-words ${cls}">${list.map((w) => `<li class="${isPangram(w) ? 'pan' : ''}">${esc(w)}</li>`).join('')}</ul>`;
    const others = ctx.othersAt(v.players);
    const endHtml = !active ? `<details class="wh-all" open><summary>Every word (${v.answers.length})</summary>${wordList(v.answers.filter((w) => !mine.includes(w)), 'missed')}<p class="rk-hint">Struck-through words are ones you missed; pangrams are gold.</p></details>
      ${others.map((p) => `<details class="wh-all"><summary>${esc(p)}'s words (${v.found[p].length})</summary>${wordList(v.found[p].slice().sort())}</details>`).join('')}` : '';

    root.innerHTML = `<section class="fd wh">
      <header class="fc-top"><span class="fc-round">Spelling Bee · ${v.total} words, ${v.max} points</span></header>
      ${v.players.length > 1 ? K.scores(ctx, v, (p) => v.scores[p], { up: v.waitingOn, note: (p) => `${v.counts[p]} words · ${v.done[p] ? 'done' : v.ranks[p]}` }) : ''}
      <p class="fc-status ${playing ? 'go' : ''}">${status}</p>
      ${playing ? `<div class="wh-typed" aria-live="polite">${typed ? [...typed].map((ch) => `<span class="${ch === v.center ? 'mid' : all.includes(ch) ? '' : 'bad'}">${ch.toUpperCase()}</span>`).join('') : '<span class="ph">Type or tap</span>'}</div>
        <form class="wh-form"><input class="wh-input" value="${esc(typed)}" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Your word" maxlength="20"></form>
        ${hive}
        <div class="fc-actions"><div class="group"><button class="btn" data-act="del">Delete</button><button class="btn" data-act="shuffle">Shuffle</button><button class="btn primary" data-act="enter">Enter</button></div></div>` : ''}
      <h3 class="wh-h">Your words (${mine.length})</h3>${wordList(mine)}
      ${playing ? `<div class="fc-actions"><div class="group"><button class="btn sm" data-act="done">I'm done</button></div></div>` : ''}
      ${endHtml}
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, [
        'Make words of four or more letters from the seven in the hive. Letters can repeat. Every word must use the middle letter.',
        '4-letter words score 1 point. Longer words score 1 point per letter. A pangram uses all seven letters and scores 7 more.',
        'Everyone plays the same hive at once. You see each other\'s scores, not words. Tap "I\'m done" when you\'ve had enough; when everyone is done the words come out.',
        'The word list is the same one Scrabble uses, so some rare words count too.',
      ])}
    </section>`;
    K.wire(root, g, ctx, 'wh');
    const input = root.querySelector('.wh-input');
    const submit = () => { if (typed) { const w = typed; typed = ''; ctx.move({ type: 'word', word: w }); } };
    if (input) {
      if (!('ontouchstart' in window)) { input.focus(); input.setSelectionRange(typed.length, typed.length); }
      input.addEventListener('input', () => { typed = input.value.toLowerCase().replace(/[^a-z]/g, ''); ctx.redraw(); });
      root.querySelector('.wh-form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    }
    root.querySelector('.wh').addEventListener('click', (e) => {
      const c = e.target.closest('[data-ch]');
      if (c) { typed += c.dataset.ch; return ctx.redraw(); }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'del') { typed = typed.slice(0, -1); ctx.redraw(); }
      else if (act === 'shuffle') { order.sort(() => Math.random() - 0.5); ctx.redraw(); }
      else if (act === 'enter') submit();
      else if (act === 'done') {
        const b = e.target.closest('[data-act]');
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Really done? Tap again.'; return; }
        ctx.move({ type: 'done' });
      }
    });
  }
  GameUI['word-hive'] = { render };
})();
