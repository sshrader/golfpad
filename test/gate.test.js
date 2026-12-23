'use strict';
// Checks that nothing in the launcher is reachable without signing in.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'golfpad-'));
process.env.ADMIN_TOKEN = 'test-token-' + 'x'.repeat(24);
const server = require('../server');

(async () => {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = (p, o) => fetch(base + p, Object.assign({ redirect: 'manual' }, o || {}));
  const locked = ['/api/state', '/app.js', '/launch.js', '/style.css', '/coin.html', '/admin.html', '/api/rpc/devnet', '/api/admin/state'];
  for (const p of locked) assert.strictEqual((await get(p)).status, 404, p);
  for (const p of ['/api/challenge', '/api/reserve', '/api/metadata', '/api/ai/ideas', '/api/admin/state']) assert.strictEqual((await get(p, { method: 'POST' })).status, 404, p);
  assert.match(await (await get('/')).text(), /<title>Golfpad<\/title>/);
  assert.strictEqual((await get('/apple-touch-icon.png')).headers.get('content-type'), 'image/png');
  for (const p of ['/admin', '/admin/manage']) assert.match(await (await get(p)).text(), /Admin token/);
  assert.strictEqual((await get('/api/state', { headers: { cookie: 'gp_admin=9999999999999.' + '0'.repeat(64) } })).status, 404, 'forged cookie');
  const login = (t) => get('/admin/login', { method: 'POST', body: new URLSearchParams({ token: t }) });
  assert.strictEqual((await login('nope')).status, 401);
  const ok = await login(process.env.ADMIN_TOKEN);
  assert.strictEqual(ok.status, 303);
  const headers = { cookie: ok.headers.get('set-cookie').split(';')[0] };
  assert.match(await (await get('/admin', { headers })).text(), /id="tab-create"/);
  assert.match(await (await get('/admin/manage', { headers })).text(), /Launches and sessions/);
  assert.strictEqual((await get('/api/state', { headers })).status, 200);
  assert.strictEqual((await get('/api/admin/state', { method: 'POST', headers })).status, 200);
  for (let i = 0; i < 10; i++) await login('nope');
  assert.strictEqual((await login(process.env.ADMIN_TOKEN)).status, 429, 'rate limit');
  server.close();
  console.log('gate tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
