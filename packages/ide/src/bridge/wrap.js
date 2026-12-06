// 反映先(kintone のほかのタブ)で起きたエラーとログを、IDE に届ける中継。
// ビルドした JS を小さな関数で包んで、kintone.events.on の処理と console を差し替える(このファイルの中だけ。ほかのカスタマイズには影響しない)。
// 届け先は同じブラウザの同じ kintone のタブだけ(BroadcastChannel)。外には出ない。IDE が開いていなければ、何も送らない。

// 反映先で動く部分(bridge/runtime.js)。中身を文字列で読み、行頭のコメントを除いて関数の式にする
import RUNTIME_SOURCE from './runtime.js?raw';
const RUNTIME = RUNTIME_SOURCE.replace(/^\s*\/\/.*$/gm, '').replace(/\n{2,}/g, '\n').trim().replace(/;$/, '');

export const CHANNEL = 'kintone-plugin-ide';


/**
 * ビルドした JS を包む。
 * @param {string} code    esbuild の出力(IIFE)
 * @param {object} meta    { project, name, build }
 * @returns {{ code: string, lineOffset: number }}  lineOffset: 前に足した行数(ソースマップをずらす)
 */
export function wrapBundle(code, meta) {
  const head = `(function () { var __kpiBridge = (${RUNTIME})(${JSON.stringify({ ...meta, channel: CHANNEL })});\n(function (kintone, console) {\n`;
  const tail = `\n}).call(this, __kpiBridge.kintone, __kpiBridge.console);\n})();\n`;
  return { code: head + code + tail, lineOffset: (head.match(/\n/g) || []).length };
}

/** ソースマップを lineOffset 行ずらす(前に足した行ぶん、mappings の頭に ; を足す) */
export function shiftSourceMap(mapText, lineOffset) {
  const map = JSON.parse(mapText);
  map.mappings = ';'.repeat(lineOffset) + map.mappings;
  return map;
}

/** ソースマップを、JS の最後に埋め込む(開発用のビルド。ブラウザの開発ツールで元のソースが見える) */
export const inlineSourceMap = (map) => {
  const bytes = new TextEncoder().encode(typeof map === 'string' ? map : JSON.stringify(map));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `//# sourceMappingURL=data:application/json;charset=utf-8;base64,${btoa(bin)}\n`;
};
