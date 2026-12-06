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

await test('kit: 自動 import・import の整理・移動で import を直す', async (page) => {
  await goto(page, '/pages/kit.html');
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  // 別のファイルの export を補完すると、import が足される
  await page.evaluate(async () => {
    const ide = window.ide;
    ide.vfs.write('src/c.ts', 'greet');
    await ide.open('src/c.ts');
    const ed = ide.editor || ide.editors.activeEditor();
    ed.setPosition({ lineNumber: 1, column: 6 }); ed.focus();
  });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const ed = window.ide.editor || window.ide.editors.activeEditor(); ed.trigger('t', 'editor.action.triggerSuggest', {}); });
  await page.waitForSelector('.suggest-widget .monaco-list-row', { timeout: 15000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.suggest-widget .monaco-list-row')].some((r) => /greeting/.test(r.textContent) && /\.\/b/.test(r.textContent)), null, { timeout: 15000 });
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.suggest-widget .monaco-list-row')];
    const i = rows.findIndex((r) => /greeting/.test(r.textContent) && /\.\/b/.test(r.textContent));
    const ed = window.ide.editor || window.ide.editors.activeEditor();
    for (let k = 0; k < i; k++) ed.trigger('t', 'selectNextSuggestion', {});
    ed.trigger('t', 'acceptSelectedSuggestion', {});
  });
  await page.waitForTimeout(800);
  const c = await page.evaluate(() => window.ide.vfs.readText('src/c.ts'));
  assert(/import \{ greeting \} from ['"]\.\/b['"]/.test(c) && /greeting\s*$/.test(c), `import が足されていない: ${JSON.stringify(c)}`);
  // import の整理(使っていない import を消して並べる)
  await page.evaluate(async () => {
    window.ide.vfs.write('src/d.ts', "import { x } from './a';\nimport { greeting } from './b';\nconsole.log(greeting);\n");
    await window.ide.open('src/d.ts');
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => (window.ide.editor || window.ide.editors.activeEditor()).getAction('wik.organizeImports').run());
  await page.waitForTimeout(1000);
  const d = await page.evaluate(() => window.ide.vfs.readText('src/d.ts'));
  assert(!/from '\.\/a'/.test(d) && /from '\.\/b'/.test(d), `import が整理されていない: ${JSON.stringify(d)}`);
  // ファイルを動かすと、それを import している側も直る
  await page.evaluate(async () => { await window.ide.commands.exec('mv src/b.ts src/lib/b.ts'); });
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => window.ide.vfs.readText('src/d.ts'));
  assert(/from '\.\/lib\/b'/.test(after), `移動したのに import が直っていない: ${JSON.stringify(after)}`);
});

await test('kit: 問題の一覧と変更の一覧', async (page) => {
  await goto(page, '/pages/kit.html');
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  await page.waitForFunction(() => window.ide.monaco.editor.getModelMarkers({}).length > 0, null, { timeout: 60000 });
  await page.evaluate(() => window.ide.showProblems());
  await page.waitForSelector('.wik-problem', { timeout: 10000 });
  await page.click('.wik-problem');
  await page.waitForTimeout(300);
  const pos = await page.evaluate(() => (window.ide.editor || window.ide.editors.activeEditor()).getPosition());
  assert(pos.lineNumber === 2, `問題の行に飛んでいない: ${JSON.stringify(pos)}`);
  // 変更: 書き換え・追加 → 一覧に出る → 元に戻す
  await page.evaluate(() => { window.ide.vfs.write('src/b.ts', 'export const greeting = "changed";\n'); window.ide.vfs.write('src/new.ts', 'x'); window.ide.showChanges(); });
  await page.waitForSelector('.wik-change', { timeout: 10000 });
  const badges = await page.$$eval('.wik-change .badge', (els) => els.map((e) => e.textContent).join(''));
  assert(badges.includes('M') && badges.includes('U'), `変更の一覧が違う: ${badges}`);
  await page.click('text=すべて元に戻す');
  await page.click('.wik-dialog button.danger');
  await page.waitForTimeout(500);
  const back = await page.evaluate(() => ({ b: window.ide.vfs.readText('src/b.ts'), n: window.ide.vfs.isFile('src/new.ts'), d: window.ide.dirty().length }));
  assert(back.b.includes('"hello"') && !back.n && back.d === 0, `元に戻っていない: ${JSON.stringify(back)}`);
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

await test('IDE: template params を取ってきて、そのままビルドできる / 書き換えられたものは入れない', async (page) => {
  // 1回目は中身を書き換えて返す → ハッシュが合わないので入れない
  let tamper = true;
  await page.route('**/dist/templates/params.json', async (route) => {
    const res = await route.fetch();
    const body = await res.text();
    await route.fulfill({ response: res, body: tamper ? body.replace('パラメータ管理', 'パラメータ管理X') : body });
  });
  await goto(page, '/pages/ide.html?kind=' + encodeURIComponent('プラグイン'));
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 90000 });
  const r = await page.evaluate(async () => {
    const ctx = window.__kintonePluginIDE;
    ctx.confirm = async () => true;
    const before = ctx.state.sourcePaths().sort().join(',');
    await ctx.ide.commands.exec('template params').catch(() => {});
    return { before, after: ctx.state.sourcePaths().sort().join(',') };
  });
  assert(r.before === r.after, `書き換えられたテンプレートを入れてしまった: ${r.after}`);
  tamper = false;
  const out = await page.evaluate(async () => {
    const ctx = window.__kintonePluginIDE;
    await ctx.ide.commands.exec('template params');
    const files = ctx.state.sourcePaths().sort();
    const r = await ctx.buildOnly({ prod: true });
    return { files, zip: r?.contentsZip?.length ?? 0, name: r?.manifest?.name?.ja };
  });
  assert(out.files.includes('src/form.ts') && out.files.includes('image/icon.png') && !out.files.includes('template.json'), `ファイル: ${out.files.join(',')}`);
  assert(out.zip > 30000 && out.name === 'パラメータ管理', `ビルド結果: ${JSON.stringify(out)}`);
});

