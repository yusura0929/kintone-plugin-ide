# kintone-plugin-ide

kintone のレコード1件を、プラグイン1つの開発環境にする。
エディタ・ファイルツリー・ターミナル・npm・esbuild のビルド・署名・インストールまで、ブラウザだけで完結する。
画面は [web-ide-kit](../web-ide-kit)(VS Code に近い操作。クロスオリジン分離が要らないので kintone の中で動く)。

## 使い方

アプリの「JavaScript / CSSでカスタマイズ」に、次の JS ファイルを1つ入れる。

```js
(async () => {
  const { setup } = await import('https://esm.sh/kintone-plugin-ide@0.6.0');
  setup({
    installHosts: ['example.cybozu.com'], // インストールしてよい環境
    // fields: { source: 'source_zip', key: 'private_key' }, // フィールドコードを変えたとき
  });
})();
```

- バージョンは必ず固定して読む(`@0.6.0`)。範囲で読むと、公開のたびに動きが変わる
- jsDelivr なら `https://cdn.jsdelivr.net/npm/kintone-plugin-ide@0.6.0/+esm`
- 1ファイル版: `dist/kintone-plugin-ide.iife.js` を入れて、別のファイルで `KintonePluginIDE.setup({ ... })`

## アプリに要るフィールド

| コード(既定) | 種類 | 中身 |
|---|---|---|
| source_zip | 添付ファイル | ソース一式の zip(保存のたびに置き換え。node_modules は入れない) |
| private_key | 添付ファイル | 秘密鍵(.ppk)。空なら最初のパッケージで作る。閲覧権限を絞ること |
| plugin_zip | 添付ファイル | 最後に作ったプラグイン |
| plugin_id | 文字列(1行) | プラグインID |
| test_app | 数値 | 反映先のアプリ(任意) |

## プラグイン開発の補助

- **新しいプラグイン**(空のレコードを開いた時 / `new`): 名前、ひな形(TypeScript / Svelte 5 / Vue 3 / JavaScript)、設定画面の有無、モバイル対応、アイコンを選んで作る
- **プラグインの設定**(上のボタン / `settings`): 名前・説明・ホームページ(日英中など)、バージョン、アイコン、反映のしかた、テスト用アプリ、manifest の desktop / mobile のファイルを、フォームで変える
- **アイコン作成**: アイコン集(Iconify: Material Symbols / MDI / Lucide など)から検索 / 文字 / 画像から。背景色・形・余白を選んで 128×128 の PNG にする
- **設定画面の自動生成**: 設定項目(文字・数値・チェック・選択肢・フィールド(1つ / 複数)・色)を並べると、`html/config.html` と `src/config.ts`(フォーム・必須チェック・保存)、`src/settings.ts`(型付きの `loadSettings(kintone.$PLUGIN_ID)`)を作る。手で直したファイルは上書きしない
- **フィールドの型**(`fields [アプリID]`): アプリのフォームから `src/fields.ts`(`AppRecord` 型と `FIELDS` 定数)を作る
- `plugin config`: テスト用アプリで、このプラグインの設定画面を開く

## 反映のしかた

状態バーのボタン(またはターミナルの `target plugin` / `target customize`)で、レコードごとに選ぶ。

- **プラグイン**: 署名してインストールし、テスト用アプリに追加して反映する
- **JS/CSS カスタマイズ**: テスト用アプリの「JavaScript / CSSでカスタマイズ」に、ビルドした JS / CSS を直接入れて反映する。アプリにある、ほかのファイルや URL はそのまま残す(前に置く)。設定画面(config)は使えない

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

- kintone の型(@kintone/dts-gen)と、package.json の依存の型が最初から効く。プロジェクトに `tsconfig.json` があれば、その compilerOptions も使う
- `.vue` / `.svelte` も型・補完・ホバー・定義へ移動が効く(Volar)。`.yaml` は文法チェックと整形
- 右クリックで、名前の変更(その場で)・複製・削除・ダウンロード(フォルダは zip)・保存した内容との比較
- Ctrl/Cmd+P でファイルへ移動、状態バーの ◐ で配色テーマ
- 画面は Shadow DOM の中にあるので、ほかのカスタマイズの CSS の影響を受けない

## node_modules の扱い

- `npm install dayjs` → esm.sh から取ってきて、依存ごと1ファイルにして `node_modules/dayjs/index.mjs` に置く。ツリーに出る(読み取り専用)。
- `dayjs/plugin/utc` のようなサブパスは、ビルドで使った時に取ってきて `node_modules/dayjs/plugin/utc.mjs` に置く。
- ビルドすると esbuild が `js/*.js` に入れる。プラグインにはそれで入る。node_modules そのものは zip にもレコードにも入れない。
- 取ってきたものはブラウザに残るので、2回目からは通信しない。

MIT License
