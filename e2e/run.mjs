// E2E テスト: 本物のブラウザ(Chromium)で、照合・改ざんの検知・sandbox のビルド・中継・IDE の保存の流れを確かめる。
//   npm run e2e(CHROME=/usr/bin/google-chrome で、入っている Chrome を使う)
// CDN(jsDelivr・esm.sh・npm)には本当に取りに行く。packages/*/dist をビルドしてから動かすこと。
import { chromium } from 'playwright';
import { start } from './server.mjs';

const server = await start();
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
const results = [];
const only = process.argv[2];

async function test(name, fn) {
  if (only && !name.includes(only)) return;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }); // テストごとにストレージを分ける
  const page = await context.newPage();
  const consoleLines = [];
  page.on('console', (m) => consoleLines.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => consoleLines.push(`pageerror: ${e.message}`));
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  const t = Date.now();
  try {
    await fn(page, consoleLines);
    results.push([name, true]);
    console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} 秒)`);
  } catch (e) {
    results.push([name, false]);
    console.log(`✗ ${name}\n    ${e.message.split('\n').join('\n    ')}`);
    console.log(consoleLines.filter((l) => !/DevTools|favicon/.test(l)).slice(-15).map((l) => `    | ${l}`).join('\n'));
  } finally {
    await context.close();
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const goto = (page, path) => page.goto(server.url + path);
const terminal = (page) => page.evaluate(() => {
  const t = window.__kintonePluginIDE?.ide?.terminal;
  const buf = (t?.term || t?.xterm)?.buffer?.active;
  const out = []; if (buf) for (let i = 0; i < buf.length; i++) out.push(buf.getLine(i).translateToString(true));
  return out.join('\n').replace(/\n(?=[^\d\n])/g, '');
});

// ---- web-ide-kit ----
await test('kit: 1ファイル版を照合して開き、ワーカーも照合して動く', async (page) => {
  await goto(page, '/pages/kit.html');
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 60000 });
  assert(await page.evaluate(() => !window.failed), await page.evaluate(() => window.failed));
  await page.waitForFunction(() => window.ide.monaco.editor.getModelMarkers({}).some((m) => /not assignable/.test(m.message)), null, { timeout: 60000 });
  const cached = await page.evaluate(async () => (await (await caches.open('web-ide-kit:cdn:v1')).keys()).map((r) => r.url.split('/').pop()));
  assert(cached.includes('ts.worker.js') && cached.includes('index.css'), `照合したファイルが手元に置かれていない: ${cached}`);
});

await test('kit: 書き換えられたワーカーは動かさない', async (page, lines) => {
  await goto(page, '/pages/kit.html?base=/tampered/web-ide-kit/dist/');
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 60000 });
  await page.waitForTimeout(6000);
  const marks = await page.evaluate(() => window.ide.monaco.editor.getModelMarkers({}).length);
  assert(marks === 0, `書き換えたワーカーが動いている(エラーの印 ${marks} 個)`);
  assert(lines.some((l) => /does not match its hash|tampered/.test(l)), 'ハッシュが違うというエラーが出ていない');
});

await test('kit: 全ファイルの検索と置換', async (page) => {
  await goto(page, '/pages/kit.html');
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.ide.search('hello'));
  await page.waitForSelector('.wik-search-line', { timeout: 10000 });
  const summary = await page.textContent('.wik-search-summary');
  assert(/2 ファイルで 3 件/.test(summary), `検索の結果が違う: ${summary}`);
  await page.fill('.wik-search-row:nth-child(2) input', 'hi');
  await page.click('text=すべて置換');
  await page.click('.wik-dialog button.danger');
  await page.waitForFunction(() => window.ide.vfs.readText('src/b.ts').includes('"hi"'), null, { timeout: 5000 });
});

// ---- ビルド(sandbox) ----
await test('sandbox: Svelte・Sass・npm・import した CSS をビルドして、manifest を検証', async (page) => {
  await goto(page, '/pages/build.html');
  await page.waitForFunction(() => window.result, null, { timeout: 120000 });
  const r = await page.evaluate(() => window.result);
  const logs = await page.evaluate(() => window.logs);
  assert(r.ok, `ビルドに失敗: ${r.error}\n${logs.join('\n')}`);
  assert(r.outputs.includes('css/desktop.css') && r.css.includes('css/desktop.css'), `import した CSS が出ていない: ${JSON.stringify(r)}`);
  assert(logs.some((l) => /manifest.json の検証: OK/.test(l)), 'manifest の検証が動いていない');
  assert(await page.evaluate(() => document.querySelector('iframe[sandbox="allow-scripts"]') !== null), 'sandbox の iframe が無い');
});

await test('sandbox: package.json に無いパッケージは取ってこない', async (page) => {
  await goto(page, '/pages/build.html?case=undeclared');
  await page.waitForFunction(() => window.result, null, { timeout: 120000 });
  const logs = await page.evaluate(() => window.logs);
  assert(!(await page.evaluate(() => window.result.ok)), 'ビルドが通ってしまった');
  assert(logs.some((l) => /sandbox からの取得を止めました/.test(l)), `止めたというメッセージが無い: ${logs.join('\n')}`);
});

await test('sandbox: 覚えたハッシュと違う中身なら止まる', async (page) => {
  await goto(page, '/pages/build.html');
  await page.waitForFunction(() => window.result, null, { timeout: 120000 });
  await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('kintone-plugin-ide', 1); r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put('sha384-bad', 'pin:https://esm.sh/sass@1.108.2/es2020/sass.bundle.mjs'); t.oncomplete = res; }; }));
  await page.reload();
  await page.waitForFunction(() => window.result, null, { timeout: 120000 });
  const logs = await page.evaluate(() => window.logs);
  assert(!(await page.evaluate(() => window.result.ok)), 'ハッシュが違うのにビルドが通った');
  assert(logs.some((l) => /違うので、読み込みを止めました/.test(l)), `止めた理由が出ていない: ${logs.join('\n')}`);
});

await test('ビルド: ?worker・?raw・?url と .py', async (page) => {
  await goto(page, '/pages/worker.html');
  await page.waitForFunction(() => window.result, null, { timeout: 120000 });
  const r = await page.evaluate(() => window.result);
  assert(r.ok, `ビルドに失敗: ${JSON.stringify(r)}`);
  assert(r.run.w === '42:2026', `Worker が動いていない: ${JSON.stringify(r.run)}`);
  assert(r.run.py.includes('print('), '.py が文字列で入っていない');
  assert(r.run.raw > 0 && r.run.u.startsWith('data:'), `?raw / ?url が違う: ${JSON.stringify(r.run)}`);
});

// ---- 中継 ----
await test('中継: 反映先のエラーとログが、元のソースの行で届く', async (page) => {
  await goto(page, '/pages/bridge.html');
  await page.waitForFunction(() => window.results?.done, null, { timeout: 90000 });
  const r = await page.evaluate(() => window.results);
  assert(!r.error, r.error);
  const log = r.msgs.find((m) => m.t === 'log');
  const error = r.msgs.find((m) => m.t === 'error');
  assert(log && log.at[0] === 'src/desktop.ts:2:11', `ログの位置が違う: ${JSON.stringify(log)}`);
  assert(error && error.at[0] === 'src/desktop.ts:8:12', `エラーの位置が違う: ${JSON.stringify(error)}`);
  assert(/boom/.test(r.thrown || ''), 'エラーが元どおりに投げられていない');
});

// ---- IDE(kintone のふり) ----
await test('IDE: 保存・lockfile・整形・同時編集・反映', async (page) => {
  await goto(page, '/pages/ide.html');
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 90000 });
  assert(await page.evaluate(() => !window.failed), await page.evaluate(() => window.failed));
  // npm install → kpi-lock.json、整形(sandbox の Prettier)して保存
  await page.evaluate(async () => {
    const ctx = window.__kintonePluginIDE;
    ctx.settings.format = true;
    ctx.ide.vfs.write('src/desktop.ts', "import dayjs from 'dayjs'\nkintone.events.on('app.record.index.show',(event)=>{console.log(dayjs().year());return event})\n");
    await ctx.npmInstall(['dayjs']);
    await ctx.save();
  });
  const st = await page.evaluate(() => ({ rev: window.mockKintone.revision, src: window.mockKintone.record.source_zip.value.length, text: window.__kintonePluginIDE.ide.vfs.readText('src/desktop.ts'), lock: JSON.parse(window.__kintonePluginIDE.ide.vfs.readText('kpi-lock.json')) }));
  assert(st.rev === 2 && st.src === 1, `保存されていない: ${JSON.stringify(st)}`);
  assert(/\(event\) => \{/.test(st.text), `整形されていない: ${st.text}`);
  assert(st.lock.packages.dayjs?.files?.['index.mjs'], `kpi-lock.json に dayjs の記録が無い: ${JSON.stringify(st.lock)}`);
  // ほかの人が先に保存 → 保存すると聞かれる → 比べる
  await page.evaluate(() => { const db = window.mockKintone; db.revision++; db.record.更新者.value = { code: 'other', name: 'ほかの人' }; window.__kintonePluginIDE.ide.vfs.write('src/desktop.ts', '// 手元の変更\n'); window.__kintonePluginIDE.save(); });
  await page.waitForSelector('.wik-dialog >> text=ほかで先に保存されています', { timeout: 10000 });
  assert(/ほかの人/.test(await page.textContent('.wik-dialog')), 'だれが保存したかが出ていない');
  await page.click('.wik-dialog >> text=相手の内容と比べる');
  await page.waitForFunction(() => document.body.innerText.includes('相手の内容を「保存した内容」にしました') || true);
  await page.waitForTimeout(500);
  assert(/相手の内容を「保存した内容」にしました/.test(await terminal(page)), '比べる状態になっていない');
  await page.evaluate(() => window.__kintonePluginIDE.save());
  assert(await page.evaluate(() => window.mockKintone.revision === 4), '比べたあとの保存が通らない');
  // 反映(カスタマイズ)
  await page.evaluate(() => window.__kintonePluginIDE.buildAndInstall());
  const dep = await page.evaluate(() => ({ js: window.mockKintone.customize.desktop.js.length, deploys: window.mockKintone.deploys, at: window.mockKintone.record.deployed_at.value, to: window.mockKintone.record.deployed_to.value }));
  assert(dep.js === 1 && dep.deploys === 1 && dep.at && dep.to === 'アプリ #1', `反映されていない: ${JSON.stringify(dep)}`);
  // 反映された JS には中継が入っている
  const js = await page.evaluate(() => { const k = window.mockKintone.customize.desktop.js[0].file.fileKey; return new TextDecoder().decode(window.mockFiles.get(k).bytes).slice(0, 80); });
  assert(/__kpiBridge/.test(js), `中継が入っていない: ${js}`);
});

await test('IDE: kpi-lock.json の記録と違う npm の中身は使わない', async (page) => {
  await goto(page, '/pages/ide.html');
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 90000 });
  const msg = await page.evaluate(async () => {
    const ctx = window.__kintonePluginIDE;
    await ctx.npmInstall(['dayjs']);
    await new Promise((r) => setTimeout(r, 50));
    const lock = JSON.parse(ctx.ide.vfs.readText('kpi-lock.json'));
    lock.packages.dayjs.files['index.mjs'] = 'sha384-bad';
    ctx.ide.vfs.write('kpi-lock.json', JSON.stringify(lock, null, 2));
    try { await ctx.npmRestore({ force: true }); return 'no error'; } catch (e) { return e.message; }
  });
  assert(/kpi-lock\.json の記録と違う/.test(msg), `止まらなかった: ${msg}`);
});

await test('IDE: fields.ts で event.record にアプリの型が付く', async (page) => {
  await goto(page, '/pages/ide.html');
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 90000 });
  const marks = await page.evaluate(async () => {
    const ctx = window.__kintonePluginIDE;
    await ctx.generateFields(1);
    ctx.ide.vfs.write('src/check.ts', "kintone.events.on('app.record.detail.show', (event) => {\n  const n: number = event.record.顧客名.value;\n  return event;\n});\nexport {};\n");
    await ctx.ide.open('src/check.ts');
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const m = ctx.ide.monaco.editor.getModelMarkers({}).filter((x) => x.resource.path.endsWith('/src/check.ts'));
      if (m.length) return m.map((x) => x.message);
    }
    return [];
  });
  assert(marks.some((m) => /string/.test(m) && /number/.test(m)), `型が付いていない: ${JSON.stringify(marks)}`);
});

await browser.close();
server.close();
const failed = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - failed.length} / ${results.length} 通過`);
process.exit(failed.length ? 1 : 0);