await test('IDE: アセット(kintone に添付した zip)だけで開いて、ビルド・整形・テンプレートができる(CDN は遮断)', async (page) => {
  const { execFileSync } = await import('node:child_process');
  const { existsSync, readFileSync } = await import('node:fs');
  const ideDir = new URL('../packages/ide/', import.meta.url).pathname;
  const { version } = JSON.parse(readFileSync(ideDir + 'package.json', 'utf8'));
  const { statSync } = await import('node:fs');
  const packPath = `${ideDir}release/kintone-plugin-ide-assets-${version}.zip`;
  const newest = Math.max(statSync(ideDir + 'dist/kintone-plugin-ide.iife.js').mtimeMs, statSync(ideDir + '../web-ide-kit/dist/bundle.js').mtimeMs);
  if (!existsSync(packPath) || statSync(packPath).mtimeMs < newest) execFileSync('node', ['scripts/pack-assets.mjs', 'release'], { cwd: ideDir, stdio: 'inherit' });
  const blocked = [];
  await page.route(/^https:\/\/(cdn\.jsdelivr\.net|esm\.sh|data\.jsdelivr\.com|registry\.npmjs\.org|api\.iconify\.design)\//, (route) => { blocked.push(route.request().url()); return route.abort(); });
  // 前のテストで手元に置いたもの(Cache Storage・覚えたハッシュ)は使わない
  await goto(page, '/pages/ide.html?kind=' + encodeURIComponent('プラグイン') + '&assets=1');
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 120000 });
  const failed = await page.evaluate(() => window.failed);
  assert(!failed, `開けなかった: ${failed}`);
  const r = await page.evaluate(async () => {
    const ctx = window.__kintonePluginIDE;
    ctx.confirm = async () => true;
    ctx.ide.vfs.write('src/desktop.ts', "const  a = [1,2,3]\nkintone.events.on('app.record.index.show', (e) => { console.log(a); return e; });\n");
    await ctx.ide.commands.exec('format src/desktop.ts');
    const formatted = ctx.ide.vfs.readText('src/desktop.ts');
    const b = await ctx.buildOnly({ prod: true });
    await ctx.ide.commands.exec('template params').catch(() => {});
    return { formatted, zip: b?.contentsZip?.length ?? 0, hasForm: ctx.ide.vfs.isFile('src/form.ts'), css: !!document.getElementById('wik-css'), themeIcon: !!document.querySelector('img[src^="blob:"]') };
  });
  assert(r.formatted.includes('const a = [1, 2, 3];'), `整形されていない: ${r.formatted}`);
  assert(r.zip > 1000, 'ビルドできていない');
  assert(r.hasForm, 'テンプレートを入れられない');
  assert(r.css && r.themeIcon, `画面の CSS / アイコン: ${JSON.stringify(r)}`);
  // 遮断したものは、プロジェクトの npm(テンプレートの kuc)だけ
  const unexpected = blocked.filter((u) => !/esm\.sh\/(kintone-ui-component|lit|@lit)|registry\.npmjs\.org\/(kintone-ui-component|lit)|data\.jsdelivr\.com\/v1\/packages\/npm\/(kintone-ui-component|lit)|cdn\.jsdelivr\.net\/npm\/(kintone-ui-component|lit|@lit)/.test(u));
  assert(!unexpected.length, `CDN を読もうとした: ${unexpected.slice(0, 8).join(' ')}`);
});

