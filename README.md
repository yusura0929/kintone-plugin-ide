# kintone-plugin-ide

kintone のレコードを、そのままプラグインの開発環境にする。そのための部品も、単体で使えるように分けて配っている。

| パッケージ | 中身 |
|---|---|
| [kintone-plugin-ide](packages/ide) | kintone 向けの部分: レコードへの保存、ビルド、署名、インストール / JS・CSS カスタマイズへの反映 |
| [web-ide-kit](packages/web-ide-kit) | 埋め込めるブラウザ IDE(ツリー・エディタ・ターミナル・Vue / Svelte / YAML の言語サービス)。クロスオリジン分離が要らない |
| [kintone-plugin-web-signer](packages/web-signer) | kintone プラグインの署名と検証。Web Crypto だけで動く(ブラウザ / Workers / Deno / Bun / Node) |
| [esbuild-plugin-browser](packages/esbuild-plugin-browser) | esbuild-wasm をブラウザで動かすためのプラグイン。手元のファイル + esm.sh の npm + .svelte / .vue / .scss / .less / .yaml |

## 開発

```sh
npm ci
npm test            # 全パッケージのビルドと単体テスト
npm run e2e         # 本物のブラウザで E2E(CHROME=/usr/bin/google-chrome で、入っている Chrome を使う)
```

web-ide-kit を変えたら、ide が照合に使う bundle.js のハッシュを書き直す(公開のときに CI でも確かめる)。

```sh
npm run build -w web-ide-kit && node packages/ide/scripts/pin-kit.mjs
```

公開は GitHub でタグを付けて行う(`esbuild-v` → `kit-v` → `ide-v` の順。ide は kit が jsDelivr に出てから)。

MIT License
