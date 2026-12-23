// Live read-outs, joint gauges and the whole-stroke sparkline.
import { h, s, clamp } from './dom.js';

const fmt = (v, d = 0) => (Number.isFinite(v) ? (v > 0 ? '+' : '') + v.toFixed(d) : '–');
const deg = (v) => (Number.isFinite(v) ? `${Math.round(v)}°` : '–');

export const METRICS = [
  { key: 'headSpeed', label: 'Head speed', kind: 'read', unit: 'm/s', value: (v) => (Number.isFinite(v) ? v.toFixed(1) : '–'), sub: (v) => (Number.isFinite(v) ? `${Math.round(v * 3.6)} km/h` : '') },
  { key: 'pathRise', label: 'Swing path', kind: 'read', unit: '°', value: (v) => fmt(v), sub: (v) => (!Number.isFinite(v) ? '' : v > 3 ? 'climbing' : v < -3 ? 'descending' : 'level') },
  { key: 'faceTilt', label: 'Racket face', kind: 'read', unit: '°', value: (v) => fmt(v), sub: (v) => (!Number.isFinite(v) ? '' : v > 3 ? 'closed' : v < -3 ? 'open' : 'square') },
  { key: 'wristExtension', label: 'Wrist lay-back', short: 'Lay-back', kind: 'gauge', min: -30, max: 90, ends: ['flexed', 'laid back'] },
  { key: 'forearmPronation', label: 'Forearm rotation', short: 'Forearm turn', kind: 'gauge', min: -90, max: 90, ends: ['supinated', 'pronated'] },
  { key: 'elbowFlexion', label: 'Elbow bend', kind: 'gauge', min: 0, max: 150, ends: ['straight', 'bent'] },
  { key: 'shoulderRotation', label: 'Shoulder rotation', short: 'Shoulder', kind: 'gauge', min: -120, max: 90, ends: ['external', 'internal'] },
  { key: 'separation', label: 'Hip-shoulder gap', short: 'Hip gap', kind: 'gauge', min: -60, max: 60, ends: ['hips behind', 'hips ahead'] },
];

// footwork has no stroke to speak of: show what the legs and hips are doing instead
export const LEG_METRICS = [
  { key: 'kneeFlexR', label: 'Right knee bend', kind: 'gauge', min: 0, max: 110, ends: ['straight', 'bent'] },
  { key: 'kneeFlexL', label: 'Left knee bend', kind: 'gauge', min: 0, max: 110, ends: ['straight', 'bent'] },
  { key: 'hipYaw', label: 'Hip turn', kind: 'gauge', min: -110, max: 110, ends: ['right', 'left'] },
  { key: 'separation', label: 'Hip-shoulder gap', kind: 'gauge', min: -60, max: 60, ends: ['hips behind', 'hips ahead'] },
  { key: 'pelvisHeight', label: 'Hip height', kind: 'read', unit: 'm', digits: 2, value: (v) => (Number.isFinite(v) ? v.toFixed(2) : '–'), sub: () => 'above the court' },
];

