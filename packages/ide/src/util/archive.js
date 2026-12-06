// 取り込み用のアーカイブ読み取り。zip / .tar / .tar.gz(.tgz)/ .gz を中身で見分ける(書き出しは zip のみ)
import { unzipSync, gunzipSync } from 'fflate';

const dec = new TextDecoder();
const str = (b, from, len) => { const s = b.subarray(from, from + len); const z = s.indexOf(0); return dec.decode(z < 0 ? s : s.subarray(0, z)); };
const oct = (b, from, len) => parseInt(str(b, from, len).trim() || '0', 8) || 0;

const isGzip = (b) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;
const isZip = (b) => b.length > 3 && b[0] === 0x50 && b[1] === 0x4b;
const isTar = (b) => b.length >= 512 && (str(b, 257, 5) === 'ustar' || tarChecksumOk(b));

function tarChecksumOk(b) {
  const want = oct(b, 148, 8);
  if (!want) return false;
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : b[i];
  return sum === want;
}

// PAX の拡張ヘッダ("NN key=value\n" の並び)
function pax(b) {
  const out = {}; const s = dec.decode(b); let i = 0;
  while (i < s.length) {
    const sp = s.indexOf(' ', i); if (sp < 0) break;
    const n = parseInt(s.slice(i, sp), 10); if (!n) break;
    const rec = s.slice(sp + 1, i + n - 1); const eq = rec.indexOf('=');
    if (eq > 0) out[rec.slice(0, eq)] = rec.slice(eq + 1);
    i += n;
  }
  return out;
}

export function untar(b) {
  const out = {};
  let off = 0, longName = null, paxNext = null;
  while (off + 512 <= b.length) {
    const h = b.subarray(off, off + 512);
    if (h.every((x) => x === 0)) break;
    const size = oct(h, 124, 12), type = String.fromCharCode(h[156] || 48);
    const body = b.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === 'L') { longName = str(body, 0, body.length); continue; } // GNU の長い名前
    if (type === 'x') { paxNext = pax(body); continue; }
    if (type === 'g') continue;
    const prefix = str(h, 257, 5) === 'ustar' ? str(h, 345, 155) : '';
    let name = paxNext?.path || longName || (prefix ? `${prefix}/${str(h, 0, 100)}` : str(h, 0, 100));
    longName = null; paxNext = null;
    name = name.replace(/^(\.\/)+/, '');
    if (!name) continue;
    if (type === '5') out[name.endsWith('/') ? name : `${name}/`] = new Uint8Array(0);
    else if (type === '0' || type === '\0' || type === '7') out[name] = body.slice();
    // リンクなどは飛ばす
  }
  return out;
}

/** バイト列を { パス: Uint8Array } にする(フォルダは "dir/" で空の配列)。 */
export function readArchive(bytes, name = '') {
  let b = bytes;
  if (isGzip(b)) {
    b = gunzipSync(b);
    if (!isTar(b)) return { [name.replace(/\.gz$/i, '').split('/').pop() || 'file']: b }; // 1つのファイルを gzip しただけ
  }
  if (isZip(b)) return unzipSync(b);
  if (isTar(b)) return untar(b);
  throw new Error(`${name || 'ファイル'} は zip / tar / tar.gz として読めませんでした`);
}

export const ARCHIVE_ACCEPT = '.zip,.tar,.tgz,.gz,.tar.gz';
export const isArchiveName = (n) => /\.(zip|tar|tgz|tar\.gz)$/i.test(n);

/**
 * フォルダごと固めたもの("my-plugin/manifest.json"、npm pack の "package/..." など)なら、そのフォルダを根にする。
 * manifest.json / customize.json / package.json がある一番浅いフォルダ、なければ全体で1つだけのフォルダ。
 */
export function archiveRoot(paths) {
  const files = paths.filter((p) => !p.endsWith('/') && !p.includes('node_modules/'));
  // 目印のあるフォルダのうち、一番浅いもの(奥のフォルダの manifest.json より、根の package.json を優先する)
  const MARKERS = ['manifest.json', 'customize.json', 'package.json'];
  const dirs = files.filter((p) => MARKERS.includes(p.split('/').pop())).map((p) => p.slice(0, p.lastIndexOf('/') + 1));
  if (dirs.length) return dirs.sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length)[0];
  const tops = new Set(files.map((p) => (p.includes('/') ? p.split('/')[0] + '/' : '')));
  return tops.size === 1 && !tops.has('') ? [...tops][0] : '';
}
