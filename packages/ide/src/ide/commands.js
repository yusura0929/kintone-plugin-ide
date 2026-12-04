// ターミナルのコマンド(kintone 用)。ls / cat / open / touch / mkdir / rm / mv / cp / grep / format / diff / theme / help / clear は web-ide-kit にある
import { downloadBlob } from '../util/dom.js';
import { normalize } from '../util/path.js';
import { saveSettings } from '../util/settings.js';
import { SAMPLES } from './sample.js';
import { forgetPin, clearCdnCache } from '../secure/fetch.js';
import { dropCachedPackage } from '../npm/vendor.js';

export function commandsFor(ctx) {
  const { log, settings } = ctx;
  const plugin = ctx.kind() === 'plugin';
  const pluginOnly = (name) => () => log.warn(`${name} はプラグインのときだけ使えます`);
  const cmds = {
    npm: {
      usage: 'npm <install|uninstall|ls|outdated|view> …',
      help: 'node_modules に入れて package.json に固定。引数なしの install で package.json の通りにそろえる',
      run: ([sub, ...rest], { flags }) => {
        if (['install', 'i', 'add', 'ci'].includes(sub)) return ctx.npmInstall(sub === 'ci' ? [] : rest, sub === 'ci' ? ['--force'] : flags);
        if (['uninstall', 'remove', 'rm', 'un'].includes(sub)) return ctx.npmUninstall(rest);
        if (['ls', 'list'].includes(sub)) return ctx.npmLs();
        if (sub === 'outdated') return ctx.npmOutdated();
        if (['view', 'info', 'show'].includes(sub)) return ctx.npmView(rest[0]);
        return log.error(`npm ${sub || ''} には対応していません(install / ci / uninstall / ls / outdated / view)`);
      },
    },
    build: { usage: 'build [--prod]', help: 'ビルドだけ(Ctrl/Cmd+B)', run: (_, { flags }) => ctx.buildOnly({ prod: flags.includes('--prod') || settings.prod }) },
    install: { help: plugin ? '保存 → ビルド → パッケージ → インストール → 反映先のアプリに追加(Ctrl/Cmd+Enter)' : '保存 → ビルド → 反映先のアプリのカスタマイズに入れる(Ctrl/Cmd+Enter)', run: () => ctx.buildAndInstall() },
    download: { usage: 'download [path]', help: `引数なし: ${plugin ? 'プラグインの zip' : 'JS / CSS をまとめた zip'} / パスを渡すとそのファイル(フォルダは zip)`, run: async ([p]) => { if (p) return ctx.ide.download(normalize(p)); const r = await ctx.downloadable(); downloadBlob(r.bytes, r.name); } },
    check: { help: '型チェック', run: () => ctx.typecheck() },
    upload: { exclusive: false, usage: 'upload [dir]', help: '画像などのファイルをアップロード', run: ([d]) => ctx.pickAndUpload(d ? normalize(d) : '') },
    sample: {
      usage: `sample <${Object.keys(SAMPLES).join('|')}>`, help: 'サンプルに入れ替える',
      run: async ([name]) => {
        const files = SAMPLES[name];
        if (!files) return log.error(`sample ${Object.keys(SAMPLES).join(' | ')}`);
        const cur = ctx.state.sourcePaths();
        if (cur.length && !(await ctx.confirm(`${name} のサンプルに入れ替えます`, `今のファイル(${cur.length} 個)は消えます。保存するまでレコードは変わりません`, { ok: '入れ替える', danger: true }))) return;
        ctx.ide.vfs.batch(() => { for (const c of ctx.ide.vfs.list('')) if (c.name !== 'node_modules') ctx.ide.vfs.remove(c.path); });
        ctx.addFiles(Object.entries(files));
        ctx.openFile('src/desktop.ts');
        log.ok(`${name} のサンプルを入れました`);
        return ctx.npmRestore();
      },
    },
    import: { help: 'zip / tar.gz を取り込む(プラグインの zip も可)', run: () => ctx.importZip() },
    export: { help: 'ソースを zip で書き出す', run: () => ctx.exportZip() },
    target: { usage: 'target [アプリID]', help: '反映先のアプリを設定(引数なしで外す)', run: ([id]) => ctx.setTargetApp(id ?? '') },
    app: { exclusive: false, help: '反映先のアプリを開く', run: () => { const a = ctx.targetApp(); return a ? window.open(`/k/${a}/`, '_blank') : log.warn('反映先のアプリが未設定です(target <id>)'); } },
    set: {
      exclusive: false, usage: 'set <prod|typecheck|format|watch|bridge> <on|off>', help: '設定を切り替える(下のバーでも切り替えられる)',
      run: ([k, v]) => {
        if (!(k in settings)) return log.error(`設定は ${Object.keys(settings).join(' / ')} です`);
        settings[k] = v !== 'off'; saveSettings(settings); ctx.updateStatus();
        return log.ok(`${k}: ${settings[k] ? 'ON' : 'OFF'}`);
      },
    },
    save: { help: '保存(Ctrl/Cmd+S)', run: () => ctx.save() },
    trust: {
      usage: 'trust <URL|パッケージ名>', help: '中身が記録と違って止まったものを、今の中身で記録し直す(kpi-lock.json とブラウザの記録)',
      run: async ([what]) => {
        if (!what) return log.error('trust <URL> か trust <パッケージ名>(止まったときのメッセージに出ているもの)');
        if (/^https:\/\//.test(what)) {
          ctx.lock?.forgetUrl(what);
          await forgetPin(what);
          return log.ok(`${what} の記録を消しました。次に読んだときの中身を記録します(kpi-lock.json は保存すると残ります)`);
        }
        const p = ctx.lock?.pkg(what);
        if (!p) return log.error(`${what} は kpi-lock.json にありません`);
        ctx.lock.forgetPkgFiles(what);
        await dropCachedPackage(what, p.version);
        log.ok(`${what}@${p.version} の記録を消しました。取り直して記録します`);
        await ctx.npmRestore({ force: true });
      },
    },
    cache: {
      usage: 'cache clear', help: '手元に置いた CDN のファイル(照合済み)を消す。次に開くときに取り直す',
      run: async ([a]) => {
        if (a !== 'clear') return log.error('cache clear');
        await clearCdnCache();
        if (typeof caches !== 'undefined') await caches.delete('web-ide-kit:cdn:v1').catch(() => {});
        log.ok('手元に置いた CDN のファイルを消しました(覚えたハッシュはそのまま)');
      },
    },
    settings: { exclusive: false, help: plugin ? 'プラグインの設定(名前・説明・バージョン・アイコン・設定画面の項目)' : 'カスタマイズの設定(入口のファイル・反映先)', run: () => ctx.openSettings() },
    fields: { usage: 'fields [アプリID]', help: 'アプリのフォームから src/fields.ts を作る(レコードの型・フィールドコード)', run: ([a]) => ctx.generateFields(a) },
    // プラグインだけ
    pack: { help: 'ビルドしてパッケージ(レコードに保存)', run: plugin ? () => ctx.buildAndPack() : pluginOnly('pack') },
    icon: { help: 'プラグインのアイコンを作る', run: () => ctx.openIconMaker() },
    version: { usage: 'version <patch|minor|major|x.y.z>', help: 'manifest.json と package.json のバージョンを上げる', run: plugin ? ([k]) => ctx.bumpVersion(k || 'patch') : pluginOnly('version') },
    plugin: {
      usage: 'plugin <ls|apps|rm|config>', help: 'インストール済み一覧 / 追加しているアプリ / アンインストール / 反映先のアプリでの設定画面を開く',
      run: ([sub]) => {
        if (!plugin) return pluginOnly('plugin')();
        if (['ls', 'list'].includes(sub)) return ctx.pluginList();
        if (sub === 'apps') return ctx.pluginApps();
        if (['rm', 'uninstall'].includes(sub)) return ctx.pluginUninstall();
        if (sub === 'config') {
          const a = ctx.targetApp(), id = ctx.pluginIdValue();
          if (!a || !id) return log.warn('反映先のアプリとプラグインIDが要ります(一度インストールしてから)');
          return window.open(`/k/admin/app/${a}/plugin/config?pluginId=${id}`, '_blank');
        }
        return log.error('plugin ls / plugin apps / plugin rm / plugin config');
      },
    },
  };
  if (!plugin) { delete cmds.pack; delete cmds.version; delete cmds.plugin; delete cmds.icon; }
  return cmds;
}
