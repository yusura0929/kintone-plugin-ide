// ターミナルのコマンド(kintone のプラグイン開発用)。ls / cat / open / touch / mkdir / rm / mv / cp / grep / format / diff / help / clear は web-ide-kit にある
import { downloadBlob } from '../util/dom.js';
import { normalize } from '../util/path.js';
import { saveSettings } from '../util/settings.js';
import { SAMPLES } from './sample.js';

export function commandsFor(ctx) {
  const { log, settings } = ctx;
  return {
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
    pack: { help: 'ビルドしてパッケージ(レコードに保存)', run: () => ctx.buildAndPack() },
    install: { help: '保存 → ビルド → 反映(Ctrl/Cmd+Enter)。反映のしかたは target で選ぶ', run: () => ctx.buildAndInstall() },
    target: {
      exclusive: false, usage: 'target <plugin|customize>', help: 'プラグインとしてインストール / テスト用アプリの JS・CSS カスタマイズに直接入れる',
      run: ([t]) => {
        if (t !== 'plugin' && t !== 'customize') return log.info(`今は ${ctx.getTarget()} です(target plugin / target customize)`);
        ctx.setTarget(t);
      },
    },
    download: { usage: 'download [path]', help: '引数なし: プラグインの zip / パスを渡すとそのファイル(フォルダは zip)', run: async ([p]) => { if (p) return ctx.ide.download(normalize(p)); const r = await ctx.buildAndPack(); downloadBlob(r.plugin, r.zipName); } },
    check: { help: '型チェック', run: () => ctx.typecheck() },
    version: { usage: 'version <patch|minor|major|x.y.z>', help: 'manifest.json と package.json のバージョンを上げる', run: ([k]) => ctx.bumpVersion(k || 'patch') },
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
    import: { help: 'zip を取り込む(プラグインの zip も可)', run: () => ctx.importZip() },
    export: { help: 'ソースを zip で書き出す', run: () => ctx.exportZip() },
    testapp: { usage: 'testapp <id>', help: 'テスト用アプリを設定', run: ([id]) => ctx.setTestApp(id) },
    app: { exclusive: false, help: 'テスト用アプリを開く', run: () => { const a = ctx.testApp(); return a ? window.open(`/k/${a}/`, '_blank') : log.warn('テスト用アプリが未設定です(testapp <id>)'); } },
    plugin: {
      usage: 'plugin <ls|apps|rm|config>', help: 'インストール済み一覧 / 追加しているアプリ / アンインストール / テスト用アプリでの設定画面を開く',
      run: ([sub]) => {
        if (['ls', 'list'].includes(sub)) return ctx.pluginList();
        if (sub === 'apps') return ctx.pluginApps();
        if (['rm', 'uninstall'].includes(sub)) return ctx.pluginUninstall();
        if (sub === 'config') {
          const a = ctx.testApp(), id = ctx.pluginIdValue();
          if (!a || !id) return log.warn('テスト用アプリとプラグインIDが要ります(一度インストールしてから)');
          return window.open(`/k/admin/app/${a}/plugin/config?pluginId=${id}`, '_blank');
        }
        return log.error('plugin ls / plugin apps / plugin rm / plugin config');
      },
    },
    history: { help: 'インストールの履歴(レコードのコメント)', run: () => ctx.history() },
    set: {
      exclusive: false, usage: 'set <prod|typecheck|format|watch> <on|off>', help: '設定を切り替える(下のバーでも切り替えられる)',
      run: ([k, v]) => {
        if (!(k in settings)) return log.error(`設定は ${Object.keys(settings).join(' / ')} です`);
        settings[k] = v !== 'off'; saveSettings(settings); ctx.updateStatus();
        return log.ok(`${k}: ${settings[k] ? 'ON' : 'OFF'}`);
      },
    },
    save: { help: '保存(Ctrl/Cmd+S)', run: () => ctx.save() },
    new: { exclusive: false, help: '新しいプラグインを作る(名前・ひな形・設定画面・アイコン)', run: () => ctx.openWizard() },
    settings: { exclusive: false, help: 'プラグインの設定(名前・説明・バージョン・アイコン・反映先・設定画面の項目)', run: () => ctx.openSettings() },
    fields: { usage: 'fields [アプリID]', help: 'アプリのフォームから src/fields.ts を作る(レコードの型・フィールドコード)', run: ([a]) => ctx.generateFields(a) },
  };
}
