// ネットワークを使わない確認(CI 用)
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import { browserPlugin, esmShUrl, parseSpecifier } from '../src/index.js';

const files = new Map(Object.entries({
  'package.json': JSON.stringify({ dependencies: { mylib: '^1.0.0', svelte: '^5.0.0' } }),
  'src/main.ts': "import { add } from './util';\nimport data from './data.yaml';\nimport lib from 'mylib';\nimport logo from './logo.png';\nconst n: number = add(1, 2);\nconsole.log(n, data.name, lib, logo.length);\n",
  'src/util.ts': 'export const add = (a: number, b: number) => a + b;\n',
  'src/data.yaml': 'name: test\n',
  'vendor/mylib.js': 'export default "LIB";\n',
  'src/logo.png': new Uint8Array([137, 80, 78, 71]),
}));
// YAML のコンパイラは偽物にする(ネットワークを使わない)
const load = async (name) => {
  assert.equal(name, 'yaml');
  return { load: (t) => Object.fromEntries(t.trim().split('\n').map((l) => l.split(': '))) };
};
const r = await esbuild.build({
  entryPoints: ['src/main.ts'], bundle: true, write: false, format: 'iife', logLevel: 'silent',
  plugins: [browserPlugin({ files, esbuild, transform: { load }, resolvePackage: (name) => (name === 'mylib' ? 'vendor/mylib.js' : null) })],
});
const out = r.outputFiles[0].text;
let logged;
new Function('console', out)({ log: (...a) => { logged = a; } });
assert.deepEqual(logged.slice(0, 3), [3, 'test', 'LIB']);
assert.ok(logged[3] > 20, 'バイナリは data URL');

assert.deepEqual(parseSpecifier('@scope/pkg/sub/x'), { name: '@scope/pkg', sub: '/sub/x' });
assert.equal(esmShUrl('https://esm.sh', 'svelte', '^5', '/internal/client', { shared: true }), 'https://esm.sh/svelte@^5/internal/client?target=es2020');
assert.equal(esmShUrl('https://esm.sh', 'dayjs', '^1'), 'https://esm.sh/dayjs@^1?target=es2020&bundle');
// ?bundle と file: の依存
{
  const files = new Map(Object.entries({
    'package.json': JSON.stringify({ dependencies: { local: 'file:vendor/local', other: 'file:./vendor/other' } }),
    'src/main.js': "import code from './inner.js?bundle';\nimport { a } from 'local';\nimport b from 'local/extra';\nimport { c } from 'other';\nconsole.log(code.length, a, b, c);\n",
    'src/inner.js': "import { a } from 'local';\nconsole.log('inner', a);\n",
    'vendor/local/package.json': JSON.stringify({ name: 'local', exports: { '.': { import: './esm/index.js', require: './cjs/index.js' }, './extra': './extra.js' } }),
    'vendor/local/esm/index.js': "export const a = 'A-esm';\n",
    'vendor/local/cjs/index.js': "exports.a = 'A-cjs';\n",
    'vendor/local/extra.js': "export default 'B';\n",
    'vendor/other/package.json': JSON.stringify({ name: 'other', module: 'src/index.js', main: 'dist/index.cjs' }),
    'vendor/other/src/index.js': "import { a } from 'local';\nexport const c = 'C' + a;\n",
  }));
  const r = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, write: false, format: 'esm', plugins: [browserPlugin({ files, esbuild, transform: false })] });
  const out = r.outputFiles[0].text;
  assert.match(out, /A-esm/); assert.match(out, /"B"/); assert.match(out, /"C" \+ a|'C' \+ a|"C"/);
  assert.doesNotMatch(out, /A-cjs/);
  assert.match(out, /inner/, '?bundle の中身が文字列で入る');
  assert.doesNotMatch(out, /esm\.sh/, 'CDN を使わない');
}
console.log('esbuild-plugin-browser ok');
