# kintone-plugin-ide

kintone のレコード1件を、プラグイン1つの開発環境にする。
エディタ・ファイルツリー・ターミナル・npm・esbuild のビルド・署名・インストールまで、ブラウザだけで完結する。
画面は [web-ide-kit](../web-ide-kit)(VS Code に近い操作。クロスオリジン分離が要らないので kintone の中で動く)。

## 使い方

アプリの「JavaScript / CSSでカスタマイズ」に、次の JS ファイルを1つ入れる。

```js
(async () => {
  const { setup } = await import('https://esm.sh/kintone-plugin-ide@0.9.0');
  setup({
    installHosts: ['example.cybozu.com'], // インストールしてよい環境
    // fields: { source: 'source_zip', key: 'private_key' }, // フィールドコードを変えたとき
  });
})();
```

- **おすすめ**: 入口そのものも CDN から読まないのが一番かたい。npm の `dist/kintone-plugin-ide.iife.js` をダウンロードして、カスタマイズに**ファイルとして**入れ、別のファイルで `KintonePluginIDE.setup({ ... })` を呼ぶ。入口から先(画面・esbuild など)は、中のハッシュで照合して読む
- バージョンは必ず固定して読む(`@0.8.0`)。範囲で読むと、公開のたびに動きが変わる
- jsDelivr なら `https://cdn.jsdelivr.net/npm/kintone-plugin-ide@0.9.0/+esm`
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
| deployed_at | 日時 | 最後に反映した日時(任意。あれば書く) |
| deployed_to | 文字列(1行) | 最後に反映した先と版(任意。あれば書く。例: `v1.2.0 → アプリ #12`) |

このアプリには、ほかのプラグインやカスタマイズを入れないこと。同じページで動く JS は、開いた人の権限で秘密鍵を読めてしまう。

空のレコードを開くと、最小限のファイルだけを置く(プラグイン: manifest.json・src/desktop.ts・頭文字のアイコン、カスタマイズ: customize.json・src/desktop.ts)。プラグインなら、続けてアイコンを作る画面が開く。サンプルは `sample` で入れられる。

テンプレートは `template` で一覧、`template params` で入れられる。テンプレートはこの IDE と同じ版の npm パッケージ(`dist/templates/`)から一度だけ取ってきて、IDE に入っているハッシュと照合してから置く。入れた後は、そのレコードのファイルとして自由に直せる(テンプレートの更新は届かない)。

- `params`: パラメータ管理プラグイン。アプリごとの設定値を、スキーマから組み立てた入れ子の画面(kintone UI Component)で管理する。カスタマイズからは `window.appParams.get('a.b')` で読む

保存は revision を付けて送るので、ほかの人(や別のタブ)が先に保存していたら上書きせずに止まり、「上書きする / 相手の内容と比べる」を選べる。このタブに戻ってきたときにも、ほかで保存されていれば知らせる。保存していない変更は、ブラウザ(IndexedDB)に下書きとして残る。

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

- **フィールドの型**(`fields [アプリID]`): アプリのフォームから `src/fields.ts`(`AppRecord` 型と `FIELDS` 定数)を作る。このファイルがあるだけで、`kintone.events.on` の `event.record` が反映先アプリの型になる(import は要らない)。IDE を開いたときに、アプリのフィールドが変わっていれば知らせる
- **反映先のエラーとログ**: ビルドした JS に小さな中継を入れる。反映先のアプリのタブで起きたエラー(`kintone.events.on` の処理の中・そのほか)と `console.log` などが、IDE のターミナルに元のソースの行付きで出る(クリックでその行を開く)。届くのは同じブラウザの kintone のタブの間だけで、外には出ない。IDE が開いていなければ何も送らない。`set bridge off` で入れなくできる
- **反映先のタブの更新**: 反映(インストール)したら、開いている反映先のタブを再読み込みする(入力中の追加・編集画面は除く)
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
| .py .sql .csv .tsv .xml .txt .md .html .svg | 文字列(Pyodide に渡す Python など) | — |
| .wasm | `Uint8Array` | — |
| `?worker` | `import W from './x.worker.ts?worker'` で Web Worker のクラス(別に束ねて blob から起動) | — |
| `?raw` / `?url` | 中身を文字列で / data URL で | — |

