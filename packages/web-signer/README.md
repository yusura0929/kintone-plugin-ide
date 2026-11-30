# kintone-plugin-web-signer

kintone プラグインの署名と検証を、Web 標準の機能(Web Crypto)だけで行う。
ブラウザ・Cloudflare Workers・Deno・Bun・Node.js(18 以上)で動く。依存は [fflate](https://github.com/101arrowz/fflate) だけ。

公式の plugin-packer と同じ ID・PUBKEY・SIGNATURE になることを確認している。

```js
import { packFiles, pack, unpack, generateKey } from 'kintone-plugin-web-signer';
// ブラウザから: import(...) from 'https://esm.sh/kintone-plugin-web-signer@0.1.0'

// ファイル一式から(ppk を省くと新しく作る)
const { id, plugin, ppk } = await packFiles({
  'manifest.json': manifestJsonText,
  'js/desktop.js': desktopJs,
  'image/icon.png': iconBytes,
}, existingPpk);

// 自分で作った contents.zip に署名するだけ
const { id: id2, plugin: plugin2 } = await pack(contentsZip, ppk);

// プラグインの zip を検証して中身を取り出す
const { verified, id: id3, contents } = await unpack(pluginZip);
```

| 関数 | 中身 |
|---|---|
| `generateKey()` | 1024bit RSA の秘密鍵を .ppk と同じ形(PKCS#1 の PEM)で作る |
| `pack(contentsZip, ppk)` | contents.zip に署名して、プラグインの zip を作る |
| `packFiles(files, ppk?)` | ファイル一式から contents.zip を作って署名する |
| `unpack(pluginZip)` | 署名を確かめて中身を取り出す(プラグインでなければ `null`) |
| `publicKeyFromPpk(ppk)` | 公開鍵とプラグイン ID を求める |
| `pluginIdFromPublicKey(spki)` | 公開鍵からプラグイン ID を求める |

- `.ppk` は PKCS#1(`BEGIN RSA PRIVATE KEY`)。PKCS#8(`BEGIN PRIVATE KEY`)も読める
- `packFiles` は渡されたファイルを全部入れる。manifest.json に書いたものだけに絞るのは呼ぶ側で

MIT License
