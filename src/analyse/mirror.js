// "My swing" mode: the 3D model of the same stroke next to the person's own video, locked to the same moment
// around contact, plus every piece of coaching for that stroke (their measured numbers first, then how the
// model does it). The 3D viewer and the stroke texts are loaded only when a stroke has been found.
import { applyLook } from '../ui/outfit.js';
import { ADVICE, METRICS, STROKE_TYPES } from './ranges.js';

const VIEW = { side: 'side', behind: 'behind', front: 'front', oblique: 'court', unknown: 'court' };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const title = (id) => id.charAt(0).toUpperCase() + id.slice(1);

/**
 * h: the page's element helper. fmt(value, metricId): number formatting. onSeek(modelTime): the person asked to
 * jump to a moment of the model stroke.
 */
export function createSideBySide({ h, fmt, onSeek, overlayHost }) {
  const mount = h('div', { class: 'an-model-mount' });
  const tag = h('span', { class: 'an-model-tag' }, '3D model');
  const phaseTag = h('span', { class: 'an-model-phase' });
  const note = h('p', { class: 'an-model-note muted' });
  const el = h('div', { class: 'an-model', hidden: true }, mount, tag, phaseTag, note);
  const cue = h('div', { class: 'an-cue', hidden: true });
  const coach = h('div', { class: 'an-coach' });

  let viewer = null, starting = null, dead = false, seq = 0;
  let labId = null, content = null, phases = [], lastPhase = null, failed = false;
  let mode = 'beside', anchor = null;

  /** 'beside' = normal 3D view in its own pane; 'overlay' = see-through shadow coach drawn on the video. */
  function applyMode() {
    const over = mode === 'overlay';
    if (over && mount.parentElement !== overlayHost) overlayHost.append(mount);
    if (!over && mount.parentElement !== el) el.prepend(mount);
    mount.classList.toggle('an-shadow', over);
    if (!viewer?.setAR) return;
    if (over) {
      if (!viewer.ar) viewer.setAR({ ghost: true, opacity: 0.8, color: '#39d0ff', racket: true, ball: false, trail: false, parts: true });
      if (anchor) viewer.setARAnchor(anchor);
    } else if (viewer.ar) viewer.setAR(null);
  }
  function setMode(next) { mode = next === 'overlay' ? 'overlay' : 'beside'; applyMode(); }
  /** Where the coach stands on the video: { x, y, height, facing } as the viewer's setARAnchor takes them. */
  function setAnchor(a) { anchor = a; if (mode === 'overlay' && viewer?.ar && a) viewer.setARAnchor(a); }

  function start() {
    starting ??= (async () => {
      const { StrokeViewer } = await import('../scene/viewer.js');
      const v = new StrokeViewer(mount);
      let problem = null;
      v.addEventListener('error', (e) => { problem = e.detail?.message ?? 'unknown error'; });
      await v.init({ lite: matchMedia('(max-width: 760px)').matches });
      if (problem) { v.dispose?.(); throw new Error(problem); }
      if (dead) { v.dispose?.(); return null; }
      v.setOption?.('muscles', false);
      applyLook(v);
      v.setTheme?.(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
      viewer = v;
      return v;
    })().catch((e) => {
      console.warn('The 3D model could not be shown beside the video:', e);
      failed = true;
      note.textContent = 'The 3D model could not be started on this device. The coaching below still applies.';
      return null;
    });
    return starting;
  }

  /** Show the model stroke for a stroke type key (forehand, backhand2, serve ...). Returns false when there is none. */
  async function show(key, { hand = 'right', view = 'side' } = {}) {
    const info = STROKE_TYPES[key];
    if (!info?.lab) { el.hidden = true; cue.hidden = true; labId = null; content = null; return false; }
    el.hidden = false;
    const mine = ++seq;
    const want = info.lab;
    const v = await start();
    if (mine !== seq || dead) return true;
    if (want !== labId) {
      const { loadStroke } = await import('../data/strokes/index.js');
      const mod = await loadStroke(want);
      if (mine !== seq || dead) return true;
      labId = want;
      content = mod.content;
      lastPhase = null;
      if (v && mod.motion) {
        await v.setStroke({ motion: mod.motion, content: mod.content ?? { id: want, name: info.label, muscles: [] } });
        if (mine !== seq || dead) return true;
        v.pause();
        phases = v.getPhases();
      } else phases = mod.motion?.phases ?? [];
      tag.textContent = `3D model · ${content?.name ?? info.label}`;
    }
    if (v) {
      v.setHand?.(hand);
      const name = VIEW[view] ?? 'court';
      if (v.view !== name) v.setView(name);
      v.pause();
    }
    applyMode();
    if (!failed) note.textContent = '';
    return true;
  }

  const phaseAt = (t) => {
    let id = phases[0]?.id ?? null;
    for (const p of phases) if (t >= p.t - 1e-6) id = p.id;
    return id;
  };

  /** Lock the model to the video: seconds from contact in real time (already divided by the slow-motion factor). */
  function sync(fromContact) {
    if (!viewer || !labId || !viewer.duration) return;
    const t = clamp(viewer.contactTime + fromContact, 0, viewer.duration - 1e-3);
    if (Math.abs(viewer.time - t) > 1e-4) viewer.setTime(t);
    const id = phaseAt(t);
    if (id === lastPhase) return;
    lastPhase = id;
    phaseTag.textContent = id ? title(id) : '';
    const tips = [...(content?.steps ?? []), ...(content?.micro ?? [])].filter((x) => x.phase === id);
    cue.hidden = !tips.length;
    cue.replaceChildren(h('p', { class: 'eyebrow' }, `Now in the model: ${id ?? ''}`),
      ...tips.map((x) => h('p', {}, h('strong', {}, `${x.title}. `), x.text, x.cue ? h('em', {}, ` Cue: ${x.cue}.`) : null)));
  }

  /** Time of a model phase relative to contact, in real seconds. */
  const phaseOffset = (id) => {
    const p = phases.find((x) => x.id === id);
    return p && viewer ? p.t + 0.02 - viewer.contactTime : null;
  };
  const jump = (id) => {
    const off = id === 'contact' ? 0 : phaseOffset(id);
    return off == null ? null : h('button', { type: 'button', class: 'btn small', onclick: () => onSeek(off) }, 'Show this moment');
  };

  /** All coaching for one stroke type. group: an entry of report.types (or null). */
  function renderCoach(group, { view } = {}) {
    if (!group || !STROKE_TYPES[group.type]?.lab) { coach.replaceChildren(); return; }
    const judged = group.metrics.filter((m) => m.reliability !== 'unreliable');
    const off = judged.filter((m) => m.deviation).sort((a, b) => Math.abs(b.deviation) - Math.abs(a.deviation));
    const fine = judged.filter((m) => !m.deviation);
    const skipped = group.metrics.filter((m) => m.reliability === 'unreliable');
    const finding = (m) => {
      const [why, todo] = ADVICE[m.id][m.deviation > 0 ? 'high' : 'low'];
      return h('li', { class: 'an-finding', 'data-metric': m.id },
        h('h4', {}, `${m.label}: ${m.deviation > 0 ? 'above' : 'below'} range`),
        h('p', { class: 'muted' }, `Measured ${fmt(m.value, m.id)} · model range ${m.range.lo} to ${m.range.hi}${METRICS[m.id].unit}${m.reliability === 'rough' ? ' · rough from this camera angle, confirm by eye in the side-by-side' : ''}`),
        why && h('p', {}, h('strong', {}, 'Because. '), why),
        todo && h('p', {}, h('strong', {}, 'Try this. '), todo));
    };
    const c = content;
    const list = (items, make) => (items?.length ? h('ul', { class: 'an-coach-list' }, items.map(make)) : null);
    coach.replaceChildren(h('div', { class: 'card an-coach-card' },
      h('p', { class: 'eyebrow' }, 'All coaching'),
      h('h2', {}, `Your ${group.label.toLowerCase()} against the model`),
      group.small && h('p', { class: 'note warn' }, `Based on ${group.count} swing${group.count === 1 ? '' : 's'}. Three or more make this far more dependable.`),

      h('h3', {}, off.length ? `To change (${off.length})` : 'Measured from your video'),
      off.length ? h('ol', { class: 'an-findings' }, off.map(finding))
        : h('p', {}, 'Nothing that can be measured from this camera angle is outside the model range.'),
      fine.length ? h('p', { class: 'an-fine' }, h('strong', {}, 'Already in range: '), fine.map((m) => `${m.label.toLowerCase()} (${fmt(m.value, m.id)})`).join(', '), '.') : null,
      skipped.length ? h('p', { class: 'muted' }, `Not judged from ${view === 'side' ? 'side-on' : 'this angle'}: ${skipped.map((m) => m.label.toLowerCase()).join(', ')}.`) : null,
      h('p', { class: 'muted' }, 'The video gives body positions only. Wrist lay-back, forearm rotation and the racket face cannot be measured from it, so compare those by eye: pause both pictures at the same moment and read the notes below.'),

      c?.steps?.length ? h('h3', {}, 'The stroke, step by step') : null,
      list(c?.steps, (x) => h('li', {}, h('h4', {}, `${title(x.phase)}: ${x.title}`), h('p', {}, x.text), jump(x.phase))),

      c?.micro?.length ? h('h3', {}, 'Micro movements to compare by eye') : null,
      list(c?.micro, (x) => h('li', {}, h('h4', {}, `${x.title} (${x.joint}, ${x.phase})`), h('p', {}, x.text), x.cue ? h('p', { class: 'an-cue-line' }, `Cue: ${x.cue}`) : null, jump(x.phase))),

      c?.checkpoints?.length ? h('h3', {}, 'Check at contact') : null,
      list(c?.checkpoints, (x) => h('li', {}, h('p', {}, x))),
      c?.checkpoints?.length ? jump('contact') : null,

      c?.mistakes?.length ? h('h3', {}, 'Common faults and fixes') : null,
      list(c?.mistakes, (x) => h('li', {}, h('h4', {}, title(x.fault)), h('p', {}, h('strong', {}, 'Sign. '), x.sign), h('p', {}, h('strong', {}, 'Fix. '), x.fix))),

      c?.drill ? h('h3', {}, `Drill: ${c.drill.title}`) : null,
      c?.drill ? h('p', {}, c.drill.text) : null,
      h('p', {}, h('a', { class: 'btn', href: `#/strokes/${STROKE_TYPES[group.type].lab}` }, 'Open this stroke in the 3D lab'))));
  }

  return {
    el, cue, coach, show, sync, renderCoach, setMode, setAnchor,
    get mode() { return mode; },
    get active() { return Boolean(labId) && !el.hidden; },
    setTheme(name) { viewer?.setTheme?.(name); },
    dispose() { dead = true; seq++; viewer?.dispose?.(); viewer = null; el.remove(); cue.remove(); coach.remove(); },
  };
}
