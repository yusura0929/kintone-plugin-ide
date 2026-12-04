/* kintone-plugin-ide v0.7.2 (src/ からビルド) */

// src/config.js
import { SHARED_RUNTIMES } from "esbuild-plugin-browser";
var CONFIG = {
  FIELDS: {
    kind: "kind",
    // ラジオボタン: プラグイン / カスタマイズ(KIND の値)
    name: "name",
    // 文字列(1行): プロジェクト名。ファイル名にも使う
    source: "source_zip",
    // 添付ファイル: ソース一式の zip(node_modules は入れない)
    archive: "archive",
    // 添付ファイル: できあがり(プラグインの zip / カスタマイズの JS・CSS)
    id: "plugin_id",
    // 文字列(1行): プラグインID(プラグインのとき)
    key: "private_key",
    // 添付ファイル: 秘密鍵(プラグインのとき。閲覧権限をしぼる)
    targetApp: "target_app"
    // 数値: 反映先のアプリ(任意)
  },
  // kind のラジオボタンの選択肢
  KIND: { plugin: "プラグイン", customize: "カスタマイズ" },
  INSTALL_HOSTS: [],
  // インストールしてよい環境(setup の installHosts で渡す)。空ならインストールしない
  CDN: {
    // 画面(ツリー・エディタ・ターミナル)。jsDelivr の素のファイルを読む(ワーカーとフォントが隣にあるため)
    kit: "https://cdn.jsdelivr.net/npm/web-ide-kit@0.3.0/dist/index.js",
    esbuild: "https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esm/browser.min.js",
    esbuildWasm: "https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esbuild.wasm",
    validator: "https://esm.sh/@kintone/plugin-manifest-validator@12.0.1",
    // kintone の型(@kintone/dts-gen)。tsconfig.json の types に URL のまま書ける
    kintoneDts: "https://cdn.jsdelivr.net/npm/@kintone/dts-gen@10.0.0/kintone.d.ts",
    // .svelte / .vue のコンパイラは package.json のバージョン(:range)に合わせる
    compilers: {
      svelte: "https://esm.sh/svelte@:range/compiler?target=es2020&bundle",
      vue: "https://esm.sh/@vue/compiler-sfc@:range?target=es2020&bundle",
      sass: "https://esm.sh/sass@1.108.2?target=es2020&bundle",
      less: "https://esm.sh/less@4.9.1?target=es2020&bundle",
      yaml: "https://esm.sh/js-yaml@4.3.2?target=es2020&bundle"
    },
    npm: "https://esm.sh",
    registry: "https://registry.npmjs.org"
  }
};
var F = CONFIG.FIELDS;
var BINARY_PREFIX = "base64:";
var SETTINGS_KEY = "kintone-plugin-ide:settings";
var NODE_MODULES = "node_modules/";
var isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
function merge(target, src) {
  for (const [k, v] of Object.entries(src)) {
    if (v === void 0) continue;
    if (isObj(v) && isObj(target[k])) merge(target[k], v);
    else target[k] = v;
  }
}
function configure({ installHosts, fields, kind, cdn } = {}) {
  merge(CONFIG, { INSTALL_HOSTS: installHosts, FIELDS: fields, KIND: kind, CDN: cdn });
  return CONFIG;
}

// src/kintone/extra.d.ts
var extra_d_default = "// kintone JavaScript API のうち、@kintone/dts-gen の kintone.d.ts にまだ無いもの(cybozu developer network の一覧から)。\n// 引数と戻り値は API ごとに違うので any にしてある(補完と説明のため)。詳しくは https://cybozu.dev/ja/kintone/docs/js-api\ndeclare namespace kintone {\n  /** 画面の種類を取得する */\n  function getPageType(...args: any[]): any;\n  /** ほかのサービスを使えるかを取得する */\n  function getAvailableServices(...args: any[]): any;\n  /** ドメインの情報を取得する */\n  function getDomain(...args: any[]): any;\n  /** 使える API の種類を取得する */\n  function getAvailableApiTypes(...args: any[]): any;\n  /** クライアント証明書でアクセスしているかを取得する */\n  function isAccessWithClientCertificateAuthentication(...args: any[]): any;\n  /** モバイルアプリからのアクセスかを取得する */\n  function isMobileApp(...args: any[]): any;\n  /** モバイルの画面かを取得する */\n  function isMobilePage(...args: any[]): any;\n  /** ユーザーの個人設定を取得する */\n  function getUserPreference(...args: any[]): any;\n  /** cybozu.com 共通管理者かどうかを取得する */\n  function isUsersAndSystemAdministrator(...args: any[]): any;\n  /** 新しいデザインの UI かを取得する */\n  function isRevampedUI(...args: any[]): any;\n  /** 確認ダイアログを表示する */\n  function showConfirmDialog(...args: any[]): any;\n  /** ダイアログを作る */\n  function createDialog(...args: any[]): any;\n  /** 画面上部にメッセージを表示する */\n  function showNotification(...args: any[]): any;\n  /** kintone の画面の URL を作る */\n  function buildPageUrl(...args: any[]): any;\n  /** キーボードショートカットを設定する */\n  function setKeyboardShortcuts(...args: any[]): any;\n  /** キーボードショートカットの状態を取得する */\n  function getKeyboardShortcuts(...args: any[]): any;\n  /** ローディングの表示/非表示を変更する */\n  function showLoading(state: 'VISIBLE' | 'HIDDEN'): Promise<void>;\n  namespace app {\n    /** アプリの情報を取得する */\n    function get(...args: any[]): any;\n    /** フォームのフィールドをまとめて取得する */\n    function getFormFields(...args: any[]): any;\n    /** フォームのレイアウトを取得する */\n    function getFormLayout(...args: any[]): any;\n    /** テスト環境かどうかを取得する */\n    function isTestEnvironment(...args: any[]): any;\n    /** メンテナンスモードかどうかを取得する */\n    function isMaintenanceMode(...args: any[]): any;\n    /** アプリの説明の表示/非表示を変更する */\n    function showDescription(...args: any[]): any;\n    /** アプリのアイコンの URL を取得する */\n    function getIcons(...args: any[]): any;\n    /** 一覧の設定を取得する */\n    function getView(...args: any[]): any;\n    /** 一覧の一覧を取得する */\n    function getViews(...args: any[]): any;\n    /** グラフの一覧を取得する */\n    function getReports(...args: any[]): any;\n    /** プロセス管理の設定を取得する */\n    function getStatus(...args: any[]): any;\n    /** カテゴリーを取得する */\n    function getCategories(...args: any[]): any;\n    /** アプリのアクセス権を取得する */\n    function getPermissions(...args: any[]): any;\n    /** 一覧のスタイルを変更する */\n    function setRecordListStyle(...args: any[]): any;\n    /** 一覧のスタイルを取得する */\n    function getRecordListStyle(...args: any[]): any;\n    /** レコード追加ボタンの表示/非表示を変更する */\n    function showAddRecordButton(...args: any[]): any;\n    /** アプリの設定ボタンの表示/非表示を変更する */\n    function showAppSettingsButton(...args: any[]): any;\n    /** 絞り込みボタンの表示/非表示を変更する */\n    function showFilterButton(...args: any[]): any;\n    /** 一覧・グラフを選ぶパーツの表示/非表示を変更する */\n    function showViewAndReportSelector(...args: any[]): any;\n    /** グラフの選択肢の表示/非表示を変更する */\n    function showReportSelectorItems(...args: any[]): any;\n    /** 一覧の選択肢の表示/非表示を変更する */\n    function showViewSelectorItems(...args: any[]): any;\n    /** オプションボタンの表示/非表示を変更する */\n    function showOptionsButton(...args: any[]): any;\n    /** グラフボタンの表示/非表示を変更する */\n    function showReportButton(...args: any[]): any;\n    /** アプリの説明の表示状態を取得する */\n    function getDescriptionDisplayState(...args: any[]): any;\n    /** レコード追加ボタンの表示状態を取得する */\n    function getAddRecordButtonDisplayState(...args: any[]): any;\n    /** アプリの設定ボタンの表示状態を取得する */\n    function getAppSettingsButtonDisplayState(...args: any[]): any;\n    /** オプションボタンの表示状態を取得する */\n    function getOptionsButtonDisplayState(...args: any[]): any;\n    /** 絞り込みボタンの表示状態を取得する */\n    function getFilterButtonDisplayState(...args: any[]): any;\n    /** グラフボタンの表示状態を取得する */\n    function getReportButtonDisplayState(...args: any[]): any;\n    /** 一覧・グラフを選ぶパーツの表示状態を取得する */\n    function getViewAndReportSelectorDisplayState(...args: any[]): any;\n    /** グラフの選択肢の表示状態を取得する */\n    function getReportSelectorItemsDisplayState(...args: any[]): any;\n    /** 一覧の選択肢の表示状態を取得する */\n    function getViewSelectorItemsDisplayState(...args: any[]): any;\n  }\n  namespace app {\n    namespace record {\n      /** レコードのアクセス権を取得する */\n      function getPermissions(...args: any[]): any;\n      /** フィールドのアクセス権を取得する */\n      function getFieldPermissions(...args: any[]): any;\n      /** ステータスの履歴を取得する */\n      function getStatusHistory(...args: any[]): any;\n      /** 利用できるアクションを取得する */\n      function getActions(...args: any[]): any;\n      /** 実行できるステータスのアクションを取得する */\n      function getStatusActions(...args: any[]): any;\n      /** 現在の作業者を取得する */\n      function getAssignees(...args: any[]): any;\n      /** フィールドが表示されているかを取得する */\n      function isFieldVisible(...args: any[]): any;\n      /** グループフィールドが開いているかを取得する */\n      function isGroupFieldOpen(...args: any[]): any;\n      /** フィールドのスタイルを変更する */\n      function setFieldStyle(...args: any[]): any;\n      /** フィールドのスタイルを取得する */\n      function getFieldStyle(...args: any[]): any;\n      /** 再利用ボタンの表示/非表示を変更する */\n      function showDuplicateRecordButton(...args: any[]): any;\n      /** 編集ボタンの表示/非表示を変更する */\n      function showEditRecordButton(...args: any[]): any;\n      /** レコードの前後移動の表示/非表示を変更する */\n      function showPager(...args: any[]): any;\n      /** サイドバーの表示/非表示を変更する */\n      function showSideBar(...args: any[]): any;\n      /** アクションボタンの表示/非表示を変更する */\n      function showActionButton(...args: any[]): any;\n      /** ステータスのアクションボタンの表示/非表示を変更する */\n      function showStatusActionButton(...args: any[]): any;\n      /** 作業者を変更するボタンの表示/非表示を変更する */\n      function showChangeAssigneeButton(...args: any[]): any;\n      /** テーブルの行追加ボタンの表示/非表示を変更する */\n      function showAddTableRowButtons(...args: any[]): any;\n      /** テーブルの行削除ボタンの表示/非表示を変更する */\n      function showDeleteTableRowButtons(...args: any[]): any;\n      /** サイドバーの表示状態を取得する */\n      function getSideBarDisplayState(...args: any[]): any;\n      /** 編集ボタンの表示状態を取得する */\n      function getEditRecordButtonDisplayState(...args: any[]): any;\n      /** 再利用ボタンの表示状態を取得する */\n      function getDuplicateRecordButtonDisplayState(...args: any[]): any;\n      /** レコードの前後移動の表示状態を取得する */\n      function getPagerDisplayState(...args: any[]): any;\n      /** アクションボタンの表示状態を取得する */\n      function getActionButtonDisplayState(...args: any[]): any;\n      /** ステータスのアクションボタンの表示状態を取得する */\n      function getStatusActionButtonDisplayState(...args: any[]): any;\n      /** 作業者を変更するボタンの表示状態を取得する */\n      function getChangeAssigneeButtonDisplayState(...args: any[]): any;\n      /** テーブルの行追加ボタンの表示状態を取得する */\n      function getAddTableRowButtonsDisplayState(...args: any[]): any;\n      /** テーブルの行削除ボタンの表示状態を取得する */\n      function getDeleteTableRowButtonsDisplayState(...args: any[]): any;\n    }\n  }\n  namespace license {\n    /** 試用期間中かどうかを取得する */\n    function isTrial(...args: any[]): any;\n    /** 契約プランを取得する */\n    function getSubscriptionPlan(...args: any[]): any;\n  }\n  namespace mobile {\n    /** 確認ダイアログを表示する(モバイル) */\n    function showConfirmBottomSheet(...args: any[]): any;\n    /** ダイアログを作る(モバイル) */\n    function createBottomSheet(...args: any[]): any;\n    /** 画面上部にメッセージを表示する(モバイル) */\n    function showNotification(...args: any[]): any;\n    /** ローディングの表示/非表示を変更する(モバイル) */\n    function showLoading(state: 'VISIBLE' | 'HIDDEN'): Promise<void>;\n  }\n  namespace mobile {\n    namespace app {\n      /** 一覧のスタイルを変更する(モバイル) */\n      function setRecordListStyle(...args: any[]): any;\n      /** 一覧のスタイルを取得する(モバイル) */\n      function getRecordListStyle(...args: any[]): any;\n      /** レコード追加ボタンの表示/非表示を変更する(モバイル) */\n      function showAddRecordButton(...args: any[]): any;\n      /** 絞り込みボタンの表示/非表示を変更する(モバイル) */\n      function showFilterButton(...args: any[]): any;\n      /** グラフを選ぶパーツの表示/非表示を変更する(モバイル) */\n      function showReportSelector(...args: any[]): any;\n      /** グラフの選択肢の表示/非表示を変更する(モバイル) */\n      function showReportSelectorItems(...args: any[]): any;\n      /** 一覧を選ぶパーツの表示/非表示を変更する(モバイル) */\n      function showViewSelector(...args: any[]): any;\n      /** 一覧の選択肢の表示/非表示を変更する(モバイル) */\n      function showViewSelectorItems(...args: any[]): any;\n      /** オプションボタンの表示/非表示を変更する(モバイル) */\n      function showOptionsButton(...args: any[]): any;\n      /** レコード追加ボタンの表示状態を取得する(モバイル) */\n      function getAddRecordButtonDisplayState(...args: any[]): any;\n      /** オプションボタンの表示状態を取得する(モバイル) */\n      function getOptionsButtonDisplayState(...args: any[]): any;\n      /** 絞り込みボタンの表示状態を取得する(モバイル) */\n      function getFilterButtonDisplayState(...args: any[]): any;\n      /** グラフを選ぶパーツの表示状態を取得する(モバイル) */\n      function getReportSelectorDisplayState(...args: any[]): any;\n      /** グラフの選択肢の表示状態を取得する(モバイル) */\n      function getReportSelectorItemsDisplayState(...args: any[]): any;\n      /** 一覧を選ぶパーツの表示状態を取得する(モバイル) */\n      function getViewSelectorDisplayState(...args: any[]): any;\n      /** 一覧の選択肢の表示状態を取得する(モバイル) */\n      function getViewSelectorItemsDisplayState(...args: any[]): any;\n    }\n  }\n  namespace mobile {\n    namespace app {\n      namespace record {\n        /** フィールドが表示されているかを取得する(モバイル) */\n        function isFieldVisible(...args: any[]): any;\n        /** グループフィールドが開いているかを取得する(モバイル) */\n        function isGroupFieldOpen(...args: any[]): any;\n        /** フィールドのスタイルを変更する(モバイル) */\n        function setFieldStyle(...args: any[]): any;\n        /** フィールドのスタイルを取得する(モバイル) */\n        function getFieldStyle(...args: any[]): any;\n        /** 編集ボタンの表示/非表示を変更する(モバイル) */\n        function showEditRecordButton(...args: any[]): any;\n        /** レコードの前後移動の表示/非表示を変更する(モバイル) */\n        function showPager(...args: any[]): any;\n        /** アクションボタンの表示/非表示を変更する(モバイル) */\n        function showActionButton(...args: any[]): any;\n        /** ステータスのアクションボタンの表示/非表示を変更する(モバイル) */\n        function showStatusActionButton(...args: any[]): any;\n        /** テーブルの行追加ボタンの表示/非表示を変更する(モバイル) */\n        function showAddTableRowButtons(...args: any[]): any;\n        /** テーブルの行削除ボタンの表示/非表示を変更する(モバイル) */\n        function showDeleteTableRowButtons(...args: any[]): any;\n        /** 編集ボタンの表示状態を取得する(モバイル) */\n        function getEditRecordButtonDisplayState(...args: any[]): any;\n        /** レコードの前後移動の表示状態を取得する(モバイル) */\n        function getPagerDisplayState(...args: any[]): any;\n        /** アクションボタンの表示状態を取得する(モバイル) */\n        function getActionButtonDisplayState(...args: any[]): any;\n        /** ステータスのアクションボタンの表示状態を取得する(モバイル) */\n        function getStatusActionButtonDisplayState(...args: any[]): any;\n        /** テーブルの行追加ボタンの表示状態を取得する(モバイル) */\n        function getAddTableRowButtonsDisplayState(...args: any[]): any;\n        /** テーブルの行削除ボタンの表示状態を取得する(モバイル) */\n        function getDeleteTableRowButtonsDisplayState(...args: any[]): any;\n      }\n    }\n  }\n  namespace space {\n    /** スペースの情報を取得する */\n    function get(...args: any[]): any;\n    /** スペースのアクセス権を取得する */\n    function getPermissions(...args: any[]): any;\n  }\n  namespace system {\n    /** 利用できる機能を取得する */\n    function getAvailableFeatures(...args: any[]): any;\n    /** システムのアクセス権を取得する */\n    function getPermissions(...args: any[]): any;\n  }\n  namespace user {\n    /** ユーザーのカスタム項目を取得する */\n    function getCustomFields(...args: any[]): any;\n    /** ユーザーのグループを取得する */\n    function getGroups(...args: any[]): any;\n    /** ユーザーの組織を取得する */\n    function getOrganizations(...args: any[]): any;\n    /** ユーザーのアイコンを取得する */\n    function getIcons(...args: any[]): any;\n  }\n}\n";

