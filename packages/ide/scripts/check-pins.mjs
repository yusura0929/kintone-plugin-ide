// 公開の前に、src/config.js の INTEGRITY(決めておいたハッシュ)を確かめる。ずれたまま公開すると、IDE が開かなくなるため。
//   node packages/ide/scripts/check-pins.mjs packages/web-ide-kit … kit を公開する前: ビルドした bundle.js と、ide が決めたハッシュが同じか
//   node packages/ide/scripts/check-pins.mjs packages/ide         … ide を公開する前: CDN にあるファイルと、決めたハッシュが同じか
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { CONFIG } from '../src/config.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const sri = (buf) => `sha384-${createHash('sha384').update(buf).digest('base64')}`;
const target = process.argv[2] || '';
let failed = false;
const fail = (msg) => { console.error(`✗ ${msg}`); failed = true; };
const ok = (msg) => console.log(`✓ ${msg}`);

if (target.endsWith('web-ide-kit')) {
  const kitPkg = JSON.parse(readFileSync(join(root, 'packages/web-ide-kit/package.json'), 'utf8'));
  const url = CONFIG.CDN.kit;
  if (!url.includes(`web-ide-kit@${kitPkg.version}/`)) {
    console.log(`ide は web-ide-kit@${kitPkg.version} を使っていない(${url})ので、確かめることはありません`);
  } else {
    const local = sri(readFileSync(join(root, 'packages/web-ide-kit/dist/bundle.js')));
    if (local !== CONFIG.INTEGRITY[url]) fail(`ビルドした bundle.js(${local})が、ide の config.js のハッシュ(${CONFIG.INTEGRITY[url]})と違います。config.js を直してから公開してください`);
    else ok(`bundle.js のハッシュが ide の config.js と同じ: ${local}`);
  }
} else if (target.endsWith('ide')) {
  for (const [url, expected] of Object.entries(CONFIG.INTEGRITY)) {
    let res;
    for (let i = 0; i < 3; i++) {
      res = await fetch(url).catch((e) => ({ ok: false, status: e.message }));
      if (res.ok) break;
      await new Promise((r) => setTimeout(r, 10000)); // 公開した直後は CDN にまだ無いことがある
    }
    if (!res.ok) { fail(`${url} を読めません(${res.status})。web-ide-kit を先に公開したか、少し待ってからやり直してください`); continue; }
    const actual = sri(Buffer.from(await res.arrayBuffer()));
    actual === expected ? ok(url) : fail(`${url} のハッシュが違います(CDN: ${actual} / config.js: ${expected})`);
  }
} else {
  console.log('確かめるものはありません');
}
process.exit(failed ? 1 : 0);
