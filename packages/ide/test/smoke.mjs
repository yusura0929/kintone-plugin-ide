// ビルドした ES モジュールが読めて、公開する関数がそろっているか
import assert from 'node:assert/strict';
globalThis.window ??= globalThis;
const m = await import('../dist/index.js');
for (const k of ['setup', 'openIDE', 'buildPlugin', 'pack', 'unpack', 'generateKey', 'browserPlugin']) assert.equal(typeof m[k], 'function', k);
const { id, plugin } = await m.packFiles({ 'manifest.json': '{}' });
assert.equal((await m.unpack(plugin)).id, id);
// 取り込みの根: 奥の manifest.json より、根の package.json を優先する
const { archiveRoot } = await import('../src/util/archive.js');
assert.equal(archiveRoot(['package.json', 'customize.json', 'src/a.js', 'templates/params/manifest.json', 'vendor/x/package.json']), '');
assert.equal(archiveRoot(['my-plugin/manifest.json', 'my-plugin/src/a.ts']), 'my-plugin/');
assert.equal(archiveRoot(['package/package.json', 'package/index.js']), 'package/');
assert.equal(archiveRoot(['a/src/x.js', 'a/README.md']), 'a/');
console.log('kintone-plugin-ide ok');
