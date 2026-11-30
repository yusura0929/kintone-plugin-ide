// ターミナル(xterm + xterm-readline)。ログの出力先でもある
import { loadXterm } from '../deps.js';
import { el } from '../util/dom.js';
import { normalize } from '../util/path.js';

const COLOR = { info: '\x1b[90m', ok: '\x1b[32m', warn: '\x1b[33m', error: '\x1b[31m', plain: '' };

export async function setupTerminal(ctx) {
  const { ui } = ctx;
  const { Terminal, FitAddon, Readline, css } = await loadXterm();
  if (!document.getElementById('kpi-xterm-css')) document.head.append(el('link', { id: 'kpi-xterm-css', rel: 'stylesheet', href: css }));
  const term = new Terminal({
    fontSize: 12, fontFamily: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace', cursorBlink: true, convertEol: true, scrollback: 5000,
    theme: { background: '#0e0e0e', foreground: '#dddddd', cursor: '#68d391', selectionBackground: '#2b6cb055' },
  });
  const fit = new FitAddon();
  const rl = new Readline();
  term.loadAddon(fit); term.loadAddon(rl);
  term.open(ui.termEl);
  const ro = new ResizeObserver(() => { try { fit.fit(); } catch {} });
  ro.observe(ui.termEl);

  // "src/foo.ts:12:3" をクリックするとエディタのその行に飛ぶ / "/k/12/" はアプリを開く
  term.registerLinkProvider({
    provideLinks(y, cb) {
      const text = term.buffer.active.getLine(y - 1)?.translateToString(true) || '';
      const links = [];
      for (const m of text.matchAll(/([\w./@-]+\.(?:tsx?|mts|jsx?|mjs|json|css|html|md)):(\d+)(?::(\d+))?|(\/k\/\d+\/)/g)) {
        const x = [...text.slice(0, m.index)].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0) + 1;
        links.push({
          range: { start: { x, y }, end: { x: x + [...m[0]].length - 1, y } }, text: m[0],
          activate: () => (m[4] ? window.open(m[4], '_blank') : ctx.openFile(normalize(m[1]), +m[2], +(m[3] || 1))),
        });
      }
      cb(links);
    },
  });

  const log = ctx.log;
  for (const level of Object.keys(COLOR)) {
    log[level] = (text) => {
      const time = `\x1b[2m${new Date().toLocaleTimeString()}\x1b[0m `;
      rl.println(`${level === 'plain' ? '' : time}${COLOR[level]}${text}\x1b[0m`);
    };
  }

  let alive = true;
  const startRepl = () => (async () => {
    while (alive) {
      const line = await rl.read('\x1b[32m$\x1b[0m ');
      if (!alive) break;
      await ctx.run(() => ctx.command(line));
    }
  })();
  const disposeTerminal = () => { alive = false; ro.disconnect(); term.dispose(); };
  Object.assign(ctx, { term, rl, startRepl, disposeTerminal });
}
