'use strict';
// Office Trivia over HTTP: the length picker reaches the game, bad lengths fall back to 20, Claude
// sits at the table under a cast name and answers on its own, and a full game lands in the record.
const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-trivia-'));
  const PORT = String(18790 + Math.floor(Math.random() * 200));
  const env = { ...process.env, PORT, DATA_DIR: dir, BOT_DELAY: '10', PLAYERS: 'Player1,Player2' };
  delete env.HTTP_PROXY; delete env.HTTPS_PROXY; delete env.http_proxy; delete env.https_proxy; delete env.NTFY_URL;
  const srv = await new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  const base = `http://127.0.0.1:${PORT}`;
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    const cfg = (await call('GET', '/api/config')).body;
    const multi = Array.isArray(cfg.bots);
    const ot = cfg.games.find((g) => g.type === 'office-trivia');
    assert.ok(ot, 'Office Trivia is listed');
    assert.ok(ot.bot, 'Claude plays it');
    assert.deepStrictEqual(ot.options, [
      { id: 'difficulty', label: 'Difficulty', choices: ['Easy', 'Medium', 'Hard', 'Superfan'], default: 'Medium' },
      { id: 'length', label: 'Questions', choices: [10, 20, 30, 50], default: 20 },
    ]);

    const vsClaude = multi ? { opponents: ['Player2'], claudes: 1, level: 'hard' } : { opponent: 'Claude', level: 'hard' };
    const people = multi ? ['Player1', 'Player2'] : ['Player1'];

    // A bad length takes the default.
    let r = await call('POST', '/api/games', { type: 'office-trivia', player: 'Player1', opponent: multi ? undefined : 'Player2', opponents: multi ? ['Player2'] : undefined, rules: { length: 999 } });
    assert.strictEqual(r.status, 200);
    let g = (await call('GET', `/api/games/${r.body.id}?player=Player1`)).body;
    assert.strictEqual(g.view.length, 20);
    assert.strictEqual(g.view.difficulty, 'Medium');

    // Ten questions with Claude at the table.
    r = await call('POST', '/api/games', { type: 'office-trivia', player: 'Player1', rules: { length: 10, difficulty: 'Superfan' }, ...vsClaude });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const id = r.body.id;
    await sleep(150);
    g = (await call('GET', `/api/games/${id}?player=Player1`)).body;
    assert.strictEqual(g.view.length, 10);
    assert.strictEqual(g.view.difficulty, 'Superfan');
    const claude = g.view.players.find((p) => !['Player1', 'Player2'].includes(p));
    assert.ok(g.view.cast[claude] && g.view.cast[claude] !== claude, 'Claude gets a cast name');
    assert.strictEqual(g.view.locked[claude], true, 'Claude answers right away');
    assert.ok(!JSON.stringify(g.view.question).includes('answer'));

    const list = (await call('GET', '/api/games?player=Player1')).body;
    assert.strictEqual(list.find((x) => x.id === id).yourTurn, true);

    for (let q = 0; q < 10; q++) {
      for (const p of people) {
        const m = await call('POST', `/api/games/${id}/move`, { player: p, action: { type: 'answer', choice: q % 4 } });
        assert.strictEqual(m.status, 200, JSON.stringify(m.body));
      }
      await sleep(80); // Claude answers the next one
    }
    g = (await call('GET', `/api/games/${id}?player=Player1`)).body;
    assert.strictEqual(g.view.status, 'finished');
    for (const p of g.view.players) assert.ok(g.view.dundies[p], `${p} got a Dundie`);
    const rec = (await call('GET', '/api/records?player=Player1')).body;
    assert.ok(JSON.stringify(rec).includes('Office Trivia'), 'the finished game is in the record');
    console.log('office trivia http ok');
  } finally {
    srv.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });
