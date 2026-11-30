# kintone-plugin-ide

kintone のレコードを、そのままプラグインの開発環境にする。そのための部品も、単体で使えるように分けて配っている。

| パッケージ | 中身 |
|---|---|
| [kintone-plugin-ide](packages/ide) | 画面(エディタ・ツリー・ターミナル)、保存、ビルド、署名、インストール |
| [kintone-plugin-web-signer](packages/web-signer) | kintone プラグインの署名と検証。Web Crypto だけで動く(ブラウザ / Workers / Deno / Bun / Node) |
| [esbuild-plugin-browser](packages/esbuild-plugin-browser) | esbuild-wasm をブラウザで動かすためのプラグイン。手元のファイル + esm.sh の npm + .svelte / .vue / .scss / .less / .yaml |

## 開発

```
npm ci
npm test     # 全部ビルドしてテスト
```

## 公開

パッケージの `package.json` の version を上げて `main` に入れ、GitHub のリリース画面でタグを付ける。

- `signer-v<version>` → kintone-plugin-web-signer
- `esbuild-v<version>` → esbuild-plugin-browser
- `ide-v<version>` → kintone-plugin-ide

GitHub Actions が npm に段階公開する。npmjs.com で承認すると公開される。
kintone-plugin-ide はほかの2つに依存するので、両方を変えたときは先にそちらを公開する。
