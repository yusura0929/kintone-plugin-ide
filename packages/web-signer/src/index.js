// kintone-plugin-web-signer
// kintone プラグインの署名と検証を、Web 標準の機能(Web Crypto)だけで行う。
// ブラウザ・Cloudflare Workers・Deno・Bun・Node.js(18 以上)で動く。依存は fflate だけ。
// 公式の plugin-packer と同じ ID・PUBKEY・SIGNATURE になることを確認している。
import { zipSync, unzipSync } from 'fflate';

const ALG = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-1' };
const RSA_ALG = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);
const subtle = () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) throw new Error('Web Crypto (crypto.subtle) が使えない環境です');
  return globalThis.crypto.subtle;
};

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const derLen = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]);
const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const pemBody = (pem) => unb64(String(pem).replace(/-----[^-]+-----|\s/g, ''));
const toPem = (der, label) => `-----BEGIN ${label}-----\n${b64(der).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;
const bytes = (x) => (x instanceof Uint8Array ? x : typeof x === 'string' ? new TextEncoder().encode(x) : new Uint8Array(x));

// .ppk は PKCS#1。Web Crypto は PKCS#8 しか読めないので包む / 剥がす
function pkcs1ToPkcs8(p1) {
  const body = cat(new Uint8Array([0x02, 0x01, 0x00]), RSA_ALG, cat(new Uint8Array([0x04, ...derLen(p1.length)]), p1));
  return cat(new Uint8Array([0x30, ...derLen(body.length)]), body);
}
function pkcs8ToPkcs1(p8) {
  let i = 0;
  const len = () => { let l = p8[i++]; if (l & 0x80) { const n = l & 0x7f; l = 0; for (let k = 0; k < n; k++) l = (l << 8) | p8[i++]; } return l; };
  const skip = () => { i++; const l = len(); i += l; };
  i++; len(); skip(); skip(); i++; const l = len();
  return p8.slice(i, i + l);
}
async function importPpk(ppk) {
  const der = pemBody(ppk);
  // PKCS#8 の PEM("BEGIN PRIVATE KEY")が来てもそのまま読む
  const p8 = /BEGIN PRIVATE KEY/.test(ppk) ? der : pkcs1ToPkcs8(der);
  return subtle().importKey('pkcs8', p8, ALG, true, ['sign']);
}

/** 1024bit RSA の秘密鍵を、kintone の .ppk と同じ形(PKCS#1 の PEM)で作る */
export async function generateKey() {
  const kp = await subtle().generateKey({ ...ALG, modulusLength: 1024, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
  return toPem(pkcs8ToPkcs1(new Uint8Array(await subtle().exportKey('pkcs8', kp.privateKey))), 'RSA PRIVATE KEY');
}

/** 公開鍵(SPKI の DER)からプラグイン ID を求める: SHA-256 の先頭 16 バイトを 0-f → a-p に置き換え */
export async function pluginIdFromPublicKey(spki) {
  const hex = [...new Uint8Array(await subtle().digest('SHA-256', bytes(spki)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  return hex.replace(/[0-9a-f]/g, (c) => 'abcdefghijklmnop'['0123456789abcdef'.indexOf(c)]);
}
export const idFromSpki = pluginIdFromPublicKey;

/** 秘密鍵から公開鍵(SPKI の DER)とプラグイン ID を求める */
export async function publicKeyFromPpk(ppk) {
  const jwk = await subtle().exportKey('jwk', await importPpk(ppk));
  const pub = await subtle().importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS1', ext: true }, ALG, true, ['verify']);
  const spki = new Uint8Array(await subtle().exportKey('spki', pub));
  return { publicKey: spki, id: await pluginIdFromPublicKey(spki) };
}

/** contents.zip に署名して、プラグインの zip(contents.zip / PUBKEY / SIGNATURE)を作る */
export async function pack(contentsZip, ppk) {
  const data = bytes(contentsZip);
  const key = await importPpk(ppk);
  const signature = new Uint8Array(await subtle().sign(ALG, key, data));
  const { publicKey, id } = await publicKeyFromPpk(ppk);
  return { id, plugin: zipSync({ 'contents.zip': data, PUBKEY: publicKey, SIGNATURE: signature }) };
}

/**
 * ファイル一式からプラグインを作る(contents.zip を作って署名する)。ppk を省くと新しく作る
 * @param {Record<string, Uint8Array|string>} files  "manifest.json" などのパス → 中身
 */
export async function packFiles(files, ppk) {
  const entries = {};
  for (const [p, v] of Object.entries(files)) entries[p.replace(/^\.?\//, '')] = bytes(v);
  if (!entries['manifest.json']) throw new Error('manifest.json がありません');
  const key = ppk || (await generateKey());
  const { id, plugin } = await pack(zipSync(entries, { level: 9 }), key);
  return { id, plugin, ppk: key };
}

/** プラグインの zip の署名を確かめて中身を取り出す。プラグインの形でなければ null */
export async function unpack(pluginZip) {
  const outer = unzipSync(bytes(pluginZip));
  if (!outer['contents.zip']) return null;
  let verified = false;
  if (outer.PUBKEY && outer.SIGNATURE) {
    const pub = await subtle().importKey('spki', outer.PUBKEY, ALG, false, ['verify']);
    verified = await subtle().verify(ALG, pub, outer.SIGNATURE, outer['contents.zip']);
  }
  return {
    contents: unzipSync(outer['contents.zip']),
    contentsZip: outer['contents.zip'],
    verified,
    id: outer.PUBKEY ? await pluginIdFromPublicKey(outer.PUBKEY) : null,
  };
}
