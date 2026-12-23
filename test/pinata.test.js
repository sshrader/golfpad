'use strict';
// Pinata uploads against a fake fetch: no network or key needed.
const assert = require('assert');
const pinata = require('../launcher/pinata');

(async () => {
  delete process.env.PINATA_JWT;
  assert.strictEqual(pinata.enabled(), false);
  process.env.PINATA_JWT = 'secret-jwt';
  process.env.PINATA_GATEWAY = 'https://my-name.mypinata.cloud/';
  const cid = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
  let seen;
  global.fetch = async (url, o) => { seen = { url, o }; return { ok: true, status: 200, json: async () => ({ data: { cid } }) }; };
  assert.strictEqual(await pinata.upload('a.json', '{}', 'application/json'), 'https://my-name.mypinata.cloud/ipfs/' + cid);
  assert.strictEqual(seen.url, 'https://uploads.pinata.cloud/v3/files');
  assert.strictEqual(seen.o.body.get('network'), 'public');
  assert.strictEqual(seen.o.headers.Authorization, 'Bearer secret-jwt');
  global.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
  await assert.rejects(pinata.upload('a', 'b', 'text/plain'), (e) => e.expose && !e.message.includes('secret-jwt'));
  console.log('pinata tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
