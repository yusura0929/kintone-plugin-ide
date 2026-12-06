export interface FieldCodes {
  /** ラジオボタン: プラグイン / カスタマイズ(既定: kind。選択肢の文字は kind オプションで変えられる) */
  kind?: string;
  /** 文字列(1行): プロジェクト名。ファイル名にも使う(既定: name) */
  name?: string;
  /** 添付ファイル: ソース一式の zip(既定: source_zip) */
  source?: string;
  /** 添付ファイル: できあがり。プラグインの zip / カスタマイズの JS・CSS(既定: archive) */
  archive?: string;
  /** 文字列(1行): プラグインID(既定: plugin_id) */
  id?: string;
  /** 添付ファイル: 秘密鍵 .ppk(既定: private_key) */
  key?: string;
  /** 数値: 反映先のアプリのID。任意(既定: target_app) */
  targetApp?: string;
  /** 日時: 最後に反映した日時(任意) */
  deployedAt?: string;
  /** 文字列(1行): 最後に反映した先と版(任意) */
  deployedTo?: string;
}

export interface SetupOptions {
  /** インストールしてよい kintone のホスト名(例: 'example.cybozu.com')。入っていない環境ではインストールしない */
  installHosts?: string[];
  /** アプリのフィールドコード */
  fields?: FieldCodes;
  /** kind のラジオボタンの選択肢の文字(既定: { plugin: 'プラグイン', customize: 'カスタマイズ' }) */
  kind?: { plugin?: string; customize?: string };
  /** 外部ライブラリの URL を差し替える(社内に置いたものを使う場合など) */
  cdn?: Record<string, unknown>;
  /** cdn で変えた URL のハッシュ({ URL: 'sha384-...' })。無ければ初めて読んだときのハッシュを覚えて照合する */
  integrity?: Record<string, string>;
  /**
   * CDN の代わりに、kintone のアプリに添付したアセットの zip(kintone-plugin-ide-assets-<版>.zip)から読む。
   * record を省くと、field に添付のある一番新しいレコード。読んだ zip はブラウザに置き、差し替わるまで使い回す
   */
  assets?: { app: number | string; field?: string; record?: number | string } | null;
}

export interface IDEHandle {
  open(): Promise<unknown>;
  config: unknown;
}

/** 詳細画面に「IDEで開く」を出す。カスタマイズから1回呼ぶ */
export function setup(options?: SetupOptions): IDEHandle;
export function configure(options?: SetupOptions): unknown;
export function openIDE(): Promise<unknown>;

/** files: パス → 中身(バイナリは "base64:..." )。manifest.json に従ってビルドし contents.zip を作る */
export function buildPlugin(
  files: Map<string, string>,
  log: { info(t: string): void; ok(t: string): void; warn(t: string): void; error(t: string): void },
  options?: { prod?: boolean },
): Promise<{ manifest: any; contentsZip: Uint8Array; outputs: Map<string, Uint8Array> }>;

/** 1024bit RSA の秘密鍵(.ppk、PKCS#1 PEM)を作る */
export function generateKey(): Promise<string>;
/** contents.zip に署名してプラグインの zip を作る */
export function pack(contentsZip: Uint8Array, ppk: string): Promise<{ id: string; plugin: Uint8Array }>;
/** プラグインの zip の署名を確かめて中身を取り出す */
export function unpack(pluginZip: Uint8Array): Promise<{ contents: Record<string, Uint8Array>; verified: boolean; id: string | null } | null>;