- `css/desktop.css` は `src/desktop.{css,scss,sass,less}` から作る。
- svelte / vue / react / preact などは、ランタイムが二重に入らないように読み込む。
- ターミナルの `sample svelte` / `sample vue` でサンプルに入れ替えられる。
- エディタでは `*.svelte` `*.vue` `*.yaml` の import と、Svelte のルーン(`$state` など)に型を用意してある。

## エディタ

- kintone の型(@kintone/dts-gen)と、package.json の依存の型が最初から効く。プロジェクトに `tsconfig.json` があれば、その compilerOptions も使う
- `.vue` / `.svelte` も型・補完・ホバー・定義へ移動が効く(Volar)。`.yaml` は文法チェックと整形
- `import` かエディタへのドロップで zip / .tar / .tar.gz(.tgz)を取り込める。フォルダごと固めたものは、そのフォルダを根にする
- 右クリックで、名前の変更(その場で)・複製・削除・ダウンロード(フォルダは zip)・保存した内容との比較
- Ctrl/Cmd+P でファイルへ移動、Ctrl/Cmd+Shift+F で全ファイルの検索・置換(大文字小文字・単語・正規表現、対象のファイルの絞り込み)、状態バーの ◐ で配色テーマ
- **問題の一覧**(Ctrl/Cmd+Shift+M か、状態バーの ⊗ ⚠): 全ファイルのエラーと警告。クリックでその場所へ
- **変更の一覧**(Ctrl/Cmd+Shift+G か、状態バーの「変更」): 保存してから変えたファイル。クリックで保存した内容と比べ、1つずつ・まとめて元に戻せる
- 別のファイルの export を補完すると import が足される。Shift+Alt+O で import の整理。ファイルやフォルダーの名前を変えたり動かしたりすると、それを import している側のパスも直る
- `kintone.events.on` のイベント名が補完に出る。`event` には画面ごとの型が付く(一覧なら `records`、フィールドの変更なら `changes`)。`fields.ts` があれば、変更イベントのフィールドコードも補完に出る
- kintone 用のスニペット: `kevent` `kchange` `ksubmit` `kapi` `krecords` `kget` `kset` `kheader` `kspace` `kconfig` `knotify` `kconfirm` `kloading`
- dts-gen にまだ無い新しい API(`showNotification` `showConfirmDialog` `createDialog` `getFormFields` など)の型も入れてある

## node_modules の扱い

- `npm install dayjs` → esm.sh から取ってきて、依存ごと1ファイルにして `node_modules/dayjs/index.mjs` に置く。ツリーに出る(読み取り専用)。
- `dayjs/plugin/utc` のようなサブパスは、ビルドで使った時に取ってきて `node_modules/dayjs/plugin/utc.mjs` に置く。
- ビルドすると esbuild が `js/*.js` に入れる。プラグインにはそれで入る。node_modules そのものは zip にもレコードにも入れない。
- 取ってきたものはブラウザに残るので、2回目からは通信しない。
- 公開から3日経っていない版を入れると警告する(乗っ取られた版は、たいてい数日のうちに取り下げられるため)。
- 版と中身のハッシュは `kpi-lock.json` に記録して、ソースと一緒に保存する(下の「CDN から読むものの守り」)。いつ誰が開いても同じ版・同じ中身になる。`npm install <名前>` で、その範囲の最新に取り直す。
- sandbox から取ってこられるのは、package.json の依存(と、その依存)のパッケージだけ。package.json に無いものを import すると、ビルドが止まる。

## CDN を使わずに使う(アセットを kintone に添付する)

GitHub のリリースにある `kintone-plugin-ide-<版>.zip` に、IDE 本体(1ファイル版)・設定の例・アセットの zip・説明が入っている。

1. アセット用のアプリ(添付ファイルのフィールド `assets`)に `kintone-plugin-ide-assets-<版>.zip` を添付する。IDE を使う人が閲覧できるようにする
2. IDE のアプリのカスタマイズに `kintone-plugin-ide.iife.js` と、次のような設定を入れる
   ```js
   KintonePluginIDE.setup({ installHosts: ['example.cybozu.com'], assets: { app: 12, field: 'assets' } });
   ```
