// プラグインのアイコンを作る。アイコン集(Iconify)から選ぶ / 文字で作る / 画像を使う。
// 背景の形と色、余白を選んで PNG にする。
import { h, field, input, select, button } from './ui.js';

const ICONIFY = 'https://api.iconify.design';
const SETS = 'material-symbols,mdi,lucide,tabler,ph,fluent,carbon';
const SIZE = 128;

export const DEFAULT_ICON = { mode: 'icon', icon: 'material-symbols:extension', text: 'P', bg: '#3498db', fg: '#ffffff', shape: 'rounded', padding: 22 };

// アイコンの形(JSON)を取って、色を付けた SVG にする(.svg の URL は CORS で読めないことがあるので JSON の API を使う)
const shapes = new Map();
async function iconSvg(id, color) {
  const [set, name] = id.split(':');
  if (!shapes.has(id)) {
    shapes.set(id, fetch(`${ICONIFY}/${set}.json?icons=${encodeURIComponent(name)}`).then((r) => r.json()).then((d) => {
      const icon = d.icons?.[name] || (d.aliases?.[name] && d.icons?.[d.aliases[name].parent]);
      if (!icon) throw new Error(`アイコンが見つかりません: ${id}`);
      return { body: icon.body, w: icon.width || d.width || 24, h: icon.height || d.height || 24 };
    }).catch((e) => { shapes.delete(id); throw e; }));
  }
  const { body, w, h } = await shapes.get(id);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${SIZE}" height="${SIZE}" color="${color}">${body.replace(/currentColor/g, color)}</svg>`;
}

async function loadImage(src) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  return img;
}
function shapePath(ctx, shape) {
  const r = shape === 'circle' ? SIZE / 2 : shape === 'rounded' ? SIZE * 0.22 : 0;
  ctx.beginPath();
  if (shape === 'circle') ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2);
  else ctx.roundRect(0, 0, SIZE, SIZE, r);
}

/** 設定から canvas に描く */
export async function drawIcon(canvas, o) {
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.save();
  if (o.shape !== 'none') { shapePath(ctx, o.shape); ctx.fillStyle = o.bg; ctx.fill(); ctx.clip(); }
  const pad = Math.round((SIZE * o.padding) / 100);
  if (o.mode === 'icon' && o.icon) {
    const svg = await iconSvg(o.icon, o.fg);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try { ctx.drawImage(await loadImage(url), pad, pad, SIZE - pad * 2, SIZE - pad * 2); } finally { URL.revokeObjectURL(url); }
  } else if (o.mode === 'text') {
    const t = [...(o.text || '?')].slice(0, 2).join('');
    ctx.fillStyle = o.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = SIZE - pad * 2;
    ctx.font = `700 ${size}px system-ui, "Hiragino Sans", "Meiryo", sans-serif`;
    while (ctx.measureText(t).width > SIZE - pad * 2 && size > 10) { size -= 4; ctx.font = `700 ${size}px system-ui, "Hiragino Sans", "Meiryo", sans-serif`; }
    ctx.fillText(t, SIZE / 2, SIZE / 2 + size * 0.04);
  } else if (o.mode === 'image' && o.image) {
    const img = await loadImage(o.image);
    const s = Math.min((SIZE - pad * 2) / img.width, (SIZE - pad * 2) / img.height);
    ctx.drawImage(img, (SIZE - img.width * s) / 2, (SIZE - img.height * s) / 2, img.width * s, img.height * s);
  }
  ctx.restore();
}
const toPng = (canvas) => new Promise((resolve) => canvas.toBlob((b) => b.arrayBuffer().then((a) => resolve(new Uint8Array(a))), 'image/png'));

/**
 * アイコンを作る部品。onApply(pngBytes, settings) で使う
 * @param {{ initial?: object, onApply(bytes: Uint8Array, settings: object): void, log: any }} o
 */
