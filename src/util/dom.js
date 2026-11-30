export const el = (tag, attrs = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), attrs);
  for (const c of children) if (c != null) e.append(c);
  return e;
};
export function downloadBlob(bytes, name, type = 'application/zip') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export const pickFile = (accept) => new Promise((resolve) => {
  const input = el('input', { type: 'file', accept });
  input.onchange = () => resolve(input.files[0] || null);
  input.click();
});
