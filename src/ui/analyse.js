// "Analyse video": hosts web/src/analyse/, which is loaded only when somebody opens the section.
import { h, put } from './dom.js';

export async function analyse(ctx) {
  const { panel } = ctx;
  ctx.layout('one');
  const host = h('div', { class: 'analyse-host' }, h('p', { class: 'muted' }, 'Loading…'));
  put(panel, host);
  try {
    const mod = await import('../analyse/index.js');
    if (!ctx.alive()) return;
    put(host);
    const made = await mod.mountAnalyse(host, { theme: document.documentElement.dataset.theme });
    ctx.onLeave(() => (typeof made === 'function' ? made() : (made?.unmount ?? made?.destroy ?? made?.dispose)?.call(made)));
  } catch (e) {
    console.warn('Video analysis is not available:', e);
    if (!ctx.alive()) return;
    put(host, h('div', { class: 'soon' }, h('h1', {}, 'Analyse video'), h('strong', {}, 'Coming soon'),
      h('p', {}, 'Video analysis of your own swing is not ready yet. The stroke library works as usual.'),
      h('p', {}, h('a', { href: '#/strokes' }, 'Back to the strokes'))));
  }
}
