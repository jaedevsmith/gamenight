'use strict';
// Single player against the bot, over HTTP: the bot answers on its own, the game finishes, the result
// is kept against the bot and stays out of the people standings, and no phone alerts go out.
const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const pushes = [];
  const fake = http.createServer((req, res) => { pushes.push(req.url); req.resume(); res.end('{}'); });
  await new Promise((r) => fake.listen(0, r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-bot-'));
  const env = { ...process.env, PORT: '18767', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', BOT_DELAY: '20', NTFY_URL: `http://127.0.0.1:${fake.address().port}` };
  delete env.HTTP_PROXY; delete env.HTTPS_PROXY; delete env.http_proxy; delete env.https_proxy;
  const boot = () => new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  let srv = await boot();
  const base = 'http://127.0.0.1:18767';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    const cfg = (await call('GET', '/api/config')).body;
    assert.strictEqual(cfg.bot, 'Claude');
    assert(!cfg.players.includes('Claude'), 'the bot is not a person');
    assert(cfg.games.filter((g) => !g.solo && g.type !== 'spy-duo').every((g) => g.bot), 'every game but Codenames Duet (people only) has a bot');
    assert.strictEqual((await call('POST', '/api/users', { player: 'Player1', name: 'claude' })).status, 400, 'name is reserved');

    // Five Dice against the bot: Player1 rolls once and scores the first open box every turn.
    assert.strictEqual((await call('POST', '/api/games', { type: 'five-dice', player: 'Player1', opponent: 'Claude', level: 'brutal' })).status, 400, 'unknown skill level');
    const { id } = (await call('POST', '/api/games', { type: 'five-dice', player: 'Player1', opponent: 'Claude', level: 'easy' })).body;
    let view;
    let myTurns = 0;
    let restarted = false;
    for (let spins = 0; spins < 2000; spins++) {
      view = (await call('GET', `/api/games/${id}?player=Player1`)).body.view;
      if (view.status === 'finished') break;
      if (view.turn !== 'Player1') { await sleep(30); continue; }
      await call('POST', `/api/games/${id}/move`, { player: 'Player1', action: { type: 'roll' } });
      const open = Object.entries(view.cards.Player1).find(([, v]) => v == null)[0];
      const r = await call('POST', `/api/games/${id}/move`, { player: 'Player1', action: { type: 'score', category: open } });
      assert.strictEqual(r.status, 200, JSON.stringify(r.body));
      if (++myTurns === 5 && !restarted) { // a bot turn owed across a restart still gets played
        restarted = true; srv.kill(); await new Promise((r) => srv.on('exit', r)); srv = await boot();
      }
    }
    assert.strictEqual(view.status, 'finished', 'game finished');
    const cName = view.players.find((p) => p !== 'Player1');
    assert.notStrictEqual(cName, 'Claude', 'Claude sits under a roster name');
    assert(cfg.bots.includes(cName), 'and that name counts as Claude');
    assert(Object.values(view.cards[cName]).every((v) => v != null), 'the bot filled its card');
    const list = (await call('GET', '/api/games?player=Player1')).body;
    assert(list[0].bot, 'listing marks bot games');
    assert.strictEqual(list[0].botLevel, 'easy');
    assert(!(await call('GET', '/api/games?player=Player2')).body.length, "Player2 doesn't see it");
    const rec = (await call('GET', '/api/records?player=Player1')).body;
    assert.strictEqual(rec.vs.Claude.overall.played, 1, 'result kept against the bot');
    assert.deepStrictEqual(rec.vs.Claude.games.map((g) => g.name), ['Five Dice (Easy)'], 'results split by skill level');
    assert.strictEqual(rec.standings.find((s) => s.name === 'Player1').played, 0, 'and kept out of the standings');
    assert.strictEqual(rec.vs.Player2.overall.played, 0);

    // Simultaneous setup: the bot sets up its Stratego army and picks its Spades cards by itself.
    const st = (await call('POST', '/api/games', { type: 'stratego', player: 'Player2', opponent: 'Claude' })).body.id;
    const sp = (await call('POST', '/api/games', { type: 'spades', player: 'Player2', opponent: 'Claude' })).body.id;
    await sleep(400);
    const stv = (await call('GET', `/api/games/${st}?player=Player2`)).body.view;
    assert.strictEqual(stv.ready[stv.players.find((p) => p !== 'Player2')], true);
    const spv = (await call('GET', `/api/games/${sp}?player=Player2`)).body.view;
    assert.strictEqual(spv.handCounts[spv.players.find((p) => p !== 'Player2')], 13);
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    console.log('bot http ok');
  } finally {
    srv.kill();
    fake.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
