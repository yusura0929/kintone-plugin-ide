import assert from 'node:assert/strict';
import { generateKey, pack, packFiles, unpack, publicKeyFromPpk } from '../src/index.js';
import { zipSync } from 'fflate';

const key = await generateKey();
assert.match(key, /BEGIN RSA PRIVATE KEY/);
const contents = zipSync({ 'manifest.json': new TextEncoder().encode('{"manifest_version":1}') });
const { id, plugin } = await pack(contents, key);
assert.match(id, /^[a-p]{32}$/);
assert.equal((await publicKeyFromPpk(key)).id, id);
const u = await unpack(plugin);
assert.equal(u.verified, true);
assert.equal(u.id, id);
assert.equal((await pack(contents, key)).id, id, '同じ鍵なら同じ ID');
const r = await packFiles({ 'manifest.json': '{}', 'js/a.js': 'x' });
assert.ok(r.ppk && r.plugin.length > 0);
assert.equal((await unpack(r.plugin)).verified, true);
assert.equal(await unpack(zipSync({ a: new Uint8Array(1) })), null);
console.log('web-signer ok', id);
