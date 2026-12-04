import { SETTINGS_KEY } from '../config.js';

const DEFAULTS = { prod: false, watch: false, typecheck: true, format: false, bridge: true };
export const loadSettings = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return { ...DEFAULTS }; } };
export const saveSettings = (s) => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch {} };