export function createTelemetry({ onSeek }) {
  let metrics = METRICS, selected = 'headSpeed', samples = [], duration = 1, contact = 0, now = 0;
  const items = new Map();
  const grid = h('div', { class: 'tele-grid' });
  const unitOf = (key) => (key === 'headSpeed' ? ' m/s' : key === 'pelvisHeight' ? ' m' : '°');
  const digitsOf = (key) => (key === 'headSpeed' ? 1 : key === 'pelvisHeight' ? 2 : 0);

  function build(list) {
    items.clear();
    grid.replaceChildren();
    grid.style.setProperty('--n', list.length);
    for (const m of list) {
      const value = h('span', { class: 'val' }, '–'), sub = h('span', { class: 'sub' });
      let fill = null, bar = null;
      if (m.kind === 'gauge') {
        const zero = ((0 - m.min) / (m.max - m.min)) * 100;
        fill = h('i', { class: 'fill' });
        bar = h('span', { class: 'bar', 'aria-hidden': 'true' }, fill, h('i', { class: 'zero', style: `left:${zero}%` }));
      }
      const title = `${m.label}${m.ends ? ` (${m.ends[0]} to ${m.ends[1]})` : ''}. Chart this over the whole stroke`;
      const el = h('button', { type: 'button', class: `tele ${m.kind}`, 'data-metric': m.key, 'aria-pressed': 'false', title, onclick: () => select(m.key) },
        h('span', { class: 'name' }, m.short ?? m.label),
        h('span', { class: 'num' }, value, m.kind === 'read' ? h('small', {}, m.unit) : null),
        bar ?? sub);
      items.set(m.key, { m, el, value, sub, fill });
      grid.append(el);
    }
  }

  const title = h('span', { class: 'spark-title' });
  const readout = h('span', { class: 'spark-read' });
  const chart = s('svg', { class: 'spark', preserveAspectRatio: 'none', viewBox: '0 0 600 70', role: 'img' });
  const range = h('span', { class: 'spark-range' });
  let cursor = null;
  const seekFrom = (e) => {
    const r = chart.getBoundingClientRect();
    onSeek(clamp((e.clientX - r.left) / r.width, 0, 1) * duration);
  };
  chart.addEventListener('pointerdown', (e) => { chart.setPointerCapture(e.pointerId); seekFrom(e); });
  chart.addEventListener('pointermove', (e) => { if (e.buttons) seekFrom(e); });
  const el = h('div', { class: 'telemetry', role: 'group', 'aria-label': 'Live telemetry. Pick a value to chart it' },
    grid,
    h('figure', { class: 'spark-box' }, h('figcaption', {}, title, range), chart, readout));

  function select(key) { selected = key; draw(); }

  function draw() {
    for (const [k, it] of items) it.el.setAttribute('aria-pressed', String(k === selected));
    const m = items.get(selected).m;
    title.textContent = m.label;
    chart.replaceChildren(); cursor = null;
    const vals = samples.map((x) => x?.[selected]).filter(Number.isFinite);
    if (vals.length < 2) { chart.setAttribute('aria-label', 'No chart data yet'); range.textContent = ''; return; }
    let min = Math.min(...vals), max = Math.max(...vals);
    const least = selected === 'pelvisHeight' ? 0.02 : 1;
    if (max - min < least) { max += least; min -= least; }
    const X = (t) => (t / duration) * 600, Y = (v) => 66 - ((v - min) / (max - min)) * 62;
    const d0 = digitsOf(selected) === 2 ? 2 : 0;
    range.textContent = `${min.toFixed(d0)} to ${max.toFixed(d0)}${unitOf(selected)}`;
    chart.setAttribute('aria-label', `${m.label} over the stroke, from ${range.textContent}`);
    if (min < 0 && max > 0) chart.append(s('line', { class: 'axis', x1: 0, x2: 600, y1: Y(0), y2: Y(0) }));
    const d = samples.map((x, i) => (Number.isFinite(x?.[selected]) ? `${i ? 'L' : 'M'}${X((duration * i) / (samples.length - 1)).toFixed(1)} ${Y(x[selected]).toFixed(1)}` : '')).join('');
    cursor = s('line', { class: 'cursor', y1: 0, y2: 70, x1: X(now), x2: X(now) });
    chart.append(s('line', { class: 'contact', x1: X(contact), x2: X(contact), y1: 0, y2: 70 }), s('path', { class: 'line', d }), cursor);
  }
  build(metrics);

  return {
    el,
    /** 'stroke' or 'footwork': which set of read-outs to show. */
    setMode(mode) {
      const list = mode === 'footwork' ? LEG_METRICS : METRICS;
      if (list === metrics) return;
      metrics = list; selected = list[0].key; samples = [];
      build(list); draw();
    },
    setSamples(list, dur, ct) { samples = list; duration = dur || 1; contact = ct || 0; draw(); },
    update(tm, t) {
      now = t;
      for (const [k, it] of items) {
        const v = tm?.[k], m = it.m;
        if (m.kind === 'read') { it.value.textContent = m.value(v); it.sub.textContent = m.sub(v); }
        else {
          it.value.textContent = deg(v);
          const pos = (x) => ((clamp(x, m.min, m.max) - m.min) / (m.max - m.min)) * 100;
          const a = pos(0), b = Number.isFinite(v) ? pos(v) : a;
          it.fill.style.left = `${Math.min(a, b)}%`;
          it.fill.style.width = `${Math.abs(b - a)}%`;
        }
      }
      const v = tm?.[selected];
      readout.textContent = Number.isFinite(v) ? `${v.toFixed(digitsOf(selected))}${unitOf(selected)}` : '';
      if (cursor) { const x = (t / duration) * 600; cursor.setAttribute('x1', x); cursor.setAttribute('x2', x); }
    },
  };
}
