// プラグイン開発の画面(タブで開くフォーム)
//   - プラグインの設定: 名前・説明・バージョン・アイコン・反映先・設定画面の項目・型の生成
//   - 新しいプラグイン: 名前とテンプレートを選んで作る
import { h, field, input, select, button } from './ui.js';
import { iconMaker, DEFAULT_ICON } from './icon.js';
import { CUSTOMIZE_JSON, readCustomize } from '../build/build.js';
import { ITEM_TYPES, SCHEMA_PATH, normalizeSchema, generateConfigFiles, applyConfigToManifest } from './configgen.js';
import { fetchFields, fieldsTs, listFields, fieldsSignature, readFieldsHeader } from './fields.js';

const LANGS = [['ja', '日本語'], ['en', '英語'], ['zh', '中国語(簡体)'], ['zh-TW', '中国語(繁体)'], ['es', 'スペイン語']];
const FIELD_TYPES = ['SINGLE_LINE_TEXT', 'MULTI_LINE_TEXT', 'RICH_TEXT', 'NUMBER', 'CALC', 'DATE', 'TIME', 'DATETIME', 'LINK', 'DROP_DOWN', 'RADIO_BUTTON', 'CHECK_BOX', 'MULTI_SELECT', 'USER_SELECT', 'ORGANIZATION_SELECT', 'GROUP_SELECT', 'FILE', 'RECORD_NUMBER', 'SUBTABLE'];
const json = (o) => JSON.stringify(o, null, 2) + '\n';
const link = (href, text) => h('a', { href, target: '_blank', style: { color: 'var(--wik-accent)' } }, text);

