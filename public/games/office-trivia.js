'use strict';
// Office Trivia table: a memo on beige paper. Everyone answers the same question; it's revealed once
// the whole table has locked in.
(() => {
  const LETTERS = ['A', 'B', 'C', 'D'];
  let picked = null; // { key, choice } before you lock in
  let seenReveal = {}; // game id -> last reveal shown, so the reveal only pops once

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const dn = (p) => (v.cast && v.cast[p]) || p;
    const who = (p) => (p === me ? 'You' : esc(dn(p)));
    const isBot = (p) => !!(v.cast && v.cast[p]) || (ctx.isBot ? ctx.isBot(p) : false);
    const list = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
    const active = v.status === 'active';
    const Q = v.question;
    const key = Q ? `${g.id}:${Q.n}` : null;
    if (!picked || picked.key !== key) picked = { key, choice: null };
    const locked = v.mine !== null;
    const freshReveal = v.last && seenReveal[g.id] !== undefined && seenReveal[g.id] !== v.last.n;
    if (v.last) seenReveal[g.id] = v.last.n;
    else if (seenReveal[g.id] === undefined) seenReveal[g.id] = -1;

    const ranked = [...v.players].sort((a, b) => v.scores[b] - v.scores[a]);
    const board = `<div class="ot-board ${v.players.length > 4 ? 'many' : ''}">${ranked.map((p) => {
      const lockedIn = active && v.locked[p];
      const streak = v.streak[p] >= 3 ? `<span class="ot-streak" title="${v.streak[p]} in a row">🔥${v.streak[p]}</span>` : '';
      return `<div class="ot-chip ${p === me ? 'me' : ''} ${lockedIn ? 'in' : ''} ${!active && v.winners.includes(p) ? 'won' : ''}">
        <span class="ot-name">${isBot(p) ? '🤖 ' : ''}${who(p)}</span>
        <b>${v.scores[p].toLocaleString()}</b>
        <span class="ot-state">${active ? (lockedIn ? '✓ locked' : 'thinking…') : ''}${streak}</span>
      </div>`;
    }).join('')}</div>`;

    const reveal = (L, final) => {
      if (!L) return '';
      const rows = v.players.map((p) => {
        const a = L.answers[p];
        const ok = a === L.answer;
        return `<li class="${ok ? 'ok' : 'no'}"><span>${who(p)}</span><span class="ot-pick">${LETTERS[a]}. ${esc(L.choices[a])}</span><b>${ok ? `+${L.gained[p]}` : '✗'}</b></li>`;
      }).join('');
      const headline = !L.right.length ? 'Nobody got it. Michael would call that a "learning experience."'
        : L.right.length === v.players.length ? 'Everybody got it!'
          : L.right.includes(me) ? (L.right.length === 1 ? 'Only you got it. Big Tuna energy.' : `You got it, and so did ${list(L.right.filter((p) => p !== me).map(who))}.`)
            : `${list(L.right.map(who))} got it.`;
      return `<section class="ot-reveal ${freshReveal && !final ? 'fresh' : ''}">
        <p class="ot-kicker">${final ? 'Final question' : `Question ${L.n + 1}`}: the answer was</p>
        <p class="ot-answer">${LETTERS[L.answer]}. ${esc(L.choices[L.answer])}</p>
        <p class="ot-q-small">${esc(L.q)}</p>
        <p class="ot-headline">${headline}</p>
        <ul class="ot-picks">${rows}</ul>
      </section>`;
    };

    let body;
    if (active) {
      const waiting = v.waitingOn.filter((p) => p !== me);
      const status = locked
        ? (waiting.length ? `Locked in. Waiting on ${list(waiting.map(who))}.` : 'Locked in.')
        : picked.choice === null ? 'Tap an answer, then lock it in.' : 'Lock it in when you\'re sure.';
      body = `${Q.bonus ? '<p class="ot-bonus">That\'s what she said! Double Schrute Bucks on this one.</p>' : ''}
        <article class="ot-memo">
          <header><span>MEMO</span><span>Re: ${esc(Q.cat)}</span></header>
          <p class="ot-meta"><span class="ot-tier t${Q.diff}">${esc(Q.tier)}</span><span>Worth ${Q.worth} Schrute Bucks</span></p>
          <h2 class="ot-q">${esc(Q.q)}</h2>
          <div class="ot-choices">${Q.choices.map((c, i) => {
            const on = locked ? v.mine === i : picked.choice === i;
            return `<button class="ot-choice ${on ? 'on' : ''}" data-choice="${i}" ${locked ? 'disabled' : ''} aria-pressed="${on}"><i>${LETTERS[i]}</i><span>${esc(c)}</span></button>`;
          }).join('')}</div>
          <p class="ot-status ${locked ? '' : 'go'}">${status}</p>
          ${locked ? '' : `<button class="btn primary ot-lock" data-act="lock" ${picked.choice === null ? 'disabled' : ''}>Lock it in</button>`}
        </article>
        ${reveal(v.last, false)}`;
    } else {
      const top = v.scores[v.winners[0]];
      const line = v.winners.length > 1 ? `${list(v.winners.map(who))} tie with ${top} Schrute Bucks.` : `${who(v.winners[0])} ${v.winners[0] === me ? 'win' : 'wins'} with ${top.toLocaleString()} Schrute Bucks!`;
      const dundies = ranked.map((p) => {
        const d = v.dundies[p];
        return d ? `<li class="${v.winners.includes(p) ? 'gold' : ''}"><span class="ot-trophy" aria-hidden="true">🏆</span><div><b>${esc(d.title)}</b><span>${who(p)} · ${esc(d.why)}</span></div></li>` : '';
      }).join('');
      body = `<section class="ot-final">
          <h2>${line}</h2>
          <p class="ot-kicker">And the Dundies go to…</p>
          <ul class="ot-dundies">${dundies}</ul>
        </section>
        ${reveal(v.last, true)}
        <div class="fc-actions"><div class="group"><a class="btn primary" href="#/">Back to all games</a></div></div>`;
    }

    root.innerHTML = `<section class="ot">
      <header class="fc-top"><span class="fc-round">Office Trivia · ${active ? `Question ${v.number} of ${v.length}` : 'Final'}</span><span class="ot-level">${esc(v.difficulty || 'Medium')}</span></header>
      ${board}
      ${body}
      <details class="fc-more"><summary>How it works and recent questions</summary>
        <ul class="fc-log">
          <li>Everyone gets the same question. Take your time; it's revealed once the whole table has locked in.</li>
          <li>Schrute Bucks: 100 for Casual Viewer, 200 for Regular, 300 for Hardcore, 500 for Assistant TO the Superfan. "That's what she said" questions pay double.</li>
          <li>Difficulty (picked when the game starts) sets the mix: Easy is mostly casual questions, Superfan is nothing but deep cuts.</li>
          <li>Three right in a row and every right answer after that earns another 50.</li>
          <li>Most Schrute Bucks at the end wins. Everybody gets a Dundie.</li>
        </ul>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
    </section>`;

    const more = root.querySelector('.fc-more');
    more.open = store.get('ot-more-open', false);
    more.addEventListener('toggle', () => store.set('ot-more-open', more.open));

    root.querySelector('.ot').addEventListener('click', async (e) => {
      const c = e.target.closest('[data-choice]');
      if (c && !locked) { picked.choice = Number(c.dataset.choice); return ctx.redraw(); }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'lock' && picked.choice !== null) return ctx.move({ type: 'answer', choice: picked.choice });
      if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${v.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }
  GameUI['office-trivia'] = { render };
})();
