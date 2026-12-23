// Tiny DOM helpers shared by all sections.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  setAttrs(el, attrs);
  append(el, kids);
  return el;
}
export function s(tag, attrs, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  setAttrs(el, attrs);
  append(el, kids);
  return el;
}
function setAttrs(el, attrs) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.setAttribute('class', v);
    else el.setAttribute(k, v === true ? '' : v);
  }
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k);
}
export const clear = (el) => { el.replaceChildren(); return el; };
/** Replace the contents of el; arrays are flattened and empty entries skipped (unlike native append). */
export const put = (el, ...kids) => { clear(el); append(el, kids); return el; };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const pretty = (id) => String(id ?? '').replace(/^fw_/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
export const soon = (what) => h('div', { class: 'soon' }, h('strong', {}, 'Coming soon'), h('p', {}, `${what} is still being written.`));

export const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem('swingatlas.' + key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('swingatlas.' + key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  },
};

const cache = new Map();
/** Load web/src/data/<name>.js; null when the file is missing or broken. */
export function loadData(name) {
  if (!cache.has(name)) cache.set(name, import(`../data/${name}.js`).then((m) => m.default ?? null).catch(() => null));
  return cache.get(name);
}
