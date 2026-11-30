// ビルドした ES モジュールが読めて、公開する関数がそろっているか
import assert from 'node:assert/strict';
globalThis.window ??= globalThis;
const m = await import('../dist/index.js');
for (const k of ['setup', 'openIDE', 'buildPlugin', 'pack', 'unpack', 'generateKey', 'browserPlugin']) assert.equal(typeof m[k], 'function', k);
const { id, plugin } = await m.packFiles({ 'manifest.json': '{}' });
assert.equal((await m.unpack(plugin)).id, id);
console.log('kintone-plugin-ide ok');
