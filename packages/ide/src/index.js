/*
 * kintone Plugin IDE ― kintone のレコードを、そのままプラグインの開発環境にする
 *   1レコード = 1プラグイン。ソースは添付ファイルのフィールドに zip で持つ。
 *
 *   使い方(アプリの「JavaScript / CSSでカスタマイズ」に入れる数行):
 *     (async () => {
 *       const { setup } = await import('https://esm.sh/kintone-plugin-ide@0.9.1');
 *       setup({ installHosts: ['example.cybozu.com'] });
 *     })();
 */
import { CONFIG, configure } from './config.js';
import { openIDE } from './ide/index.js';
import { el } from './util/dom.js';
import { prefetch } from './deps.js';

export { CONFIG, configure, openIDE };
// 画面を使わない部品(自分のツールから使える)
export { buildPlugin, sourceList, readManifest } from './build/build.js';
export { generateKey, pack, packFiles, unpack, idFromSpki, publicKeyFromPpk } from 'kintone-plugin-web-signer';
export { browserPlugin } from 'esbuild-plugin-browser';
export { install, addToApp, deployApp, deployCustomize } from './kintone/plugin.js';

const open = () => openIDE().catch((e) => { console.error(e); alert('IDEを開けませんでした\n' + e.message); });

// 詳細画面のヘッダーに「IDEで開く」を出す。URL に ide=1 があれば自動で開く
function attach() {
  // kintone はレコードを移っても画面を読み直さないことがある。前のレコードの IDE が開いたままなら閉じる
  // (保存していない変更があれば確かめる。下書きはブラウザに残る)
  const stale = window.__kintonePluginIDE;
  if (stale && String(stale.recordId) !== String(kintone.app.record.getId())) Promise.resolve(stale.ide?.close?.()).catch(() => {});
  const space = kintone.app.record.getHeaderMenuSpaceElement();
  if (space && !space.querySelector('.kpi-open')) {
    const b = el('button', { className: 'kpi-open kintoneplugin-button-normal', textContent: 'IDEで開く' });
    b.onclick = open;
    space.append(b);
  }
  if (/[?&#]ide=1\b/.test(location.href) && !document.querySelector('.wik-host, .wik-root')) setTimeout(open, 0);
  else prefetch(); // 開くまでの間に、画面などのファイルを手元に置いておく
}

let registered = false;
/**
 * @param {import('../types/index.d.ts').SetupOptions} [options]
 */
export function setup(options = {}) {
  configure(options);
  window.__openKintonePluginIDE = openIDE;
  if (!registered) {
    registered = true;
    kintone.events.on('app.record.detail.show', (event) => { attach(); return event; });
  }
  // CDN から読むと、詳細画面の表示イベントが先に終わっていることがある。その場合はここで出す
  try { if (kintone.app.record.getId()) attach(); } catch {}
  return { open: openIDE, config: CONFIG };
}
