// The chosen look of the figure (muscles or mannequin, and the mannequin's outfit): remembered, and shared
// by every page that shows the figure.
import { h, store } from './dom.js';
import { OUTFITS, outfitById } from '../data/outfits.js';

const listeners = new Set();

export const getLook = () => ({
  style: store.get('bodyStyle', 'muscles') === 'mannequin' ? 'mannequin' : 'muscles',
  outfit: outfitById(store.get('outfit', OUTFITS[0].id)).id,
});

export function setLook({ style, outfit } = {}) {
  if (style) store.set('bodyStyle', style);
  if (outfit) store.set('outfit', outfit);
  for (const fn of listeners) fn(getLook());
}

/** Call fn(look) after every change; returns the function that stops it. */
export function onLook(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Put the remembered look on a viewer. */
export function applyLook(viewer, look = getLook()) {
  viewer?.setOutfit?.(outfitById(look.outfit).colors);
  return viewer?.setBodyStyle?.(look.style);
}

/** A row of swatches, one per outfit (shirt over shorts). `repaint()` marks the chosen one. */
export function outfitPicker() {
  const buttons = OUTFITS.map((o) => h('button', {
    type: 'button', class: 'swatch', 'data-outfit': o.id, title: o.name, 'aria-label': `Outfit: ${o.name}`,
    style: `--shirt:${o.colors.shirt};--shorts:${o.colors.shorts}`, onclick: () => setLook({ outfit: o.id }),
  }));
  const el = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Outfit' }, buttons);
  const repaint = (look = getLook()) => {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.outfit === look.outfit));
  };
  repaint();
  return { el, repaint };
}
