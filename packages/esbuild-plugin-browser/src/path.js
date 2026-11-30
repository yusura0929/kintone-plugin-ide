export const dirname = (p) => p.split('/').slice(0, -1).join('/');
export const normalize = (p) => {
  const out = [];
  for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return out.join('/');
};
export const ext = (p) => p.split('.').pop().toLowerCase();
