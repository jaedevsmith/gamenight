'use strict';
// Chat between the two of you: text, emoji, GIFs and photos.
window.ChatUI = (() => {
  const EMOJI = '😀 😂 🤣 😊 😍 😘 😜 🤪 😎 🤔 🙄 😏 😬 😴 😭 😤 😡 🤬 😱 🥳 🤯 😈 💀 💩 👍 👎 👏 🙌 🙏 💪 🤝 🖕 👀 🫶 ❤️ 💔 🔥 ✨ 🎉 🏆 👑 🎲 🃏 🀄 🍻 🍷 ☕ 🍕 🌮 🐶 🐱 🌴 🏖️ ☀️ 🌧️ 💤 ✅ ❌ ❓ ❗'.split(' ');
  let root = null;
  let ctx = null;
  let lastId = 0;
  let partner = null; // who this conversation is with
  let sending = false;
  let searchTimer;

  const el = (sel) => root.querySelector(sel);
  const when = (ts) => new Date(ts).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const emojiOnly = (s) => s.length <= 12 && /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\s)+$/u.test(s) && !/^[\d\s#*]+$/.test(s);

  function bubble(m) {
    const mine = m.from === ctx.me;
    const img = m.image ? `<img src="${ctx.esc(m.image)}" alt="Picture from ${ctx.esc(m.from)}" loading="lazy">` : '';
    const text = m.text ? `<p class="${emojiOnly(m.text) ? 'jumbo' : ''}">${ctx.esc(m.text)}</p>` : '';
    return `<li class="msg ${mine ? 'mine' : 'theirs'}">${img}${text}<time>${mine ? '' : `${ctx.esc(m.from)}, `}${when(m.at)}</time></li>`;
  }

  async function tick() {
    if (!root || !root.isConnected) return;
    const who = partner;
    const data = await ctx.api('GET', `/api/chat?player=${encodeURIComponent(ctx.me)}&with=${encodeURIComponent(who)}&after=${lastId}`);
    if (!root.isConnected || who !== partner) return;
    const list = el('.chat-list');
    const nearBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 160;
    const first = lastId === 0;
    const fresh = data.messages.filter((m) => m.id > lastId);
    if (fresh.length) {
      el('.chat-empty')?.remove();
      list.insertAdjacentHTML('beforeend', fresh.map(bubble).join(''));
      lastId = fresh[fresh.length - 1].id;
      if (first || nearBottom || fresh.some((m) => m.from === ctx.me)) {
        const down = () => window.scrollTo(0, document.body.scrollHeight);
        down();
        list.querySelectorAll('img').forEach((i) => i.complete || i.addEventListener('load', down, { once: true }));
      }
    }
    ctx.markRead(who, data.latest);
    paintPeople();
  }

  // With more than one other person, chips along the top pick who you're talking to, with unread counts.
  function paintPeople() {
    const box = el('.chat-people');
    if (!box) return;
    const unread = ctx.unread();
    box.innerHTML = ctx.others().map((p) => `<button class="chip" data-with="${ctx.esc(p)}" aria-pressed="${p === partner}">${ctx.esc(p)}${p !== partner && unread[p] ? `<b class="chip-count">${unread[p]}</b>` : ''}</button>`).join('');
  }

  async function send(image) {
    if (sending) return;
    const input = el('.chat-input');
    const text = input.value.trim();
    if (!text && !image) return;
    sending = true;
    try {
      await ctx.api('POST', '/api/chat', { player: ctx.me, to: partner, text, image: image || '' });
      input.value = '';
      closePanels();
      await tick();
    } catch (e) {
      ctx.toast(e.message);
    } finally {
      sending = false;
    }
  }

  function closePanels() {
    el('.emoji-panel').hidden = true;
    el('.gif-panel').hidden = true;
  }

  async function searchGifs(term) {
    const grid = el('.gif-grid');
    grid.innerHTML = '<p class="gif-note">Looking…</p>';
    try {
      const { gifs } = await ctx.api('GET', `/api/gifs?player=${encodeURIComponent(ctx.me)}&q=${encodeURIComponent(term)}`);
      grid.innerHTML = gifs.length ? gifs.map((g) => `<button data-gif="${ctx.esc(g.url)}"><img src="${ctx.esc(g.preview)}" alt="${ctx.esc(g.title)}" loading="lazy"></button>`).join('') : `<p class="gif-note">Nothing found for "${ctx.esc(term)}". Try another word.</p>`;
    } catch (e) {
      grid.innerHTML = `<p class="gif-note">${ctx.esc(e.message)}</p>`;
    }
  }

  async function upload(file) {
    if (!file) return;
    if (!/^image\/(gif|png|jpeg|webp)$/.test(file.type)) return ctx.toast('Only GIF, PNG, JPEG and WebP pictures can be sent.');
    try {
      const res = await fetch(`/api/upload?player=${encodeURIComponent(ctx.me)}`, { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Upload failed (${res.status}).`);
      await send(data.url);
    } catch (e) {
      ctx.toast(e.message);
    }
  }

  function open(r, c) {
    root = r;
    ctx = c;
    lastId = 0;
    const others = ctx.others();
    if (!others.length) {
      root.innerHTML = `<section class="chat"><h1 class="chat-title">Chat</h1><p class="empty">There's nobody else here yet. Add a friend under People on the home screen.</p></section>`;
      return Promise.resolve();
    }
    const saved = ctx.store.get(`gn-chat-with-${ctx.me}`);
    partner = others.includes(saved) ? saved : ctx.opponent();
    root.innerHTML = `<section class="chat">
      <h1 class="chat-title">Chat with ${ctx.esc(partner)}</h1>
      ${others.length > 1 ? '<div class="chat-people chips" role="group" aria-label="Who to chat with"></div>' : ''}
      <ol class="chat-list"></ol>
      <p class="chat-empty empty">No messages yet. Talk some trash.</p>
      <div class="chat-dock">
        <div class="emoji-panel" hidden>${EMOJI.map((e) => `<button data-emoji="${e}">${e}</button>`).join('')}</div>
        <div class="gif-panel" hidden>
          ${ctx.config.gifSearch ? `<input class="gif-search" type="search" placeholder="Search GIFs" aria-label="Search GIFs"><div class="gif-grid"></div><p class="gif-credit">Powered by GIPHY</p>` : `<p class="gif-note">GIF search is off until a Giphy API key is added on the server (see the README). You can still send any GIF saved on this device.</p>`}
          <label class="btn sm gif-upload">Send a GIF or photo from this device<input type="file" accept="image/gif,image/png,image/jpeg,image/webp" hidden></label>
        </div>
        <form class="chat-form">
          <button type="button" class="btn sm" data-toggle="emoji" aria-label="Emoji">😀</button>
          <button type="button" class="btn sm" data-toggle="gif">GIF</button>
          <textarea class="chat-input" rows="1" maxlength="2000" placeholder="Message" aria-label="Message"></textarea>
          <button class="btn primary sm">Send</button>
        </form>
      </div>
    </section>`;

    el('.chat-form').addEventListener('submit', (e) => { e.preventDefault(); send(); });
    el('.chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); }
    });
    el('.gif-upload input').addEventListener('change', (e) => { upload(e.target.files[0]); e.target.value = ''; });
    el('.gif-search')?.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => searchGifs(e.target.value.trim()), 400);
    });
    root.querySelector('.chat').addEventListener('click', (e) => {
      const pick = e.target.closest('[data-with]');
      if (pick) {
        if (pick.dataset.with === partner) return;
        ctx.store.set(`gn-chat-with-${ctx.me}`, pick.dataset.with);
        open(root, ctx);
        return;
      }
      const emoji = e.target.closest('[data-emoji]');
      if (emoji) {
        const input = el('.chat-input');
        const at = input.selectionStart ?? input.value.length;
        input.value = input.value.slice(0, at) + emoji.dataset.emoji + input.value.slice(input.selectionEnd ?? at);
        input.selectionStart = input.selectionEnd = at + emoji.dataset.emoji.length;
        return;
      }
      const gif = e.target.closest('[data-gif]');
      if (gif) return send(gif.dataset.gif);
      const toggle = e.target.closest('[data-toggle]')?.dataset.toggle;
      if (!toggle) return;
      const panel = el(`.${toggle}-panel`);
      const show = panel.hidden;
      closePanels();
      panel.hidden = !show;
      if (show && toggle === 'gif' && ctx.config.gifSearch && !el('.gif-grid').children.length) searchGifs('');
    });
    paintPeople();
    return tick();
  }

  return { open, tick, isOpen: () => !!root && root.isConnected && !!root.querySelector('.chat') };
})();
