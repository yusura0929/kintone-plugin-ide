// 型の取得: exports の解決とサブパスの追跡(ネットワークは偽物)
import assert from 'node:assert/strict';
import { resolveExports, splitSpecifier, createTypeAcquirer } from '../src/types.js';

assert.deepEqual(splitSpecifier('lit'), ['lit', '.']);
assert.deepEqual(splitSpecifier('lit-element/lit-element.js'), ['lit-element', './lit-element.js']);
assert.deepEqual(splitSpecifier('@kintone/rest-api-client/lib/x'), ['@kintone/rest-api-client', './lib/x']);

const litEx = { '.': { types: './development/index.d.ts', default: './index.js' }, './lit-element.js': { types: './development/lit-element.d.ts', default: './lit-element.js' }, './decorators/*': { types: './development/decorators/*.d.ts', default: './decorators/*.js' } };
assert.equal(resolveExports(litEx, '.'), 'development/index.d.ts');
assert.equal(resolveExports(litEx, './lit-element.js'), 'development/lit-element.d.ts');
assert.equal(resolveExports(litEx, './decorators/property.js'), 'development/decorators/property.js.d.ts'); // TypeScript と同じく * をそのまま置き換える
assert.equal(resolveExports({ '.': { require: { types: './index.d.cts' }, import: { types: './index.d.ts' } } }, '.'), 'index.d.ts');
assert.equal(resolveExports('./main.js', '.'), 'main.js');
assert.equal(resolveExports(litEx, './nope'), null);

// 偽の jsDelivr: a は b/sub を使う。b の入口からは sub に辿れない
const pkgs = {
  a: { pkg: { name: 'a', types: 'index.d.ts', dependencies: { b: '1' } }, files: { 'index.d.ts': "import { S } from 'b/sub.js'; export declare const a: S;" } },
  b: { pkg: { name: 'b', exports: { '.': { types: './index.d.ts' }, './sub.js': { types: './lib/sub.d.ts' } } }, files: { 'index.d.ts': 'export {};', 'lib/sub.d.ts': "export * from './more.ts';", 'lib/more.d.ts': 'export type S = string;' } },
};
const fakeFetch = async (url) => {
  const ok = (body) => ({ ok: true, json: async () => body, text: async () => body });
  let m;
  if ((m = url.match(/v1\/packages\/npm\/([^/@]+)\/resolved/))) return ok({ version: '1.0.0' });
  if ((m = url.match(/v1\/packages\/npm\/([^/@]+)@1\.0\.0\?structure=flat/))) return ok({ files: Object.keys(pkgs[m[1]].files).concat('package.json').map((n) => ({ name: '/' + n })) });
  if ((m = url.match(/npm\/([^/@]+)@1\.0\.0\/(.+)$/))) {
    const p = pkgs[m[1]]; if (m[2] === 'package.json') return ok(p.pkg);
    return p.files[m[2]] != null ? ok(p.files[m[2]]) : { ok: false, status: 404 };
  }
  return { ok: false, status: 404 };
};
const got = new Map();
const t = createTypeAcquirer({ addLib: (x, u) => got.set(u.replace('file:///node_modules/', ''), x), fetch: fakeFetch });
await t.acquire('a', '1');
await new Promise((r) => setTimeout(r, 50));
assert.ok(got.has('b/lib/sub.d.ts'), 'b のサブパスを取る');
assert.ok(got.has('b/lib/more.d.ts'), '.ts 付きの相対 import を .d.ts に読み替える');
assert.deepEqual(JSON.parse(got.get('b/package.json')).exports['./sub.js'], { types: './lib/sub.d.ts' }, 'exports を写す');
// コードに書いたサブパス
got.clear();
const t2 = createTypeAcquirer({ addLib: (x, u) => got.set(u.replace('file:///node_modules/', ''), x), fetch: fakeFetch });
await t2.acquireSpecifier('b/sub.js', '1');
assert.ok(got.has('b/lib/sub.d.ts') && got.has('b/lib/more.d.ts'), 'acquireSpecifier');
console.log('types: ok');
