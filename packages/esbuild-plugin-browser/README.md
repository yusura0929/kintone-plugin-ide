# esbuild-plugin-browser

[esbuild-wasm](https://esbuild.github.io/api/#browser) をブラウザで動かすためのプラグイン。
ファイルシステムが無い環境で、手元のファイルと npm のパッケージをまとめてビルドする。

- 手元のファイルは `Map`(パス → 中身)など、`has` / `get` を持つものを渡すだけ。memfs でも OPFS でも、自分のデータベースでもつなげる
- npm のパッケージは esm.sh から読む。バージョンは `package.json` の `dependencies` に合わせる
- svelte / vue / react / preact などの「状態をモジュールで共有するランタイム」は、esm.sh が分けて配るモジュールのまま読む。サブパスごとに依存を抱え込んだ版を混ぜて、ランタイムが二重に入って壊れる問題を避ける
- `.svelte`(Svelte 5)/ `.svelte.ts` / `.vue`(SFC・script setup・TS・scoped・`<style lang="scss">`)/ `.scss` / `.sass` / `.less` / `.yaml` を変換する。コンパイラは使うときに CDN から読み、svelte と vue は `package.json` のランタイムと同じバージョンにそろえる

```js
import * as esbuild from 'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esm/browser.min.js';
import { browserPlugin } from 'https://esm.sh/esbuild-plugin-browser@0.1.0';

await esbuild.initialize({ wasmURL: 'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esbuild.wasm' });

const files = new Map([
  ['package.json', JSON.stringify({ dependencies: { svelte: '^5.0.0' } })],
  ['src/main.ts', "import { mount } from 'svelte';\nimport App from './App.svelte';\nmount(App, { target: document.body });"],
  ['src/App.svelte', '<script>let n = $state(0);</script><button onclick={() => n++}>{n}</button>'],
]);

const result = await esbuild.build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  plugins: [browserPlugin({ files, esbuild })],
});
```

## オプション

| 名前 | 中身 |
|---|---|
| `files` | 必須。`has(path)` / `get(path)`。パスは先頭の `/` なし。`Uint8Array` はバイナリとして data URL で読む |
| `esbuild` | esbuild 本体。変換(`.svelte.ts` の TS を剥がす)に使う |
| `dependencies` | 省くと `files` の `package.json` から読む |
| `cdn` | 既定 `https://esm.sh` |
| `transform` | 既定 `true`。`{ load }` でコンパイラの読み方を差し替えられる(`compilerLoader({ svelte: '...:range...' })`) |
| `resolvePackage(name, sub, range)` | npm のパッケージを手元のファイルで解決したいとき。`files` のパスを返す。`null` なら CDN |
| `cache` | `get` / `set`(非同期でいい)。バージョンが確定した URL だけを入れる |
| `prod` | 本番向け(Sass / Less の圧縮、Svelte / Vue の本番モード) |
| `log` | `{ info, warn }` |
| `fetch` | CDN から取るときの `fetch`。中身のハッシュを確かめるものに差し替えるなど |

## import の書き方

| 書き方 | 中身 |
|---|---|
| `import W from './calc.worker.ts?worker'` | そのファイルを別に束ねた Web Worker のクラス(`new W()`)。blob から起動するので、置き場所を問わず動く |
| `import text from './query.sql?raw'` | 中身をそのまま文字列で(バイナリなら `Uint8Array`) |
| `import url from './logo.png?url'` | data URL |
| `import code from './runner.js?bundle'` | そのファイルを別に束ねた ES モジュールのコードを文字列で(iframe や blob で動かすコードを埋め込む) |
| `.py` `.sql` `.csv` `.tsv` `.xml` `.txt` `.md` `.html` `.svg` | 文字列(Pyodide に渡す Python など) |
| `.wasm` | `Uint8Array` |
| 画像・フォントなどのバイナリ | data URL |

package.json の依存に `"foo": "file:vendor/foo"` と書くと、プロジェクトの中のフォルダをそのパッケージとして読む(CDN は使わない)。入口は `exports`(browser / import / module / default)、無ければ `browser` / `module` / `main`。

相対 import は拡張子を省ける(`.ts` / `.tsx` / `.js` / `.svelte.ts` / `index.*` を探す)。`./foo.js` と書いて `foo.ts` を指す書き方も通る。

MIT License