// src/deps.js
var once = (fn) => {
  let p;
  return () => p ?? (p = fn());
};
var loadKit = once(() => import(
  /* @vite-ignore */
  CONFIG.CDN.kit
));
var loadValidator = once(() => import(CONFIG.CDN.validator).then((m) => m.default || m));
var loadEsbuild = once(async () => {
  const es = await import(CONFIG.CDN.esbuild);
  try {
    await es.initialize({ wasmURL: CONFIG.CDN.esbuildWasm });
  } catch (e) {
    if (!/more than once/.test(e.message)) throw e;
  }
  return es;
});
var compilers = /* @__PURE__ */ new Map();
function loadCompiler(name, range = "") {
  const url = CONFIG.CDN.compilers[name].replace(":range", range);
  if (!compilers.has(url)) compilers.set(url, import(url).catch((e) => {
    compilers.delete(url);
    throw new Error(`${name} のコンパイラを読めませんでした: ${e.message}`);
  }));
  return compilers.get(url);
}

// src/kintone/api.js
var apiUrl = (p) => kintone.api.url(p, true);
var api = (p, method, body) => kintone.api(apiUrl(p), method, body);
var apiError = (e) => {
  const code = e && (e.code || e.error && e.error.code);
  const msg = e && (e.message || e.error && e.error.message) || String(e);
  return code === "CB_NO02" ? "kintoneシステム管理者の権限がありません" : code ? `${msg} (${code})` : msg;
};
var canInstall = () => CONFIG.INSTALL_HOSTS.includes(location.hostname);
async function downloadFile(fileKey) {
  const res = await fetch(`${apiUrl("/k/v1/file.json")}?fileKey=${encodeURIComponent(fileKey)}`, { headers: { "X-Requested-With": "XMLHttpRequest" } });
  if (!res.ok) throw new Error(`ファイルの取得に失敗しました (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}
async function uploadFile(bytes, name, type = "application/octet-stream") {
  const form = new FormData();
  form.append("__REQUEST_TOKEN__", kintone.getRequestToken());
  form.append("file", new Blob([bytes], { type }), name);
  const res = await fetch(apiUrl("/k/v1/file.json"), { method: "POST", headers: { "X-Requested-With": "XMLHttpRequest" }, body: form });
  if (!res.ok) throw new Error(`アップロードに失敗しました (${res.status})`);
  return (await res.json()).fileKey;
}

// src/util/settings.js
var DEFAULTS = { prod: false, watch: false, typecheck: true, format: false };
var loadSettings = () => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") };
  } catch {
    return { ...DEFAULTS };
  }
};
var saveSettings = (s) => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
  }
};

// src/util/dom.js
var el = (tag, attrs = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), attrs);
  for (const c of children) if (c != null) e.append(c);
  return e;
};
function downloadBlob(bytes, name, type = "application/zip") {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  el("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1e4);
}
var pickFile = (accept) => new Promise((resolve) => {
  const input2 = el("input", { type: "file", accept });
  input2.onchange = () => resolve(input2.files[0] || null);
  input2.click();
});

// src/util/path.js
var dirname = (p) => p.split("/").slice(0, -1).join("/");
var normalize = (p) => {
  const out = [];
  for (const s of String(p).split("/")) {
    if (!s || s === ".") continue;
    if (s === "..") out.pop();
    else out.push(s);
  }
  return out.join("/");
};
var isVendor = (p) => p === "node_modules" || p.startsWith(NODE_MODULES);
var safeName = (s) => String(s).replace(/[\\/:*?"<>|]/g, "_");

// src/util/archive.js
import { unzipSync, gunzipSync } from "fflate";
var dec = new TextDecoder();
var str = (b, from, len) => {
  const s = b.subarray(from, from + len);
  const z = s.indexOf(0);
  return dec.decode(z < 0 ? s : s.subarray(0, z));
};
var oct = (b, from, len) => parseInt(str(b, from, len).trim() || "0", 8) || 0;
var isGzip = (b) => b.length > 2 && b[0] === 31 && b[1] === 139;
var isZip = (b) => b.length > 3 && b[0] === 80 && b[1] === 75;
var isTar = (b) => b.length >= 512 && (str(b, 257, 5) === "ustar" || tarChecksumOk(b));
function tarChecksumOk(b) {
  const want = oct(b, 148, 8);
  if (!want) return false;
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : b[i];
  return sum === want;
}
function pax(b) {
  const out = {};
  const s = dec.decode(b);
  let i = 0;
  while (i < s.length) {
    const sp = s.indexOf(" ", i);
    if (sp < 0) break;
    const n = parseInt(s.slice(i, sp), 10);
    if (!n) break;
    const rec = s.slice(sp + 1, i + n - 1);
    const eq = rec.indexOf("=");
    if (eq > 0) out[rec.slice(0, eq)] = rec.slice(eq + 1);
    i += n;
  }
  return out;
}
function untar(b) {
  const out = {};
  let off = 0, longName = null, paxNext = null;
  while (off + 512 <= b.length) {
    const h2 = b.subarray(off, off + 512);
    if (h2.every((x) => x === 0)) break;
    const size = oct(h2, 124, 12), type = String.fromCharCode(h2[156] || 48);
    const body = b.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === "L") {
      longName = str(body, 0, body.length);
      continue;
    }
    if (type === "x") {
      paxNext = pax(body);
      continue;
    }
    if (type === "g") continue;
    const prefix = str(h2, 257, 5) === "ustar" ? str(h2, 345, 155) : "";
    let name = paxNext?.path || longName || (prefix ? `${prefix}/${str(h2, 0, 100)}` : str(h2, 0, 100));
    longName = null;
    paxNext = null;
    name = name.replace(/^(\.\/)+/, "");
    if (!name) continue;
    if (type === "5") out[name.endsWith("/") ? name : `${name}/`] = new Uint8Array(0);
    else if (type === "0" || type === "\0" || type === "7") out[name] = body.slice();
  }
  return out;
}
function readArchive(bytes, name = "") {
  let b = bytes;
  if (isGzip(b)) {
    b = gunzipSync(b);
    if (!isTar(b)) return { [name.replace(/\.gz$/i, "").split("/").pop() || "file"]: b };
  }
  if (isZip(b)) return unzipSync(b);
  if (isTar(b)) return untar(b);
  throw new Error(`${name || "ファイル"} は zip / tar / tar.gz として読めませんでした`);
}
var ARCHIVE_ACCEPT = ".zip,.tar,.tgz,.gz,.tar.gz";
var isArchiveName = (n) => /\.(zip|tar|tgz|tar\.gz)$/i.test(n);
function archiveRoot(paths) {
  const files = paths.filter((p) => !p.endsWith("/") && !p.includes("node_modules/"));
  for (const marker of ["manifest.json", "customize.json", "package.json"]) {
    const hit = files.filter((p) => p === marker || p.endsWith(`/${marker}`)).sort((a, b) => a.length - b.length)[0];
    if (hit) return hit.slice(0, -marker.length);
  }
  const tops = new Set(files.map((p) => p.includes("/") ? p.split("/")[0] + "/" : ""));
  return tops.size === 1 && !tops.has("") ? [...tops][0] : "";
}

// src/util/bytes.js
var enc = new TextEncoder();
var dec2 = new TextDecoder();
var b64 = (u8) => {
  let s = "";
  for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768));
  return btoa(s);
};
var unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
var isBinary = (text) => text.startsWith(BINARY_PREFIX);
var toBytes = (text) => isBinary(text) ? unb64(text.slice(BINARY_PREFIX.length)) : enc.encode(text);
var looksBinary = (u8) => {
  const n = Math.min(u8.length, 4e3);
  for (let i = 0; i < n; i++) if (u8[i] === 0) return true;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(u8);
    return false;
  } catch {
    return true;
  }
};
var fromBytes = (u8) => looksBinary(u8) ? BINARY_PREFIX + b64(u8) : dec2.decode(u8);
var kb = (n) => `${(n / 1024).toFixed(1)} KB`;

// src/ide/state.js
async function readSources(record) {
  const files = /* @__PURE__ */ new Map(), dirs = /* @__PURE__ */ new Set();
  const f = record[F.source]?.value?.[0];
  if (f) {
    const entries = readArchive(await downloadFile(f.fileKey), f.name);
    const root = /\.zip$/i.test(f.name) ? "" : archiveRoot(Object.keys(entries));
    for (const [raw, bytes] of Object.entries(entries)) {
      if (!raw.startsWith(root) || /(^|\/)\._|(^|\/)\.DS_Store$|^__MACOSX\//.test(raw)) continue;
      const p = normalize(raw.slice(root.length));
      if (!p || isVendor(p)) continue;
      if (raw.endsWith("/")) dirs.add(p);
      else files.set(p, fromBytes(bytes));
    }
    return { files, dirs, from: /\.zip$/i.test(f.name) ? "zip" : "archive", name: f.name };
  }
  return { files, dirs, from: "empty" };
}
var toVfs = (t) => typeof t === "string" && isBinary(t) ? toBytes(t) : t;
var fromVfs = (v) => v instanceof Uint8Array ? fromBytes(v) : v;
function createState(vfs, ide, from) {
  const files = {
    has: (p) => vfs.isFile(p),
    get: (p) => {
      const v = vfs.read(p);
      return v === void 0 ? void 0 : fromVfs(v);
    },
    set: (p, t) => {
      vfs.write(p, toVfs(t));
      return files;
    },
    delete: (p) => vfs.remove(p) > 0,
    keys: () => vfs.paths()[Symbol.iterator](),
    *entries() {
      for (const [p, v] of vfs.walk()) yield [p, fromVfs(v)];
    },
    [Symbol.iterator]() {
      return files.entries();
    },
    get size() {
      return vfs.size;
    }
  };
  const sourcePaths = () => vfs.paths("", (p) => !isVendor(p));
  return {
    files,
    from,
    sourcePaths,
    dirty: () => ide.dirty(),
    // 空のフォルダ(zip には "foo/" として入れる)
    get dirs() {
      return new Set(vfs.folders().filter((d) => !isVendor(d) && !vfs.list(d).length));
    },
    toZip: async () => vfs.toZip({ filter: (p) => !isVendor(p), level: 9 }),
    markSaved: () => ide.markSaved()
  };
}

// src/ide/actions/save.js
function setupSave(ctx) {
  const { state, log, appId, recordId, draftKey } = ctx;
  let timer;
  function saveDraft() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        if (state.dirty().length) localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), files: state.sourcePaths().map((p) => [p, state.files.get(p)]), dirs: [...state.dirs] }));
        else localStorage.removeItem(draftKey);
      } catch {
      }
    }, 500);
  }
  async function save({ install: install2 = true } = {}) {
    if (ctx.settings.format) await ctx.formatFiles(state.sourcePaths());
    if (!(F.source in ctx.record)) throw new Error(`添付ファイルのフィールド「${F.source}」がありません(ソースの zip を保存する場所です)`);
    const zip = await state.toZip();
    const name = `${safeName(ctx.projectName()).replace(/\s+/g, "-") || "project"}-src.zip`;
    const update = { [F.source]: { value: [{ fileKey: await uploadFile(zip, name, "application/zip") }] } };
    await api("/k/v1/record.json", "PUT", { app: appId, id: recordId, record: update });
    state.markSaved();
    ctx.savedOnce = true;
    ctx.record = await ctx.loadRecord();
    ctx.refreshStatus();
    log.ok(`保存しました: ${name} (${state.sourcePaths().length} ファイル, ${kb(zip.length)}。node_modules は入れません)`);
    if (install2 && ctx.settings.watch && canInstall()) await ctx.buildAndInstall({ skipSave: true });
  }
  async function restoreDraft() {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) || "null");
      if (!draft || !draft.files) return;
      const src = state.sourcePaths();
      const differs = draft.files.length !== src.length || draft.files.some(([p, t]) => state.files.get(p) !== t);
      if (!differs || !await ctx.confirm("保存していない下書きがあります", `${new Date(draft.at).toLocaleString()} の下書きです。戻しますか?`, { ok: "戻す" })) return;
      const gone = src.filter((p) => !draft.files.some(([q]) => q === p));
      ctx.dropFiles(gone);
      ctx.addFiles(draft.files);
      for (const d of draft.dirs || []) if (!state.dirs.has(d)) ctx.makeFolder(d);
      log.ok("下書きを戻しました");
    } catch (e) {
      console.warn(e);
    }
  }
  Object.assign(ctx, { save, saveDraft, restoreDraft });
}

// src/kintone/plugin.js
async function install(plugin, id, zipName, log) {
  if (!canInstall()) throw new Error(`${location.hostname} は INSTALL_HOSTS に入っていないので、インストールしません`);
  let installed;
  try {
    installed = (await api("/k/v1/plugins.json", "GET", { ids: [id] })).plugins.some((p) => p.id === id);
  } catch (e) {
    throw new Error(apiError(e));
  }
  const fileKey = await uploadFile(plugin, zipName, "application/zip");
  try {
    const r = await api("/k/v1/plugin.json", installed ? "PUT" : "POST", installed ? { id, fileKey } : { fileKey });
    log.ok(`プラグインを${installed ? "更新" : "読み込み"}しました (v${r.version})`);
    return installed ? "更新" : "読み込み";
  } catch (e) {
    throw new Error(`プラグインの${installed ? "更新" : "読み込み"}に失敗しました: ${apiError(e)}`);
  }
}
async function deployApp(app) {
  await api("/k/v1/preview/app/deploy.json", "POST", { apps: [{ app }] });
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 1e3));
    const st = (await api("/k/v1/preview/app/deploy.json", "GET", { apps: [app] })).apps[0].status;
    if (st === "SUCCESS") return;
    if (st !== "PROCESSING") throw new Error(`反映の状態: ${st}`);
  }
  throw new Error("反映が終わりませんでした");
}
async function hasPendingChanges(app) {
  try {
    const [live, preview] = await Promise.all([
      api("/k/v1/app/settings.json", "GET", { app }),
      api("/k/v1/preview/app/settings.json", "GET", { app })
    ]);
    return String(live.revision) !== String(preview.revision);
  } catch {
    return false;
  }
}
var pendingMessage = (app) => [`アプリ ${app} に、本番に出していない変更があります`, "アプリの設定で保存しただけの変更(フォームや一覧など)も、一緒に本番に出ます。続けますか?"];
async function addToApp(app, id, log, { confirm } = {}) {
  try {
    const { plugins } = await api("/k/v1/preview/app/plugins.json", "GET", { app });
    if (plugins.some((p) => p.id === id)) {
      log.info(`アプリ ${app} にはもう入っています(更新はそのまま効きます)  /k/${app}/`);
      return;
    }
    if (confirm && await hasPendingChanges(app) && !await confirm(...pendingMessage(app))) {
      log.warn(`アプリ ${app} への追加はやめました`);
      return;
    }
    await api("/k/v1/preview/app/plugins.json", "POST", { app, ids: [id] });
    log.info(`アプリ ${app} にプラグインを追加しました`);
    await deployApp(app);
    log.ok(`反映先のアプリに反映しました  /k/${app}/`);
  } catch (e) {
    throw new Error(`反映先のアプリ(${app})への反映に失敗しました: ${apiError(e)}`);
  }
}
var MIME = { js: "text/javascript", css: "text/css" };
async function deployCustomize(app, { list, outputs, prefix }, log, { confirm } = {}) {
  if (confirm && await hasPendingChanges(app) && !await confirm(...pendingMessage(app))) {
    log.warn(`アプリ ${app} への反映はやめました`);
    return false;
  }
  const cur = await api("/k/v1/preview/app/customize.json", "GET", { app });
  const ours = /* @__PURE__ */ new Set();
  const next = { desktop: { js: [], css: [] }, mobile: { js: [], css: [] } };
  const uploads = [];
  for (const where of ["desktop", "mobile"]) {
    for (const kind of ["js", "css"]) {
      for (const item of list[where][kind]) {
        if (item.url) {
          ours.add(item.url);
          next[where][kind].push({ type: "URL", url: item.url });
          continue;
        }
        const name = `${prefix}-${item.name}`;
        ours.add(name);
        const entry = { type: "FILE", file: { fileKey: null } };
        uploads.push(uploadFile(outputs.get(item.name), name, MIME[kind]).then((k) => {
          entry.file.fileKey = k;
        }));
        next[where][kind].push(entry);
      }
    }
  }
  await Promise.all(uploads);
  const keep = (e) => e.type === "URL" ? !ours.has(e.url) : !ours.has(e.file.name);
  const plain = (e) => e.type === "URL" ? { type: "URL", url: e.url } : { type: "FILE", file: { fileKey: e.file.fileKey } };
  const body = { app, scope: cur.scope, desktop: {}, mobile: {} };
  for (const where of ["desktop", "mobile"]) {
    for (const kind of ["js", "css"]) body[where][kind] = [...(cur[where]?.[kind] || []).filter(keep).map(plain), ...next[where][kind]];
  }
  try {
    await api("/k/v1/preview/app/customize.json", "PUT", body);
  } catch (e) {
    throw new Error(`カスタマイズの設定に失敗しました: ${apiError(e)}`);
  }
  const n = Object.values(next).reduce((a, w) => a + w.js.length + w.css.length, 0);
  log.info(`アプリ ${app} の JS / CSS を置き換えました(${n} 個。ほかのファイルはそのまま)`);
  await deployApp(app);
  log.ok(`アプリに反映しました  /k/${app}/`);
  return true;
}

// src/build/build.js
import { zipSync } from "fflate";
import { browserPlugin } from "esbuild-plugin-browser";

// src/npm/registry.js
function parseInstallArg(arg) {
  const at = arg.lastIndexOf("@");
  return at > 0 ? { name: arg.slice(0, at), range: arg.slice(at + 1) } : { name: arg, range: "" };
}
function readPackageJson(files) {
  if (!files.has("package.json")) return { name: "kintone-plugin", private: true, dependencies: {} };
  try {
    const j = JSON.parse(files.get("package.json"));
    j.dependencies ?? (j.dependencies = {});
    return j;
  } catch (e) {
    throw new Error("package.json がJSONとして読めません: " + e.message);
  }
}
async function registryInfo(name, tag = "latest") {
  const res = await fetch(`${CONFIG.CDN.registry}/${name.replace("/", "%2f")}/${encodeURIComponent(tag)}`);
  if (res.status === 404) throw new Error(`npm に ${name}${tag !== "latest" ? "@" + tag : ""} が見つかりません`);
  if (!res.ok) throw new Error(`npm registry: ${res.status}`);
  return res.json();
}
async function resolveRange(name, range) {
  if (range && /[\^~><=*x| ]/.test(range)) return range;
  const { version } = await registryInfo(name, range || "latest");
  return range ? version : `^${version}`;
}
var npmUrl = (name, range, sub = "", { shared = false } = {}) => `${CONFIG.CDN.npm}/${name}${range ? "@" + range : ""}${sub}${/\.css$/.test(sub) ? "" : shared ? "?target=es2020" : "?target=es2020&bundle"}`;

// src/npm/vendor.js
import { httpPlugin, SHARED_RUNTIMES as SHARED_RUNTIMES2 } from "esbuild-plugin-browser";

// src/util/idb.js
var open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open("kintone-plugin-ide", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("kv");
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
var tx = async (mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction("kv", mode);
    const req = fn(t.objectStore("kv"));
    t.oncomplete = () => {
      resolve(req && req.result);
      db.close();
    };
    t.onerror = () => {
      reject(t.error);
      db.close();
    };
  });
};
var idbGet = (key2) => tx("readonly", (s) => s.get(key2)).catch(() => void 0);
var idbSet = (key2, value) => tx("readwrite", (s) => s.put(value, key2)).catch(() => {
});

// src/npm/vendor.js
var pkgDir = (name) => `${NODE_MODULES}${name}/`;
var subFile = (name, sub) => `${pkgDir(name)}${sub.slice(1)}${/\.(css|mjs|js)$/.test(sub) ? "" : ".mjs"}`;
async function exactVersion(name, range) {
  const res = await fetch(npmUrl(name, range));
  if (!res.ok) throw new Error(`${name}@${range || "latest"} を取得できません (${res.status})`);
  const text = await res.text();
  const m = text.match(new RegExp(`/${name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}@([^/]+)/`));
  return m ? m[1] : range;
}
async function bundle(url, log) {
  const es = await loadEsbuild();
  const r = await es.build({
    entryPoints: [url],
    bundle: true,
    write: false,
    format: "esm",
    target: "es2020",
    logLevel: "silent",
    legalComments: "inline",
    plugins: [httpPlugin({ log, cache: { get: idbGet, set: idbSet } })]
  });
  return r.outputFiles[0].text;
}
async function fetchPackage(name, range, log, { force = false } = {}) {
  const version = await exactVersion(name, range);
  if (SHARED_RUNTIMES2.test(name)) {
    return { version, entries: [[`${pkgDir(name)}package.json`, JSON.stringify({ name, version, _range: range, _from: `esm.sh/${name}@${version}`, _note: "ランタイムを共有するパッケージなので、ここには置かずビルド時に esm.sh から読みます" }, null, 2) + "\n"]] };
  }
  const key2 = `npm:${name}@${version}`;
  let main = force ? void 0 : await idbGet(key2);
  if (main === void 0) {
    log.info(`${name}@${version} を取得しています...`);
    main = await bundle(npmUrl(name, version), log);
    await idbSet(key2, main);
  }
  return {
    version,
    entries: [
      [`${pkgDir(name)}package.json`, JSON.stringify({ name, version, type: "module", module: "index.mjs", _range: range, _from: `esm.sh/${name}@${version}` }, null, 2) + "\n"],
      [`${pkgDir(name)}index.mjs`, main]
    ]
  };
}
async function fetchSubpath(name, version, sub, log) {
  const key2 = `npm:${name}@${version}${sub}`;
  let text = await idbGet(key2);
  if (text === void 0) {
    log.info(`${name}${sub} を取得しています...`);
    if (/\.css$/.test(sub)) {
      const res = await fetch(npmUrl(name, version, sub));
      if (!res.ok) throw new Error(`${name}${sub} を取得できません (${res.status})`);
      text = await res.text();
    } else text = await bundle(npmUrl(name, version, sub), log);
    await idbSet(key2, text);
  }
  return [subFile(name, sub), text];
}

// src/build/build.js
function sourceList(manifest) {
  const list = [];
  for (const [k, t] of [["desktop", "js"], ["desktop", "css"], ["mobile", "js"], ["mobile", "css"], ["config", "js"], ["config", "css"]]) {
    for (const f of manifest[k] && manifest[k][t] || []) if (!/^https?:\/\//.test(f)) list.push(normalize(f));
  }
  if (manifest.config && manifest.config.html) list.push(normalize(manifest.config.html));
  list.push("manifest.json", normalize(manifest.icon));
  return [...new Set(list)];
}
var entryCandidates = (out) => {
  const base = out.replace(/^(js|css)\//, "").replace(/\.(js|css)$/, "");
  return out.endsWith(".css") ? ["css", "scss", "sass", "less"].map((e) => `src/${base}.${e}`) : ["ts", "tsx", "js", "jsx"].map((e) => `src/${base}.${e}`);
};
var fmtMsg = (m) => (m.location ? `${m.location.file.replace(/^vfs:/, "")}:${m.location.line}:${m.location.column + 1} ` : "") + m.text;
async function validateManifest(manifest, outputs, log) {
  try {
    const validate = await loadValidator();
    const r = validate(manifest, {
      relativePath: (p) => outputs.has(normalize(p)),
      maxFileSize: (max, p) => !outputs.has(normalize(p)) || outputs.get(normalize(p)).length <= max,
      fileExists: (p) => outputs.has(normalize(p))
    });
    for (const w of r.warnings || []) if (!/homepage_url/.test(w.message)) log.warn(`manifest.json: ${w.message}`);
    if (!r.valid) {
      for (const e of r.errors || []) log.error(`manifest.json${e.instancePath || ""}: ${e.message}`);
      throw new Error("manifest.json の検証に失敗しました");
    }
    log.ok("manifest.json の検証: OK");
  } catch (e) {
    if (/検証に失敗/.test(e.message)) throw e;
    log.warn(`manifest.json の検証をスキップしました (${e.message})`);
  }
}
function readManifest(files) {
  if (!files.has("manifest.json")) throw new Error("manifest.json がありません");
  let manifest;
  try {
    manifest = JSON.parse(files.get("manifest.json"));
  } catch (e) {
    throw new Error("manifest.json がJSONとして読めません: " + e.message);
  }
  for (const k of ["manifest_version", "version", "type", "name", "icon"]) if (manifest[k] === void 0) throw new Error(`manifest.json に "${k}" がありません`);
  return manifest;
}
async function createBundler(files, log, { prod = false, vendor } = {}) {
  const es = await loadEsbuild();
  const source = { has: (p) => files.has(p), get: (p) => {
    const t = files.get(p);
    return t !== void 0 && isBinary(t) ? toBytes(t) : t;
  } };
  const resolvePackage = async (name, sub) => {
    const target = sub ? subFile(name, sub) : `${pkgDir(name)}index.mjs`;
    if (files.has(target)) return target;
    return vendor ? vendor(name, sub) : null;
  };
  const plugin = () => browserPlugin({
    files: source,
    esbuild: es,
    prod,
    cdn: CONFIG.CDN.npm,
    resolvePackage,
    dependencies: readPackageJson(files).dependencies,
    transform: { load: loadCompiler },
    cache: { get: idbGet, set: idbSet },
    log: { info: log.info, warn: (t) => log.warn(/package\.json にありません/.test(t) ? `${t}。npm install で node_modules に入ります` : t) }
  });
  return async function bundle2(entry, out) {
    const t = performance.now();
    const r = await es.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      outfile: out,
      format: "iife",
      target: "es2020",
      charset: "utf8",
      logLevel: "silent",
      minify: prod,
      sourcemap: prod ? false : "inline",
      legalComments: prod ? "none" : "inline",
      define: {
        "process.env.NODE_ENV": JSON.stringify(prod ? "production" : "development"),
        __VUE_OPTIONS_API__: "true",
        __VUE_PROD_DEVTOOLS__: "false",
        __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: "false"
      },
      plugins: [plugin()]
    }).catch((e) => e);
    for (const w of r.warnings || []) log.warn(fmtMsg(w));
    if (r.errors && r.errors.length) {
      r.errors.forEach((er) => log.error(fmtMsg(er)));
      throw new Error(`${entry} のビルドに失敗しました`);
    }
    const isCss = out.endsWith(".css");
    const file = r.outputFiles.find((f) => f.path.endsWith(isCss ? ".css" : ".js"));
    const css = isCss ? null : r.outputFiles.find((f) => f.path.endsWith(".css") && f.contents.length);
    log.ok(`${entry} → ${out} (${kb(file.contents.length)}, ${Math.round(performance.now() - t)} ms${prod ? ", 本番" : ""})`);
    return { contents: file.contents, css: css ? css.contents : null };
  };
}
async function buildPlugin(files, log, opts = {}) {
  let manifest = readManifest(files);
  const outputs = /* @__PURE__ */ new Map(), importedCss = [];
  const bundle2 = await createBundler(files, log, opts);
  for (const out of sourceList(manifest)) {
    if (files.has(out) && !isVendor(out)) {
      outputs.set(out, toBytes(files.get(out)));
      continue;
    }
    const entry = (out.endsWith(".js") || out.endsWith(".css")) && entryCandidates(out).find((p) => files.has(p));
    if (!entry) throw new Error(`manifest.json の "${out}" がありません${/\.(js|css)$/.test(out) ? `(${entryCandidates(out).join(" / ")} も無し)` : ""}`);
    const b = await bundle2(entry, out);
    outputs.set(out, b.contents);
    if (b.css) importedCss.push([out, b.css]);
  }
  if (importedCss.length) {
    const m = structuredClone(manifest);
    for (const [out, css] of importedCss) {
      const name = `css/${out.split("/").pop().replace(/\.js$/, "")}.css`;
      let cssName = name;
      for (let i = 2; outputs.has(cssName); i++) cssName = name.replace(/\.css$/, `-${i}.css`);
      outputs.set(cssName, css);
      for (const where of ["desktop", "mobile", "config"]) {
        if (!(m[where]?.js || []).some((f) => normalize(f) === out)) continue;
        m[where].css = [...m[where].css || [], cssName];
      }
      log.info(`${out} が import した CSS を ${cssName} に出しました`);
    }
    outputs.set("manifest.json", new TextEncoder().encode(JSON.stringify(m, null, 2)));
    manifest = m;
  }
  await validateManifest(manifest, outputs, log);
  const entries = {};
  for (const [k, v] of outputs) entries[k] = v;
  return { manifest, contentsZip: zipSync(entries, { level: 9 }), outputs };
}
var CUSTOMIZE_JSON = "customize.json";
var DEFAULT_CUSTOMIZE = { desktop: { js: ["src/desktop.ts"], css: [] }, mobile: { js: [], css: [] } };
function readCustomize(files) {
  if (!files.has(CUSTOMIZE_JSON)) return structuredClone(DEFAULT_CUSTOMIZE);
  let c;
  try {
    c = JSON.parse(files.get(CUSTOMIZE_JSON));
  } catch (e) {
    throw new Error(`${CUSTOMIZE_JSON} がJSONとして読めません: ${e.message}`);
  }
  const list = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : [];
  return { desktop: { js: list(c.desktop?.js), css: list(c.desktop?.css) }, mobile: { js: list(c.mobile?.js), css: list(c.mobile?.css) } };
}
async function buildCustomize(files, log, opts = {}) {
  const config = readCustomize(files);
  const bundle2 = await createBundler(files, log, opts);
  const outputs = /* @__PURE__ */ new Map();
  const list = { desktop: { js: [], css: [] }, mobile: { js: [], css: [] } };
  const used = /* @__PURE__ */ new Set();
  for (const where of ["desktop", "mobile"]) {
    for (const kind of ["js", "css"]) {
      for (const item of config[where][kind]) {
        if (/^https?:\/\//.test(item)) {
          list[where][kind].push({ url: item });
          continue;
        }
        const entry = item.replace(/^\.?\//, "");
        if (!files.has(entry)) throw new Error(`${CUSTOMIZE_JSON} の "${entry}" がありません`);
        let base = `${where === "mobile" ? "mobile-" : ""}${entry.split("/").pop().replace(/\.[^.]+$/, "")}`;
        let name = `${base}.${kind}`;
        for (let i = 2; used.has(name); i++) name = `${base}-${i}.${kind}`;
        used.add(name);
        const b = await bundle2(entry, `${kind}/${name}`);
        outputs.set(name, b.contents);
        list[where][kind].push({ name });
        if (b.css) {
          let cssName = `${base}.css`;
          for (let i = 2; used.has(cssName); i++) cssName = `${base}-${i}.css`;
          used.add(cssName);
          outputs.set(cssName, b.css);
          list[where].css.push({ name: cssName });
          log.info(`${entry} が import した CSS を ${cssName} に出しました`);
        }
      }
    }
  }
  if (!outputs.size && !Object.values(list).some((w) => w.js.length || w.css.length)) throw new Error(`${CUSTOMIZE_JSON} に入口がありません`);
  return { config, outputs, list };
}

// src/ide/actions/release.js
import { generateKey, pack } from "kintone-plugin-web-signer";
import { zipSync as zipSync2 } from "fflate";
function setupRelease(ctx) {
  const { state, log, appId, recordId } = ctx;
  const isPlugin = () => ctx.kind() === "plugin";
  const fileBase = () => safeName(ctx.projectName()).replace(/\s+/g, "-") || "project";
  async function buildOnly({ prod = ctx.settings.prod } = {}) {
    if (ctx.settings.typecheck) {
      const n = await ctx.typecheck({ quiet: true });
      if (n) throw new Error(`型エラーが ${n} 件あります(型チェックを OFF にすると無視してビルドできます)`);
    }
    log.info(`ビルドを始めます(${isPlugin() ? "プラグイン" : "カスタマイズ"}・${prod ? "本番" : "開発"})`);
    const t = performance.now();
    const r = isPlugin() ? await buildPlugin(state.files, log, { prod, vendor: ctx.vendorSubpath }) : await buildCustomize(state.files, log, { prod, vendor: ctx.vendorSubpath });
    log.ok(`ビルドしました (${Math.round(performance.now() - t)} ms)`);
    return r;
  }
  async function getKey() {
    ctx.record = await ctx.loadRecord();
    const f = ctx.record[F.key]?.value[0];
    if (f) return { ppk: dec2.decode(await downloadFile(f.fileKey)), isNew: false };
    log.info("秘密鍵が無いので、新しく作ります");
    return { ppk: await generateKey(), isNew: true };
  }
  async function buildAndPack({ skipSave = false, prod } = {}) {
    if (!isPlugin()) throw new Error("カスタマイズにはパッケージがありません(build / download / install を使ってください)");
    if (!skipSave && state.dirty().length) await ctx.save({ install: false });
    const { manifest, contentsZip } = await buildOnly({ prod });
    const { ppk, isNew } = await getKey();
    const { plugin, id } = await pack(contentsZip, ppk);
    const zipName = `${fileBase()}-${manifest.version}.zip`;
    const update = { [F.archive]: { value: [{ fileKey: await uploadFile(plugin, zipName, "application/zip") }] }, [F.id]: { value: id } };
    if (isNew) update[F.key] = { value: [{ fileKey: await uploadFile(enc.encode(ppk), `${id}.ppk`) }] };
    await api("/k/v1/record.json", "PUT", { app: appId, id: recordId, record: update });
    ctx.record = await ctx.loadRecord();
    ctx.updateStatus();
    log.ok(`パッケージしました: ${zipName} (${kb(plugin.length)}, ${id})`);
    return { plugin, id, zipName, manifest };
  }
  async function buildAndStore({ skipSave = false, prod } = {}) {
    if (!skipSave && state.dirty().length) await ctx.save({ install: false });
    const r = await buildOnly({ prod });
    const value = [];
    for (const [name, bytes] of r.outputs) value.push({ fileKey: await uploadFile(bytes, `${fileBase()}-${name}`, name.endsWith(".css") ? "text/css" : "text/javascript") });
    if (F.archive in ctx.record) {
      await api("/k/v1/record.json", "PUT", { app: appId, id: recordId, record: { [F.archive]: { value } } });
      ctx.record = await ctx.loadRecord();
      log.ok(`できあがりを保存しました: ${[...r.outputs.keys()].map((n) => `${fileBase()}-${n}`).join(", ")}`);
    }
    return r;
  }
  async function downloadable() {
    if (isPlugin()) {
      const r2 = await buildAndPack();
      return { bytes: r2.plugin, name: r2.zipName };
    }
    const r = await buildAndStore();
    const entries = {};
    for (const [n, b] of r.outputs) entries[`${fileBase()}-${n}`] = b;
    return { bytes: zipSync2(entries, { level: 9 }), name: `${fileBase()}.zip` };
  }
  async function buildAndInstall(opts = {}) {
    const t = performance.now();
    const app = ctx.targetApp();
    if (isPlugin()) {
      const { plugin, id, zipName } = await buildAndPack(opts);
      await install(plugin, id, zipName, log);
      if (app) await addToApp(app, id, log, { confirm: (t2, m) => ctx.confirm(t2, m, { ok: "本番に出す", danger: true }) });
      log.ok(`完了 (${((performance.now() - t) / 1e3).toFixed(1)} 秒)${app ? `  /k/${app}/` : ""}`);
      return;
    }
    if (!app) throw new Error("反映先のアプリがありません。反映先アプリのフィールドにアプリIDを入れてください(target <アプリID>)");
    const r = await buildAndStore(opts);
    if (!await deployCustomize(app, { list: r.list, outputs: r.outputs, prefix: fileBase() }, log, { confirm: (t2, m) => ctx.confirm(t2, m, { ok: "本番に出す", danger: true }) })) return;
    log.ok(`完了 (${((performance.now() - t) / 1e3).toFixed(1)} 秒)  /k/${app}/`);
  }
  Object.assign(ctx, { buildOnly, buildAndPack, buildAndStore, buildAndInstall, downloadable });
}

// src/ide/actions/zip.js
import { zipSync as zipSync3 } from "fflate";
import { unpack } from "kintone-plugin-web-signer";
function setupZip(ctx) {
  const { state, log } = ctx;
  async function importZipBytes(bytes, name) {
    const unpacked = /\.zip$/i.test(name) || !/\.(tar|tgz|gz)$/i.test(name) ? await unpack(bytes).catch(() => null) : null;
    let entries;
    if (unpacked) {
      log.info(`${name} はプラグインです(署名 ${unpacked.verified ? "OK" : "NG"}, ID ${unpacked.id})。中身を取り込みます`);
      entries = unpacked.contents;
    } else entries = readArchive(bytes, name);
    const paths = Object.keys(entries).filter((p) => !p.endsWith("/") && !p.startsWith("__MACOSX/") && !/(^|\/)\.DS_Store$/.test(p) && !/(^|\/)\._/.test(p) && !/\.ppk$/.test(p));
    const root2 = archiveRoot(paths);
    const list = paths.filter((p) => p.startsWith(root2)).map((p) => [normalize(p.slice(root2.length)), entries[p]]).filter(([p]) => !isVendor(p)).map(([p, b]) => [p, fromBytes(b)]);
    if (!list.length) throw new Error("取り込めるファイルがありませんでした");
    if (state.sourcePaths().length && !await ctx.confirm(`${list.length} 個のファイルを取り込みます`, "同じパスのファイルは上書きされます", { ok: "取り込む" })) return;
    ctx.addFiles(list);
    ctx.preloadModels();
    log.ok(`${list.length} 個のファイルを取り込みました(保存すると残ります。node_modules は npm install で入れ直します)`);
    if (entries.PUBKEY) log.warn("秘密鍵はプラグインの zip には入っていません。同じIDのまま更新するには、元の .ppk を秘密鍵のフィールドに添付してください");
    if (list.some(([p]) => p === "package.json")) await ctx.npmRestore();
  }
  async function importZip() {
    const file = await pickFile(ARCHIVE_ACCEPT);
    if (file) await importZipBytes(new Uint8Array(await file.arrayBuffer()), file.name);
  }
  async function exportZip() {
    const entries = {};
    for (const p of state.sourcePaths()) entries[p] = toBytes(state.files.get(p));
    const name = `${safeName(ctx.projectName()).replace(/\s+/g, "-") || "project"}-src.zip`;
    downloadBlob(zipSync3(entries, { level: 9 }), name);
    log.ok(`ソースを書き出しました: ${name}(node_modules は入れていません)`);
  }
  const root = ctx.ide.root;
  root.addEventListener("dragover", (e) => {
    if (!e.target.closest(".wik-tree") && [...e.dataTransfer?.items || []].some((i) => i.kind === "file")) e.preventDefault();
  });
  root.addEventListener("drop", (e) => {
    if (e.target.closest(".wik-tree")) return;
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    e.preventDefault();
    e.stopPropagation();
    ctx.run(async () => {
      if (isArchiveName(f.name)) await importZipBytes(new Uint8Array(await f.arrayBuffer()), f.name);
      else await ctx.uploadFiles(ctx.current && !isVendor(ctx.current) ? dirname(ctx.current) : "", [...e.dataTransfer.files]);
    });
  }, true);
  Object.assign(ctx, { importZip, exportZip });
}

// src/ide/actions/npm.js
function setupNpm(ctx) {
  const { state, log } = ctx;
  const { files } = state;
  const writeJson = (path, obj) => ctx.addFiles([[path, JSON.stringify(obj, null, 2) + "\n"]]);
  const vendored = (name) => {
    try {
      return JSON.parse(files.get(`${pkgDir(name)}package.json`));
    } catch {
      return null;
    }
  };
  const installedNames = () => [...new Set([...files.keys()].filter((p) => p.startsWith(NODE_MODULES) && p.endsWith("/package.json")).map((p) => p.slice(NODE_MODULES.length, -"/package.json".length)).filter((n) => !n.includes("/") || n.startsWith("@") && n.split("/").length === 2))];
  const filesOf = (name) => [...files.keys()].filter((p) => p.startsWith(pkgDir(name)));
  async function put(name, range, opts) {
    const { version, entries } = await fetchPackage(name, range, log, opts);
    const old = vendored(name);
    if (old && old.version !== version) ctx.dropFiles(filesOf(name));
    ctx.addFiles(entries, { collapseNew: true });
    const size = entries.reduce((s, [, t]) => s + t.length, 0);
    log.ok(`+ ${name}@${version}  → ${pkgDir(name)} (${kb(size)})`);
    return version;
  }
  async function npmRestore({ force = false, quiet = false } = {}) {
    const deps = readPackageJson(files).dependencies;
    const names = Object.keys(deps);
    for (const n of installedNames()) if (!deps[n]) {
      ctx.dropFiles(filesOf(n));
      log.info(`- ${n}(package.json に無いので外しました)`);
    }
    let fetched = 0;
    for (const n of names) {
      const v = vendored(n);
      if (!force && v && v._range === deps[n]) continue;
      await put(n, deps[n], { force });
      fetched++;
    }
    if (!quiet || fetched) log.ok(names.length ? `node_modules: ${names.length} パッケージ${fetched ? `(${fetched} 個を取得)` : "(そろっています)"}` : "dependencies は空です");
  }
  async function npmInstall(args, flags = []) {
    if (!args.length) return npmRestore({ force: flags.includes("--force") });
    const pkg = readPackageJson(files);
    for (const a of args) {
      const { name, range } = parseInstallArg(a);
      const r = await resolveRange(name, range);
      await put(name, r);
      pkg.dependencies[name] = r;
    }
    pkg.dependencies = Object.fromEntries(Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b)));
    writeJson("package.json", pkg);
    log.info("package.json を更新しました(保存すると残ります)");
  }
  function npmUninstall(args) {
    const pkg = readPackageJson(files);
    for (const n of args) {
      const had = !!pkg.dependencies[n] || filesOf(n).length;
      delete pkg.dependencies[n];
      ctx.dropFiles(filesOf(n));
      had ? log.ok(`- ${n}`) : log.warn(`${n} は入っていません`);
    }
    writeJson("package.json", pkg);
  }
  function npmLs() {
    const d = readPackageJson(files).dependencies;
    if (!Object.keys(d).length) return log.info("(なし)");
    for (const [n, r] of Object.entries(d)) {
      const v = vendored(n);
      log.plain(`${n}@${r}  ${v ? `\x1B[32m${v.version}\x1B[0m` : "\x1B[31m未取得(npm install)\x1B[0m"}`);
    }
  }
  async function npmOutdated() {
    const d = readPackageJson(files).dependencies;
    if (!Object.keys(d).length) {
      log.info("dependencies は空です");
      return;
    }
    for (const [n, r] of Object.entries(d)) {
      const { version } = await registryInfo(n);
      const cur = vendored(n)?.version || r;
      (cur === version ? log.info : log.warn)(`${n}: ${cur} → 最新 ${version}`);
    }
  }
  async function npmView(name) {
    if (!name) {
      log.warn("npm view <pkg>");
      return;
    }
    const info = await registryInfo(name);
    log.plain(`\x1B[1m${info.name}@${info.version}\x1B[0m ${info.description || ""}`);
    if (info.homepage) log.plain(info.homepage);
    log.plain(`license: ${info.license || "-"}  deps: ${Object.keys(info.dependencies || {}).length}`);
  }
  async function vendorSubpath(name, sub) {
    const deps = readPackageJson(files).dependencies;
    let v = vendored(name);
    if (!v || v._range !== deps[name]) {
      await put(name, deps[name]);
      v = vendored(name);
    }
    if (!sub) return `${pkgDir(name)}index.mjs`;
    const [path, text] = await fetchSubpath(name, v.version, sub, log);
    ctx.addFiles([[path, text]], { collapseNew: true });
    log.ok(`+ ${name}${sub} → ${path}`);
    return path;
  }
  Object.assign(ctx, { npmInstall, npmUninstall, npmRestore, npmLs, npmOutdated, npmView, vendorSubpath });
}

// src/ide/actions/misc.js
function setupMisc(ctx) {
  const { state, log, appId, recordId } = ctx;
  const { files } = state;
  const writeJson = (path, obj) => ctx.addFiles([[path, JSON.stringify(obj, null, 2) + "\n"]]);
  function bumpVersion(kind) {
    let manifest;
    try {
      manifest = JSON.parse(files.get("manifest.json"));
    } catch {
      throw new Error("manifest.json が読めません");
    }
    const [a, b, c] = String(manifest.version).split(".").map((x) => parseInt(x, 10) || 0);
    const next = /^\d+(\.\d+){0,2}$/.test(kind) ? kind : kind === "major" ? `${a + 1}.0.0` : kind === "minor" ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
    manifest.version = /^\d+$/.test(String(manifest.version)) && !/\./.test(next) ? Number(next) : next;
    writeJson("manifest.json", manifest);
    if (files.has("package.json")) {
      const pkg = readPackageJson(files);
      pkg.version = String(next);
      writeJson("package.json", pkg);
    }
    log.ok(`バージョン: ${a}.${b}.${c} → ${next}`);
  }
  const pluginId = () => ctx.record[F.id] && ctx.record[F.id].value;
  async function pluginList() {
    const { plugins } = await api("/k/v1/plugins.json", "GET", { limit: 100 });
    if (!plugins.length) {
      log.info("インストール済みのプラグインはありません");
      return;
    }
    for (const p of plugins) log.plain(`${p.id === pluginId() ? "\x1B[32m*" : " "} ${p.id}  v${p.version}  ${p.name}\x1B[0m`);
  }
  async function pluginApps() {
    const id = pluginId();
    if (!id) {
      log.warn("まだパッケージしていません");
      return;
    }
    const { apps } = await api("/k/v1/plugin/apps.json", "GET", { id, limit: 100 });
    if (!apps.length) log.info("このプラグインを追加しているアプリはありません");
    for (const a of apps) log.plain(`#${a.id}  ${a.name}  /k/${a.id}/`);
  }
  async function pluginUninstall() {
    const id = pluginId();
    if (!id) {
      log.warn("まだパッケージしていません");
      return;
    }
    if (!await ctx.confirm("プラグインをアンインストールします", `${location.hostname} から ${id} を外します。追加しているアプリからも外れます`, { ok: "アンインストール", danger: true })) return;
    await api("/k/v1/plugin.json", "DELETE", { id });
    log.ok("アンインストールしました");
  }
  async function setTargetApp(n) {
    const app = n === "" || n == null ? null : Number(n);
    if (app !== null && !app) throw new Error("target <アプリID>");
    if (!(F.targetApp in ctx.record)) throw new Error(`フィールド「${F.targetApp}」がありません`);
    await api("/k/v1/record.json", "PUT", { app: appId, id: recordId, record: { [F.targetApp]: { value: app ? String(app) : "" } } });
    ctx.record = await ctx.loadRecord();
    ctx.updateStatus();
    log.ok(app ? `反映先のアプリを #${app} にしました  /k/${app}/` : "反映先のアプリを外しました");
  }
  Object.assign(ctx, { bumpVersion, pluginList, pluginApps, pluginUninstall, setTargetApp });
}

// src/ide/sample.js
var ICON = "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGMwnvmfJMQwqmFUw/DVAAA4MssQTFf6UAAAAABJRU5ErkJggg==";
var SAMPLE = {
  "manifest.json": JSON.stringify({
    manifest_version: 1,
    version: "0.1.0",
    type: "APP",
    name: { ja: "サンプルプラグイン", en: "Sample plugin" },
    description: { ja: "kintone Plugin IDE で作ったサンプル", en: "Made with kintone Plugin IDE" },
    homepage_url: { ja: "https://cybozu.dev/ja/kintone/", en: "https://kintone.dev/en/" },
    icon: "image/icon.png",
    desktop: { js: ["js/desktop.js"], css: ["css/desktop.css"] },
    config: { html: "html/config.html", js: ["js/config.js"], css: [], required_params: ["message"] }
  }, null, 2) + "\n",
  "package.json": JSON.stringify({ name: "sample-plugin", version: "0.1.0", private: true, dependencies: { dayjs: "^1.11.0" } }, null, 2) + "\n",
  "src/desktop.ts": [
    "import dayjs from 'dayjs';",
    "import { banner } from './lib/banner';",
    "",
    "// kintone.$PLUGIN_ID は読み込まれた瞬間にしか取れないので、最初に受け取っておく",
    "const PLUGIN_ID = kintone.$PLUGIN_ID;",
    "",
    "kintone.events.on('app.record.index.show', (event) => {",
    "  const { message = 'こんにちは' } = kintone.plugin.app.getConfig(PLUGIN_ID);",
    "  const space = kintone.app.getHeaderMenuSpaceElement();",
    "  if (space && !space.querySelector('.sample-banner')) {",
    "    space.append(banner(`${message}。いまは ${dayjs().format('YYYY/MM/DD HH:mm')} です`));",
    "  }",
    "  return event;",
    "});",
    ""
  ].join("\n"),
  "src/lib/banner.ts": [
    "export function banner(text: string): HTMLElement {",
    "  const el = document.createElement('span');",
    "  el.className = 'sample-banner';",
    "  el.textContent = text;",
    "  return el;",
    "}",
    ""
  ].join("\n"),
  "src/desktop.css": ".sample-banner {\n  padding: 4px 10px;\n  border-radius: 6px;\n  background: #2b6cb0;\n  color: #fff;\n  font-weight: 600;\n}\n",
  "src/config.ts": [
    "const PLUGIN_ID = kintone.$PLUGIN_ID;",
    "",
    "const form = document.querySelector<HTMLFormElement>('#sample-config')!;",
    "const input = form.querySelector<HTMLInputElement>('input[name=message]')!;",
    "input.value = kintone.plugin.app.getConfig(PLUGIN_ID).message ?? 'こんにちは';",
    "",
    "form.addEventListener('submit', (e) => {",
    "  e.preventDefault();",
    "  kintone.plugin.app.setConfig({ message: input.value });",
    "});",
    "document.querySelector('#sample-cancel')!.addEventListener('click', () => history.back());",
    ""
  ].join("\n"),
  "html/config.html": [
    '<form id="sample-config">',
    '  <label>あいさつの言葉 <input name="message" class="kintoneplugin-input-text"></label>',
    "  <p>",
    '    <button type="submit" class="kintoneplugin-button-dialog-ok">保存</button>',
    '    <button type="button" id="sample-cancel" class="kintoneplugin-button-dialog-cancel">キャンセル</button>',
    "  </p>",
    "</form>",
    ""
  ].join("\n"),
  // kintone の型は @kintone/dts-gen を URL のまま読む(エディタの補完・型チェック用。ビルドには関係しない)
  "image/icon.png": BINARY_PREFIX + ICON
};
var manifestFor = (ja, en) => SAMPLE["manifest.json"].replace("サンプルプラグイン", ja).replace("Sample plugin", en);
var pkgFor = (name, deps) => JSON.stringify({ name, version: "0.1.0", private: true, dependencies: deps }, null, 2) + "\n";
var common = {
  "src/config.ts": SAMPLE["src/config.ts"],
  "html/config.html": SAMPLE["html/config.html"],
  "image/icon.png": SAMPLE["image/icon.png"]
};
var mountTs = (importLine, mountLine) => [
  importLine,
  "",
  "const PLUGIN_ID = kintone.$PLUGIN_ID;",
  "",
  "kintone.events.on('app.record.index.show', (event) => {",
  "  const space = kintone.app.getHeaderMenuSpaceElement();",
  "  if (space && !space.querySelector('.sample-root')) {",
  "    const target = document.createElement('span');",
  "    target.className = 'sample-root';",
  "    space.append(target);",
  "    const { message = 'こんにちは' } = kintone.plugin.app.getConfig(PLUGIN_ID);",
  `    ${mountLine}`,
  "  }",
  "  return event;",
  "});",
  ""
].join("\n");
var SCSS = [
  "// css/desktop.css は src/desktop.scss から作られる(.css / .scss / .sass / .less のどれでもいい)",
  "$accent: #2b6cb0;",
  "",
  ".sample-root {",
  "  display: inline-flex;",
  "  margin-left: 8px;",
  "  button { border-color: $accent; }",
  "}",
  ""
].join("\n");
var SAMPLES = {
  ts: SAMPLE,
  svelte: {
    "manifest.json": manifestFor("Svelte サンプル", "Svelte sample"),
    "package.json": pkgFor("svelte-sample", { svelte: "^5.0.0" }),
    "src/desktop.ts": mountTs("import { mount } from 'svelte';\nimport App from './App.svelte';", "mount(App, { target, props: { message } });"),
    "src/App.svelte": [
      '<script lang="ts">',
      "  import { clicks } from './clicks.svelte';",
      "",
      "  let { message }: { message: string } = $props();",
      "  let count = $state(0);",
      "  let doubled = $derived(count * 2);",
      "<\/script>",
      "",
      "<button onclick={() => { count++; clicks.total++; }}>",
      "  {message} ・ {count} 回(×2 = {doubled}、全体 {clicks.total})",
      "</button>",
      "",
      "<style>",
      "  /* このコンポーネントの中だけに効く */",
      "  button { padding: 4px 12px; border-radius: 6px; background: #ff3e00; color: #fff; border: 2px solid; font-weight: 600; cursor: pointer; }",
      "</style>",
      ""
    ].join("\n"),
    "src/clicks.svelte.ts": "// .svelte.ts ではルーン($state など)がコンポーネントの外でも使える\nexport const clicks = $state({ total: 0 });\n",
    "src/desktop.scss": SCSS,
    ...common
  },
  vue: {
    "manifest.json": manifestFor("Vue サンプル", "Vue sample"),
    "package.json": pkgFor("vue-sample", { vue: "^3.5.0" }),
    "src/desktop.ts": mountTs("import { createApp } from 'vue';\nimport App from './App.vue';", "createApp(App, { message }).mount(target);"),
    "src/App.vue": [
      '<script setup lang="ts">',
      "import { computed, ref } from 'vue';",
      "",
      "const props = defineProps<{ message: string }>();",
      "const count = ref(0);",
      "const doubled = computed(() => count.value * 2);",
      "<\/script>",
      "",
      "<template>",
      '  <button @click="count++">{{ props.message }} ・ {{ count }} 回(×2 = {{ doubled }})</button>',
      "</template>",
      "",
      '<style scoped lang="scss">',
      "$green: #42b883;",
      "button { padding: 4px 12px; border-radius: 6px; background: $green; color: #fff; border: 2px solid; font-weight: 600; cursor: pointer; }",
      "</style>",
      ""
    ].join("\n"),
    "src/desktop.scss": SCSS,
    ...common
  }
};

// src/ide/commands.js
function commandsFor(ctx) {
  const { log, settings } = ctx;
  const plugin = ctx.kind() === "plugin";
  const pluginOnly = (name) => () => log.warn(`${name} はプラグインのときだけ使えます`);
  const cmds = {
    npm: {
      usage: "npm <install|uninstall|ls|outdated|view> …",
      help: "node_modules に入れて package.json に固定。引数なしの install で package.json の通りにそろえる",
      run: ([sub, ...rest], { flags }) => {
        if (["install", "i", "add", "ci"].includes(sub)) return ctx.npmInstall(sub === "ci" ? [] : rest, sub === "ci" ? ["--force"] : flags);
        if (["uninstall", "remove", "rm", "un"].includes(sub)) return ctx.npmUninstall(rest);
        if (["ls", "list"].includes(sub)) return ctx.npmLs();
        if (sub === "outdated") return ctx.npmOutdated();
        if (["view", "info", "show"].includes(sub)) return ctx.npmView(rest[0]);
        return log.error(`npm ${sub || ""} には対応していません(install / ci / uninstall / ls / outdated / view)`);
      }
    },
    build: { usage: "build [--prod]", help: "ビルドだけ(Ctrl/Cmd+B)", run: (_, { flags }) => ctx.buildOnly({ prod: flags.includes("--prod") || settings.prod }) },
    install: { help: plugin ? "保存 → ビルド → パッケージ → インストール → 反映先のアプリに追加(Ctrl/Cmd+Enter)" : "保存 → ビルド → 反映先のアプリのカスタマイズに入れる(Ctrl/Cmd+Enter)", run: () => ctx.buildAndInstall() },
    download: { usage: "download [path]", help: `引数なし: ${plugin ? "プラグインの zip" : "JS / CSS をまとめた zip"} / パスを渡すとそのファイル(フォルダは zip)`, run: async ([p]) => {
      if (p) return ctx.ide.download(normalize(p));
      const r = await ctx.downloadable();
      downloadBlob(r.bytes, r.name);
    } },
    check: { help: "型チェック", run: () => ctx.typecheck() },
    upload: { exclusive: false, usage: "upload [dir]", help: "画像などのファイルをアップロード", run: ([d]) => ctx.pickAndUpload(d ? normalize(d) : "") },
    sample: {
      usage: `sample <${Object.keys(SAMPLES).join("|")}>`,
      help: "サンプルに入れ替える",
      run: async ([name]) => {
        const files = SAMPLES[name];
        if (!files) return log.error(`sample ${Object.keys(SAMPLES).join(" | ")}`);
        const cur = ctx.state.sourcePaths();
        if (cur.length && !await ctx.confirm(`${name} のサンプルに入れ替えます`, `今のファイル(${cur.length} 個)は消えます。保存するまでレコードは変わりません`, { ok: "入れ替える", danger: true })) return;
        ctx.ide.vfs.batch(() => {
          for (const c of ctx.ide.vfs.list("")) if (c.name !== "node_modules") ctx.ide.vfs.remove(c.path);
        });
        ctx.addFiles(Object.entries(files));
        ctx.openFile("src/desktop.ts");
        log.ok(`${name} のサンプルを入れました`);
        return ctx.npmRestore();
      }
    },
    import: { help: "zip / tar.gz を取り込む(プラグインの zip も可)", run: () => ctx.importZip() },
    export: { help: "ソースを zip で書き出す", run: () => ctx.exportZip() },
    target: { usage: "target [アプリID]", help: "反映先のアプリを設定(引数なしで外す)", run: ([id]) => ctx.setTargetApp(id ?? "") },
    app: { exclusive: false, help: "反映先のアプリを開く", run: () => {
      const a = ctx.targetApp();
      return a ? window.open(`/k/${a}/`, "_blank") : log.warn("反映先のアプリが未設定です(target <id>)");
    } },
    set: {
      exclusive: false,
      usage: "set <prod|typecheck|format|watch> <on|off>",
      help: "設定を切り替える(下のバーでも切り替えられる)",
      run: ([k, v]) => {
        if (!(k in settings)) return log.error(`設定は ${Object.keys(settings).join(" / ")} です`);
        settings[k] = v !== "off";
        saveSettings(settings);
        ctx.updateStatus();
        return log.ok(`${k}: ${settings[k] ? "ON" : "OFF"}`);
      }
    },
    save: { help: "保存(Ctrl/Cmd+S)", run: () => ctx.save() },
    settings: { exclusive: false, help: plugin ? "プラグインの設定(名前・説明・バージョン・アイコン・設定画面の項目)" : "カスタマイズの設定(入口のファイル・反映先)", run: () => ctx.openSettings() },
    fields: { usage: "fields [アプリID]", help: "アプリのフォームから src/fields.ts を作る(レコードの型・フィールドコード)", run: ([a]) => ctx.generateFields(a) },
    // プラグインだけ
    pack: { help: "ビルドしてパッケージ(レコードに保存)", run: plugin ? () => ctx.buildAndPack() : pluginOnly("pack") },
    icon: { help: "プラグインのアイコンを作る", run: () => ctx.openIconMaker() },
    version: { usage: "version <patch|minor|major|x.y.z>", help: "manifest.json と package.json のバージョンを上げる", run: plugin ? ([k]) => ctx.bumpVersion(k || "patch") : pluginOnly("version") },
    plugin: {
      usage: "plugin <ls|apps|rm|config>",
      help: "インストール済み一覧 / 追加しているアプリ / アンインストール / 反映先のアプリでの設定画面を開く",
      run: ([sub]) => {
        if (!plugin) return pluginOnly("plugin")();
        if (["ls", "list"].includes(sub)) return ctx.pluginList();
        if (sub === "apps") return ctx.pluginApps();
        if (["rm", "uninstall"].includes(sub)) return ctx.pluginUninstall();
        if (sub === "config") {
          const a = ctx.targetApp(), id = ctx.pluginIdValue();
          if (!a || !id) return log.warn("反映先のアプリとプラグインIDが要ります(一度インストールしてから)");
          return window.open(`/k/admin/app/${a}/plugin/config?pluginId=${id}`, "_blank");
        }
        return log.error("plugin ls / plugin apps / plugin rm / plugin config");
      }
    }
  };
  if (!plugin) {
    delete cmds.pack;
    delete cmds.version;
    delete cmds.plugin;
    delete cmds.icon;
  }
  return cmds;
}

// src/plugin/ui.js
function h(tag, props = {}, ...children) {
  const el2 = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "style" && typeof v === "object") Object.assign(el2.style, v);
    else if (k.startsWith("on") && typeof v === "function") el2.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "className" || k === "textContent" || k === "value" || k === "checked" || k === "disabled" || k === "selected" || k === "src" || k === "title") el2[k] = v;
    else el2.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el2.append(c instanceof Node ? c : String(c));
  return el2;
}
var field = (label, hint, ...control) => h("div", { className: "wik-field" }, h("label", {}, label, hint ? h("small", {}, hint) : null), h("div", {}, ...control));
var input = (value, props = {}) => h("input", { type: "text", value: value ?? "", spellcheck: false, ...props });
function select(options, value, props = {}) {
  return h("select", props, options.map(([v, label]) => h("option", { value: v, selected: String(v) === String(value) }, label)));
}
var button = (label, onclick, props = {}) => h("button", { className: `wik-btn${props.primary ? " primary" : ""}`, onclick, type: "button", ...props, primary: void 0 }, label);

// src/plugin/icon.js
var ICONIFY = "https://api.iconify.design";
var SETS = "material-symbols,mdi,lucide,tabler,ph,fluent,carbon";
var SIZE = 128;
var DEFAULT_ICON = { mode: "icon", icon: "material-symbols:extension", text: "P", bg: "#3498db", fg: "#ffffff", shape: "rounded", padding: 22 };
var shapes = /* @__PURE__ */ new Map();
async function iconSvg(id, color) {
  const [set, name] = id.split(":");
  if (!shapes.has(id)) {
    shapes.set(id, fetch(`${ICONIFY}/${set}.json?icons=${encodeURIComponent(name)}`).then((r) => r.json()).then((d) => {
      const icon = d.icons?.[name] || d.aliases?.[name] && d.icons?.[d.aliases[name].parent];
      if (!icon) throw new Error(`アイコンが見つかりません: ${id}`);
      return { body: icon.body, w: icon.width || d.width || 24, h: icon.height || d.height || 24 };
    }).catch((e) => {
      shapes.delete(id);
      throw e;
    }));
  }
  const { body, w, h: h2 } = await shapes.get(id);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h2}" width="${SIZE}" height="${SIZE}" color="${color}">${body.replace(/currentColor/g, color)}</svg>`;
}
async function loadImage(src) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  return img;
}
function shapePath(ctx, shape) {
  const r = shape === "circle" ? SIZE / 2 : shape === "rounded" ? SIZE * 0.22 : 0;
  ctx.beginPath();
  if (shape === "circle") ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2);
  else ctx.roundRect(0, 0, SIZE, SIZE, r);
}
async function drawIcon(canvas, o) {
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.save();
  if (o.shape !== "none") {
    shapePath(ctx, o.shape);
    ctx.fillStyle = o.bg;
    ctx.fill();
    ctx.clip();
  }
  const pad = Math.round(SIZE * o.padding / 100);
  if (o.mode === "icon" && o.icon) {
    const svg = await iconSvg(o.icon, o.fg);
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    try {
      ctx.drawImage(await loadImage(url), pad, pad, SIZE - pad * 2, SIZE - pad * 2);
    } finally {
      URL.revokeObjectURL(url);
    }
  } else if (o.mode === "text") {
    const t = [...o.text || "?"].slice(0, 2).join("");
    ctx.fillStyle = o.fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = SIZE - pad * 2;
    ctx.font = `700 ${size}px system-ui, "Hiragino Sans", "Meiryo", sans-serif`;
    while (ctx.measureText(t).width > SIZE - pad * 2 && size > 10) {
      size -= 4;
      ctx.font = `700 ${size}px system-ui, "Hiragino Sans", "Meiryo", sans-serif`;
    }
    ctx.fillText(t, SIZE / 2, SIZE / 2 + size * 0.04);
  } else if (o.mode === "image" && o.image) {
    const img = await loadImage(o.image);
    const s = Math.min((SIZE - pad * 2) / img.width, (SIZE - pad * 2) / img.height);
    ctx.drawImage(img, (SIZE - img.width * s) / 2, (SIZE - img.height * s) / 2, img.width * s, img.height * s);
  }
  ctx.restore();
}
var toPng = (canvas) => new Promise((resolve) => canvas.toBlob((b) => b.arrayBuffer().then((a) => resolve(new Uint8Array(a))), "image/png"));
function iconMaker({ initial, onApply, log }) {
  const s = { ...DEFAULT_ICON, ...initial };
  const canvas = h("canvas", { width: SIZE, height: SIZE, style: { width: "96px", height: "96px", borderRadius: "8px", background: "repeating-conic-gradient(#8884 0 25%, transparent 0 50%) 0 0/12px 12px" } });
  const small = h("canvas", { width: SIZE, height: SIZE, style: { width: "32px", height: "32px" } });
  let timer;
  const redraw = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        await drawIcon(canvas, s);
        small.getContext("2d").clearRect(0, 0, SIZE, SIZE);
        small.getContext("2d").drawImage(canvas, 0, 0);
      } catch (e) {
        log?.warn?.(e.message);
      }
    }, 60);
  };
  const results = h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, 40px)", gap: "4px", maxHeight: "220px", overflow: "auto", marginTop: "6px" } });
  const showIcons = (names) => {
    results.replaceChildren(...names.map((n) => {
      const [set, name] = n.split(":");
      return h("button", {
        type: "button",
        title: n,
        className: "wik-icon-btn",
        style: { width: "40px", height: "40px", border: n === s.icon ? "1px solid var(--wik-accent)" : "1px solid transparent" },
        onclick: () => {
          s.icon = n;
          s.mode = "icon";
          sync();
          showIcons(names);
        }
      }, h("img", { src: `${ICONIFY}/${set}/${name}.svg?color=%23888888`, alt: n, width: 24, height: 24, loading: "lazy" }));
    }));
  };
  let searchTimer;
  const search = input("", {
    type: "search",
    placeholder: "英語で検索(例: calendar, mail, chart, user, check)",
    oninput: () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        const q = search.value.trim();
        if (!q) return;
        try {
          const r = await fetch(`${ICONIFY}/search?query=${encodeURIComponent(q)}&limit=120&prefixes=${SETS}`).then((x) => x.json());
          if (r.icons?.length) showIcons(r.icons);
          else results.replaceChildren(h("span", { className: "desc" }, "見つかりませんでした"));
        } catch (e) {
          results.replaceChildren(h("span", { className: "err" }, `検索できませんでした: ${e.message}`));
        }
      }, 300);
    }
  });
  showIcons([
    "material-symbols:extension",
    "material-symbols:calendar-month",
    "material-symbols:mail",
    "material-symbols:bar-chart",
    "material-symbols:person",
    "material-symbols:check-circle",
    "material-symbols:settings",
    "material-symbols:search",
    "material-symbols:notifications",
    "material-symbols:table",
    "material-symbols:map",
    "material-symbols:print",
    "material-symbols:sync",
    "material-symbols:upload",
    "material-symbols:download",
    "material-symbols:edit",
    "material-symbols:link",
    "material-symbols:schedule",
    "mdi:robot",
    "mdi:calculator",
    "mdi:file-document",
    "mdi:chart-timeline",
    "lucide:sparkles",
    "lucide:wand-2"
  ]);
  const text = input(s.text, { maxlength: 2, style: { width: "80px" }, oninput: () => {
    s.text = text.value;
    s.mode = "text";
    sync();
  } });
  const file = h("input", {
    type: "file",
    accept: "image/*",
    onchange: () => {
      const f = file.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        s.image = r.result;
        s.mode = "image";
        sync();
      };
      r.readAsDataURL(f);
    }
  });
  const mode = select([["icon", "アイコン集から"], ["text", "文字で"], ["image", "画像から"]], s.mode, { style: { width: "160px" }, onchange: () => {
    s.mode = mode.value;
    sync();
  } });
  const bg = h("input", { type: "color", value: s.bg, oninput: () => {
    s.bg = bg.value;
    redraw();
  } });
  const fg = h("input", { type: "color", value: s.fg, oninput: () => {
    s.fg = fg.value;
    redraw();
  } });
  const shape = select([["rounded", "角丸"], ["circle", "円"], ["square", "四角"], ["none", "背景なし"]], s.shape, { style: { width: "120px" }, onchange: () => {
    s.shape = shape.value;
    redraw();
  } });
  const pad = h("input", { type: "range", min: 0, max: 40, value: s.padding, oninput: () => {
    s.padding = Number(pad.value);
    redraw();
  } });
  const swatches = ["#3498db", "#2ecc71", "#e67e22", "#e74c3c", "#9b59b6", "#1abc9c", "#34495e", "#f1c40f", "#ffffff"].map((c) => h("button", { type: "button", title: c, style: { width: "20px", height: "20px", borderRadius: "4px", border: "1px solid var(--wik-border)", background: c, cursor: "pointer" }, onclick: () => {
    s.bg = c;
    bg.value = c;
    if (c === "#ffffff" && s.fg === "#ffffff") {
      s.fg = "#333333";
      fg.value = s.fg;
    }
    redraw();
  } }));
  const iconRow = field("アイコン", "Iconify のアイコン集(Material Symbols / MDI / Lucide など)", search, results);
  const textRow = field("文字", "2文字まで", text);
  const imageRow = field("画像", "PNG / JPEG / SVG", file);
  function sync() {
    iconRow.style.display = s.mode === "icon" ? "" : "none";
    textRow.style.display = s.mode === "text" ? "" : "none";
    imageRow.style.display = s.mode === "image" ? "" : "none";
    mode.value = s.mode;
    redraw();
  }
  const apply = button("このアイコンにする", async () => {
    try {
      await drawIcon(canvas, s);
      onApply(await toPng(canvas), { ...s, image: void 0 });
    } catch (e) {
      log?.error?.(e.message);
    }
  }, { primary: true });
  const el2 = h(
    "div",
    {},
    h("div", { className: "row", style: { gap: "16px", alignItems: "center", margin: "8px 0 12px" } }, canvas, h("div", { className: "row", style: { gap: "6px" } }, small, h("span", { className: "desc" }, "一覧での見え方")), apply),
    field("作り方", null, mode),
    iconRow,
    textRow,
    imageRow,
    field("背景", null, h("div", { className: "row" }, bg, ...swatches)),
    field("前景(アイコン・文字)", null, fg),
    field("形", null, shape),
    field("余白", null, pad)
  );
  sync();
  return el2;
}
async function letterIcon(name) {
  const canvas = document.createElement("canvas");
  await drawIcon(canvas, { ...DEFAULT_ICON, mode: "text", text: [...(name || "P").trim()][0] || "P" });
  return toPng(canvas);
}

