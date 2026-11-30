import { BINARY_PREFIX } from '../config.js';

export const enc = new TextEncoder();
export const dec = new TextDecoder();
export const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const isBinary = (text) => text.startsWith(BINARY_PREFIX);
export const toBytes = (text) => (isBinary(text) ? unb64(text.slice(BINARY_PREFIX.length)) : enc.encode(text));
export const looksBinary = (u8) => {
  const n = Math.min(u8.length, 4000);
  for (let i = 0; i < n; i++) if (u8[i] === 0) return true;
  // 全体で確かめる(途中で切ると、日本語の文字が途中で切れて「バイナリ」に見えてしまう)
  try { new TextDecoder('utf-8', { fatal: true }).decode(u8); return false; } catch { return true; }
};
export const fromBytes = (u8) => (looksBinary(u8) ? BINARY_PREFIX + b64(u8) : dec.decode(u8));
export const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
