# kintone-plugin-ide

kintone のレコード1件を、プラグイン1つの開発環境にする。
エディタ(modern-monaco)・ファイルツリー・ターミナル・npm・esbuild のビルド・署名・インストールまで、ブラウザだけで完結する。

## 使い方

アプリの「JavaScript / CSSでカスタマイズ」に、次の JS ファイルを1つ入れる。

```js
(async () => {
  const { setup } = await import('https://esm.sh/kintone-plugin-ide@0.4.0');
  setup({
    installHosts: ['example.cybozu.com'], // インストールしてよい環境
    // fields: { source: 'source_zip', key: 'private_key' }, // フィールドコードを変えたとき
  });
})();
```

- バージョンは必ず固定して読む(`@0.4.0`)。範囲で読むと、公開のたびに動きが変わる
- jsDelivr なら `https://cdn.jsdelivr.net/npm/kintone-plugin-ide@0.4.0/+esm`
- 1ファイル版: `dist/kintone-plugin-ide.iife.js` を入れて、別のファイルで `KintonePluginIDE.setup({ ... })`

## アプリに要るフィールド

| コード(既定) | 種類 | 中身 |
|---|---|---|
| source_zip | 添付ファイル | ソース一式の zip(保存のたびに置き換え。node_modules は入れない) |
| private_key | 添付ファイル | 秘密鍵(.ppk)。空なら最初のパッケージで作る。閲覧権限を絞ること |
| plugin_zip | 添付ファイル | 最後に作ったプラグイン |
| plugin_id | 文字列(1行) | プラグインID |
| test_app | 数値 | インストール後に反映するアプリ(任意) |

## 画面を使わない部品

```js
import { buildPlugin, generateKey, pack, unpack } from 'kintone-plugin-ide';
```

署名(`pack`)は公式のパッカーと同じ結果になることを確認済み。

署名は [kintone-plugin-web-signer](../web-signer)、ビルドは [esbuild-plugin-browser](../esbuild-plugin-browser) を使っている。単体でも使える。

## ビルドできるファイル

| 拡張子 | 変換 | コンパイラ(使う時に esm.sh から) |
|---|---|---|
| .ts .tsx .js .jsx .json .css | esbuild がそのまま | — |
| .svelte | Svelte 5 のコンポーネント(CSS は実行時に差し込む) | package.json の svelte と同じバージョンの svelte/compiler |
| .svelte.ts .svelte.js | ルーン入りモジュール(TS を剥がしてから compileModule) | 同上 |
| .vue | SFC(script setup / TS / scoped / `<style lang="scss">`) | package.json の vue と同じバージョンの @vue/compiler-sfc |
| .scss .sass | CSS(@use / @import は IDE のファイルから) | sass |
| .less | CSS(@import は IDE のファイルから) | less |
| .yaml .yml | `export default {...}` | js-yaml |

- `css/desktop.css` は `src/desktop.{css,scss,sass,less}` から作る。
- svelte / vue / react / preact などは、ランタイムが二重に入らないように読み込む。
- ターミナルの `sample svelte` / `sample vue` でサンプルに入れ替えられる。
- エディタでは `*.svelte` `*.vue` `*.yaml` の import と、Svelte のルーン(`$state` など)に型を用意してある。

## エディタ

- kintone の型(@kintone/dts-gen)と、package.json の依存の型が最初から効く。自分で `tsconfig.json` を置けばそちらが優先。
- 拡張子を省いた相対 import(`./lib/banner`)も型が通る。

## node_modules の扱い

- `npm install dayjs` → esm.sh から取ってきて、依存ごと1ファイルにして `node_modules/dayjs/index.mjs` に置く。ツリーに出る(読み取り専用)。
- `dayjs/plugin/utc` のようなサブパスは、ビルドで使った時に取ってきて `node_modules/dayjs/plugin/utc.mjs` に置く。
- ビルドすると esbuild が `js/*.js` に入れる。プラグインにはそれで入る。node_modules そのものは zip にもレコードにも入れない。
- 取ってきたものはブラウザに残るので、2回目からは通信しない。

MIT License