// src/plugin/configgen.js
var SCHEMA_PATH = "config.schema.json";
var MARK = "// 自動生成: config.schema.json から作った。設定画面の「設定項目」で項目を変えると作り直す";
var ITEM_TYPES = [
  ["text", "文字(1行)"],
  ["textarea", "文字(複数行)"],
  ["number", "数値"],
  ["checkbox", "チェック"],
  ["select", "選択肢"],
  ["field", "フィールド(1つ)"],
  ["fields", "フィールド(複数)"],
  ["color", "色"]
];
var TS_TYPE = { text: "string", textarea: "string", number: "number", checkbox: "boolean", select: "string", field: "string", fields: "string[]", color: "string" };
var DEFAULT = { text: "", textarea: "", number: 0, checkbox: false, select: "", field: "", fields: [], color: "#3498db" };
function normalizeSchema(schema) {
  const items = (schema?.items || []).filter((i) => i && /^[A-Za-z_][\w]*$/.test(i.key || ""));
  return { title: schema?.title || "", items: items.map((i) => ({ type: "text", label: i.key, ...i })) };
}
function settingsTs(schema) {
  const s = normalizeSchema(schema);
  const def = (i) => JSON.stringify(i.default ?? (i.type === "select" ? (i.options || [])[0] ?? "" : DEFAULT[i.type]));
  return [
    MARK,
    "",
    "/** プラグインの設定 */",
    "export type Settings = {",
    ...s.items.map((i) => `  /** ${i.label}${i.help ? ` ・ ${i.help}` : ""} */
  ${i.key}: ${i.type === "select" && i.options?.length ? i.options.map((o) => JSON.stringify(o)).join(" | ") : TS_TYPE[i.type]};`),
    "};",
    "",
    "export const DEFAULTS: Settings = {",
    ...s.items.map((i) => `  ${i.key}: ${def(i)},`),
    "};",
    "",
    `export const REQUIRED: (keyof Settings)[] = ${JSON.stringify(s.items.filter((i) => i.required).map((i) => i.key))};`,
    "",
    "// kintone の設定は全部文字列で保存される。ここで型に戻す",
    "export function parseSettings(raw: Record<string, string> = {}): Settings {",
    "  const s = { ...DEFAULTS } as Record<string, unknown>;",
    ...s.items.map((i) => {
      const r = `raw.${i.key}`;
      if (i.type === "number") return `  if (${r} !== undefined && ${r} !== '') s.${i.key} = Number(${r});`;
      if (i.type === "checkbox") return `  if (${r} !== undefined) s.${i.key} = ${r} === 'true';`;
      if (i.type === "fields") return `  if (${r}) { try { s.${i.key} = JSON.parse(${r}); } catch { /* 壊れていたら既定値 */ } }`;
      return `  if (${r} !== undefined) s.${i.key} = ${r};`;
    }),
    "  return s as Settings;",
    "}",
    "",
    "export function toConfig(s: Settings): Record<string, string> {",
    "  return {",
    ...s.items.map((i) => `    ${i.key}: ${i.type === "fields" ? `JSON.stringify(s.${i.key})` : `String(s.${i.key})`},`),
    "  };",
    "}",
    "",
    "/** デスクトップ側で: const settings = loadSettings(kintone.$PLUGIN_ID) */",
    "export function loadSettings(pluginId: string): Settings {",
    "  return parseSettings(kintone.plugin.app.getConfig(pluginId) || {});",
    "}",
    ""
  ].join("\n");
}
function configTs(schema) {
  const s = normalizeSchema(schema);
  return `${MARK}
import { parseSettings, toConfig, REQUIRED, type Settings } from './settings';

const PLUGIN_ID = kintone.$PLUGIN_ID;
type Item = { key: keyof Settings; label: string; type: string; help?: string; required?: boolean; options?: string[]; fieldTypes?: string[]; default?: unknown };
const ITEMS: Item[] = ${JSON.stringify(s.items, null, 2)};

type FieldInfo = { code: string; label: string; type: string };
async function appFields(): Promise<FieldInfo[]> {
  // 設定画面はアプリの設定の途中なので、運用前(preview)のフォームを読む
  const r = await kintone.api(kintone.api.url('/k/v1/preview/app/form/fields.json', true), 'GET', { app: kintone.app.getId() });
  const out: FieldInfo[] = [];
  for (const f of Object.values<any>(r.properties)) {
    if (f.type === 'SUBTABLE') for (const c of Object.values<any>(f.fields)) out.push({ code: c.code, label: \`\${f.label} / \${c.label}\`, type: c.type });
    else out.push({ code: f.code, label: f.label, type: f.type });
  }
  return out;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...children: (Node | string)[]) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) (e as any)[k] = v;
  e.append(...children);
  return e;
}

async function main() {
  const root = document.querySelector<HTMLElement>('#plugin-config')!;
  const settings = parseSettings(kintone.plugin.app.getConfig(PLUGIN_ID) || {});
  const needsFields = ITEMS.some((i) => i.type === 'field' || i.type === 'fields');
  const fields = needsFields ? await appFields() : [];
  const readers: Record<string, () => unknown> = {};
  const form = el('form', { className: 'pc-form' });

  for (const item of ITEMS) {
    const id = \`pc-\${item.key}\`;
    let control: HTMLElement;
    const v = settings[item.key] as any;
    const choices = (types?: string[]) => fields.filter((f) => !types?.length || types.includes(f.type));
    switch (item.type) {
      case 'textarea': { const c = el('textarea', { id, value: v ?? '', rows: 4 }); readers[item.key] = () => c.value; control = c; break; }
      case 'number': { const c = el('input', { id, type: 'number', value: String(v ?? '') }); readers[item.key] = () => Number(c.value); control = c; break; }
      case 'checkbox': { const c = el('input', { id, type: 'checkbox', checked: !!v }); readers[item.key] = () => c.checked; control = el('label', { className: 'pc-check' }, c, item.label); break; }
      case 'color': { const c = el('input', { id, type: 'color', value: v || '#3498db' }); readers[item.key] = () => c.value; control = c; break; }
      case 'select': {
        const c = el('select', { id }, ...(item.options || []).map((o) => el('option', { value: o, selected: o === v }, o)));
        readers[item.key] = () => c.value; control = c; break;
      }
      case 'field': {
        const c = el('select', { id }, el('option', { value: '' }, '(選んでください)'), ...choices(item.fieldTypes).map((f) => el('option', { value: f.code, selected: f.code === v }, \`\${f.label}(\${f.code})\`)));
        readers[item.key] = () => c.value; control = c; break;
      }
      case 'fields': {
        const box = el('div', { className: 'pc-checks' });
        const picked = new Set<string>(Array.isArray(v) ? v : []);
        for (const f of choices(item.fieldTypes)) {
          const c = el('input', { type: 'checkbox', value: f.code, checked: picked.has(f.code) });
          box.append(el('label', { className: 'pc-check' }, c, \`\${f.label}(\${f.code})\`));
        }
        readers[item.key] = () => [...box.querySelectorAll<HTMLInputElement>('input:checked')].map((c) => c.value);
        control = box; break;
      }
      default: { const c = el('input', { id, type: 'text', value: v ?? '' }); readers[item.key] = () => c.value; control = c; }
    }
    form.append(el('div', { className: 'pc-row' },
      item.type === 'checkbox' ? el('div') : el('label', { htmlFor: id, className: 'pc-label' }, item.label, item.required ? el('span', { className: 'pc-req' }, ' *') : ''),
      el('div', {}, control, item.help ? el('p', { className: 'pc-help' }, item.help) : '')));
  }

  const error = el('p', { className: 'pc-error' });
  const save = el('button', { type: 'submit', className: 'pc-save' }, '保存');
  const cancel = el('button', { type: 'button', className: 'pc-cancel', onclick: () => history.back() }, 'キャンセル');
  form.append(error, el('div', { className: 'pc-buttons' }, cancel, save));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const next = { ...settings } as Record<string, unknown>;
    for (const [k, read] of Object.entries(readers)) next[k] = read();
    const missing = REQUIRED.filter((k) => next[k] === '' || next[k] === undefined || (Array.isArray(next[k]) && !(next[k] as unknown[]).length));
    if (missing.length) { error.textContent = \`入力してください: \${missing.map((k) => ITEMS.find((i) => i.key === k)?.label || k).join('、')}\`; return; }
    kintone.plugin.app.setConfig(toConfig(next as Settings));
  });
  root.replaceChildren(form);
}

main().catch((e) => { document.querySelector('#plugin-config')!.textContent = \`設定画面を表示できませんでした: \${e.message}\`; });
`;
}
var configCss = () => `${MARK.replace("//", "/*")} */
.pc-form { max-width: 720px; padding: 8px 0 24px; font-size: 14px; color: #333; }
.pc-row { display: grid; grid-template-columns: 220px 1fr; gap: 6px 16px; align-items: start; padding: 12px 0; border-bottom: 1px solid #e3e7e8; }
.pc-label { font-weight: bold; padding-top: 6px; }
.pc-req { color: #e74c3c; }
.pc-form input[type=text], .pc-form input[type=number], .pc-form select, .pc-form textarea {
  box-sizing: border-box; width: 100%; max-width: 420px; padding: 6px 8px; border: 1px solid #e3e7e8; border-radius: 4px; background: #fff; font: inherit; box-shadow: inset 0 1px 2px #0000000d;
}
.pc-form input[type=color] { width: 48px; height: 32px; padding: 0; border: 1px solid #e3e7e8; }
.pc-check { display: flex; gap: 6px; align-items: center; padding: 3px 0; }
.pc-checks { max-height: 220px; overflow: auto; border: 1px solid #e3e7e8; border-radius: 4px; padding: 6px 10px; max-width: 420px; }
.pc-help { margin: 4px 0 0; color: #888; font-size: 12px; }
.pc-error { color: #e74c3c; min-height: 1em; }
.pc-buttons { display: flex; gap: 12px; margin-top: 16px; }
.pc-buttons button { min-width: 120px; height: 40px; border-radius: 4px; font: inherit; cursor: pointer; }
.pc-save { background: #3498db; border: 1px solid #3498db; color: #fff; font-weight: bold; }
.pc-cancel { background: #f7f9fa; border: 1px solid #e3e7e8; color: #3498db; }
`;
var configHtml = () => `<!-- ${MARK.slice(3)} -->
<div id="plugin-config"></div>
`;
function generateConfigFiles(schema, files) {
  const out = { "src/settings.ts": settingsTs(schema), "src/config.ts": configTs(schema), "src/config.css": configCss(), "html/config.html": configHtml() };
  const written = [], skipped = [];
  for (const [p, text] of Object.entries(out)) {
    const cur = files.get(p);
    if (cur !== void 0 && !cur.includes("自動生成")) {
      skipped.push(p);
      continue;
    }
    if (cur !== text) written.push([p, text]);
  }
  return { written, skipped };
}
function applyConfigToManifest(manifest, schema) {
  const s = normalizeSchema(schema);
  manifest.config = {
    ...manifest.config || {},
    html: "html/config.html",
    js: [.../* @__PURE__ */ new Set([...(manifest.config?.js || []).filter((f) => f !== "js/config.js"), "js/config.js"])],
    css: [.../* @__PURE__ */ new Set([...(manifest.config?.css || []).filter((f) => f !== "css/config.css"), "css/config.css"])],
    required_params: s.items.filter((i) => i.required).map((i) => i.key)
  };
  if (!manifest.config.required_params.length) delete manifest.config.required_params;
  return manifest;
}

