// ターミナルのコマンド
import { downloadBlob } from '../util/dom.js';
import { normalize } from '../util/path.js';
import { saveSettings } from '../util/settings.js';
import { SAMPLES } from './sample.js';

export const HELP = [
  ['npm install <pkg>[@ver] ...', 'node_modules に入れて package.json に固定。引数なしで package.json の通りにそろえる'],
  ['npm install --force', 'キャッシュを使わずに全部取り直す'],
  ['npm uninstall <pkg>', '依存を外す'],
  ['npm ls / npm outdated / npm view <pkg>', '依存の一覧 / 更新の確認 / 情報'],
  ['build [--prod]', 'ビルドだけ(Ctrl/Cmd+B)'],
  ['pack', 'ビルドしてパッケージ(レコードに保存)'],
  ['install', '保存 → ビルド → パッケージ → インストール → 反映(Ctrl/Cmd+Enter)'],
  ['download', 'プラグインの zip をダウンロード'],
  ['check', '型チェック'],
  ['format [path]', 'prettier で整形(Alt+Shift+F)。引数なしで全部'],
  ['version <patch|minor|major|x.y.z>', 'manifest.json と package.json のバージョンを上げる'],
  ['grep <text|/regex/> [--all]', 'ファイルの中身を検索(Ctrl/Cmd+Shift+F)'],
  ['open <path>', 'ファイルを開く(Ctrl/Cmd+P でファイル名検索)'],
  ['touch <path> / mkdir <path>', 'ファイル / フォルダを作る'],
  ['upload [dir]', '画像などのファイルをアップロード(パスを指定)'],
  ['sample <ts|svelte|vue>', 'サンプルに入れ替える(.svelte / .vue / .scss / .less / .yaml はそのままビルドできる)'],
  ['diff [path] / diff off', '保存した内容と比べる'],
  ['import / export', 'zip を取り込む(プラグイン zip も可) / ソースを zip で書き出す'],
  ['testapp <id> / app', 'テスト用アプリを設定 / 開く'],
  ['plugin ls / plugin apps / plugin rm', 'インストール済み一覧 / 追加しているアプリ / アンインストール'],
  ['history', 'インストールの履歴(レコードのコメント)'],
  ['set <prod|typecheck|format|watch> <on|off>', '設定を切り替える(下のバーでも切り替えられる)'],
  ['save / clear / help', ''],
];

export function setupCommands(ctx) {
  const { log, settings, state } = ctx;
  async function command(line) {
    const all = line.trim().match(/"[^"]*"|\S+/g)?.map((a) => a.replace(/^"|"$/g, '')) || [];
    const flags = all.filter((a) => a.startsWith('--'));
    const args = all.filter((a) => !a.startsWith('--'));
    const [cmd, sub, ...rest] = args;
    if (!cmd) return;
    switch (cmd) {
      case 'npm':
        if (['install', 'i', 'add', 'ci'].includes(sub)) return ctx.npmInstall(sub === 'ci' ? [] : rest, sub === 'ci' ? ['--force'] : flags);
        if (['uninstall', 'remove', 'rm', 'un'].includes(sub)) return ctx.npmUninstall(rest);
        if (['ls', 'list'].includes(sub)) return ctx.npmLs();
        if (sub === 'outdated') return ctx.npmOutdated();
        if (['view', 'info', 'show'].includes(sub)) return ctx.npmView(rest[0]);
        return log.error(`npm ${sub || ''} には対応していません(install / ci / uninstall / ls / outdated / view)`);
      case 'build': return ctx.buildOnly({ prod: flags.includes('--prod') || settings.prod });
      case 'pack': return ctx.buildAndPack();
      case 'install': return ctx.buildAndInstall();
      case 'download': { const r = await ctx.buildAndPack(); downloadBlob(r.plugin, r.zipName); return; }
      case 'check': return ctx.typecheck();
      case 'format': return ctx.formatFiles(sub ? [normalize(sub)] : state.sourcePaths());
      case 'version': return ctx.bumpVersion(sub || 'patch');
      case 'grep': case 'search': return ctx.grep(args.slice(1).join(' '), { all: flags.includes('--all') });
      case 'open': return ctx.openFile(normalize(sub || ''));
      case 'touch': { const p = normalize(sub || ''); if (!p) return log.warn('touch <path>'); if (!state.files.has(p)) ctx.addFiles([[p, '']]); return ctx.openFile(p); }
      case 'mkdir': return sub ? ctx.makeFolder(normalize(sub)) : log.warn('mkdir <path>');
      case 'sample': {
        const files = SAMPLES[sub];
        if (!files) return log.error(`sample ${Object.keys(SAMPLES).join(' | ')}`);
        const cur = state.sourcePaths();
        if (cur.length && !(await ctx.confirm(`${sub} のサンプルに入れ替えます`, `今のファイル(${cur.length} 個)は消えます。保存するまでレコードは変わりません`, { ok: '入れ替える', danger: true }))) return;
        ctx.dropFiles(cur);
        ctx.addFiles(Object.entries(files));
        ctx.preloadModels();
        ctx.openFile('src/desktop.ts');
        log.ok(`${sub} のサンプルを入れました`);
        return ctx.npmRestore();
      }
      case 'upload': return ctx.uploadFiles(sub ? normalize(sub) : '');
      case 'diff': return sub === 'off' ? ctx.closeDiff() : ctx.showDiff(sub ? normalize(sub) : ctx.current);
      case 'import': return ctx.importZip();
      case 'export': return ctx.exportZip();
      case 'testapp': return ctx.setTestApp(sub);
      case 'app': { const a = ctx.testApp(); return a ? window.open(`/k/${a}/`, '_blank') : log.warn('テスト用アプリが未設定です(testapp <id>)'); }
      case 'plugin':
        if (['ls', 'list'].includes(sub)) return ctx.pluginList();
        if (sub === 'apps') return ctx.pluginApps();
        if (['rm', 'uninstall'].includes(sub)) return ctx.pluginUninstall();
        return log.error('plugin ls / plugin apps / plugin rm');
      case 'history': return ctx.history();
      case 'set':
        if (!(sub in settings)) return log.error(`設定は ${Object.keys(settings).join(' / ')} です`);
        settings[sub] = rest[0] !== 'off'; saveSettings(settings); ctx.updateStatus(); return log.ok(`${sub}: ${settings[sub] ? 'ON' : 'OFF'}`);
      case 'save': return ctx.save();
      case 'clear': ctx.term.clear(); return;
      case 'help': case '?':
        for (const [c, d] of HELP) log.plain(`  \x1b[36m${c.padEnd(42)}\x1b[0m ${d}`);
        return;
      default: return log.error(`知らないコマンドです: ${cmd}(help で一覧)`);
    }
  }
  ctx.command = command;
}
