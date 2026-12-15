'use strict';
// v25: Mexican Train's first-turn train is on by default, tap-tap on your last tile/card, and train colors still ride along.
const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const pushes = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => { pushes.push({ url: req.url, body: b, title: req.headers.title || req.headers['x-title'] || '' }); res.end('{}'); }); });
  await new Promise((r) => fake.listen(0, r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-tap-'));
  const env = { ...process.env, PORT: '18771', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', BOT_DELAY: '20', NTFY_URL: `http://127.0.0.1:${fake.address().port}` };
  delete env.HTTP_PROXY; delete env.HTTPS_PROXY; delete env.http_proxy; delete env.https_proxy;
  const boot = () => new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  let srv = await boot();
  const base = 'http://127.0.0.1:18771';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const restart = async () => { srv.kill(); await sleep(150); srv = await boot(); };
  const rig = (id, fn) => { const f = path.join(dir, 'games.json'); const G = JSON.parse(fs.readFileSync(f, 'utf8')); fn(G[id]); fs.writeFileSync(f, JSON.stringify(G)); };
  try {
    const cfg = (await call('GET', '/api/config')).body;
    const mt = cfg.games.find((g) => g.type === 'mexican-train');
    assert.strictEqual(mt.options[0].default, true, 'first-turn train defaults on');
    assert.deepStrictEqual(cfg.games.filter((g) => g.tapTap).map((g) => g.type).sort(), ['cheat', 'color-clash', 'crazy-eights', 'dirty-sevens', 'dominoes', 'fives-and-threes', 'kings-in-the-corners', 'mexican-train', 'phase-10', 'rummikub', 'sevens', 'switch']);

    // Default on when the rule isn't mentioned; off when it's explicitly false.
    const on = (await call('POST', '/api/games', { type: 'mexican-train', player: 'Player1', opponent: 'Player2', rules: {} })).body.id;
    const off = (await call('POST', '/api/games', { type: 'mexican-train', player: 'Player1', opponent: 'Player2', rules: { firstTrain: false } })).body.id;
    assert.strictEqual((await call('GET', `/api/games/${on}?player=Player1`)).body.view.rules.firstTrain, true);
    assert(!(await call('GET', `/api/games/${off}?player=Player1`)).body.view.rules.firstTrain);

    // Tap-tap: refused with a full hand.
    let r = await call('GET', `/api/games/${on}?player=Player1`);
    assert.strictEqual(r.body.canTap, false);
    assert.deepStrictEqual(r.body.taps, {});
    assert.ok(r.body.trainColors);
    assert.strictEqual((await call('POST', `/api/games/${on}/tap`, { player: 'Player1' })).status, 400);

    // Down to one tile: allowed once, the other player is alerted and sees it.
    await call('DELETE', `/api/games/${off}?player=Player1`);
    rig(on, (g) => { g.state.hands.Player1 = g.state.hands.Player1.slice(0, 1); });
    await restart();
    r = await call('GET', `/api/games/${on}?player=Player1`);
    assert.strictEqual(r.body.canTap, true);
    assert.strictEqual(r.body.tapNoun, 'tile');
    const before = pushes.length;
    r = await call('POST', `/api/games/${on}/tap`, { player: 'Player1' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.canTap, false, 'only once');
    assert(r.body.taps.Player1 > 0);
    await sleep(100);
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    r = await call('POST', `/api/games/${on}/tap`, { player: 'Player1' });
    assert.strictEqual(r.status, 200);
    await sleep(100);
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    assert((await call('GET', `/api/games/${on}?player=Player2`)).body.taps.Player1 > 0, 'Player2 sees the tap');
    assert.strictEqual((await call('POST', `/api/games/${on}/tap`, { player: 'Player2' })).status, 400, 'Player2 has more than one');

    // Drawing takes Player1 back over one, which clears the tap.
    rig(on, (g) => { g.state.turn = g.state.players.indexOf('Player1'); g.state.openDouble = null; g.state.drew = false; g.state.chaining = null; g.state.firstTurnDone.Player1 = true; g.state.hands.Player1 = [{ id: 9001, a: 0, b: 1 }]; g.state.trains.Player1.tiles = []; g.state.trains['*'].tiles = []; g.state.trains.Player2.tiles = []; });
    await restart();
    r = await call('POST', `/api/games/${on}/move`, { player: 'Player1', action: { type: 'draw' } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    if (r.body.view.hand.length > 1) assert.deepStrictEqual(r.body.taps, {}, 'tap cleared after a draw');

    // Phase 10 says "card".
    const p10 = (await call('POST', '/api/games', { type: 'phase-10', player: 'Player1', opponent: 'Player2' })).body.id;
    rig(p10, (g) => { g.state.hands.Player2 = g.state.hands.Player2.slice(0, 1); });
    await restart();
    r = await call('GET', `/api/games/${p10}?player=Player2`);
    assert.strictEqual(r.body.canTap, true);
    assert.strictEqual(r.body.tapNoun, 'card');

    // Claude taps its own last one.
    const bg = (await call('POST', '/api/games', { type: 'rummikub', player: 'Player1', opponent: 'Claude', level: 'easy' })).body.id;
    await sleep(300);
    const cName = (await call('GET', `/api/games/${bg}?player=Player1`)).body.view.players.find((p) => p !== 'Player1');
    rig(bg, (g) => { g.state.racks[cName] = g.state.racks[cName].slice(0, 1); g.taps = {}; });
    await restart();
    // Play Player1's turns (draw) until Claude is down to one or the game ends.
    let sawClaudeTap = false;
    for (let i = 0; i < 200 && !sawClaudeTap; i++) {
      r = await call('GET', `/api/games/${bg}?player=Player1`);
      if (r.body.taps && r.body.taps[cName]) sawClaudeTap = true;
      if (r.body.view.status !== 'active') break;
      if (r.body.view.turn === 'Player1') await call('POST', `/api/games/${bg}/move`, { player: 'Player1', action: { type: 'draw' } });
      await sleep(60);
    }
    assert(sawClaudeTap, 'Claude taps when it has one tile left');
    console.log('tap-tap tests passed');
  } finally {
    srv.kill();
    fake.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