// src/plugin/fields.js
var T = {
  SINGLE_LINE_TEXT: "kintone.fieldTypes.SingleLineText",
  MULTI_LINE_TEXT: "kintone.fieldTypes.MultiLineText",
  RICH_TEXT: "kintone.fieldTypes.RichText",
  NUMBER: "kintone.fieldTypes.Number",
  CALC: "kintone.fieldTypes.Calc",
  RADIO_BUTTON: "kintone.fieldTypes.RadioButton",
  DROP_DOWN: "kintone.fieldTypes.DropDown",
  CHECK_BOX: "kintone.fieldTypes.CheckBox",
  MULTI_SELECT: "kintone.fieldTypes.MultiSelect",
  DATE: "kintone.fieldTypes.Date",
  TIME: "kintone.fieldTypes.Time",
  DATETIME: "kintone.fieldTypes.DateTime",
  LINK: "kintone.fieldTypes.Link",
  FILE: "kintone.fieldTypes.File",
  USER_SELECT: "kintone.fieldTypes.UserSelect",
  ORGANIZATION_SELECT: "kintone.fieldTypes.OrganizationSelect",
  GROUP_SELECT: "kintone.fieldTypes.GroupSelect",
  RECORD_NUMBER: "kintone.fieldTypes.RecordNumber",
  CREATOR: "kintone.fieldTypes.Creator",
  MODIFIER: "kintone.fieldTypes.Modifier",
  CREATED_TIME: "kintone.fieldTypes.CreatedTime",
  UPDATED_TIME: "kintone.fieldTypes.UpdatedTime",
  __ID__: "kintone.fieldTypes.Id",
  __REVISION__: "kintone.fieldTypes.Revision",
  STATUS: '{ type?: "STATUS"; value: string }',
  STATUS_ASSIGNEE: '{ type?: "STATUS_ASSIGNEE"; value: { code: string; name: string }[] }',
  CATEGORY: '{ type?: "CATEGORY"; value: string[] }'
};
var SKIP = /* @__PURE__ */ new Set(["LABEL", "SPACER", "HR", "GROUP", "REFERENCE_TABLE"]);
var key = (code) => /^[A-Za-z_$][\w$]*$/.test(code) ? code : JSON.stringify(code);
var comment = (f) => `/** ${f.label}${f.label !== f.code ? `(${f.code})` : ""} ・ ${f.type}${f.options ? ` ・ ${Object.keys(f.options).join(" / ")}` : ""} */`;
async function fetchFields(app) {
  const r = await api("/k/v1/app/form/fields.json", "GET", { app });
  const app2 = await api("/k/v1/app.json", "GET", { id: app }).catch(() => ({ name: "" }));
  return { properties: r.properties, name: app2.name };
}
var listFields = (properties) => Object.values(properties).filter((f) => !SKIP.has(f.type));
function fieldsTs(app, { properties, name }) {
  const lines = [
    `// アプリ ${app}${name ? `「${name}」` : ""} のフィールドから作った型(fields コマンドで作り直せる)`,
    `// ${(/* @__PURE__ */ new Date()).toLocaleString()} 時点`,
    "",
    "/** レコードの型。kintone.events.on の event.record などに */",
    "export type AppRecord = {"
  ];
  const consts = [];
  for (const f of Object.values(properties)) {
    if (SKIP.has(f.type)) continue;
    if (f.type === "SUBTABLE") {
      lines.push(`  ${comment(f)}`);
      lines.push(`  ${key(f.code)}: {`);
      lines.push('    type?: "SUBTABLE";');
      lines.push("    value: { id: string; value: {");
      for (const c of Object.values(f.fields)) {
        if (SKIP.has(c.type)) continue;
        lines.push(`      ${comment(c)}`);
        lines.push(`      ${key(c.code)}: ${T[c.type] || "{ value: unknown }"};`);
        consts.push([c.code, `${f.code} の列`]);
      }
      lines.push("    } }[];");
      lines.push("  };");
    } else {
      lines.push(`  ${comment(f)}`);
      lines.push(`  ${key(f.code)}: ${T[f.type] || "{ value: unknown }"};`);
    }
    consts.push([f.code, f.label]);
  }
  lines.push("};", "", "/** フィールドコード(打ち間違いを型でふせぐ) */", "export const FIELDS = {");
  for (const [code, label] of consts) lines.push(`  ${key(code)}: ${JSON.stringify(code)}, // ${label}`);
  lines.push("} as const;", "", "export type FieldCode = keyof typeof FIELDS;", "");
  return lines.join("\n");
}

