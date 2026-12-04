# kintone-plugin-ide

kintone のレコード1件を、プラグイン1つの開発環境にする。
エディタ・ファイルツリー・ターミナル・npm・esbuild のビルド・署名・インストールまで、ブラウザだけで完結する。
画面は [web-ide-kit](../web-ide-kit)(VS Code に近い操作。クロスオリジン分離が要らないので kintone の中で動く)。

## 使い方

アプリの「JavaScript / CSSでカスタマイズ」に、次の JS ファイルを1つ入れる。

```js
(async () => {
  const { setup } = await import('https://esm.sh/kintone-plugin-ide@0.8.0');
  setup({
    installHosts: ['example.cybozu.com'], // インストールしてよい環境
    // fields: { source: 'source_zip', key: 'private_key' }, // フィールドコードを変えたとき
  });
})();
```

- **おすすめ**: 入口そのものも CDN から読まないのが一番かたい。npm の `dist/kintone-plugin-ide.iife.js` をダウンロードして、カスタマイズに**ファイルとして**入れ、別のファイルで `KintonePluginIDE.setup({ ... })` を呼ぶ。入口から先(画面・esbuild など)は、中のハッシュで照合して読む
- バージョンは必ず固定して読む(`@0.8.0`)。範囲で読むと、公開のたびに動きが変わる
- jsDelivr なら `https://cdn.jsdelivr.net/npm/kintone-plugin-ide@0.8.0/+esm`
- 1ファイル版: `dist/kintone-plugin-ide.iife.js` を入れて、別のファイルで `KintonePluginIDE.setup({ ... })`

## アプリに要るフィールド

| コード(既定) | 種類 | 中身 |
|---|---|---|
| kind | ラジオボタン | 「プラグイン」/「カスタマイズ」。IDE はこれに合わせた画面だけを出す |
| name | 文字列(1行) | プロジェクト名。保存するファイルの名前にも使う |
| source_zip | 添付ファイル | ソース一式の zip(保存のたびに置き換え。node_modules は入れない)。移行用に .tar / .tar.gz が入っていても読める(次の保存で zip になる) |
| archive | 添付ファイル | できあがり。プラグインの zip / カスタマイズの JS・CSS |
| target_app | 数値 | 反映先のアプリ(任意) |
| plugin_id | 文字列(1行) | プラグインID(プラグインのとき) |
| private_key | 添付ファイル | 秘密鍵(.ppk)。空なら最初のパッケージで作る。閲覧権限を絞ること(プラグインのとき) |

空のレコードを開くと、最小限のファイルだけを置く(プラグイン: manifest.json・src/desktop.ts・頭文字のアイコン、カスタマイズ: customize.json・src/desktop.ts)。サンプルは `sample` で入れられる。

## プラグイン

- **プラグインの設定**(上のボタン / `settings`): 名前・説明・ホームページ(日英中など)、バージョン、アイコン、反映先のアプリ、manifest の desktop / mobile のファイルを、フォームで変える
- **アイコン作成**: アイコン集(Iconify: Material Symbols / MDI / Lucide など)から検索 / 文字 / 画像から。背景色・形・余白を選んで 128×128 の PNG にする
- **設定画面の自動生成**: 設定項目(文字・数値・チェック・選択肢・フィールド(1つ / 複数)・色)を並べると、`html/config.html` と `src/config.ts`(フォーム・必須チェック・保存)、`src/settings.ts`(型付きの `loadSettings(kintone.$PLUGIN_ID)`)を作る。手で直したファイルは上書きしない
- **インストール**: 署名してインストールし、反映先のアプリに追加して更新する。`plugin config` で、そのアプリでの設定画面を開く

## カスタマイズ

- **カスタマイズの設定**(上のボタン / `settings`): 入口のファイル(`customize.json`)と反映先のアプリ。manifest.json は要らない
- 入口ごとに JS / CSS を1つずつ作る(npm のパッケージも入る)。URL はそのまま読み込む
- **アプリに反映**: 反映先のアプリの「JavaScript / CSSでカスタマイズ」に入れて更新する。ほかのファイルや URL は残す(前に置く)

## どちらでも

- **フィールドの型**(`fields [アプリID]`): アプリのフォームから `src/fields.ts`(`AppRecord` 型と `FIELDS` 定数)を作る
- できあがり(プラグインの zip / カスタマイズの JS・CSS)は archive に、ソースは source_zip に、プロジェクト名をつけて保存する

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
- `import` かエディタへのドロップで zip / .tar / .tar.gz(.tgz)を取り込める。フォルダごと固めたものは、そのフォルダを根にする
- 右クリックで、名前の変更(その場で)・複製・削除・ダウンロード(フォルダは zip)・保存した内容との比較
- Ctrl/Cmd+P でファイルへ移動、状態バーの ◐ で配色テーマ

## node_modules の扱い

- `npm install dayjs` → esm.sh から取ってきて、依存ごと1ファイルにして `node_modules/dayjs/index.mjs` に置く。ツリーに出る(読み取り専用)。
- `dayjs/plugin/utc` のようなサブパスは、ビルドで使った時に取ってきて `node_modules/dayjs/plugin/utc.mjs` に置く。
- ビルドすると esbuild が `js/*.js` に入れる。プラグインにはそれで入る。node_modules そのものは zip にもレコードにも入れない。
- 取ってきたものはブラウザに残るので、2回目からは通信しない。
- 公開から3日経っていない版を入れると警告する(乗っ取られた版は、たいてい数日のうちに取り下げられるため)。

## CDN から読むものの守り

kintone の中で動くので、外から読むコードは kintone の権限で動いてしまう。そのため、次のようにしてある。

- **中身の照合**: CDN から読むファイルは、中身のハッシュ(sha384)を照合してから使う。
  - 決めておいたハッシュと照合するもの: 画面(web-ide-kit の1ファイル版)、esbuild と wasm、kintone の型。画面のワーカー・CSS・TypeScript は web-ide-kit が中に持っているハッシュで照合する
  - それ以外(esm.sh のコンパイラ・npm のパッケージ・Prettier・manifest の検証): 版が決まった URL ごとに、初めて読んだときのハッシュを覚えて、次からはそれと照合する
  - 違えば読み込みを止める。esm.sh が作り直しただけのこともあるので、中身を確かめて問題なければ `trust <URL>` で覚え直す
- **ビルドの隔離**: esbuild・コンパイラ(Svelte / Vue / Sass / Less)・manifest の検証は、`sandbox` 属性の iframe(別オリジン扱い)の中で動かす。中の CSP で通信も止めてあるので、kintone の API を使えず、外へ送ることもできない。ファイルや CDN のモジュールは、親が照合してから渡す
- **手元に置く**: 照合したファイルはブラウザ(Cache Storage)に置いて、次からは通信しない(置いたものも毎回照合する)。`cache clear` で消せる

URL を `setup({ cdn })` で変えたときは、`integrity: { URL: 'sha384-…' }` でそのハッシュを渡せる(渡さなければ初めて読んだときのものを覚える)。

MIT License
