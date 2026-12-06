// ビルドを sandbox の iframe で動かす(親の側)。
// iframe は sandbox="allow-scripts" だけ(別オリジン扱い・kintone のログインは使えない)。
// さらに中の CSP で通信を止めてあるので、中のコードが外と話せるのは、ここに頼むときだけ。
// ここで受ける頼みごとは決めたものだけ(CDN の決まった場所からの取得、npm のパッケージ、決まったモジュール)。
// ビルド係(runner.js)は別に束ねて、コードを文字列で入れる(?bundle: node のビルドでも IDE の中のビルドでも同じ)
import RUNNER from './runner.js?bundle';
import { CONFIG } from '../config.js';
import { fetchVerified, fetchTextVerified, moduleTextVerified } from '../secure/fetch.js';

const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src 'none'; img-src 'none'; style-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
// 中身は小さな起動役だけ。ビルド係のコードは postMessage で渡して blob から読む(HTML に埋めると壊れることがあるため)
const BOOT = "addEventListener('message',function f(e){if(e.source!==parent||!e.data||e.data.kind!=='boot')return;removeEventListener('message',f);import(URL.createObjectURL(new Blob([e.data.code],{type:'text/javascript'}))).catch(function(x){parent.postMessage({kind:'boot-error',error:String(x&&x.message||x)},'*')})});parent.postMessage({kind:'boot-ready'},'*');";
const html = () => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><script>${BOOT}</script>`;

// 版が決まった URL(/pkg@1.2.3/...)は中身が変わらないので、初めて読んだときのハッシュと照合する
const immutable = (u) => /@\d+\.\d+\.\d+(-[\w.]+)?\//.test(u) && !/[\^~*]/.test(decodeURIComponent(u));

let instance = null;
// プロジェクトの記録(kpi-lock.json)。IDE を開いたときに入る。無ければブラウザの記録だけで照合する
let lock = null;
export function setLock(l) { lock = l; }
const lockOpts = () => (lock ? { lookup: (u) => lock.url(u), record: (u, h) => lock.setUrl(u, h) } : {});

/**
 * @param {{ log: { info(t: string): void, warn(t: string): void }, resolvePackage?: (name: string, sub: string) => Promise<{ path: string, text: string } | null> }} hooks
 */
/** 先に起動しておく(IDE を開いて手が空いたとき)。最初のビルド・整形で待たないように */
export function warmSandbox(hooks = {}) {
  return getSandbox(hooks).then((s) => { if (s.reported) return undefined; s.reported = true; return s.readyMs; });
}

export function getSandbox(hooks = {}) {
  instance ??= createSandbox();
  if (hooks.log) instance.hooks.log = hooks.log;
  return instance.ready.then(() => instance);
}

function createSandbox() {
  const self = { hooks: { log: null }, resolvers: new Map(), allowed: new Set() };
  /** sandbox から取ってよいパッケージを足す */
  self.allow = (names) => { for (const n of names) if (n) self.allowed.add(n); };
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px;top:-9999px;visibility:hidden';
  frame.srcdoc = html();
  let seq = 0;
  const calls = new Map();
  let markReady, markFailed;
  const readyP = new Promise((r, j) => { markReady = r; markFailed = j; });
  const allowedOrigins = () => [new URL(CONFIG.CDN.npm).origin];

  const reply = (id, result, error) => frame.contentWindow.postMessage({ kind: 'reply', id, result, error }, '*');
  const requests = {
    async fetch(url) {
      const u = new URL(url);
      if (u.protocol !== 'https:' || !allowedOrigins().includes(u.origin)) throw new Error(`${u.origin} からは読みません`);
      // package.json の依存(と、その依存)のものだけ。中のコードが、ソースを URL に混ぜて外へ出せないように
      const pkg = packageOfPath(u.pathname);
      if (pkg !== true && !self.allowed.has(pkg)) throw new Error(`sandbox からの取得を止めました: ${url}(${pkg || '?'} は package.json の依存にありません。使うなら npm install してください)`);
      if (immutable(url)) return { status: 200, text: await fetchTextVerified(url, lockOpts()) };
      // 版の範囲を含む URL(入口)は覚えずに読む。中身は版が決まった URL の方で照合される
      const res = await fetch(url, { credentials: 'omit' });
      return { status: res.status, text: await res.text() };
    },
    async module({ name, range }) {
      const url = moduleUrl(name, range);
      return moduleTextVerified(url, lockOpts());
    },
    async resolvePackage({ session, name, sub }) {
      if (typeof name !== 'string' || !/^(@[\w.-]+\/)?[\w.-]+$/.test(name)) throw new Error(`パッケージ名が変です: ${name}`);
      if (!self.allowed.has(name)) return null; // 依存に無いものは取ってこない(このあと CDN からの取得も止まる)
      const resolve = self.resolvers.get(session);
      return resolve ? resolve(name, typeof sub === 'string' ? sub : '') : null;
    },
  };

  window.addEventListener('message', async (e) => {
    if (e.source !== frame.contentWindow) return;
    const m = e.data || {};
    if (m.kind === 'boot-ready') return frame.contentWindow.postMessage({ kind: 'boot', code: RUNNER }, '*');
    if (m.kind === 'boot-error') return markFailed(new Error(`ビルド用の sandbox を起動できませんでした: ${m.error}`));
    if (m.kind === 'ready') return markReady();
    if (m.kind === 'log') return void (m.level === 'warn' ? self.hooks.log?.warn(String(m.text)) : self.hooks.log?.info(String(m.text)));
    if (m.kind === 'result') {
      const c = calls.get(m.id);
      if (!c) return;
      calls.delete(m.id);
      return m.error ? c.reject(new Error(m.error)) : c.resolve(m.result);
    }
    if (m.kind === 'rpc') {
      const fn = Object.prototype.hasOwnProperty.call(requests, m.type) && requests[m.type];
      if (!fn) return reply(m.id, undefined, `できない頼みです: ${m.type}`);
      try { reply(m.id, await fn(m.payload)); } catch (err) { reply(m.id, undefined, err.message); }
    }
  });

  self.call = (type, payload, transfer = []) => new Promise((resolve, reject) => {
    const id = ++seq;
    calls.set(id, { resolve, reject });
    frame.contentWindow.postMessage({ kind: 'call', id, type, payload }, '*', transfer);
  });

  // esbuild 本体と wasm は、決めておいたハッシュと照合してから渡す
  self.ready = (async () => {
    const t0 = performance.now();
    document.body.append(frame);
    await Promise.race([readyP, new Promise((_, rej) => setTimeout(() => rej(new Error('ビルド用の sandbox が起動しませんでした(このページの CSP で止められている可能性があります)')), 15000))]);
    const [esbuildText, wasm] = await Promise.all([
      fetchTextVerified(CONFIG.CDN.esbuild, { integrity: CONFIG.INTEGRITY[CONFIG.CDN.esbuild] }),
      fetchVerified(CONFIG.CDN.esbuildWasm, { integrity: CONFIG.INTEGRITY[CONFIG.CDN.esbuildWasm] }),
    ]);
    await self.call('init', { esbuildText, wasm: wasm.slice(0) });
    self.readyMs = Math.round(performance.now() - t0);
  })();
  self.ready.catch(() => { instance = null; frame.remove(); });
  return self;
}

// esm.sh の URL のパスから、パッケージ名を取り出す。"/node/..."(Node の代わり)は誰でも使う共通のものなので true
export function packageOfPath(path) {
  if (/^\/node\//.test(path)) return true;
  const parts = path.replace(/^\//, '').split('/');
  const n = parts[0].startsWith('@') ? 2 : 1;
  if (parts.length < n) return null;
  const last = parts[n - 1];
  const at = last.indexOf('@', 1);
  const name = [...parts.slice(0, n - 1), at > 0 ? last.slice(0, at) : last].join('/');
  return /^(@[\w.-]+\/)?[\w.-]+$/.test(name) ? decodeURIComponent(name) : null;
}

// コンパイラ・検証のモジュールの URL(名前で頼まれて、ここで決める)
function moduleUrl(name, range) {
  if (name === 'validator') return CONFIG.CDN.validator;
  if (name === 'prettier') return CONFIG.CDN.prettier;
  if (name.startsWith('prettier:')) {
    const u = CONFIG.CDN.prettierPlugins[name.slice('prettier:'.length)];
    if (!u) throw new Error(`知らないモジュールです: ${name}`);
    return u;
  }
  const tpl = CONFIG.CDN.compilers[name];
  if (!tpl) throw new Error(`知らないモジュールです: ${name}`);
  if (range && !/^[\w.^~<>=| *-]+$/.test(range)) throw new Error(`版の指定が変です: ${range}`);
  return tpl.replace(':range', range || 'latest');
}