3. 「IDEで開く」。初回にアセット(約 13MB)を取得してブラウザ(IndexedDB)に置き、添付が差し替わるまで使い回す

アセットは「CDN の URL ごとの写し」で、IDE はその URL を読む代わりにアセットから取る。照合するハッシュは CDN のときと同じ(IDE に決めてあるもの)。
入っているもの: 画面(web-ide-kit)・TypeScript・esbuild・kintone の型・manifest の検証・Prettier・Sass / Less / YAML・テンプレート・テーマ・アイコン。
入っていないもの(今まで通り CDN): npm のパッケージ、Svelte / Vue のコンパイラ、npm パッケージの型、アイコン検索。
自分で作るときは `node scripts/pack-assets.mjs`(`build` と `pin-kit` のあと)。

## IDE 自体を IDE の中でビルドする

GitHub のリリースにある `kintone-plugin-ide-src-<版>.zip`(自分で作るときは `node scripts/pack-source.mjs`)を、カスタマイズのレコードで `import` する。
依存(署名・esbuild-plugin-browser・fflate)は束ねずに `vendor/` に入っていて、package.json の `"file:vendor/..."` で指す(CDN からは取らない)。
`src/desktop.js` に setup の設定を書いてビルドし、IDE のアプリ(まずは複製)に反映する。

特別な読み込みは import の書き方で表してあり、node のビルドと IDE の中のビルドで同じ意味になる。
- `./runner.js?bundle` … sandbox の中で動くビルド係を別に束ねて、文字列で入れる
- `./runtime.js?raw` / `*.d.ts?raw` … 反映先の中継、kintone の型を文字列で

画面(web-ide-kit・monaco)・esbuild・TypeScript・Prettier などはビルド済みのものを使う(CDN か、アセットの zip)。
`template` コマンドのテンプレートは npm 版のビルドだけが持つ(手元のビルドでは一覧が空になる)。

## CDN から読むものの守り

kintone の中で動くので、外から読むコードは kintone の権限で動いてしまう。そのため、次のようにしてある。

- **中身の照合**: CDN から読むファイルは、中身のハッシュ(sha384)を照合してから使う。
  - 決めておいたハッシュと照合するもの: 画面(web-ide-kit の1ファイル版)、esbuild と wasm、kintone の型。画面のワーカー・CSS・TypeScript は web-ide-kit が中に持っているハッシュで照合する
  - それ以外(esm.sh のコンパイラ・npm のパッケージ・Prettier・manifest の検証): 版が決まった URL ごとに、初めて読んだときのハッシュを `kpi-lock.json` に記録して、次からはそれと照合する。npm のパッケージは、ブラウザに置いた中身も読むたびに照合する
  - `kpi-lock.json` はソースと一緒にレコードに保存される。照合の基準がブラウザの中ではなくレコードにあるので、ほかのカスタマイズにブラウザの記録を書き換えられても止まるし、チームで同じハッシュを使える。変われば差分に出る
  - 違えば読み込みを止める。esm.sh が作り直しただけのこともあるので、中身を確かめて問題なければ `trust <URL>` / `trust <パッケージ名>` で記録し直す
- **ビルドの隔離**: esbuild・コンパイラ(Svelte / Vue / Sass / Less)・整形(Prettier)・manifest の検証は、`sandbox` 属性の iframe(別オリジン扱い)の中で動かす。中の CSP で通信も止めてあるので、kintone の API を使えず、外へ送ることもできない。ファイルや CDN のモジュールは、親が照合してから渡す
- **手元に置く**: 照合したファイルはブラウザ(Cache Storage)に置いて、次からは通信しない(置いたものも毎回照合する)。詳細画面を開いた時点で先に読んでおく。古い版は自動で消す。`cache clear` で全部消せる
- **待ちを減らす**: IDE を開いて手が空いたら、ビルドの準備(esbuild)と整形(Prettier)を先に始める。開くまで・保存・ビルドにかかった時間はターミナルに出る
- **公開の前の確認**: GitHub Actions で、E2E テスト(`npm run e2e`)と、決めておいたハッシュが CDN のファイルと同じかを確かめてから公開する

URL を `setup({ cdn })` で変えたときは、`integrity: { URL: 'sha384-…' }` でそのハッシュを渡せる(渡さなければ初めて読んだときのものを覚える)。

MIT License