export function iconMaker({ initial, onApply, log }) {
  const s = { ...DEFAULT_ICON, ...initial };
  const canvas = h('canvas', { width: SIZE, height: SIZE, style: { width: '96px', height: '96px', borderRadius: '8px', background: 'repeating-conic-gradient(#8884 0 25%, transparent 0 50%) 0 0/12px 12px' } });
  const small = h('canvas', { width: SIZE, height: SIZE, style: { width: '32px', height: '32px' } });
  let timer;
  const redraw = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try { await drawIcon(canvas, s); small.getContext('2d').clearRect(0, 0, SIZE, SIZE); small.getContext('2d').drawImage(canvas, 0, 0); } catch (e) { log?.warn?.(e.message); }
    }, 60);
  };

  // アイコン集
  const results = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, 40px)', gap: '4px', maxHeight: '220px', overflow: 'auto', marginTop: '6px' } });
  const showIcons = (names) => {
    results.replaceChildren(...names.map((n) => {
      const [set, name] = n.split(':');
      return h('button', {
        type: 'button', title: n, className: 'wik-icon-btn', style: { width: '40px', height: '40px', border: n === s.icon ? '1px solid var(--wik-accent)' : '1px solid transparent' },
        onclick: () => { s.icon = n; s.mode = 'icon'; sync(); showIcons(names); },
      }, h('img', { src: `${ICONIFY}/${set}/${name}.svg?color=%23888888`, alt: n, width: 24, height: 24, loading: 'lazy' }));
    }));
  };
  let searchTimer;
  const search = input('', {
    type: 'search', placeholder: '英語で検索(例: calendar, mail, chart, user, check)',
    oninput: () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        const q = search.value.trim();
        if (!q) return;
        try {
          const r = await fetch(`${ICONIFY}/search?query=${encodeURIComponent(q)}&limit=120&prefixes=${SETS}`).then((x) => x.json());
          if (r.icons?.length) showIcons(r.icons); else results.replaceChildren(h('span', { className: 'desc' }, '見つかりませんでした'));
        } catch (e) { results.replaceChildren(h('span', { className: 'err' }, `検索できませんでした: ${e.message}`)); }
      }, 300);
    },
  });
  showIcons(['material-symbols:extension', 'material-symbols:calendar-month', 'material-symbols:mail', 'material-symbols:bar-chart', 'material-symbols:person', 'material-symbols:check-circle',
    'material-symbols:settings', 'material-symbols:search', 'material-symbols:notifications', 'material-symbols:table', 'material-symbols:map', 'material-symbols:print',
    'material-symbols:sync', 'material-symbols:upload', 'material-symbols:download', 'material-symbols:edit', 'material-symbols:link', 'material-symbols:schedule',
    'mdi:robot', 'mdi:calculator', 'mdi:file-document', 'mdi:chart-timeline', 'lucide:sparkles', 'lucide:wand-2']);

  // 文字
  const text = input(s.text, { maxlength: 2, style: { width: '80px' }, oninput: () => { s.text = text.value; s.mode = 'text'; sync(); } });
  // 画像
  const file = h('input', {
    type: 'file', accept: 'image/*',
    onchange: () => {
      const f = file.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { s.image = r.result; s.mode = 'image'; sync(); };
      r.readAsDataURL(f);
    },
  });

  const mode = select([['icon', 'アイコン集から'], ['text', '文字で'], ['image', '画像から']], s.mode, { style: { width: '160px' }, onchange: () => { s.mode = mode.value; sync(); } });
  const bg = h('input', { type: 'color', value: s.bg, oninput: () => { s.bg = bg.value; redraw(); } });
  const fg = h('input', { type: 'color', value: s.fg, oninput: () => { s.fg = fg.value; redraw(); } });
  const shape = select([['rounded', '角丸'], ['circle', '円'], ['square', '四角'], ['none', '背景なし']], s.shape, { style: { width: '120px' }, onchange: () => { s.shape = shape.value; redraw(); } });
  const pad = h('input', { type: 'range', min: 0, max: 40, value: s.padding, oninput: () => { s.padding = Number(pad.value); redraw(); } });
  const swatches = ['#3498db', '#2ecc71', '#e67e22', '#e74c3c', '#9b59b6', '#1abc9c', '#34495e', '#f1c40f', '#ffffff'].map((c) =>
    h('button', { type: 'button', title: c, style: { width: '20px', height: '20px', borderRadius: '4px', border: '1px solid var(--wik-border)', background: c, cursor: 'pointer' }, onclick: () => { s.bg = c; bg.value = c; if (c === '#ffffff' && s.fg === '#ffffff') { s.fg = '#333333'; fg.value = s.fg; } redraw(); } }));

  const iconRow = field('アイコン', 'Iconify のアイコン集(Material Symbols / MDI / Lucide など)', search, results);
  const textRow = field('文字', '2文字まで', text);
  const imageRow = field('画像', 'PNG / JPEG / SVG', file);
  function sync() {
    iconRow.style.display = s.mode === 'icon' ? '' : 'none';
    textRow.style.display = s.mode === 'text' ? '' : 'none';
    imageRow.style.display = s.mode === 'image' ? '' : 'none';
    mode.value = s.mode;
    redraw();
  }
  const apply = button('このアイコンにする', async () => {
    try { await drawIcon(canvas, s); onApply(await toPng(canvas), { ...s, image: undefined }); } catch (e) { log?.error?.(e.message); }
  }, { primary: true });

  const el = h('div', {},
    h('div', { className: 'row', style: { gap: '16px', alignItems: 'center', margin: '8px 0 12px' } }, canvas, h('div', { className: 'row', style: { gap: '6px' } }, small, h('span', { className: 'desc' }, '一覧での見え方')), apply),
    field('作り方', null, mode),
    iconRow, textRow, imageRow,
    field('背景', null, h('div', { className: 'row' }, bg, ...swatches)),
    field('前景(アイコン・文字)', null, fg),
    field('形', null, shape),
    field('余白', null, pad),
  );
  sync();
  return el;
}

/** 名前の頭文字のアイコン(PNG) */
export async function letterIcon(name) {
  const canvas = document.createElement('canvas');
  await drawIcon(canvas, { ...DEFAULT_ICON, mode: 'text', text: [...(name || 'P').trim()][0] || 'P' });
  return toPng(canvas);
}
