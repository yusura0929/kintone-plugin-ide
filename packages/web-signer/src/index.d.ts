/** 1024bit RSA の秘密鍵を、kintone の .ppk と同じ形(PKCS#1 の PEM)で作る */
export function generateKey(): Promise<string>;
/** 公開鍵(SPKI の DER)からプラグイン ID を求める */
export function pluginIdFromPublicKey(spki: Uint8Array | ArrayBuffer): Promise<string>;
export const idFromSpki: typeof pluginIdFromPublicKey;
/** 秘密鍵から公開鍵(SPKI の DER)とプラグイン ID を求める */
export function publicKeyFromPpk(ppk: string): Promise<{ publicKey: Uint8Array; id: string }>;
/** contents.zip に署名して、プラグインの zip を作る */
export function pack(contentsZip: Uint8Array | ArrayBuffer, ppk: string): Promise<{ id: string; plugin: Uint8Array }>;
/** ファイル一式からプラグインを作る。ppk を省くと新しく作る */
export function packFiles(files: Record<string, Uint8Array | string>, ppk?: string): Promise<{ id: string; plugin: Uint8Array; ppk: string }>;
/** プラグインの zip の署名を確かめて中身を取り出す。プラグインの形でなければ null */
export function unpack(pluginZip: Uint8Array | ArrayBuffer): Promise<{
  contents: Record<string, Uint8Array>;
  contentsZip: Uint8Array;
  verified: boolean;
  id: string | null;
} | null>;