// src/plugin/views.js
var LANGS = [["ja", "日本語"], ["en", "英語"], ["zh", "中国語(簡体)"], ["zh-TW", "中国語(繁体)"], ["es", "スペイン語"]];
var FIELD_TYPES = ["SINGLE_LINE_TEXT", "MULTI_LINE_TEXT", "RICH_TEXT", "NUMBER", "CALC", "DATE", "TIME", "DATETIME", "LINK", "DROP_DOWN", "RADIO_BUTTON", "CHECK_BOX", "MULTI_SELECT", "USER_SELECT", "ORGANIZATION_SELECT", "GROUP_SELECT", "FILE", "RECORD_NUMBER", "SUBTABLE"];
var json = (o) => JSON.stringify(o, null, 2) + "\n";
var link = (href, text) => h("a", { href, target: "_blank", style: { color: "var(--wik-accent)" } }, text);
function setupPluginViews(ctx) {
  const { ide } = ctx;
  const { vfs, log } = ide;
  const readJson = (p, fallback) => {
    try {
      return JSON.parse(vfs.readText(p));
    } catch {
      return fallback;
    }
  };
  const iconUrl = () => {
    const m = readJson("manifest.json", {});
    const v = m.icon && vfs.read(m.icon);
    return v instanceof Uint8Array ? URL.createObjectURL(new Blob([v], { type: "image/png" })) : null;
  };
  function openSettings() {
    if (ctx.kind() === "customize") ide.openView({ id: "customize-settings", title: "カスタマイズの設定", render: renderCustomize });
    else ide.openView({ id: "plugin-settings", title: "プラグインの設定", render: renderSettings });
  }
  function targetAppField(hint) {
    const a = ctx.targetApp();
    const app = input(String(a || ""), { type: "number", style: { width: "120px" }, placeholder: "アプリID(任意)" });
    const pid = ctx.pluginIdValue();
    return field(
      "反映先のアプリ",
      hint,
      h("div", { className: "row" }, app, button("保存", () => ide.run(() => ctx.setTargetApp(app.value)))),
      h(
        "div",
        { className: "row", style: { marginTop: "6px" } },
        a ? link(`/k/${a}/`, "アプリを開く") : null,
        a ? link(`/k/admin/app/flow?app=${a}`, "アプリの設定を開く") : null,
        a && pid && ctx.kind() === "plugin" ? link(`/k/admin/app/${a}/plugin/config?pluginId=${pid}`, "プラグインの設定画面を開く") : null
      )
    );
  }
  function renderSettings(root) {
    let lastManifest = null, lastSchema = null;
    const urls = [];
    const draw = () => {
      for (const u of urls.splice(0)) URL.revokeObjectURL(u);
      const m = readJson("manifest.json", null);
      lastManifest = vfs.readText("manifest.json");
      lastSchema = vfs.readText(SCHEMA_PATH) ?? null;
      if (!m) {
        root.replaceChildren(h(
          "div",
          { className: "wik-form" },
          h("h2", {}, "プラグインの設定"),
          h("p", { className: "err" }, "manifest.json が無いか、JSON として読めません")
        ));
        return;
      }
      const save = (fn) => {
        const cur = readJson("manifest.json", m);
        fn(cur);
        const text = json(cur);
        lastManifest = text;
        vfs.write("manifest.json", text);
      };
      const lang = (key2, label, hint, multi) => LANGS.map(([code, name], i) => field(
        i === 0 ? label : "",
        i === 0 ? hint : null,
        h(
          "div",
          { className: "row" },
          h("span", { style: { width: "120px", color: "var(--wik-muted)", fontSize: "12px" } }, name),
          multi ? h("textarea", { rows: 2, value: m[key2]?.[code] ?? "" }) : input(m[key2]?.[code] ?? "")
        )
      ));
      const bind = (rows, key2) => rows.forEach((row, i) => {
        const el2 = row.querySelector("input,textarea");
        el2.addEventListener("change", () => save((cur) => {
          const code = LANGS[i][0];
          cur[key2] = { ...cur[key2] || {} };
          if (el2.value.trim()) cur[key2][code] = el2.value.trim();
          else delete cur[key2][code];
          if (!Object.keys(cur[key2]).length) delete cur[key2];
        }));
      });
      const names = lang("name", "名前", "日本語か英語のどちらかは必須。一覧にはブラウザの言語のものが出る");
      const descs = lang("description", "説明", null, true);
      const homes = lang("homepage_url", "ホームページ", "URL(任意)");
      bind(names, "name");
      bind(descs, "description");
      bind(homes, "homepage_url");
      const ver = input(String(m.version ?? ""), { style: { width: "120px" }, onchange: () => save((c) => {
        c.version = /^\d+$/.test(ver.value) ? Number(ver.value) : ver.value;
      }) });
      const bump = (k) => button(k, () => {
        ctx.bumpVersion(k);
        draw();
      });
      const iconSrc = iconUrl();
      if (iconSrc) urls.push(iconSrc);
      const preview = h("img", { src: iconSrc || "", alt: "", style: { width: "56px", height: "56px", borderRadius: "8px", background: "var(--wik-side)", border: "1px solid var(--wik-border)" } });
      const makerBox = h("div", { style: { display: "none", marginTop: "8px", padding: "4px 16px", border: "1px solid var(--wik-border)", borderRadius: "8px" } });
      const openMaker = button("アイコンを作る…", () => {
        if (makerBox.style.display === "none") {
          makerBox.replaceChildren(iconMaker({
            initial: readJson(".plugin-icon.json", DEFAULT_ICON),
            log,
            onApply: (bytes, settings) => {
              const path = readJson("manifest.json", {}).icon || "image/icon.png";
              vfs.batch(() => {
                vfs.write(path, bytes);
                vfs.write(".plugin-icon.json", json(settings));
              });
              save((c) => {
                c.icon = path;
              });
              const u = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
              urls.push(u);
              preview.src = u;
              log.ok(`アイコンを ${path} に作りました(128×128 PNG)`);
            }
          }));
          makerBox.style.display = "";
        } else makerBox.style.display = "none";
      });
      const list = (where, kind) => {
        const ta = h("textarea", { rows: 2, value: (m[where]?.[kind] || []).join("\n"), style: { fontFamily: "ui-monospace, monospace", fontSize: "12px" } });
        ta.addEventListener("change", () => save((c) => {
          const v = ta.value.split("\n").map((s) => s.trim()).filter(Boolean);
          c[where] = { ...c[where] || {}, [kind]: v };
          if (!c[where].js?.length && !c[where].css?.length && where === "mobile") delete c.mobile;
        }));
        return ta;
      };
      root.replaceChildren(h(
        "div",
        { className: "wik-form" },
        h("h2", {}, "プラグインの設定"),
        h("p", { className: "desc" }, "ここで変えると manifest.json に入ります(レコードへの保存は Ctrl/Cmd+S)"),
        h("h3", {}, "基本"),
        ...names,
        ...descs,
        field("バージョン", "整数か x.y.z", h("div", { className: "row" }, ver, bump("patch"), bump("minor"), bump("major"))),
        ...homes,
        h("h3", {}, "アイコン"),
        field("アイコン", `${m.icon || "(未設定)"}・一覧では 56×56 くらいで出る`, h("div", { className: "row" }, preview, openMaker), makerBox),
        h("h3", {}, "反映"),
        targetAppField("インストールしたあと、このアプリに追加して更新する"),
        h("h3", {}, "設定画面"),
        schemaEditor(m, save),
        h("h3", {}, "型"),
        field(
          "フィールドの型",
          "反映先のアプリのフォームから src/fields.ts を作る(レコードの型とフィールドコードの定数)",
          h("div", { className: "row" }, button("作る / 作り直す", () => ide.run(() => ctx.generateFields())), h("span", { className: "desc", style: { margin: 0 } }, "import { FIELDS, type AppRecord } from './fields'"))
        ),
        h("h3", {}, "ファイル(manifest の desktop / mobile)"),
        field("PC の JS", "1行に1つ。URL も書ける", list("desktop", "js")),
        field("PC の CSS", null, list("desktop", "css")),
        field("モバイルの JS", null, list("mobile", "js")),
        field("モバイルの CSS", null, list("mobile", "css"))
      ));
    };
    function schemaEditor(m, save) {
      const schema = normalizeSchema(readJson(SCHEMA_PATH, { items: [] }));
      const enabled = !!m.config;
      const box = h("div", {});
      const write = () => {
        const text = json(schema);
        lastSchema = text;
        vfs.write(SCHEMA_PATH, text);
      };
      const regenerate = () => {
        const files = new Map([...vfs.walk()].map(([p, v]) => [p, typeof v === "string" ? v : void 0]));
        const { written, skipped } = generateConfigFiles(schema, files);
        vfs.batch(() => {
          for (const [p, t] of written) vfs.write(p, t);
        });
        save((c) => applyConfigToManifest(c, schema));
        if (written.length) log.ok(`設定画面を作りました: ${written.map(([p]) => p).join(", ")}`);
        if (skipped.length) log.warn(`手で直してあるので作り直しませんでした: ${skipped.join(", ")}(作り直すなら、そのファイルを消してから)`);
        if (!written.length && !skipped.length) log.info("設定画面は最新です");
      };
      const table = () => {
        const rows = schema.items.map((it, i) => {
          const upd = (k, v) => {
            it[k] = v;
            write();
          };
          const type = select(ITEM_TYPES, it.type, { onchange: () => {
            upd("type", type.value);
            draw2();
          } });
          const extra = it.type === "select" ? input((it.options || []).join(", "), { placeholder: "選択肢(カンマ区切り)", onchange: (e) => upd("options", e.target.value.split(",").map((s) => s.trim()).filter(Boolean)) }) : it.type === "field" || it.type === "fields" ? select([["", "すべてのフィールド"], ...FIELD_TYPES.map((t) => [t, t])], (it.fieldTypes || [])[0] || "", { onchange: (e) => upd("fieldTypes", e.target.value ? [e.target.value] : []) }) : input(it.default ?? "", { placeholder: "既定値", onchange: (e) => upd("default", it.type === "number" ? Number(e.target.value) : it.type === "checkbox" ? e.target.value === "true" : e.target.value) });
          return h(
            "tr",
            {},
            h("td", {}, input(it.key, { style: { width: "120px" }, onchange: (e) => {
              if (/^[A-Za-z_]\w*$/.test(e.target.value)) upd("key", e.target.value);
              else {
                log.warn("キーは英数字と _ だけ(先頭は数字以外)");
                e.target.value = it.key;
              }
            } })),
            h("td", {}, input(it.label, { onchange: (e) => upd("label", e.target.value) })),
            h("td", {}, type),
            h("td", {}, extra),
            h("td", { style: { textAlign: "center" } }, h("input", { type: "checkbox", checked: !!it.required, onchange: (e) => upd("required", e.target.checked) })),
            h("td", {}, input(it.help || "", { placeholder: "説明", onchange: (e) => upd("help", e.target.value) })),
            h(
              "td",
              { style: { whiteSpace: "nowrap" } },
              h("button", { type: "button", className: "wik-icon-btn", title: "上へ", onclick: () => {
                if (i) {
                  schema.items.splice(i - 1, 0, schema.items.splice(i, 1)[0]);
                  write();
                  draw2();
                }
              } }, "↑"),
              h("button", { type: "button", className: "wik-icon-btn", title: "削除", onclick: () => {
                schema.items.splice(i, 1);
                write();
                draw2();
              } }, "×")
            )
          );
        });
        return h("table", {}, h("tr", {}, ...["キー", "ラベル", "種類", "選択肢 / 既定値", "必須", "説明", ""].map((t) => h("th", {}, t))), ...rows);
      };
      const draw2 = () => {
        box.replaceChildren(
          table(),
          h(
            "div",
            { className: "row", style: { marginTop: "8px" } },
            button("項目を追加", () => {
              let n = schema.items.length + 1;
              while (schema.items.some((i) => i.key === `item${n}`)) n++;
              schema.items.push({ key: `item${n}`, label: `項目${n}`, type: "text" });
              write();
              draw2();
            }),
            button("設定画面を作り直す", () => regenerate(), { primary: true }),
            h("span", { className: "desc", style: { margin: 0 } }, "デスクトップ側では: import { loadSettings } from './settings'; const s = loadSettings(kintone.$PLUGIN_ID);")
          )
        );
      };
      const toggle = h("input", {
        type: "checkbox",
        checked: enabled,
        onchange: () => {
          if (toggle.checked) {
            if (!schema.items.length) schema.items.push({ key: "message", label: "表示する文言", type: "text", required: true });
            write();
            regenerate();
          } else save((c) => {
            delete c.config;
          });
          draw();
        }
      });
      if (enabled) draw2();
      return h(
        "div",
        {},
        field("設定画面を使う", "アプリの管理者が、アプリごとにプラグインの設定を変えられる画面", h("label", { className: "row" }, toggle, "使う")),
        enabled ? field("設定項目", "ここに並べた項目で設定画面ができる。src/settings.ts に型も作る", box) : null
      );
    }
    draw();
    const off = vfs.onChange((changes) => {
      if (changes.some((c) => c.path === "manifest.json" && vfs.readText("manifest.json") !== lastManifest || c.path === SCHEMA_PATH && (vfs.readText(SCHEMA_PATH) ?? null) !== lastSchema)) {
        if (!root.contains(root.ownerDocument.activeElement) && !root.getRootNode().activeElement?.closest?.(".wik-view")) draw();
      }
    });
    return () => {
      off();
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }
  function renderCustomize(root) {
    let last = null;
    const draw = () => {
      let cfg;
      try {
        cfg = readCustomize({ has: (p) => vfs.isFile(p), get: (p) => vfs.readText(p) });
      } catch (e) {
        root.replaceChildren(h("div", { className: "wik-form" }, h("h2", {}, "カスタマイズの設定"), h("p", { className: "err" }, e.message)));
        return;
      }
      last = vfs.readText(CUSTOMIZE_JSON) ?? null;
      const save = () => {
        const t = json(cfg);
        last = t;
        vfs.write(CUSTOMIZE_JSON, t);
      };
      const list = (where, kind, hint) => {
        const ta = h("textarea", { rows: 3, value: cfg[where][kind].join("\n"), style: { fontFamily: "ui-monospace, monospace", fontSize: "12px" } });
        ta.addEventListener("change", () => {
          cfg[where][kind] = ta.value.split("\n").map((x) => x.trim()).filter(Boolean);
          save();
        });
        return field(`${where === "desktop" ? "PC" : "モバイル"}の ${kind.toUpperCase()}`, hint, ta);
      };
      root.replaceChildren(h(
        "div",
        { className: "wik-form" },
        h("h2", {}, "カスタマイズの設定"),
        h("p", { className: "desc" }, `入口のファイルを並べると、それぞれ1つの ${"JS / CSS"} にまとめて(npm のパッケージも入れて)アプリに入れます。${CUSTOMIZE_JSON} に入ります`),
        h("h3", {}, "入口"),
        list("desktop", "js", "1行に1つ。src/desktop.ts など。URL も書ける(そのまま読み込む)"),
        list("desktop", "css", "src/desktop.css / .scss / .less など"),
        list("mobile", "js", null),
        list("mobile", "css", null),
        h("h3", {}, "反映"),
        targetAppField("この アプリの「JavaScript / CSSでカスタマイズ」に入れる。ほかのファイルや URL は残す"),
        h("h3", {}, "型"),
        field(
          "フィールドの型",
          "反映先のアプリのフォームから src/fields.ts を作る(レコードの型とフィールドコードの定数)",
          h("div", { className: "row" }, button("作る / 作り直す", () => ide.run(() => ctx.generateFields())), h("span", { className: "desc", style: { margin: 0 } }, "import { FIELDS, type AppRecord } from './fields'"))
        )
      ));
    };
    draw();
    const off = vfs.onChange((changes) => {
      if (changes.some((c) => c.path === CUSTOMIZE_JSON && (vfs.readText(CUSTOMIZE_JSON) ?? null) !== last) && !root.getRootNode().activeElement?.closest?.(".wik-view")) draw();
    });
    return off;
  }
  async function generateFields(appArg) {
    const app = Number(appArg) || ctx.targetApp();
    if (!app) throw new Error("アプリがありません。反映先のアプリを設定するか、fields <アプリID>");
    const info = await fetchFields(app);
    const text = fieldsTs(app, info);
    vfs.write("src/fields.ts", text);
    log.ok(`src/fields.ts を作りました(アプリ ${app}${info.name ? `「${info.name}」` : ""}、${listFields(info.properties).length} フィールド)`);
    ide.open("src/fields.ts", { pinned: false });
  }
  function openIconMaker() {
    ide.openView({ id: "plugin-icon", title: "アイコンを作る", render: (root) => {
      const name = ctx.projectName();
      const first = [...name || "P"][0];
      const initial = readJson(".plugin-icon.json", null) || { ...DEFAULT_ICON, mode: "text", text: first };
      const done = h("p", { className: "desc" }, "作らなければ、頭文字のアイコン(今のもの)のまま");
      root.replaceChildren(h(
        "div",
        { className: "wik-form" },
        h("h2", {}, "アイコンを作る"),
        h("p", { className: "desc" }, "kintone のプラグイン一覧に出るアイコンです。あとから「プラグインの設定」でも作り直せます"),
        iconMaker({
          initial,
          log,
          onApply: (bytes, settings) => {
            const path = readJson("manifest.json", {}).icon || "image/icon.png";
            vfs.batch(() => {
              vfs.write(path, bytes);
              vfs.write(".plugin-icon.json", json(settings));
            });
            done.textContent = `${path} に作りました。保存すると残ります`;
            log.ok(`アイコンを ${path} に作りました(128×128 PNG)`);
          }
        }),
        done,
        h("div", { className: "row", style: { marginTop: "12px" } }, button("閉じる", () => ide.closeView("plugin-icon")))
      ));
    } });
  }
  Object.assign(ctx, { openSettings, openIconMaker, generateFields });
}

// src/plugin/scaffold.js
var json2 = (o) => JSON.stringify(o, null, 2) + "\n";
var DESKTOP = `kintone.events.on('app.record.index.show', (event) => {
  return event;
});
`;
function scaffold(kind, name) {
  const files = { "package.json": json2({ private: true, dependencies: {} }), "src/desktop.ts": DESKTOP };
  if (kind === "customize") {
    files[CUSTOMIZE_JSON] = json2(DEFAULT_CUSTOMIZE);
    return files;
  }
  files["manifest.json"] = json2({
    manifest_version: 1,
    version: "0.1.0",
    type: "APP",
    name: { ja: name, en: name },
    description: { ja: name, en: name },
    icon: "image/icon.png",
    desktop: { js: ["js/desktop.js"], css: [] }
  });
  return files;
}

// src/ide/index.js
var opened = null;
function openIDE() {
  opened ?? (opened = start().catch((e) => {
    opened = null;
    throw e;
  }));
  return opened;
}
async function start() {
  const appId = kintone.app.getId();
  const recordId = kintone.app.record.getId();
  const { createIDE, VFS } = await loadKit();
  const ctx = {
    appId,
    recordId,
    draftKey: `kintone-plugin-ide:draft:${location.host}:${appId}:${recordId}`,
    settings: loadSettings(),
    savedOnce: false,
    log: Object.fromEntries(["info", "ok", "warn", "error", "plain"].map((k) => [k, (t) => console.log(`[IDE ${k}]`, t)]))
  };
  ctx.loadRecord = async () => (await api("/k/v1/record.json", "GET", { app: appId, id: recordId })).record;
  ctx.record = await ctx.loadRecord();
  const sources = await readSources(ctx.record);
  const vfs = new VFS();
  vfs.batch(() => {
    for (const d of sources.dirs) vfs.mkdir(d);
    for (const [p, t] of sources.files) vfs.write(p, toVfs(t));
  });
  const val = (code) => ctx.record[code]?.value;
  const kind = val(F.kind) === CONFIG.KIND.customize ? "customize" : "plugin";
  ctx.kind = () => kind;
  ctx.targetApp = () => Number(val(F.targetApp)) || 0;
  ctx.pluginIdValue = () => val(F.id) || "";
  ctx.manifestInfo = () => {
    try {
      const m = JSON.parse(vfs.readText("manifest.json"));
      return { name: m.name.ja || m.name.en, version: m.version };
    } catch {
      return null;
    }
  };
  ctx.projectName = () => (val(F.name) || "").trim() || ctx.manifestInfo()?.name || (kind === "plugin" ? "plugin" : "customize");
  const KIND_LABEL = kind === "plugin" ? "プラグイン" : "カスタマイズ";
  const { settings } = ctx;
  const toggle = (key2, label) => {
    const b = document.createElement("button");
    b.textContent = `${label}: ${settings[key2] ? "ON" : "OFF"}`;
    b.title = `クリックで切り替え(set ${key2} on/off)`;
    b.onclick = () => {
      settings[key2] = !settings[key2];
      saveSettings(settings);
      ctx.updateStatus();
    };
    return b;
  };
  const vendorPkg = (path) => {
    const rest = path.slice(NODE_MODULES.length).split("/");
    return rest[0] && (rest[0].startsWith("@") ? rest.slice(0, 2).join("/") : rest[0]);
  };
  const ide = await createIDE({
    vfs,
    locale: "ja",
    isVendor,
    title: () => {
      const m = kind === "plugin" ? ctx.manifestInfo() : null;
      return `${ctx.projectName()}${m ? ` v${m.version}` : ""}  ・  ${KIND_LABEL}  ・  レコード ${recordId}`;
    },
    typescript: {
      // kintone の型(@kintone/dts-gen)
      extraLibs: [
        { url: CONFIG.CDN.kintoneDts, path: "node_modules/@types/kintone/index.d.ts" },
        // dts-gen にまだ無い新しい API
        { content: extra_d_default, path: "node_modules/@types/kintone/extra.d.ts" }
      ]
    },
    actions: [
      { id: "settings", label: `${KIND_LABEL}の設定`, exclusive: false, run: () => ctx.openSettings() },
      { id: "save", label: "保存", keys: "Mod+S", run: () => ctx.save() },
      { id: "build", label: "ビルド", keys: "Mod+B", run: () => ctx.buildOnly() },
      { id: "download", label: "ダウンロード", title: kind === "plugin" ? "プラグインの zip をダウンロード" : "JS / CSS をまとめた zip をダウンロード", run: async () => {
        const r = await ctx.downloadable();
        downloadBlob(r.bytes, r.name);
      } },
      ...canInstall() ? [{
        id: "install",
        label: kind === "plugin" ? "インストール" : "アプリに反映",
        keys: "Mod+Enter",
        primary: true,
        title: kind === "plugin" ? "保存 → ビルド → パッケージ → インストール → 反映先のアプリに追加" : "保存 → ビルド → 反映先のアプリの JS / CSS カスタマイズに入れる",
        run: () => ctx.buildAndInstall()
      }] : [],
      { id: "close", label: "閉じる", exclusive: false, run: () => ide.close() }
    ],
    status: () => {
      const app = ctx.targetApp();
      const pid = ctx.pluginIdValue();
      const b = (t) => {
        const e = document.createElement("b");
        e.textContent = t;
        return e;
      };
      const span = (...c) => {
        const e = document.createElement("span");
        e.append(...c);
        return e;
      };
      return [
        span(b(KIND_LABEL)),
        toggle("prod", "本番ビルド"),
        toggle("typecheck", "型チェック"),
        toggle("format", "保存時に整形"),
        toggle("watch", kind === "plugin" ? "保存でインストール" : "保存で反映"),
        span("反映先: ", b(app ? `#${app}` : "なし")),
        ...kind === "plugin" ? [span("ID: ", b(pid ? pid.slice(0, 8) + "…" : "未作成"))] : []
      ];
    },
    contextMenu: ({ path, readonly }) => {
      if (readonly && path.startsWith(NODE_MODULES)) {
        const pkg = vendorPkg(path);
        return pkg ? [{ label: `npm uninstall ${pkg}`, run: () => ide.run(() => ctx.npmUninstall([pkg])) }] : [];
      }
      return [];
    },
    commands: commandsFor(ctx),
    onChange: () => ctx.saveDraft?.(),
    beforeClose: async () => !ide.dirty().length || ide.ui.confirm("保存していない変更があります", "閉じても、下書きはこのブラウザに残ります", { ok: "閉じる" }),
    onClose: () => {
      window.removeEventListener("beforeunload", guard);
      opened = null;
      delete window.__kintonePluginIDE;
      const clean = location.href.replace(/([?&#])ide=1(&|$)/, (_, a, b) => b ? a : "").replace(/[?&#]$/, "");
      if (clean !== location.href) history.replaceState(history.state, "", clean);
      if (ctx.savedOnce) location.reload();
    }
  });
  const guard = (e) => {
    if (ide.dirty().length) {
      e.preventDefault();
      e.returnValue = "";
    }
  };
  window.addEventListener("beforeunload", guard);
  ctx.state = createState(vfs, ide, sources.from);
  Object.assign(ctx, {
    ide,
    log: ide.log,
    run: ide.run,
    confirm: (title, message, opts) => ide.ui.confirm(title, message, opts),
    ask: (o) => ide.ui.dialog(o),
    updateStatus: () => ide.refresh(),
    refreshStatus: () => ide.refresh(),
    openFile: (p, line, column) => ide.open(p, { line, column }),
    get current() {
      return ide.current;
    },
    addFiles: (entries) => vfs.batch(() => {
      for (const [p, t] of entries) vfs.write(p, toVfs(t));
    }),
    dropFiles: (paths) => vfs.batch(() => {
      for (const p of paths) vfs.remove(p);
      for (const p of paths) for (let d = dirname(p); d && isVendor(d); d = dirname(d)) if (vfs.isDir(d) && !vfs.list(d).length) vfs.remove(d);
    }),
    makeFolder: (p) => vfs.mkdir(p),
    preloadModels: () => ide.editors.preload(),
    typecheck: (o) => ide.typecheck(o),
    formatFiles: async (paths) => {
      const n = await ide.format(paths);
      ide.log.ok(`整形しました(${n} ファイルを変更)`);
    },
    uploadFiles: (dir, list) => ide.upload(dir, list),
    pickAndUpload: (dir) => {
      const input2 = document.createElement("input");
      input2.type = "file";
      input2.multiple = true;
      input2.onchange = () => ide.run(() => ide.upload(dir, [...input2.files]));
      input2.click();
    },
    showDiff: (p) => ide.editors.open(p, { kind: "diff" })
  });
  setupSave(ctx);
  setupRelease(ctx);
  setupZip(ctx);
  setupNpm(ctx);
  setupMisc(ctx);
  setupPluginViews(ctx);
  const { log } = ide;
  const fresh = !ctx.state.sourcePaths().length;
  if (fresh) {
    vfs.batch(() => {
      for (const [p, t] of Object.entries(scaffold(kind, ctx.projectName()))) vfs.write(p, t);
    });
    if (kind === "plugin") vfs.write("image/icon.png", await letterIcon(ctx.projectName()));
    log.info(`${KIND_LABEL}の最小限のファイルを置きました。保存すると残ります(サンプルは sample で)`);
  }
  await ctx.restoreDraft();
  ide.editors.preload();
  const first = ["src/desktop.ts", "src/desktop.js", "manifest.json"].find((p) => vfs.isFile(p)) || ctx.state.sourcePaths()[0];
  if (first) ide.open(first);
  if (fresh && kind === "plugin") ctx.openIconMaker();
  if (!(F.kind in ctx.record)) log.warn(`フィールド「${F.kind}」(プラグイン / カスタマイズ)が無いので、プラグインとして開きました`);
  if (sources.from === "archive") log.info(`${sources.name} を読み込みました。次に保存すると zip で保存し直します`);
  log.ok(`準備ができました(${KIND_LABEL})。help でコマンド一覧。Ctrl/Cmd+S 保存 / Ctrl/Cmd+B ビルド / Ctrl/Cmd+Enter ${kind === "plugin" ? "インストール" : "アプリに反映"} / Ctrl/Cmd+P ファイルへ移動`);
  if (!canInstall()) log.warn(`${location.hostname} は INSTALL_HOSTS に無いので、インストールはできません(パッケージとダウンロードはできます)`);
  ide.run(() => ctx.npmRestore({ quiet: true }));
  window.__kintonePluginIDE = ctx;
  return ctx;
}

// src/index.js
import { generateKey as generateKey2, pack as pack2, packFiles, unpack as unpack2, idFromSpki, publicKeyFromPpk } from "kintone-plugin-web-signer";
import { browserPlugin as browserPlugin2 } from "esbuild-plugin-browser";
var open2 = () => openIDE().catch((e) => {
  console.error(e);
  alert("IDEを開けませんでした\n" + e.message);
});
function attach() {
  const space = kintone.app.record.getHeaderMenuSpaceElement();
  if (space && !space.querySelector(".kpi-open")) {
    const b = el("button", { className: "kpi-open kintoneplugin-button-normal", textContent: "IDEで開く" });
    b.onclick = open2;
    space.append(b);
  }
  if (/[?&#]ide=1\b/.test(location.href) && !document.querySelector(".wik-host, .wik-root")) setTimeout(open2, 0);
}
var registered = false;
function setup(options = {}) {
  configure(options);
  window.__openKintonePluginIDE = openIDE;
  if (!registered) {
    registered = true;
    kintone.events.on("app.record.detail.show", (event) => {
      attach();
      return event;
    });
  }
  try {
    if (kintone.app.record.getId()) attach();
  } catch {
  }
  return { open: openIDE, config: CONFIG };
}
export {
  CONFIG,
  addToApp,
  browserPlugin2 as browserPlugin,
  buildPlugin,
  configure,
  deployApp,
  deployCustomize,
  generateKey2 as generateKey,
  idFromSpki,
  install,
  openIDE,
  pack2 as pack,
  packFiles,
  publicKeyFromPpk,
  readManifest,
  setup,
  sourceList,
  unpack2 as unpack
};
