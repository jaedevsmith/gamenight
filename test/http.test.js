'use strict';
// End-to-end over HTTP: starts the server plus a fake ntfy, plays a whole game through the API.
const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const fc = require('../games/five-crowns');

(async () => {
  const pushes = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { pushes.push({ topic: req.url, title: req.headers.title, click: req.headers.click, body: b }); res.end('{}'); }); });
  await new Promise((r) => fake.listen(0, r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-'));
  const env = { ...process.env, PORT: '18765', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', NTFY_URL: `http://127.0.0.1:${fake.address().port}`, APP_URL: 'http://localhost:8765' };
  const boot = () => new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  let srv = await boot();
  const base = 'http://127.0.0.1:18765';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  try {
    assert.strictEqual((await fetch(base + '/')).status, 200);
    assert.strictEqual((await fetch(base + '/games/five-crowns.js')).status, 200);
    assert.strictEqual((await fetch(base + '/..%2fserver.js')).status, 403);
    assert.strictEqual((await fetch(base + '/%2e%2e/%2e%2e/etc/passwd')).status !== 200, true);
    const cfg = (await call('GET', '/api/config')).body;
    assert.deepStrictEqual(cfg.players, ['Player1', 'Player2']);
    assert.strictEqual(cfg.alerts, undefined, 'no turn alerts any more');
    assert.strictEqual((await call('POST', '/api/games', { type: 'no-such-game', player: 'Player1' })).status, 400);
    assert.strictEqual((await call('POST', '/api/games', { type: 'five-crowns', player: 'Mallory' })).status, 400);
    const { id } = (await call('POST', '/api/games', { type: 'five-crowns', player: 'Player1' })).body;
    assert.strictEqual((await call('GET', `/api/games/${id}?player=Mallory`)).status, 400);

    let moves = 0, restarted = false;
    for (;;) {
      const j = (await call('GET', `/api/games/${id}?player=Player1`)).body;
      if (j.view.status === 'finished') break;
      const p = j.view.turn;
      const other = p === 'Player1' ? 'Player2' : 'Player1';
      const mine = (await call('GET', `/api/games/${id}?player=${p}`)).body;
      assert.strictEqual((await call('GET', `/api/games/${id}?player=${p}&since=${mine.version}`)).body.unchanged, true);
      assert.strictEqual((await call('POST', `/api/games/${id}/move`, { player: other, action: { type: 'draw' } })).status, 400);
      const drawn = (await call('POST', `/api/games/${id}/move`, { player: p, action: { type: 'draw', from: 'deck' } })).body;
      const hand = drawn.view.hand, wr = drawn.view.wildRank;
      let bi = 0, bp = Infinity;
      hand.forEach((c, i) => { const pts = fc.solve(hand.filter((_, k) => k !== i), wr).points; if (pts < bp) { bp = pts; bi = i; } });
      const r = await call('POST', `/api/games/${id}/move`, { player: p, action: { type: 'discard', cardId: hand[bi].id, goOut: bp === 0 && !drawn.view.wentOut } });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      if (++moves === 25 && !restarted) { // state must survive a restart
        restarted = true; srv.kill(); await new Promise((r) => srv.on('exit', r)); srv = await boot();
        const again = (await call('GET', `/api/games/${id}?player=${p}`)).body;
        assert.strictEqual(again.version, r.body.version);
      }
    }
    const list = (await call('GET', '/api/games?player=Player2')).body;
    assert.strictEqual(list.length, 1); assert.strictEqual(list[0].status, 'finished');
    await new Promise((r) => setTimeout(r, 300));
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    assert.strictEqual((await call('DELETE', `/api/games/${id}?player=Player1`)).status, 200);
    assert.strictEqual((await call('GET', `/api/games/${id}?player=Player1`)).status, 404);
    console.log(`http test passed: full game in ${moves} turns, survived a restart`);
  } finally { srv.kill(); fake.close(); }
})().catch((e) => { console.error(e); process.exit(1); });

// Chat, uploads, GIF search and a Rummikub smoke test.
(async () => {
  const assert2 = require('assert');
  const pushes = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { pushes.push({ topic: req.url, title: req.headers.title, click: req.headers.click, body: b }); res.end('{}'); }); });
  await new Promise((r) => fake.listen(0, r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn2-'));
  const env = { ...process.env, PORT: '18766', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', NTFY_URL: `http://127.0.0.1:${fake.address().port}`, APP_URL: 'http://localhost:8765', GIPHY_API_KEY: '' };
  const boot = () => new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  let srv = await boot();
  const base = 'http://127.0.0.1:18766';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  try {
    assert2.strictEqual((await call('GET', '/api/config')).body.gifSearch, false);
    assert2.strictEqual((await call('GET', '/api/gifs?player=Player1&q=cat')).status, 404);
    assert2.strictEqual((await call('POST', '/api/chat', { player: 'Player1', text: '   ' })).status, 400);
    assert2.strictEqual((await call('POST', '/api/chat', { player: 'Nobody', text: 'hi' })).status, 400);
    assert2.strictEqual((await call('POST', '/api/chat', { player: 'Player1', image: 'https://evil.example/x.gif' })).status, 400);
    assert2.strictEqual((await call('POST', '/api/chat', { player: 'Player1', image: 'javascript:alert(1)' })).status, 400);
    assert2.strictEqual((await call('POST', '/api/chat', { player: 'Player1', image: '/uploads/../games.json' })).status, 400);
    const m1 = (await call('POST', '/api/chat', { player: 'Player1', text: 'your move 😈🔥 <b>x</b>' })).body;
    assert2.strictEqual(m1.id, 1);
    assert2.strictEqual((await call('POST', '/api/chat', { player: 'Player2', image: 'https://media2.giphy.com/media/abc123/200.gif?cid=x&rid=200.gif' })).status, 200);
    // upload
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    let r = await fetch(base + '/api/upload?player=Player1', { method: 'POST', headers: { 'Content-Type': 'image/gif' }, body: gif });
    const up = await r.json();
    assert2.match(up.url, /^\/uploads\/[a-f0-9]{16}\.gif$/);
    r = await fetch(base + up.url);
    assert2.strictEqual(r.headers.get('content-type'), 'image/gif');
    assert2.deepStrictEqual(Buffer.from(await r.arrayBuffer()), gif);
    assert2.strictEqual((await fetch(base + '/api/upload?player=Player1', { method: 'POST', headers: { 'Content-Type': 'text/html' }, body: '<script>' })).status, 400);
    assert2.strictEqual((await fetch(base + '/api/upload?player=Player1', { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: Buffer.alloc(16 * 1024 * 1024) }).catch(() => ({ status: 413 }))).status, 413);
    assert2.strictEqual((await fetch(base + '/uploads/..%2fgames.json')).status, 403);
    assert2.strictEqual((await call('POST', '/api/chat', { player: 'Player1', image: up.url, text: 'look' })).status, 200);
    let c = (await call('GET', '/api/chat?player=Player2&after=0')).body;
    assert2.strictEqual(c.messages.length, 3); assert2.strictEqual(c.latest, 3);
    assert2.strictEqual((await call('GET', '/api/chat?player=Player2&after=2')).body.messages.length, 1);
    srv.kill(); await new Promise((r) => srv.on('exit', r)); srv = await boot();
    c = (await call('GET', '/api/chat?player=Player2&after=0')).body;
    assert2.strictEqual(c.messages[0].text, 'your move 😈🔥 <b>x</b>', 'chat survives a restart');
    await new Promise((r) => setTimeout(r, 200));
    assert2.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    assert2.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    // rummikub over HTTP
    const { id } = (await call('POST', '/api/games', { type: 'rummikub', player: 'Player1' })).body;
    const v = (await call('GET', `/api/games/${id}?player=Player1`)).body.view;
    assert2.strictEqual(v.rack.length, 14); assert2.strictEqual(v.poolCount, 78); assert2.strictEqual(v.pool, undefined); assert2.strictEqual(v.racks, undefined);
    const d = await call('POST', `/api/games/${id}/move`, { player: v.turn, action: { type: 'draw' } });
    assert2.strictEqual(d.body.view.rackCounts[v.turn], 15);
    assert2.strictEqual((await call('POST', `/api/games/${id}/move`, { player: d.body.view.turn, action: { type: 'play', table: [[0, 1, 2]] } })).status, 400);
    console.log('chat, upload and rummikub http tests passed');
  } finally { srv.kill(); fake.close(); }
})().catch((e) => { console.error(e); process.exit(1); });

// Win/loss record.
(async () => {
  const A = require('assert');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn3-'));
  const env = { ...process.env, PORT: '18767', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', NTFY_URL: '' };
  const boot = () => new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  const stop = (p) => new Promise((r) => { p.on('exit', r); p.kill(); });
  let srv = await boot();
  const base = 'http://127.0.0.1:18767';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const mt = require('../games/mexican-train');
  try {
    let rec = (await call('GET', '/api/records?player=Player1')).body;
    A.strictEqual(rec.overall.played, 0); A.strictEqual(rec.streak, null);
    for (const type of ['phase-10', 'mexican-train']) A.strictEqual((await call('POST', '/api/games', { type, player: 'Player1' })).status, 200, type);
    // Play a real Mexican Train game to the end over HTTP.
    const { id } = (await call('POST', '/api/games', { type: 'mexican-train', player: 'Player1' })).body;
    for (let n = 0; ; n++) {
      A(n < 20000);
      const turn = (await call('GET', `/api/games/${id}?player=Player1`)).body.view.turn;
      if (!turn) break;
      const v = (await call('GET', `/api/games/${id}?player=${turn}`)).body.view;
      const m = v.legal[0];
      const r = await call('POST', `/api/games/${id}/move`, { player: turn, action: m ? { type: 'play', tileId: m.tileId, train: m.train } : { type: 'draw' } });
      A.strictEqual(r.status, 200, JSON.stringify(r.body));
    }
    rec = (await call('GET', '/api/records?player=Player2')).body;
    A.strictEqual(rec.overall.played, 1);
    A.strictEqual(rec.games.length, 1); A.strictEqual(rec.games[0].name, 'Mexican Train');
    const r0 = rec.recent[0];
    A.strictEqual(r0.id, id); A.strictEqual(r0.lowWins, true);
    if (r0.winners.length === 1) { A.strictEqual(rec.overall.wins[r0.winners[0]], 1); A.deepStrictEqual(rec.streak, { player: r0.winners[0], count: 1 }); A(r0.scores[r0.winners[0]] <= Math.min(...Object.values(r0.scores))); }
    // Deleting the finished game keeps the result; restarting doesn't double it.
    A.strictEqual((await call('DELETE', `/api/games/${id}?player=Player1`)).status, 200);
    await stop(srv); srv = await boot();
    A.strictEqual((await call('GET', '/api/records?player=Player1')).body.overall.played, 1);
    // Backfill: a finished game with no record gets one at startup; a removed result stays removed.
    await stop(srv);
    const games = JSON.parse(fs.readFileSync(path.join(dir, 'games.json'), 'utf8'));
    const five = require('../games/five-crowns');
    const s = five.create(['Player1', 'Player2']); s.status = 'finished'; s.winners = ['Player2']; s.scores = { Player1: [40], Player2: [12] };
    games.feedfacefeed = { id: 'feedfacefeed', type: 'five-crowns', version: 9, createdAt: 1, updatedAt: Date.now() + 1000, state: s };
    fs.writeFileSync(path.join(dir, 'games.json'), JSON.stringify(games));
    srv = await boot();
    rec = (await call('GET', '/api/records?player=Player1')).body;
    A.strictEqual(rec.overall.played, 2);
    A.deepStrictEqual(rec.recent[0].scores, { Player1: 40, Player2: 12 });
    A.strictEqual(rec.games.find((x) => x.type === 'five-crowns').wins.Player2, 1);
    A.strictEqual((await call('DELETE', '/api/records/nope?player=Player1')).status, 404);
    A.strictEqual((await call('DELETE', '/api/records/feedfacefeed?player=Player1')).body.overall.played, 1);
    await stop(srv); srv = await boot();
    A.strictEqual((await call('GET', '/api/records?player=Player1')).body.overall.played, 1, 'removed result stays removed after restart');
    console.log('record tests passed');
  } finally { srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

// Solo games, and hidden hands plus turn alerts in a two-player card game, over HTTP.
(async () => {
  const A = require('assert');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn4-'));
  const pushes = [];
  const fake = http.createServer((req, res) => { req.resume(); req.on('end', () => { pushes.push(req.url); res.end('{}'); }); });
  await new Promise((r) => fake.listen(0, r));
  const env = { ...process.env, PORT: '18768', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', NTFY_URL: `http://127.0.0.1:${fake.address().port}` };
  const srv = await new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  const base = 'http://127.0.0.1:18768';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  try {
    const cfg = (await call('GET', '/api/config')).body;
    A.strictEqual(cfg.games.find((g) => g.type === 'solitaire').min, 1, 'Solitaire: alone, or a race with others');
    A.strictEqual(cfg.games.find((g) => g.type === 'phase-10').solo, false);
    A(!cfg.games.some((g) => g.type === 'rummy'), 'Rummy was removed');
    const { id } = (await call('POST', '/api/games', { type: 'solitaire', player: 'Player2' })).body;
    A.strictEqual((await call('GET', '/api/games?player=Player1')).body.length, 0, "the other player doesn't see a solo game");
    A.strictEqual((await call('GET', `/api/games/${id}?player=Player1`)).status, 403);
    A.strictEqual((await call('POST', `/api/games/${id}/move`, { player: 'Player1', action: { type: 'draw' } })).status, 403);
    const mine = (await call('GET', '/api/games?player=Player2')).body;
    A.strictEqual(mine.length, 1); A.strictEqual(mine[0].solo, true); A.strictEqual(mine[0].yourTurn, true);
    let r = await call('POST', `/api/games/${id}/move`, { player: 'Player2', action: { type: 'draw' } });
    A.strictEqual(r.status, 200); A.strictEqual(r.body.view.waste.length, 1); A.strictEqual(r.body.view.stockCount, 23);
    A.strictEqual((await call('POST', `/api/games/${id}/move`, { player: 'Player2', action: { type: 'move', from: { pile: 'tableau', index: 6, count: 3 }, to: { pile: 'tableau', index: 0 } } })).status, 400);
    r = await call('POST', `/api/games/${id}/move`, { player: 'Player2', action: { type: 'undo' } });
    A.strictEqual(r.body.view.waste.length, 0);
    // A finished solo game stays off the head-to-head record.
    const games = JSON.parse(fs.readFileSync(path.join(dir, 'games.json'), 'utf8'));
    A.strictEqual(games[id].state.players.length, 1);
    await new Promise((r) => setTimeout(r, 150));
    A.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    // Phase 10: start, draw, discarding before drawing is refused, alert goes to the other player on turn change.
    const rm = (await call('POST', '/api/games', { type: 'phase-10', player: 'Player1' })).body.id;
    let v = (await call('GET', `/api/games/${rm}?player=Player1`)).body.view;
    const p = v.turn;
    r = await call('POST', `/api/games/${rm}/move`, { player: p, action: { type: 'discard', cardId: (await call('GET', `/api/games/${rm}?player=${p}`)).body.view.hand[0].id } });
    A.strictEqual(r.status, 400); A.match(r.body.error, /Draw a card first/);
    v = (await call('POST', `/api/games/${rm}/move`, { player: p, action: { type: 'draw', from: 'deck' } })).body.view;
    A.strictEqual(v.hand.length, 11); A.strictEqual(v.hands, undefined); A.strictEqual(v.deck, undefined);
    r = await call('POST', `/api/games/${rm}/move`, { player: p, action: { type: 'discard', cardId: v.hand.find((c) => c.n !== -1).id } });
    A.strictEqual(r.status, 200); A.notStrictEqual(r.body.view.turn, p);
    await new Promise((r) => setTimeout(r, 150));
    A.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    A.strictEqual((await call('GET', '/api/records?player=Player1')).body.overall.played, 0);
    console.log('solo and phase 10 http tests passed');
  } finally { srv.kill(); fake.close(); }
})().catch((e) => { console.error(e); process.exit(1); });

// Look preferences.
(async () => {
  const A = require('assert');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn6-'));
  const env = { ...process.env, PORT: '18769', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', NTFY_URL: '' };
  const boot = () => new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  let srv = await boot();
  const base = 'http://127.0.0.1:18769';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  try {
    A.deepStrictEqual((await call('GET', '/api/prefs?player=Player1')).body, {});
    A.deepStrictEqual((await call('POST', '/api/prefs', { player: 'Player1', deck: 'turtle' })).body, { deck: 'turtle' });
    A.deepStrictEqual((await call('POST', '/api/prefs', { player: 'Player1', bg: 'deep-sea' })).body, { deck: 'turtle', bg: 'deep-sea' });
    A.strictEqual((await call('POST', '/api/prefs', { player: 'Player1', bg: '"><script>' })).status, 400);
    A.strictEqual((await call('POST', '/api/prefs', { player: 'Nobody', bg: 'sunset' })).status, 400);
    A.deepStrictEqual((await call('GET', '/api/prefs?player=Player2')).body, {});
    await new Promise((r) => { srv.on('exit', r); srv.kill(); }); srv = await boot();
    A.deepStrictEqual((await call('GET', '/api/prefs?player=Player1')).body, { deck: 'turtle', bg: 'deep-sea' });
    for (const f of ['/themes.css', '/themes.js']) A.strictEqual((await fetch(base + f)).status, 200);
    const themes = fs.readFileSync(path.join(__dirname, '..', 'public', 'themes.js'), 'utf8');
    A.strictEqual((themes.match(/id: '/g) || []).length, 20, 'ten decks and ten backgrounds');
    console.log('look preference tests passed');
  } finally { srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

// Cribbage, Hand and Foot and Five Dice over HTTP.
(async () => {
  const A = require('assert');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn9-'));
  const env = { ...process.env, PORT: '18770', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', NTFY_URL: '' };
  const srv = await new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  const base = 'http://127.0.0.1:18770';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const start = async (type) => (await call('POST', '/api/games', { type, player: 'Player1' })).body.id;
  const viewOf = async (id, p) => (await call('GET', `/api/games/${id}?player=${p}`)).body.view;
  const act = (id, player, action) => call('POST', `/api/games/${id}/move`, { player, action });
  try {
    A.deepStrictEqual((await call('GET', '/api/config')).body.games.map((g) => g.name), ['2048', 'Five Crowns', 'Phase 10', 'Mexican Train', 'Rummikub', 'Dominoes', 'Qwirkle', 'Azul', 'Kingdomino', 'Scrabble', 'Spelling Bee', 'Monopoly Deal', 'UNO', 'Crazy Eights', 'Go Fish', 'War', 'Old Maid', 'Blackjack', 'Gin Rummy', 'Thirty-One', 'Six-Card Golf', 'Cheat', 'President', 'Sevens', 'Concentration', 'Kings in the Corners', 'Durak', 'Spite and Malice', 'Whist', 'German Whist', 'Briscola', 'Sueca', 'Pitch', 'Scopa', 'Escoba', 'Casino', "Omaha Hold'em", 'Rummy 500', 'Big Two', 'Thirteen', 'Switch', 'Manni', 'Tarneeb', 'Getaway', 'Idiot', 'Flip 7', 'Sushi Go!', 'Love Letter', 'Coup', 'Exploding Kittens', 'Dou Dizhu', 'Hanafuda', 'Lowball', 'Bridge', 'Pinochle', 'Skat', 'Tichu', 'Royal Game of Ur', 'Senet', 'Hus', 'Go', 'Chinese Checkers', 'Xiangqi', 'Blokus', 'Hive', 'Pig', 'Shut the Box', 'Ship Captain and Crew', 'Left Center Right', 'Bunco', 'Coin Flip', 'Rock Paper Scissors', 'Roulette', 'Ludo', 'Trouble', 'Snakes and Ladders', 'Candy Land', 'Mastermind', 'Guess Who?', 'Bingo', 'Boggle', 'Fives and Threes', 'King of Tokyo', 'Tock', 'FreeCell', 'Eight Off', 'Seahaven Towers', "Baker's Dozen", 'Beleaguered Castle', 'Forty Thieves', 'Yukon', 'Russian Solitaire', 'Scorpion', 'Spider', 'Canfield', 'Crescent', 'La Belle Lucie', 'TriPeaks', 'Pyramid', 'Golf Solitaire', 'Clock', 'Addiction', 'Black Hole', 'Elevens', 'Aces Up', 'Monte Carlo', 'Poker Squares', 'Minesweeper', 'Lights Out', '15 Puzzle', 'Peg Solitaire', 'Simon', 'Nonograms', 'Queens', 'KenKen', 'Wordle', 'Hangman', 'Bulls and Cows', 'Word Search', 'Connections', 'Scoundrel', 'Dungeon Bounty', 'Mahjong Solitaire', 'Pai Gow Poker', 'Beggar-my-Neighbour', 'Higher or Lower', 'Red Dog', 'Three Card Poker', 'Dirty Sevens', 'Cribbage', 'Hand and Foot', 'Canasta', 'Five Dice', 'Farkle', "Liar's Dice", 'Stratego', 'Connect 4', 'Checkers', 'Chess', 'Othello', 'Tic-Tac-Toe', 'Ultimate Tic-Tac-Toe', 'Gomoku', 'Dots and Boxes', 'Mancala', 'Oware', "Nine Men's Morris", 'Hex', 'Pentago', 'Quoridor', 'Nim', 'Fox and Geese', 'Backgammon', 'Battleship', 'Sequence', 'Sorry!', 'Splendor', 'Spades', 'Hearts', 'Euchre', 'Oh Hell!', "Texas Hold'em", 'Hanabi', 'Codenames Duet', 'Double Solitaire', 'Clue', 'The Game of Life', 'Monopoly', 'Risk', 'Sichuan Mahjong', 'Ticket to Ride', 'Catan', 'Riichi Mahjong', 'Clank!', 'Solitaire', 'Sudoku', 'Office Trivia']);
    // Five Dice: a whole game, always scoring the first open box.
    let id = await start('five-dice');
    for (let n = 0; n < 26; n++) {
      const v = await viewOf(id, 'Player1');
      A.strictEqual((await act(id, v.turn, { type: 'roll' })).status, 200);
      const cat = Object.keys(v.cards[v.turn]).find((c) => v.cards[v.turn][c] == null);
      A.strictEqual((await act(id, v.turn, { type: 'score', category: cat })).status, 200);
    }
    A.strictEqual((await viewOf(id, 'Player1')).status, 'finished');
    // Cribbage: a whole game through the API; opponent's cards and the crib never leak.
    id = await start('cribbage');
    for (let n = 0; ; n++) {
      A(n < 3000);
      const turn = (await viewOf(id, 'Player1')).turn;
      if (!turn) break;
      const v = await viewOf(id, turn);
      A.strictEqual(v.crib, undefined); A.strictEqual(v.hands, undefined); A.strictEqual(v.kept, undefined);
      const r = v.phase === 'discard' ? await act(id, turn, { type: 'discard', cardIds: [v.hand[0].id, v.hand[1].id] }) : await act(id, turn, { type: 'play', cardId: v.hand.find((c) => v.count + Math.min(c.r, 10) <= 31).id });
      A.strictEqual(r.status, 200, JSON.stringify(r.body));
    }
    // Hand and Foot: a few turns of draw and discard; the foot stays hidden.
    id = await start('hand-and-foot');
    for (let n = 0; n < 6; n++) {
      const turn = (await viewOf(id, 'Player1')).turn;
      let v = (await act(id, turn, { type: 'draw' })).body.view;
      A.strictEqual(v.hand.length, 13 + Math.floor(n / 2)); A.strictEqual(v.feet, undefined); A.strictEqual(v.stock, undefined);
      A.strictEqual((await act(id, turn, { type: 'meld', groups: [[v.hand[0].id]] })).status, 400);
      A.strictEqual((await act(id, turn, { type: 'discard', cardId: v.hand[0].id })).status, 200);
    }
    const rec = (await call('GET', '/api/records?player=Player1')).body;
    A.strictEqual(rec.overall.played, 2, 'the finished dice and cribbage games are on the record');
    A.deepStrictEqual(rec.games.map((g) => g.name).sort(), ['Cribbage', 'Five Dice']);
    console.log('cribbage, hand and foot and five dice http tests passed');
  } finally { srv.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });

// Stratego: both players set up at once, and nobody sees the other's ranks.
(async () => {
  const A = require('assert');
  const R = require('../public/games/stratego-rules');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn12-'));
  const pushes = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { pushes.push({ topic: req.url, title: req.headers.title, body: b }); res.end('{}'); }); });
  await new Promise((r) => fake.listen(0, r));
  const env = { ...process.env, PORT: '18771', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', NTFY_URL: `http://127.0.0.1:${fake.address().port}` };
  const srv = await new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  const base = 'http://127.0.0.1:18771';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const army = () => R.ARMY.flatMap(([rank, n]) => Array(n).fill(rank));
  const wait = () => new Promise((r) => setTimeout(r, 200));
  try {
    const { id } = (await call('POST', '/api/games', { type: 'stratego', player: 'Player1' })).body;
    await wait();
    A.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    for (const p of ['Player1', 'Player2']) A.strictEqual((await call('GET', `/api/games?player=${p}`)).body[0].yourTurn, true, `${p} is up during setup`);
    A.strictEqual((await call('POST', `/api/games/${id}/move`, { player: 'Player2', action: { type: 'setup', layout: army() } })).status, 200);
    let list = (await call('GET', '/api/games?player=Player2')).body[0];
    A.strictEqual(list.yourTurn, false); A.strictEqual(list.turn, 'Player1');
    const before = pushes.length;
    A.strictEqual((await call('POST', `/api/games/${id}/move`, { player: 'Player1', action: { type: 'setup', layout: army() } })).status, 200);
    const v = (await call('GET', `/api/games/${id}?player=Player1`)).body.view;
    A.strictEqual(v.phase, 'play');
    A(v.board.flat().filter((c) => c && !c.mine).every((c) => c.rank === null), "Player2's ranks don't reach Player1's browser");
    A.strictEqual(v.board.flat().filter((c) => c && c.mine).length, 40);
    await wait();
    A.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    console.log('stratego http tests passed');
  } finally { srv.kill(); fake.close(); }
})().catch((e) => { console.error(e); process.exit(1); });

// Friends: adding and deleting players, games against a chosen opponent, private chats, per-person records.
(async () => {
  const A = require('assert');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn13-'));
  // Chat from before friends existed: no "to" on the messages.
  fs.writeFileSync(path.join(dir, 'chat.json'), JSON.stringify([{ id: 1, from: 'Player1', text: 'old one', image: '', at: 1 }, { id: 2, from: 'Player2', text: 'old two', image: '', at: 2 }]));
  const pushes = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { pushes.push({ topic: req.url, title: req.headers.title, body: b }); res.end('{}'); }); });
  await new Promise((r) => fake.listen(0, r));
  const env = { ...process.env, PORT: '18772', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', NTFY_URL: `http://127.0.0.1:${fake.address().port}` };
  const boot = () => new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  const stop = (p) => new Promise((r) => { p.on('exit', r); p.kill(); });
  let srv = await boot();
  const base = 'http://127.0.0.1:18772';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const wait = () => new Promise((r) => setTimeout(r, 200));
  try {
    let cfg = (await call('GET', '/api/config')).body;
    A.deepStrictEqual(cfg.players, ['Player1', 'Player2']); A.deepStrictEqual(cfg.core, ['Player1', 'Player2']);
    // the old chat now belongs to Player1 and Player2
    A.deepStrictEqual((await call('GET', '/api/chat?player=Player1&with=Player2')).body.messages.map((m) => m.text), ['old one', 'old two']);
    // adding friends
    A.strictEqual((await call('POST', '/api/users', { player: 'Nobody', name: 'Player3' })).status, 400, 'only players can add players');
    for (const bad of ['', '   ', '!!', 'x'.repeat(21), '-Player3']) A.strictEqual((await call('POST', '/api/users', { player: 'Player1', name: bad })).status, 400, `rejects "${bad}"`);
    A.match((await call('POST', '/api/users', { player: 'Player1', name: 'player1' })).body.error, /already a player/);
    A.deepStrictEqual((await call('POST', '/api/users', { player: 'Player1', name: '  Player3  ' })).body.players, ['Player1', 'Player2', 'Player3']);
    A.strictEqual((await call('POST', '/api/users', { player: 'Player1', name: 'Player 3' })).status, 200);
    A.match((await call('POST', '/api/users', { player: 'Player1', name: 'Player-3' })).body.error, /too close/);
    cfg = (await call('GET', '/api/config')).body;
    A.deepStrictEqual(cfg.players, ['Player1', 'Player2', 'Player3', 'Player 3']);
    A.strictEqual(cfg.alerts, undefined, 'no turn alerts any more');
    // games: with more than one other player you have to pick
    A.match((await call('POST', '/api/games', { type: 'five-dice', player: 'Player1' })).body.error, /Pick who to play against/);
    A.match((await call('POST', '/api/games', { type: 'five-dice', player: 'Player1', opponent: 'Player1' })).body.error, /isn't a player/);
    A.match((await call('POST', '/api/games', { type: 'five-dice', player: 'Player1', opponent: 'Bob' })).body.error, /isn't a player/);
    const before = pushes.length;
    const { id } = (await call('POST', '/api/games', { type: 'five-dice', player: 'Player1', opponent: 'Player3' })).body;
    const sol = (await call('POST', '/api/games', { type: 'solitaire', player: 'Player3' })).body.id;
    A((await call('GET', `/api/games/${sol}?player=Player3`)).body.view.players.length === 1, 'solo games still work for friends');
    let list = (await call('GET', '/api/games?player=Player3')).body;
    A.deepStrictEqual(list.find((g) => g.id === id).players, ['Player1', 'Player3']);
    A.strictEqual((await call('GET', '/api/games?player=Player2')).body.length, 0, "Player2 doesn't see Player1 and Player3's game");
    A.strictEqual((await call('GET', `/api/games/${id}?player=Player2`)).status, 403);
    await wait();
    A.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    // play it out
    for (let n = 0; n < 26; n++) {
      const v = (await call('GET', `/api/games/${id}?player=Player1`)).body.view;
      await call('POST', `/api/games/${id}/move`, { player: v.turn, action: { type: 'roll' } });
      const cat = Object.keys(v.cards[v.turn]).find((c) => v.cards[v.turn][c] == null);
      A.strictEqual((await call('POST', `/api/games/${id}/move`, { player: v.turn, action: { type: 'score', category: cat } })).status, 200);
    }
    let rec = (await call('GET', '/api/records?player=Player1')).body;
    A.strictEqual(rec.vs.Player3.overall.played, 1); A.strictEqual(rec.vs.Player2.overall.played, 0);
    A.strictEqual(rec.overall.played, 1);
    A.strictEqual(rec.standings.find((s) => s.name === 'Player3').played, 1);
    A.strictEqual(rec.standings.find((s) => s.name === 'Player2').played, 0);
    A.strictEqual((await call('GET', '/api/records?player=Player2')).body.overall.played, 0, "Player2's own record isn't touched");
    // private chats
    A.match((await call('POST', '/api/chat', { player: 'Player1', text: 'hi' })).body.error, /Pick who to chat with/);
    A.match((await call('GET', '/api/chat?player=Player1')).body.error, /Pick who to chat with/);
    const p0 = pushes.length;
    A.strictEqual((await call('POST', '/api/chat', { player: 'Player1', to: 'Player3', text: 'yo Player3' })).status, 200);
    await wait();
    A.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    A.deepStrictEqual((await call('GET', '/api/chat?player=Player3&with=Player1')).body.messages.map((m) => m.text), ['yo Player3']);
    A.deepStrictEqual((await call('GET', '/api/chat?player=Player2&with=Player1')).body.messages.map((m) => m.text), ['old one', 'old two'], "Player2 can't see Player1 and Player3's chat");
    A.strictEqual((await call('GET', '/api/chat?player=Player2&with=Player3')).body.messages.length, 0);
    const threads = (await call('GET', '/api/chat/threads?player=Player3')).body.threads;
    A.strictEqual(threads.Player1.fromThem.length, 1); A.strictEqual(threads.Player2.fromThem.length, 0);
    // friends survive a restart
    await stop(srv); srv = await boot();
    A.deepStrictEqual((await call('GET', '/api/config')).body.players, ['Player1', 'Player2', 'Player3', 'Player 3']);
    // deleting
    A.match((await call('DELETE', '/api/users/Player2?player=Player1')).body.error, /original players/);
    A.strictEqual((await call('DELETE', '/api/users/Bob?player=Player1')).status, 404);
    A.deepStrictEqual((await call('DELETE', '/api/users/Player3?player=Player1')).body.players, ['Player1', 'Player2', 'Player 3']);
    A.strictEqual((await call('GET', '/api/games?player=Player3')).status, 400, 'Player3 is gone');
    A.strictEqual((await call('GET', '/api/games?player=Player1')).body.length, 0, "Player3's games went with him");
    rec = (await call('GET', '/api/records?player=Player1')).body;
    A.strictEqual(rec.overall.played, 0); A.strictEqual(rec.vs.Player3, undefined);
    A.strictEqual((await call('GET', '/api/chat/threads?player=Player1')).body.threads.Player3, undefined);
    A.deepStrictEqual((await call('GET', '/api/chat?player=Player1&with=Player2')).body.messages.map((m) => m.text), ['old one', 'old two'], 'Player1 and Player2 keep their chat');
    A.strictEqual((await call('DELETE', `/api/users/${encodeURIComponent('Player 3')}?player=Player1`)).status, 200);
    // Signing yourself up from the "Who's holding this device?" page: no player needed, same name rules.
    let r = await call('POST', '/api/users', { self: true, name: '  New  Player ' });
    A.strictEqual(r.status, 200); A.strictEqual(r.body.name, 'New Player');
    A.deepStrictEqual(r.body.players, ['Player1', 'Player2', 'New Player']);
    A.match((await call('POST', '/api/users', { self: true, name: 'player2' })).body.error, /already a player/);
    A.match((await call('POST', '/api/users', { self: true, name: 'Claude 3' })).body.error, /table names/);
    A.match((await call('POST', '/api/users', { self: true, name: 'wyatt' })).body.error, /table names/);
    A.match((await call('POST', '/api/users', { self: true, name: 'New-Player' })).body.error, /too close/);
    A.strictEqual((await call('POST', '/api/users', { self: true, name: '!!' })).status, 400);
    A.strictEqual((await call('POST', '/api/users', { name: 'Nope' })).status, 400, 'without self, a player is still needed');
    A.strictEqual((await call('GET', '/api/games?player=New%20Player')).status, 200, 'the new player can play right away');
    A.strictEqual((await call('DELETE', `/api/users/${encodeURIComponent('New Player')}?player=Player1`)).status, 200, 'and is an ordinary, deletable friend');
    A.strictEqual((await call('POST', '/api/games', { type: 'five-dice', player: 'Player1' })).status, 200, 'back to two players: no need to pick');
    console.log('friends http tests passed');
  } finally { srv.kill(); fake.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
