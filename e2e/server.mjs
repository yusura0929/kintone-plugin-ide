// E2E 用の小さなサーバー。packages/ と e2e/pages/ を配る。
// /tampered/web-ide-kit/dist/... は、ts.worker.js だけ中身を書き換えて返す(改ざんを見抜けるかのテスト)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.ts': 'text/plain' };

export function start(port = 0) {
  const server = http.createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file, tamper = false;
    if (path.startsWith('/pages/')) file = join(root, 'e2e', normalize(path));
    else if (path.startsWith('/packages/')) file = join(root, normalize(path));
    else if (path.startsWith('/tampered/')) { file = join(root, 'packages', normalize(path.slice('/tampered'.length))); tamper = path.endsWith('/ts.worker.js'); }
    if (!file || !file.startsWith(root)) { res.writeHead(404); return res.end(); }
    try {
      let body = await readFile(file);
      if (tamper) body = Buffer.concat([body, Buffer.from('\n//tampered\n')]);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}
