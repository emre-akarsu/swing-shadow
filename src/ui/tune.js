// The "Tune stroke" panel: sliders from engine/params.js that reshape the stroke on the stage.
import { h, put } from './dom.js';
import { GROUPS, GRIP_CHOICES, paramsFor, presetsFor, applyParams, readout, clean, encode, decode } from '../engine/params.js';
import { compileStroke } from '../engine/motion.js';

const WAIT = 60; // ms between slider movement and recompiling

const num = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const show = (q, v) => {
  if (q.id === 'grip') return GRIP_CHOICES[v].replace('_', ' ');
  const d = q.step >= 1 ? 0 : q.step >= 0.1 ? 1 : 2;
  const sign = q.default === 0 && v > 0 ? '+' : '';
  return `${sign}${v.toFixed(d)}${q.unit === '×' ? '×' : q.unit ? ` ${q.unit}` : ''}`;
};

/** stage: { retune(key, build), button, hand() } */
export function createTune(stage) {
  let info = null, def = null, values = {}, list = [], authored = null, open = false, reopen = false;
  let timer = 0, running = false, again = false, last = null;
  const rows = new Map();

  const reads = h('dl', { class: 'tune-reads' });
  const status = h('p', { class: 'tune-status', role: 'status' });
  const json = h('textarea', { class: 'field tune-json', rows: 8, readonly: true, 'aria-label': 'Parameters as JSON', hidden: true });
  const title = h('h2', {});
  const presets = h('div', { class: 'chiprow tune-presets', role: 'group', 'aria-label': 'Presets' });
  const groups = h('div', { class: 'tune-groups' });
  const copyBtn = h('button', { type: 'button', class: 'btn small', id: 'tune-link', onclick: copyLink }, 'Copy settings link');
  const el = h('aside', { id: 'tune', 'aria-label': 'Tune stroke', hidden: true },
    h('div', { class: 'tune-head' }, title, h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Close tuning', onclick: () => setOpen(false) }, '×')),
    h('p', { class: 'note' }, 'The sliders reshape a hand-built model. They are not measurements of a real player.'),
    h('div', { class: 'tune-live' }, status, reads),
    presets,
    h('div', { class: 'chiprow' },
      h('button', { type: 'button', class: 'btn small', id: 'tune-reset', onclick: () => setValues({}) }, 'Reset all'),
      copyBtn,
      h('button', { type: 'button', class: 'btn small', id: 'tune-export', onclick: exportJson }, 'Export parameters (JSON)')),
    json, groups);
  // arrow keys move the slider, not the picture
  el.addEventListener('keydown', (e) => { if (/^(Arrow|Home|End|Page)/.test(e.key)) e.stopPropagation(); });
  document.querySelector('#panel').before(el);

  function build() {
    rows.clear();
    title.textContent = `Tune: ${info.name}`;
    put(presets, ...presetsFor(def).map((p) => h('button', { type: 'button', class: 'chip', 'data-preset': p.id, onclick: () => setValues(p.values) }, p.label)));
    put(groups, ...GROUPS.map(([gid, label]) => {
      const mine = list.filter((q) => q.group === gid);
      if (!mine.length) return null;
      return h('section', { 'data-group': gid },
        h('div', { class: 'tune-group-head' }, h('h3', {}, label),
          h('button', { type: 'button', class: 'chip small quiet', 'data-reset': gid, 'aria-label': `Reset ${label}`, onclick: () => setValues(Object.fromEntries(Object.entries(values).filter(([k]) => !mine.some((q) => q.id === k)))) }, 'Reset')),
        mine.map(row));
    }));
  }

  function row(q) {
    const id = `tune-${q.id}`;
    const out = h('output', { for: id });
    const input = q.id === 'grip'
      ? h('select', { id, class: 'field' }, GRIP_CHOICES.map((g, i) => h('option', { value: i }, i ? g.replace('_', ' ') : `authored (${def.grip.replace('_', ' ')})`)))
      : h('input', { id, type: 'range', min: q.min, max: q.max, step: q.step });
    input.addEventListener('input', () => {
      const v = Number(input.value);
      values = clean(def, { ...values, [q.id]: v });
      paintRow(q.id);
      changed();
    });
    const el = h('div', { class: 'tune-row', 'data-param': q.id }, h('label', { for: id }, q.label), out, input, h('small', {}, q.text));
    rows.set(q.id, { q, input, out, el });
    return el;
  }

  function paintRow(id) {
    const r = rows.get(id);
    const v = values[id] ?? r.q.default;
    r.out.textContent = id === 'grip' && !v ? 'authored' : show(r.q, v);
    r.el.classList.toggle('changed', id in values);
  }

  function paint() {
    for (const [id, r] of rows) { r.input.value = values[id] ?? r.q.default; paintRow(id); }
    stage.button.textContent = Object.keys(values).length ? 'Tune stroke (changed)' : 'Tune stroke';
    stage.button.setAttribute('aria-pressed', String(open));
  }

  function paintReads() {
    if (!last) { put(reads); status.textContent = 'Waiting for the stroke…'; return; }
    const { now, was } = last;
    const left = stage.hand() === 'left';
    const item = (key, label, text, delta, d) => {
      const diff = delta == null ? '' : Math.abs(delta) < 0.5 * 10 ** -d ? '' : `${delta > 0 ? '+' : ''}${delta.toFixed(d)}`;
      return h('div', { 'data-read': key }, h('dt', {}, label), h('dd', {}, h('b', {}, text), diff ? h('small', {}, ` ${diff}`) : null));
    };
    const d = (k) => (now[k] == null || was[k] == null ? null : now[k] - was[k]);
    const word = (v, pos, neg) => (v > 3 ? pos : v < -3 ? neg : '');
    put(reads,
      item('headSpeed', 'Racket head speed', `${num(now.headSpeed, 1)} m/s`, d('headSpeed'), 1),
      item('pathRise', 'Swing path rise', `${num(now.pathRise, 0)}°`, d('pathRise'), 0),
      item('faceTilt', 'Racket face', `${num(Math.abs(now.faceTilt), 0)}° ${word(now.faceTilt, 'closed', 'open') || 'square'}`, d('faceTilt'), 0),
      item('height', 'Contact height', `${num(now.height, 2)} m`, d('height'), 2),
      item('front', 'In front of front hip', `${num(now.front, 2)} m`, d('front'), 2),
      item('side', 'To the side', `${num(Math.abs(now.side), 2)} m ${(now.side >= 0) !== left ? 'right' : 'left'}`, null, 2),
      item('ballSpeed', 'Ball speed', `${num(now.ballSpeed, 1)} m/s`, d('ballSpeed'), 1),
      item('launch', 'Launch angle', `${num(now.launch, 1)}°`, d('launch'), 1),
      item('clearance', 'Over the net by', now.clearance == null || now.clearance < 0 ? 'does not clear' : `${num(now.clearance, 2)} m`, d('clearance'), 2),
      item('depth', 'Lands past the net', now.result === 'into the net' ? '–' : `${num(now.depth, 1)} m`, now.result === 'into the net' ? null : d('depth'), 1));
    status.textContent = now.result === 'in' ? 'The ball lands in.' : now.result === 'long' ? 'This ball goes long.'
      : now.result === 'wide' ? 'This ball goes wide.' : now.result ? 'This ball goes into the net.' : '';
    status.dataset.result = now.result ?? '';
  }

  function changed() {
    stage.button.textContent = Object.keys(values).length ? 'Tune stroke (changed)' : 'Tune stroke';
    json.hidden = true;
    timer ||= setTimeout(apply, WAIT);
  }

  async function apply() {
    clearTimeout(timer);
    timer = 0;
    if (!def) return;
    if (running) { again = true; return; }
    running = true;
    const mine = def, id = info.id;
    try {
      const got = await stage.retune(id, (rig, motion) => (Object.keys(values).length ? applyParams(motion, values, rig) : motion));
      if (got && def === mine) {
        if (authored?.def !== got.authored) authored = compileStroke(got.authored, got.rig);
        last = { now: readout(got.compiled, authored), was: readout(authored, authored) };
        el.dataset.applied = encode(values);
        paintReads();
      }
    } catch (e) {
      console.warn('Tuning failed:', e);
      status.textContent = 'These settings could not be shown. Reset a slider and try again.';
    }
    running = false;
    if (again) { again = false; apply(); }
  }

  function setValues(next) {
    values = clean(def, next);
    paint();
    changed();
  }

  function setOpen(on) {
    open = on && !!def;
    el.hidden = !open;
    document.querySelector('.layout').classList.toggle('tuning', open);
    paint();
    if (open) { paintReads(); apply(); }
  }

  async function copyLink() {
    const q = encode(values);
    history.replaceState(null, '', `#/strokes/${info.id}${q ? `?tune=${q}` : ''}`);
    try { await navigator.clipboard.writeText(location.href); copyBtn.textContent = 'Link copied'; } catch { copyBtn.textContent = 'Link in address bar'; }
    setTimeout(() => { copyBtn.textContent = 'Copy settings link'; }, 1600);
  }

  function exportJson() {
    json.value = JSON.stringify({ stroke: info.id, parameters: Object.fromEntries(list.map((q) => [q.id, q.id === 'grip' ? GRIP_CHOICES[values.grip ?? 0] : values[q.id] ?? q.default])), changed: Object.keys(values) }, null, 2);
    json.hidden = false;
    json.focus();
    json.select();
  }

  return {
    el,
    toggle() {
      setOpen(!open);
      // on a phone the panel sits below the gauges: bring it up under the pinned picture
      if (open && matchMedia('(max-width: 760px)').matches) {
        const pinned = document.querySelector('.transport')?.getBoundingClientRect().height ?? 0;
        const top = document.querySelector('.viewport')?.getBoundingClientRect().height ?? 0;
        window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - top - pinned - 52, behavior: 'smooth' });
      }
    },
    repaint: paintReads,
    query: () => encode(values),
    /** The stroke page shows `motion`; `text` is the tune= part of a settings link. */
    attach(stroke, motion, text) {
      info = stroke; def = motion; list = paramsFor(motion); last = null; authored = null;
      values = clean(motion, decode(text));
      build();
      setOpen(reopen || !!Object.keys(values).length);
      reopen = false;
      if (!open && Object.keys(values).length) apply();
    },
    /** The stage is loading something: forget the settings (the stroke page attaches again). */
    onLoad() {
      clearTimeout(timer); timer = 0; again = false;
      reopen ||= open;
      values = {}; last = null; def = null;
      el.dataset.applied = '';
      setOpen(false);
    },
  };
}