await test('IDE: IDE 自体のソース(依存は vendor/ に束ねずに)を IDE の中でビルドし、できた JS で IDE が開いて動く', async (page) => {
  const { execFileSync } = await import('node:child_process');
  const { existsSync, readFileSync, writeFileSync } = await import('node:fs');
  const ideDir = new URL('../packages/ide/', import.meta.url).pathname;
  const { version } = JSON.parse(readFileSync(ideDir + 'package.json', 'utf8'));
  const zipPath = `${ideDir}release/kintone-plugin-ide-src-${version}.zip`;
  execFileSync('node', ['scripts/pack-source.mjs', 'release'], { cwd: ideDir });
  const zipB64 = readFileSync(zipPath).toString('base64');
  // 依存はプロジェクトの中から読むので、esm.sh には行かない
  const blocked = [];
  await page.route(/^https:\/\/esm\.sh\//, (route) => { blocked.push(route.request().url()); return route.abort(); });
  await goto(page, '/pages/ide.html');
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 90000 });
  const built = await page.evaluate(async (b64) => {
    const ctx = window.__kintonePluginIDE;
    ctx.settings.bridge = false;
    ctx.confirm = async () => true;
    // 本物の取り込み(ドラッグ&ドロップ)で入れる。根の判定(奥の templates/params/manifest.json に引っ張られない)も確かめる
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'kintone-plugin-ide-src.zip', { type: 'application/zip' }));
    document.elementFromPoint(600, 400).dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    for (let i = 0; i < 100 && !ctx.ide.vfs.isFile('vendor/fflate/package.json'); i++) await new Promise((r) => setTimeout(r, 100));
    if (!ctx.ide.vfs.isFile('src/sandbox/runner.js')) throw new Error('取り込めていない: ' + ctx.state.sourcePaths().slice(0, 8).join(','));
    if (ctx.ide.vfs.isFile('src/desktop.ts')) ctx.ide.vfs.remove('src/desktop.ts');
    // テストの入口: 画面の部品はこのテスト用のサーバーから
    ctx.ide.vfs.write('src/desktop.js', "import { setup } from './index.js';\nwindow.__selfBuilt = true;\nconst { kit, integrity } = window.__kitForSelf;\nsetup({ installHosts: [location.hostname], cdn: { kit }, integrity: { [kit]: integrity } });\n");
    const r = await ctx.buildOnly({ prod: true });
    return new TextDecoder().decode(r.outputs.get('desktop.js'));
  }, zipB64);
  assert(built.length > 100000, `出力が小さすぎる: ${built.length}`);
  assert(!blocked.length, `esm.sh を読もうとした: ${blocked.slice(0, 3).join(' ')}`);
  writeFileSync(`${ideDir}release/self-desktop.js`, built);
  // ビルドした IDE で開いて、その IDE でもビルドする
  const p2 = await (await page.context().browser().newContext({ viewport: { width: 1280, height: 800 } })).newPage(); // 1つ目の下書きが残らない別の保存領域
  await p2.goto(server.url + '/pages/ide.html?self=/packages/ide/release/self-desktop.js');
  await p2.waitForFunction(() => window.ready || window.failed, null, { timeout: 90000 });
  const r2 = await p2.evaluate(async () => {
    if (window.failed) return { failed: window.failed };
    const ctx = window.__kintonePluginIDE;
    const b = await ctx.buildOnly({ prod: true });
    return { self: !!window.__selfBuilt, out: b.outputs.size };
  });
  assert(!r2.failed && r2.self && r2.out >= 1, `ビルドした IDE: ${JSON.stringify(r2)}`);
});

await browser.close();
server.close();
const failed = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - failed.length} / ${results.length} 通過`);
process.exit(failed.length ? 1 : 0);
