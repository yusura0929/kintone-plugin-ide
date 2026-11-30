// Terminal (xterm + readline). It is not a shell: it runs the commands registered with ide.commands.
import '@xterm/xterm/css/xterm.css';
// It is also where ide.log writes.
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { Readline } from 'xterm-readline';

const COLOR = { info: '\x1b[90m', ok: '\x1b[32m', warn: '\x1b[33m', error: '\x1b[31m', plain: '' };
export const parseArgs = (line) => {
  const all = (line.trim().match(/"[^"]*"|'[^']*'|\S+/g) || []).map((a) => a.replace(/^(["'])(.*)\1$/, '$2'));
  return { all, args: all.filter((a) => !a.startsWith('--')), flags: all.filter((a) => a.startsWith('--')) };
};

export function createTerminal(container, { onLink, prompt = '\x1b[32m$\x1b[0m ' } = {}) {
  const term = new Terminal({
    fontSize: 12, fontFamily: 'ui-monospace,"Cascadia Code",SFMono-Regular,Menlo,Consolas,monospace', cursorBlink: true, convertEol: true, scrollback: 5000,
    theme: { background: '#1f1f1f', foreground: '#cccccc', cursor: '#aeafad', selectionBackground: '#264f78' },
  });
  const fit = new FitAddon();
  const rl = new Readline();
  term.loadAddon(fit); term.loadAddon(rl);
  term.open(container);
  const ro = new ResizeObserver(() => { try { fit.fit(); } catch {} });
  ro.observe(container);

  // "src/foo.ts:12:3" → open the file at that line
  term.registerLinkProvider({
    provideLinks(y, cb) {
      const text = term.buffer.active.getLine(y - 1)?.translateToString(true) || '';
      const links = [];
      for (const m of text.matchAll(/([\w./@-]+\.[a-z]{1,6}):(\d+)(?::(\d+))?|(https?:\/\/\S+|\/k\/\d+\/)/g)) {
        const x = [...text.slice(0, m.index)].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0) + 1;
        links.push({
          range: { start: { x, y }, end: { x: x + [...m[0]].length - 1, y } }, text: m[0],
          activate: () => (m[4] ? window.open(m[4], '_blank') : onLink?.(m[1], +m[2], +(m[3] || 1))),
        });
      }
      cb(links);
    },
  });

  const log = {};
  for (const level of Object.keys(COLOR)) {
    log[level] = (text) => {
      const time = level === 'plain' ? '' : `\x1b[2m${new Date().toLocaleTimeString()}\x1b[0m `;
      const out = String(text).split('\n').map((line) => `${time}${COLOR[level]}${line}\x1b[0m`).join('\r\n');
      // while the prompt is waiting for input: clear it, print, and draw it again under the text
      if (rl.activeRead && rl.state?.layout) {
        const L = rl.state.layout;
        if (L.cursor.row) term.write(`\x1b[${L.cursor.row}A`);
        term.write(`\r\x1b[J${out}\r\n`);
        L.cursor.row = L.cursor.col = L.end.row = L.end.col = 0;
        rl.state.refresh();
      }
      else rl.println(out);
    };
  }
  let alive = true;
  function repl(exec) {
    (async () => {
      while (alive) {
        const line = await rl.read(prompt);
        if (!alive) break;
        try { await exec(line); } catch (e) { log.error(e.message || String(e)); }
      }
    })();
  }
  return {
    term, log, repl,
    focus: () => term.focus(),
    clear: () => term.clear(),
    type: (text) => { term.focus(); rl.print?.(text); },
    dispose: () => { alive = false; ro.disconnect(); term.dispose(); },
  };
}
