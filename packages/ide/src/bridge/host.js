// IDE の側の中継: 反映先のタブから届いたエラーとログを、元のソースの位置に戻してターミナルに出す。
// 反映したあとは、反映先のタブに「再読み込みして」と頼む(入力中の画面は除く)。
import { CHANNEL } from './wrap.js';
import { createConsumer, parseStack } from './sourcemap.js';
import { idbGet, idbSet, idbDel } from '../util/idb.js';

const MAPS_KEY = 'bridge:maps';
const KEEP_MAPS = 40;

export function setupBridge(ctx) {
  const project = `kpi:${ctx.appId}:${ctx.recordId}`;
  const log = () => ctx.log;
  let ch = null;
  try { ch = new BroadcastChannel(CHANNEL); } catch { /* 古いブラウザ */ }

  // ビルドごとのソースマップ(ブラウザに残す。新しい方から KEEP_MAPS 個)
  const consumers = new Map();
  async function saveMap(build, map) {
    await idbSet(`map:${build}`, map);
    consumers.delete(build);
    const list = ((await idbGet(MAPS_KEY)) || []).filter((b) => b !== build);
    list.unshift(build);
    for (const old of list.splice(KEEP_MAPS)) await idbDel(`map:${old}`);
    await idbSet(MAPS_KEY, list);
  }
  const consumerFor = (build) => {
    if (!consumers.has(build)) consumers.set(build, idbGet(`map:${build}`).then((m) => (m ? createConsumer(m) : null)).catch(() => null));
    return consumers.get(build);
  };
  const isProjectFile = (s) => s && !/^https?:\/\//.test(s) && !s.startsWith('node_modules/');

  // スタックの位置を元のソースに戻す。このビルドの JS の行だけを見る
  async function locate(m) {
    const frames = parseStack(m.data?.stack).filter((f) => !m.src || f.url === m.src);
    const lookup = await consumerFor(m.build);
    if (!lookup) return { at: null, frames: [] };
    const mapped = [];
    for (const f of frames) {
      const p = lookup(f.line, f.column);
      if (p && p.source) mapped.push({ ...p, fn: f.fn });
    }
    return { at: mapped.find((p) => isProjectFile(p.source)) || mapped[0] || null, frames: mapped };
  }
  const where = (url) => {
    try {
      const u = new URL(url);
      const app = /^\/k\/(?:guest\/\d+\/)?(\d+)\//.exec(u.pathname)?.[1];
      return app ? `反映先 #${app}` : `反映先 ${u.pathname}`;
    } catch { return '反映先'; }
  };
  const pos = (p) => (p ? `${p.source}:${p.line}:${p.column}` : '');

  async function onMessage(m) {
    if (m.t === 'hello') return announce();
    if (m.t === 'reloading') return log().info(`${where(m.url)} のタブを再読み込みしました`);
    if (m.t === 'reload-skipped') return log().warn(`${where(m.url)} は入力中の画面なので、再読み込みしませんでした(保存してから開き直すと新しい版になります)`);
    if (ctx.settings.bridge === false) return;
    if (m.t === 'error') {
      const { at, frames } = await locate(m);
      log().error(`[${where(m.url)}] ${m.data?.message || 'エラー'}${at ? `  ${pos(at)}` : ''}${m.data?.where && !/^(window|promise)$/.test(m.data.where) ? `(${m.data.where} の処理)` : ''}`);
      for (const f of frames.filter((x) => isProjectFile(x.source)).slice(1, 4)) log().plain(`    at ${f.fn ? `${f.fn} ` : ''}${pos(f)}`);
      return;
    }
    if (m.t === 'log') {
      const { at } = await locate(m);
      const lv = m.data?.level;
      const out = lv === 'error' ? log().error : lv === 'warn' ? log().warn : log().plain;
      out(`[${where(m.url)}] ${m.data?.text ?? ''}${at && isProjectFile(at.source) ? `  ${pos(at)}` : ''}`);
    }
  }

  const announce = () => { try { ch?.postMessage({ t: 'ide', project }); } catch { /* */ } };
  if (ch) {
    ch.onmessage = (e) => { const m = e.data || {}; if (m.project === project) onMessage(m).catch((err) => console.warn('[IDE bridge]', err)); };
    announce();
    const timer = setInterval(() => { if (!ctx.ide?.root?.isConnected) { clearInterval(timer); ch.close(); return; } announce(); }, 10000);
  }

  ctx.bridge = {
    project,
    saveMap,
    /** 反映したあと: 反映先のタブに再読み込みを頼む */
    reload() { try { ch?.postMessage({ t: 'reload', project }); } catch { /* */ } },
  };
}
