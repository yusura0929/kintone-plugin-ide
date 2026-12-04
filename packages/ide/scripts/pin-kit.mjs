// web-ide-kit の bundle.js のハッシュを、ide の src/config.js に書き込む(kit をビルドしたあとに)。
//   npm run build -w web-ide-kit && node packages/ide/scripts/pin-kit.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const { version } = JSON.parse(readFileSync(join(root, 'packages/web-ide-kit/package.json'), 'utf8'));
const hash = JSON.parse(readFileSync(join(root, 'packages/web-ide-kit/dist/integrity.json'), 'utf8')).files['bundle.js'];
const url = `https://cdn.jsdelivr.net/npm/web-ide-kit@${version}/dist/bundle.js`;
const file = join(root, 'packages/ide/src/config.js');
let src = readFileSync(file, 'utf8');
src = src.replace(/kit: 'https:\/\/cdn\.jsdelivr\.net\/npm\/web-ide-kit@[^/]+\/dist\/bundle\.js'/, `kit: '${url}'`);
src = src.replace(/'https:\/\/cdn\.jsdelivr\.net\/npm\/web-ide-kit@[^/]+\/dist\/bundle\.js': 'sha384-[^']*'/, `'${url}': '${hash}'`);
writeFileSync(file, src);
console.log(`${url}\n${hash}`);
