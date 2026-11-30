# kintone-plugin-ide

kintone のレコードを、そのままプラグインの開発環境にする。そのための部品も、単体で使えるように分けて配っている。

| パッケージ | 中身 |
|---|---|
| [kintone-plugin-ide](packages/ide) | kintone 向けの部分: レコードへの保存、ビルド、署名、インストール / JS・CSS カスタマイズへの反映 |
| [web-ide-kit](packages/web-ide-kit) | 埋め込めるブラウザ IDE(ツリー・エディタ・ターミナル・Vue / Svelte / YAML の言語サービス)。クロスオリジン分離が要らない |
| [kintone-plugin-web-signer](packages/web-signer) | kintone プラグインの署名と検証。Web Crypto だけで動く(ブラウザ / Workers / Deno / Bun / Node) |
| [esbuild-plugin-browser](packages/esbuild-plugin-browser) | esbuild-wasm をブラウザで動かすためのプラグイン。手元のファイル + esm.sh の npm + .svelte / .vue / .scss / .less / .yaml |

MIT License