export function setupPluginViews(ctx) {
  const { ide } = ctx;
  const { vfs, log } = ide;
  const readJson = (p, fallback) => { try { return JSON.parse(vfs.readText(p)); } catch { return fallback; } };
  const iconUrl = () => {
    const m = readJson('manifest.json', {});
    const v = m.icon && vfs.read(m.icon);
    return v instanceof Uint8Array ? URL.createObjectURL(new Blob([v], { type: 'image/png' })) : null;
  };

  // ---------------- プラグインの設定 ----------------
  function openSettings() {
    if (ctx.kind() === 'customize') ide.openView({ id: 'customize-settings', title: 'カスタマイズの設定', render: renderCustomize });
    else ide.openView({ id: 'plugin-settings', title: 'プラグインの設定', render: renderSettings });
  }
  // 反映先のアプリ(プラグインもカスタマイズも)
  function targetAppField(hint) {
    const a = ctx.targetApp();
    const app = input(String(a || ''), { type: 'number', style: { width: '120px' }, placeholder: 'アプリID(任意)' });
    const pid = ctx.pluginIdValue();
    return field('反映先のアプリ', hint, h('div', { className: 'row' }, app, button('保存', () => ide.run(() => ctx.setTargetApp(app.value)))),
      h('div', { className: 'row', style: { marginTop: '6px' } },
        a ? link(`/k/${a}/`, 'アプリを開く') : null,
        a ? link(`/k/admin/app/flow?app=${a}`, 'アプリの設定を開く') : null,
        a && pid && ctx.kind() === 'plugin' ? link(`/k/admin/app/${a}/plugin/config?pluginId=${pid}`, 'プラグインの設定画面を開く') : null));
  }
  function renderSettings(root) {
    let lastManifest = null, lastSchema = null;
    const urls = [];
    const draw = () => {
      for (const u of urls.splice(0)) URL.revokeObjectURL(u);
      const m = readJson('manifest.json', null);
      lastManifest = vfs.readText('manifest.json');
      lastSchema = vfs.readText(SCHEMA_PATH) ?? null;
      if (!m) {
        root.replaceChildren(h('div', { className: 'wik-form' }, h('h2', {}, 'プラグインの設定'), h('p', { className: 'err' }, 'manifest.json が無いか、JSON として読めません'),
        ));
        return;
      }
      const save = (fn) => {
        const cur = readJson('manifest.json', m);
        fn(cur);
        const text = json(cur);
        lastManifest = text;
        vfs.write('manifest.json', text);
      };
      const lang = (key, label, hint, multi) => LANGS.map(([code, name], i) => field(i === 0 ? label : '', i === 0 ? hint : null,
        h('div', { className: 'row' }, h('span', { style: { width: '120px', color: 'var(--wik-muted)', fontSize: '12px' } }, name),
          (multi ? h('textarea', { rows: 2, value: m[key]?.[code] ?? '' }) : input(m[key]?.[code] ?? '')),
        )));
      const bind = (rows, key) => rows.forEach((row, i) => {
        const el = row.querySelector('input,textarea');
        el.addEventListener('change', () => save((cur) => {
          const code = LANGS[i][0];
          cur[key] = { ...(cur[key] || {}) };
          if (el.value.trim()) cur[key][code] = el.value.trim(); else delete cur[key][code];
          if (!Object.keys(cur[key]).length) delete cur[key];
        }));
      });
      const names = lang('name', '名前', '日本語か英語のどちらかは必須。一覧にはブラウザの言語のものが出る');
      const descs = lang('description', '説明', null, true);
      const homes = lang('homepage_url', 'ホームページ', 'URL(任意)');
      bind(names, 'name'); bind(descs, 'description'); bind(homes, 'homepage_url');

      const ver = input(String(m.version ?? ''), { style: { width: '120px' }, onchange: () => save((c) => { c.version = /^\d+$/.test(ver.value) ? Number(ver.value) : ver.value; }) });
      const bump = (k) => button(k, () => { ctx.bumpVersion(k); draw(); });

      // アイコン
      const iconSrc = iconUrl();
      if (iconSrc) urls.push(iconSrc);
      const preview = h('img', { src: iconSrc || '', alt: '', style: { width: '56px', height: '56px', borderRadius: '8px', background: 'var(--wik-side)', border: '1px solid var(--wik-border)' } });
      const makerBox = h('div', { style: { display: 'none', marginTop: '8px', padding: '4px 16px', border: '1px solid var(--wik-border)', borderRadius: '8px' } });
      const openMaker = button('アイコンを作る…', () => {
        if (makerBox.style.display === 'none') {
          makerBox.replaceChildren(iconMaker({
            initial: readJson('.plugin-icon.json', DEFAULT_ICON), log,
            onApply: (bytes, settings) => {
              const path = readJson('manifest.json', {}).icon || 'image/icon.png';
              vfs.batch(() => {
                vfs.write(path, bytes);
                vfs.write('.plugin-icon.json', json(settings));
              });
              save((c) => { c.icon = path; });
              const u = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
              urls.push(u);
              preview.src = u;
              log.ok(`アイコンを ${path} に作りました(128×128 PNG)`);
            },
          }));
          makerBox.style.display = '';
        } else makerBox.style.display = 'none';
      });

      // ファイル
      const list = (where, kind) => {
        const ta = h('textarea', { rows: 2, value: (m[where]?.[kind] || []).join('\n'), style: { fontFamily: 'ui-monospace, monospace', fontSize: '12px' } });
        ta.addEventListener('change', () => save((c) => {
          const v = ta.value.split('\n').map((s) => s.trim()).filter(Boolean);
          c[where] = { ...(c[where] || {}), [kind]: v };
          if (!c[where].js?.length && !c[where].css?.length && where === 'mobile') delete c.mobile;
        }));
        return ta;
      };

      root.replaceChildren(h('div', { className: 'wik-form' },
        h('h2', {}, 'プラグインの設定'),
        h('p', { className: 'desc' }, 'ここで変えると manifest.json に入ります(レコードへの保存は Ctrl/Cmd+S)'),
        h('h3', {}, '基本'),
        ...names, ...descs,
        field('バージョン', '整数か x.y.z', h('div', { className: 'row' }, ver, bump('patch'), bump('minor'), bump('major'))),
        ...homes,
        h('h3', {}, 'アイコン'),
        field('アイコン', `${m.icon || '(未設定)'}・一覧では 56×56 くらいで出る`, h('div', { className: 'row' }, preview, openMaker), makerBox),
        h('h3', {}, '反映'),
        targetAppField('インストールしたあと、このアプリに追加して更新する'),
        h('h3', {}, '設定画面'),
        schemaEditor(m, save),
        h('h3', {}, '型'),
        field('フィールドの型', '反映先のアプリのフォームから src/fields.ts を作る(レコードの型とフィールドコードの定数)',
          h('div', { className: 'row' }, button('作る / 作り直す', () => ide.run(() => ctx.generateFields())), h('span', { className: 'desc', style: { margin: 0 } }, 'import { FIELDS, type AppRecord } from \'./fields\''))),
        h('h3', {}, 'ファイル(manifest の desktop / mobile)'),
        field('PC の JS', '1行に1つ。URL も書ける', list('desktop', 'js')),
        field('PC の CSS', null, list('desktop', 'css')),
        field('モバイルの JS', null, list('mobile', 'js')),
        field('モバイルの CSS', null, list('mobile', 'css')),
      ));
    };

    // 設定項目の表
    function schemaEditor(m, save) {
      const schema = normalizeSchema(readJson(SCHEMA_PATH, { items: [] }));
      const enabled = !!m.config;
      const box = h('div', {});
      const write = () => {
        const text = json(schema);
        lastSchema = text;
        vfs.write(SCHEMA_PATH, text);
      };
      const regenerate = () => {
        const files = new Map([...vfs.walk()].map(([p, v]) => [p, typeof v === 'string' ? v : undefined]));
        const { written, skipped } = generateConfigFiles(schema, files);
        vfs.batch(() => { for (const [p, t] of written) vfs.write(p, t); });
        save((c) => applyConfigToManifest(c, schema));
        if (written.length) log.ok(`設定画面を作りました: ${written.map(([p]) => p).join(', ')}`);
        if (skipped.length) log.warn(`手で直してあるので作り直しませんでした: ${skipped.join(', ')}(作り直すなら、そのファイルを消してから)`);
        if (!written.length && !skipped.length) log.info('設定画面は最新です');
      };
      const table = () => {
        const rows = schema.items.map((it, i) => {
          const upd = (k, v) => { it[k] = v; write(); };
          const type = select(ITEM_TYPES, it.type, { onchange: () => { upd('type', type.value); draw2(); } });
          const extra = it.type === 'select'
            ? input((it.options || []).join(', '), { placeholder: '選択肢(カンマ区切り)', onchange: (e) => upd('options', e.target.value.split(',').map((s) => s.trim()).filter(Boolean)) })
            : it.type === 'field' || it.type === 'fields'
              ? select([['', 'すべてのフィールド'], ...FIELD_TYPES.map((t) => [t, t])], (it.fieldTypes || [])[0] || '', { onchange: (e) => upd('fieldTypes', e.target.value ? [e.target.value] : []) })
              : input(it.default ?? '', { placeholder: '既定値', onchange: (e) => upd('default', it.type === 'number' ? Number(e.target.value) : it.type === 'checkbox' ? e.target.value === 'true' : e.target.value) });
          return h('tr', {},
            h('td', {}, input(it.key, { style: { width: '120px' }, onchange: (e) => { if (/^[A-Za-z_]\w*$/.test(e.target.value)) upd('key', e.target.value); else { log.warn('キーは英数字と _ だけ(先頭は数字以外)'); e.target.value = it.key; } } })),
            h('td', {}, input(it.label, { onchange: (e) => upd('label', e.target.value) })),
            h('td', {}, type),
            h('td', {}, extra),
            h('td', { style: { textAlign: 'center' } }, h('input', { type: 'checkbox', checked: !!it.required, onchange: (e) => upd('required', e.target.checked) })),
            h('td', {}, input(it.help || '', { placeholder: '説明', onchange: (e) => upd('help', e.target.value) })),
            h('td', { style: { whiteSpace: 'nowrap' } },
              h('button', { type: 'button', className: 'wik-icon-btn', title: '上へ', onclick: () => { if (i) { schema.items.splice(i - 1, 0, schema.items.splice(i, 1)[0]); write(); draw2(); } } }, '↑'),
              h('button', { type: 'button', className: 'wik-icon-btn', title: '削除', onclick: () => { schema.items.splice(i, 1); write(); draw2(); } }, '×')));
        });
        return h('table', {}, h('tr', {}, ...['キー', 'ラベル', '種類', '選択肢 / 既定値', '必須', '説明', ''].map((t) => h('th', {}, t))), ...rows);
      };
      const draw2 = () => {
        box.replaceChildren(
          table(),
          h('div', { className: 'row', style: { marginTop: '8px' } },
            button('項目を追加', () => { let n = schema.items.length + 1; while (schema.items.some((i) => i.key === `item${n}`)) n++; schema.items.push({ key: `item${n}`, label: `項目${n}`, type: 'text' }); write(); draw2(); }),
            button('設定画面を作り直す', () => regenerate(), { primary: true }),
            h('span', { className: 'desc', style: { margin: 0 } }, 'デスクトップ側では: import { loadSettings } from \'./settings\'; const s = loadSettings(kintone.$PLUGIN_ID);')));
      };
      const toggle = h('input', {
        type: 'checkbox', checked: enabled,
        onchange: () => {
          if (toggle.checked) {
            if (!schema.items.length) schema.items.push({ key: 'message', label: '表示する文言', type: 'text', required: true });
            write(); regenerate();
          } else save((c) => { delete c.config; });
          draw();
        },
      });
      if (enabled) draw2();
      return h('div', {},
        field('設定画面を使う', 'アプリの管理者が、アプリごとにプラグインの設定を変えられる画面', h('label', { className: 'row' }, toggle, '使う')),
        enabled ? field('設定項目', 'ここに並べた項目で設定画面ができる。src/settings.ts に型も作る', box) : null);
    }

    draw();
    // ほかで manifest.json / config.schema.json が変わったら描き直す(自分で書いた分は無視)
    const off = vfs.onChange((changes) => {
      if (changes.some((c) => (c.path === 'manifest.json' && vfs.readText('manifest.json') !== lastManifest) || (c.path === SCHEMA_PATH && (vfs.readText(SCHEMA_PATH) ?? null) !== lastSchema))) {
        if (!root.contains(root.ownerDocument.activeElement) && !root.getRootNode().activeElement?.closest?.('.wik-view')) draw();
      }
    });
    return () => { off(); for (const u of urls) URL.revokeObjectURL(u); };
  }

  // ---------------- カスタマイズの設定 ----------------
  function renderCustomize(root) {
    let last = null;
    const draw = () => {
      let cfg;
      try { cfg = readCustomize({ has: (p) => vfs.isFile(p), get: (p) => vfs.readText(p) }); } catch (e) {
        root.replaceChildren(h('div', { className: 'wik-form' }, h('h2', {}, 'カスタマイズの設定'), h('p', { className: 'err' }, e.message)));
        return;
      }
      last = vfs.readText(CUSTOMIZE_JSON) ?? null;
      const save = () => { const t = json(cfg); last = t; vfs.write(CUSTOMIZE_JSON, t); };
      const list = (where, kind, hint) => {
        const ta = h('textarea', { rows: 3, value: cfg[where][kind].join('\n'), style: { fontFamily: 'ui-monospace, monospace', fontSize: '12px' } });
        ta.addEventListener('change', () => { cfg[where][kind] = ta.value.split('\n').map((x) => x.trim()).filter(Boolean); save(); });
        return field(`${where === 'desktop' ? 'PC' : 'モバイル'}の ${kind.toUpperCase()}`, hint, ta);
      };
      root.replaceChildren(h('div', { className: 'wik-form' },
        h('h2', {}, 'カスタマイズの設定'),
        h('p', { className: 'desc' }, `入口のファイルを並べると、それぞれ1つの ${'JS / CSS'} にまとめて(npm のパッケージも入れて)アプリに入れます。${CUSTOMIZE_JSON} に入ります`),
        h('h3', {}, '入口'),
        list('desktop', 'js', '1行に1つ。src/desktop.ts など。URL も書ける(そのまま読み込む)'),
        list('desktop', 'css', 'src/desktop.css / .scss / .less など'),
        list('mobile', 'js', null),
        list('mobile', 'css', null),
        h('h3', {}, '反映'),
        targetAppField('この アプリの「JavaScript / CSSでカスタマイズ」に入れる。ほかのファイルや URL は残す'),
        h('h3', {}, '型'),
        field('フィールドの型', '反映先のアプリのフォームから src/fields.ts を作る(レコードの型とフィールドコードの定数)',
          h('div', { className: 'row' }, button('作る / 作り直す', () => ide.run(() => ctx.generateFields())), h('span', { className: 'desc', style: { margin: 0 } }, 'import { FIELDS, type AppRecord } from \'./fields\''))),
      ));
    };
    draw();
    const off = vfs.onChange((changes) => {
      if (changes.some((c) => c.path === CUSTOMIZE_JSON && (vfs.readText(CUSTOMIZE_JSON) ?? null) !== last) && !root.getRootNode().activeElement?.closest?.('.wik-view')) draw();
    });
    return off;
  }

  // ---------------- フィールドの型 ----------------
  async function generateFields(appArg) {
    const app = Number(appArg) || ctx.targetApp();
    if (!app) throw new Error('アプリがありません。反映先のアプリを設定するか、fields <アプリID>');
    const info = await fetchFields(app);
    const text = fieldsTs(app, info);
    vfs.write('src/fields.ts', text);
    log.ok(`src/fields.ts を作りました(アプリ ${app}${info.name ? `「${info.name}」` : ''}、${listFields(info.properties).length} フィールド)`);
    ide.open('src/fields.ts', { pinned: false });
  }

  // ---------------- アイコンを作る(新しいプラグインを作ったときに開く。icon コマンドでも) ----------------
  function openIconMaker() {
    ide.openView({ id: 'plugin-icon', title: 'アイコンを作る', render: (root) => {
      const name = ctx.projectName();
      const first = [...(name || 'P')][0];
      const initial = readJson('.plugin-icon.json', null) || { ...DEFAULT_ICON, mode: 'text', text: first };
      const done = h('p', { className: 'desc' }, '作らなければ、頭文字のアイコン(今のもの)のまま');
      root.replaceChildren(h('div', { className: 'wik-form' },
        h('h2', {}, 'アイコンを作る'),
        h('p', { className: 'desc' }, 'kintone のプラグイン一覧に出るアイコンです。あとから「プラグインの設定」でも作り直せます'),
        iconMaker({
          initial, log,
          onApply: (bytes, settings) => {
            const path = readJson('manifest.json', {}).icon || 'image/icon.png';
            vfs.batch(() => {
              vfs.write(path, bytes);
              vfs.write('.plugin-icon.json', json(settings));
            });
            done.textContent = `${path} に作りました。保存すると残ります`;
            log.ok(`アイコンを ${path} に作りました(128×128 PNG)`);
          },
        }),
        done,
        h('div', { className: 'row', style: { marginTop: '12px' } }, button('閉じる', () => ide.closeView('plugin-icon'))),
      ));
    } });
  }

  // fields.ts を作った後でアプリのフィールドが変わっていたら知らせる(IDE を開いたとき)
  async function checkFieldsFresh() {
    if (!vfs.isFile('src/fields.ts')) return;
    const head = readFieldsHeader(vfs.readText('src/fields.ts'));
    if (!head) return;
    try {
      const { properties } = await fetchFields(head.app);
      if (head.sig && head.sig === fieldsSignature(properties)) return;
      log.warn(`src/fields.ts が古いかもしれません(アプリ ${head.app} のフィールドが変わっています)。fields ${head.app} で作り直せます`);
    } catch (e) { /* アプリを見る権限がない、など。黙って飛ばす */ }
  }

  Object.assign(ctx, { openSettings, openIconMaker, generateFields, checkFieldsFresh });
}
