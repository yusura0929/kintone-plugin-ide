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

- バージョンは必ず固定して読む(`@0.3.0`)。範囲で読むと、公開のたびに動きが変わる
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

## 開発

```
npm ci
npm run build   # dist/index.js と dist/kintone-plugin-ide.iife.js
npm test
```

公開の手順はリポジトリの直下の README を見る(タグは `ide-v<version>`)。

署名は [kintone-plugin-web-signer](../web-signer)、ビルドのプラグインは [esbuild-plugin-browser](../esbuild-plugin-browser) に分けてある。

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
- svelte / vue / react / preact などは「ランタイムを共有するパッケージ」として、esm.sh の分割されたモジュールのまま esbuild にまとめる(サブパスごとに丸ごと抱え込むと二重に入って壊れるため)。node_modules には印の package.json だけ置く。取ったモジュールは IndexedDB に残る。
- ターミナルの `sample svelte` / `sample vue` でサンプルに入れ替えられる。
- エディタでは `*.svelte` `*.vue` `*.yaml` の import と、Svelte のルーン(`$state` など)に型を用意してある(`kintone-plugin-ide-env.d.ts`、仮のファイル)。
- svelte の型は `declare module 'svelte'` の形でまとめて配られていて、esm.sh 経由だと壊れるので、jsDelivr から型ファイルを取って上の仮のファイルに足している。

## エディタの言語サービス

- modern-monaco は 0.3.8 に固定(0.4 系は kintone 上で言語サービスが動かなかった)。
- `ide/workspace-fs.js` が、IDE のファイルを modern-monaco の Workspace に見せる。ファイルに無ければ次を「あることに」する:
  - `tsconfig.json` … `types` に @kintone/dts-gen の kintone.d.ts(URL)。自分で置けばそちらが優先
  - `index.html` … import map。package.json の依存を esm.sh に向け(型も esm.sh から)、拡張子を省いた相対 import(`./lib/banner`)を scopes で `.ts` に向ける
- 型チェックは、エディタのマーカーの更新が止まるまで待ってから数える(初回は型の取得で数秒かかる)。

## 自分のエディタと合体させるとき

- `src/build/` `src/packer/` `src/npm/` `src/kintone/` は画面に依存しない。`files`(path → text の Map)を渡せば動く。
- ライブラリは `src/deps.js` で CDN から動的 import している。npm から入れてバンドルするなら、
  そこを `import('modern-monaco')` のような素の指定に変えて、build.mjs の `external` を外す。
- `ctx` は「IDE の部品どうしの共有の入れ物」。部品を差し替えるときは、同じ名前の関数を ctx に足せばいい。

## node_modules の扱い

- `npm install dayjs` → esm.sh から取ってきて、依存ごと1ファイルにして `node_modules/dayjs/index.mjs` に置く。ツリーに出る(読み取り専用)。
- `dayjs/plugin/utc` のようなサブパスは、ビルドで使った時に取ってきて `node_modules/dayjs/plugin/utc.mjs` に置く。
- ビルドすると esbuild が `js/*.js` に入れる。プラグインにはそれで入る。node_modules そのものは zip にもレコードにも入れない。
- 取ってきたものはブラウザの IndexedDB に `name@version` 単位で残るので、2回目からは通信しない。開いた時に package.json の通りにそろえ直す。
- 気をつけること: パッケージごとに依存を全部抱え込むので、react と react-dom のように同じものを共有するパッケージは二重に入る。

## ディレクトリ

```
src/
  index.js              入口。詳細画面に「IDEで開く」を出す
  config.js             フィールドコード・INSTALL_HOSTS・CDN のバージョン ← 環境ごとに変えるのはここ
  deps.js               外部ライブラリの読み込み(全部ここに集めてある)
  util/                 bytes / path / dom / settings / idb(IndexedDB)
  kintone/
    api.js              REST・ファイルの上げ下ろし
    plugin.js           インストール / 更新・テスト用アプリへの追加と反映
  packer/packer.js      署名つきパッケージ(Web Crypto + fflate)と、プラグイン zip の検証・展開
  npm/
    registry.js         package.json・npm registry・esm.sh の URL
    vendor.js           esm.sh から取ってきて1ファイルの ESM にし、node_modules/ に置く(IndexedDB にキャッシュ)
  build/
    http-plugin.js      esbuild: http(s) の import を fetch
    vfs-plugin.js       esbuild: IDE のファイル(Map)と node_modules/ を読む
    build.js            manifest.json → ビルド → manifest 検証 → contents.zip
  ide/
    index.js            組み立て(各部品が ctx に関数を足していく)・開く/閉じる
    state.js            ファイル・保存済み・空フォルダ・未保存の判定・レコードの行
    layout.js css.js    骨組み・状態バー・処理の直列化(run)
    terminal.js         xterm + readline・ログ・リンク
    tree.js             @pierre/trees・メニュー・ファイル/フォルダ操作
    editor.js           modern-monaco・差分・型チェック・整形
    commands.js         ターミナルのコマンド
    sample.js           最初に入れるサンプル
    actions/            save / release(ビルド〜インストール)/ zip / npm / misc
```

