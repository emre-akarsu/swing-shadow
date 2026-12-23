// Swing Atlas: boot, routing, theme and keyboard shortcuts.
import { h, clear, store } from './ui/dom.js';
import { createStage, SPEEDS } from './ui/stage.js';
import { showStroke } from './ui/strokes.js';
import * as sec from './ui/sections.js';
import { analyse } from './ui/analyse.js';
import { createSearch } from './ui/search.js';
import { STROKES } from './data/strokes/index.js';

const SECTIONS = [
  ['shadow', 'Shadow coach', 'M12 3a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM7 21l2-7-1-4h8l-1 4 2 7M4 7V4h3m13 3V4h-3M4 17v3h2m14-3v3h-2', 'Shadow'],
  ['analyse', 'My swing', 'M3 6h12v12H3zM15 10l6-3v10l-6-3', 'Swing'],
  ['profile', 'My progress', 'M4 20h16M6 16v-4m6 4V6m6 10V9', 'Progress'],
  ['strokes', 'Strokes', 'M4 20 17 7M14 4a4.5 4.5 0 1 1 6 6 4.5 4.5 0 0 1-6-6Z'],
  ['diagnose', 'Fix a shot', 'M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm4.5 10.5L20 20', 'Fix'],
  ['footwork', 'Feet', 'M8 4c3 0 3 8 1 9H6C5 10 5 4 8 4Zm8 6c3 0 3 6 2 9h-3c-2-1-2-9 1-9ZM6 16h3M15 22h3'],
  ['tactics', 'Match play', 'M5 3h14v18H5zM5 12h14M9 17l6-9m0 0h-4m4 0v4', 'Match'],
  ['practice', 'On court', 'M4 12l4 4 4-6M14 8h6M14 13h6M14 18h6M4 19h6', 'Court'],
  ['body', 'Fitness', 'M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM5 9h14M12 9v6m0 0-4 6m4-6 4 6'],
  ['glossary', 'Terms', 'M5 4h13v16H7a2 2 0 0 1-2-2V4Zm0 14a2 2 0 0 1 2-2h11M9 8h5'],
];
// addresses that match the labels; the older ones above keep working
const ALIASES = { 'my-swing': 'analyse', progress: 'profile', 'my-progress': 'profile', fix: 'diagnose', feet: 'footwork', 'match-play': 'tactics', 'on-court': 'practice', fitness: 'body', terms: 'glossary' };

const $ = (sel) => document.querySelector(sel);
const main = $('.layout'), list = $('#list'), panel = $('#panel'), nav = $('.nav');

nav.append(...SECTIONS.map(([id, label, d, short]) => {
  const a = h('a', { href: `#/${id}`, 'data-section': id });
  if (short) a.setAttribute('aria-label', label);
  a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${short ? `<span class="long">${label}</span><span class="short">${short}</span>` : `<span>${label}</span>`}`;
  return a;
}));

// ---------- theme ----------
function setTheme(theme, save) {
  document.documentElement.dataset.theme = theme;
  if (save) store.set('theme', theme);
  stage?.setTheme(theme);
}
let stage = null;
setTheme(store.get('theme', 'light'));
stage = createStage($('#stage'));
stage.setTheme(document.documentElement.dataset.theme);
window.swingStage = stage; // for the UI test
$('#btn-theme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true));

let timeListener = null;
stage.events.addEventListener('time', (e) => timeListener?.(e.detail));

// ---------- routing ----------
export function parseHash(hash) {
  const [path, qs] = hash.replace(/^#\/?/, '').split('?');
  const [section, id] = path.split('/');
  return { section: section || 'strokes', id: id || null, query: new URLSearchParams(qs ?? '') };
}

let serial = 0, lastStroke = STROKES[0].id, lastPath = null, leave = null;
function layout(mode) {
  const was = main.dataset.mode;
  main.dataset.mode = mode;
  if (mode !== 'three') stage.pause();
  else if (was !== 'three') requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}

function route() {
  const { section: asked, id, query } = parseHash(location.hash);
  const section = ALIASES[asked] ?? asked;
  const known = SECTIONS.some(([s]) => s === section) || section === 'about';
  const name = known ? section : 'strokes';
  const mine = ++serial;
  timeListener = null;
  leave?.();
  leave = null;
  stage.clearCompare(); // a comparison never outlives the page that opened it
  const ctx = { list, panel, stage, layout, onLeave: (fn) => { if (mine === serial) leave = fn; else fn(); }, alive: () => mine === serial, onTime: (fn) => { if (mine === serial) timeListener = fn; } };
  for (const a of document.querySelectorAll('.nav a, #btn-about')) {
    const on = a.getAttribute('href') === `#/${name}`;
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.body.dataset.section = name;
  if (name !== 'body') stage.showAnatomy(null);
  const path = `${name}/${id ?? ''}`;
  if (path !== lastPath) { clear(panel); clear(list); panel.scrollTop = 0; if (lastPath !== null) window.scrollTo(0, 0); }
  lastPath = path;
  document.title = `${SECTIONS.find(([s]) => s === name)?.[1] ?? 'About'} · Swing Atlas`;
  if (name === 'strokes') {
    lastStroke = STROKES.some((x) => x.id === id) ? id : lastStroke;
    layout('three');
    showStroke(ctx, lastStroke, query);
  } else if (name === 'analyse') analyse(ctx);
  else if (name === 'profile') import('./ui/profile.js').then((m) => { if (ctx.alive()) m.profile(ctx, id); });
  else if (name === 'shadow') import('./ui/shadow.js').then((m) => { if (ctx.alive()) m.shadow(ctx, id); });
  else sec[name](ctx, id, query);
}
window.addEventListener('hashchange', route);

// ---------- search and help ----------
const search = createSearch($('#search'));
$('#btn-search').addEventListener('click', () => search.open());
const help = $('#help');
const KEYS = [['Space', 'Play or pause'], ['← →', 'Step one frame'], ['1 2 3 4', 'Speed 1×, 0.5×, 0.25×, 0.1×'], ['V', 'Next camera view'], ['C', 'Jump to contact'], ['/ or Ctrl K', 'Search'], ['A or ?', 'This list'], ['Esc', 'Close']];
help.append(h('div', { class: 'dialog-head' }, h('h2', {}, 'Keyboard shortcuts'), h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Close', onclick: () => help.close() }, '×')),
  h('dl', { class: 'keys' }, KEYS.map(([k, v]) => [h('dt', {}, h('kbd', {}, k)), h('dd', {}, v)])));
help.addEventListener('click', (e) => { if (e.target === help) help.close(); });
$('#btn-help').addEventListener('click', () => help.showModal());

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.open(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  const el = e.target;
  const typing = el.matches?.('input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable]');
  if (typing) return;
  if (e.key === '/') { e.preventDefault(); search.open(); return; }
  if (e.key === '?' || e.key.toLowerCase() === 'a') { e.preventDefault(); help.showModal(); return; }
  if (main.dataset.mode !== 'three') return;
  if (e.key === ' ') {
    if (el.matches?.('button, a, summary, input[type=checkbox]')) return; // let the control act
    e.preventDefault(); stage.toggle();
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault(); stage.step(e.key === 'ArrowLeft' ? -1 : 1);
  } else if (/^[1-4]$/.test(e.key)) stage.setSpeed(SPEEDS[Number(e.key) - 1]);
  else if (e.key.toLowerCase() === 'v') stage.cycleView();
  else if (e.key.toLowerCase() === 'c') { stage.pause(); stage.seek(stage.state.contact); }
});

route();
