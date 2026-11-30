// 公開前の最低限の確認: 署名して、検証し直して、ID が一致するか
import assert from 'node:assert/strict';
import { zipSync } from 'fflate';
import { generateKey, pack, unpack } from '../src/packer/packer.js';

const key = await generateKey();
assert.match(key, /BEGIN RSA PRIVATE KEY/);
const contents = zipSync({ 'manifest.json': new TextEncoder().encode('{"manifest_version":1}') });
const { id, plugin } = await pack(contents, key);
assert.match(id, /^[a-p]{32}$/);
const u = await unpack(plugin);
assert.equal(u.verified, true);
assert.equal(u.id, id);
// 同じ鍵なら同じ ID(更新できる)
assert.equal((await pack(contents, key)).id, id);
console.log('ok', id);
