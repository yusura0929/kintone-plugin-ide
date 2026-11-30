// パッケージング(Web Crypto + fflate)― 公式パッカーとバイト単位で一致することを確認済み
import { zipSync, unzipSync } from 'fflate';
import { b64, unb64 } from '../util/bytes.js';

const ALG = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-1' };
const RSA_ALG = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);
const derLen = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]);
const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const pemBody = (pem) => unb64(pem.replace(/-----[^-]+-----|\s/g, ''));
const toPem = (der, label) => `-----BEGIN ${label}-----\n${b64(der).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;
// .ppk は PKCS#1。Web Crypto は PKCS#8 しか読めないので包む / 剥がす
const p1to8 = (p1) => {
  const body = cat(new Uint8Array([0x02, 0x01, 0x00]), RSA_ALG, cat(new Uint8Array([0x04, ...derLen(p1.length)]), p1));
  return cat(new Uint8Array([0x30, ...derLen(body.length)]), body);
};
const p8to1 = (p8) => {
  let i = 0;
  const len = () => { let l = p8[i++]; if (l & 0x80) { const n = l & 0x7f; l = 0; for (let k = 0; k < n; k++) l = (l << 8) | p8[i++]; } return l; };
  const skip = () => { i++; const l = len(); i += l; };
  i++; len(); skip(); skip(); i++; const l = len();
  return p8.slice(i, i + l);
};

export async function generateKey() {
  const kp = await crypto.subtle.generateKey({ ...ALG, modulusLength: 1024, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
  return toPem(p8to1(new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey))), 'RSA PRIVATE KEY');
}
export async function idFromSpki(spki) {
  const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', spki))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  return hex.replace(/[0-9a-f]/g, (c) => 'abcdefghijklmnop'['0123456789abcdef'.indexOf(c)]);
}
export async function pack(contentsZip, ppk) {
  const key = await crypto.subtle.importKey('pkcs8', p1to8(pemBody(ppk)), ALG, true, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign(ALG, key, contentsZip));
  const jwk = await crypto.subtle.exportKey('jwk', key);
  const pub = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS1', ext: true }, ALG, true, ['verify']);
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pub));
  return { id: await idFromSpki(spki), plugin: zipSync({ 'contents.zip': contentsZip, PUBKEY: spki, SIGNATURE: signature }) };
}
// プラグインzip の署名を検証して中身を取り出す(import 用)。プラグインでなければ null
export async function unpack(pluginZip) {
  const outer = unzipSync(pluginZip);
  if (!outer['contents.zip']) return null;
  let verified = false;
  if (outer.PUBKEY && outer.SIGNATURE) {
    const pub = await crypto.subtle.importKey('spki', outer.PUBKEY, ALG, false, ['verify']);
    verified = await crypto.subtle.verify(ALG, pub, outer.SIGNATURE, outer['contents.zip']);
  }
  return { contents: unzipSync(outer['contents.zip']), verified, id: outer.PUBKEY ? await idFromSpki(outer.PUBKEY) : null };
}
