// ソースマップで、ビルドした JS の位置(行・列)を元のソースの位置に戻す(VLQ の mappings を読む)
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VAL = Object.fromEntries([...B64].map((c, i) => [c, i]));

function decodeVlq(str, pos) {
  const out = [];
  let value = 0, shift = 0;
  for (let i = pos.i; i < str.length; i++) {
    const c = str[i];
    if (c === ',' || c === ';') { pos.i = i; return out; }
    const d = VAL[c];
    if (d === undefined) continue;
    value += (d & 31) << shift;
    if (d & 32) { shift += 5; continue; }
    out.push(value & 1 ? -(value >>> 1) : value >>> 1);
    value = 0; shift = 0;
  }
  pos.i = str.length;
  return out;
}

/** map(JSON のオブジェクト)から、位置を引く関数を作る。line は 1 から、column も 1 から */
export function createConsumer(map) {
  const lines = []; // 生成側の行ごとに [genCol, srcIdx, srcLine, srcCol]
  let srcIdx = 0, srcLine = 0, srcCol = 0;
  let line = [];
  const s = map.mappings || '';
  const pos = { i: 0 };
  let genCol = 0;
  while (pos.i < s.length) {
    const c = s[pos.i];
    if (c === ';') { lines.push(line); line = []; genCol = 0; pos.i++; continue; }
    if (c === ',') { pos.i++; continue; }
    const seg = decodeVlq(s, pos);
    if (!seg.length) continue;
    genCol += seg[0];
    if (seg.length >= 4) {
      srcIdx += seg[1]; srcLine += seg[2]; srcCol += seg[3];
      line.push([genCol, srcIdx, srcLine, srcCol]);
    }
  }
  lines.push(line);
  const sources = (map.sources || []).map(normalizeSource);
  return function lookup(lineNo, column) {
    const segs = lines[lineNo - 1];
    if (!segs || !segs.length) return null;
    const col = column - 1;
    // col 以下で一番近い区切り
    let lo = 0, hi = segs.length - 1, best = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (segs[mid][0] <= col) { best = mid; lo = mid + 1; } else hi = mid - 1; }
    const seg = segs[best < 0 ? 0 : best];
    return { source: sources[seg[1]], line: seg[2] + 1, column: seg[3] + 1 };
  };
}

// esbuild の sources は出力先からの相対("../src/desktop.ts")や名前空間付き("vfs:src/x.ts")になる
export function normalizeSource(s) {
  if (!s) return s;
  if (/^https?:\/\//.test(s)) return s;
  return s.replace(/^[\w-]+:(?!\/\/)/, '').replace(/^(\.\.\/)+/, '').replace(/^\.\//, '').replace(/^\/+/, '');
}

/** スタック(Chrome / Firefox / Safari)から、URL・行・列を取り出す */
export function parseStack(stack) {
  const frames = [];
  for (const line of String(stack || '').split('\n')) {
    const m = /(?:\(|@|\s|^)((?:https?|blob):[^\s()]+?):(\d+):(\d+)\)?\s*$/.exec(line.trim());
    if (m) frames.push({ url: m[1], line: +m[2], column: +m[3], fn: (/^\s*at\s+([^\s(]+)\s+\(/.exec(line) || /^([^@\s]+)@/.exec(line.trim()) || [])[1] || '' });
  }
  return frames;
}
