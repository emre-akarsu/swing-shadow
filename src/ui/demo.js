// The "ideal swing" demo of the Shadow coach: the swing in the normal 3D scene, slow, stopping at each
// key point with the camera, the callouts and a short note (docs/DEMO.md section 3).
import { h, put, clamp, pretty } from './dom.js';

const SPEEDS = [0.25, 0.5, 1];
const VIEWS = [['side', 'Side'], ['behind', 'Behind'], ['front', 'Front'], ['top', 'Top'], ['best', 'Best']];
export const HOLD_MS = 3500;
const EASE_S = 0.16; // seconds of the motion over which playback slows into a stop
const RING = 2 * Math.PI * 17;

export function loadDemoStyles() {
  const href = new URL('./demo.css', import.meta.url).href;
  if ([...document.querySelectorAll('link[rel=stylesheet]')].some((l) => l.href === href)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = h('link', { rel: 'stylesheet', href });
    link.onload = link.onerror = () => resolve();
    document.head.append(link);
  });
}

/** Up to two sentences, at most `max` characters. */
function brief(text, max = 150) {
  const sentences = String(text ?? '').match(/[^.!?]+[.!?]+/g) ?? [String(text ?? '')];
  let out = sentences[0]?.trim() ?? '';
  const two = `${out} ${sentences[1]?.trim() ?? ''}`.trim();
  if (two.length <= max) out = two;
  return out.length <= max ? out : `${out.slice(0, max - 3).replace(/\s+\S*$/, '')}...`;
}

/** One stop per phase, for when the key point module is missing or fails. */
export function phaseKeyPoints(phases, content) {
  const ids = phases.map((p) => p.id);
  let from = ids.indexOf('turn');
  if (from < 0) from = Math.min(1, ids.length - 1);
  let to = ids.indexOf('finish');
  if (to < 0) to = ids.indexOf('recover') - 1;
  if (to < from) to = ids.length - 1;
  let list = phases.slice(from, to + 1);
  if (list.length > 7) list = Array.from({ length: 7 }, (_, i) => list[Math.round((i * (list.length - 1)) / 6)]);
  return list.map((p) => {
    const step = content?.steps?.find((s) => s.phase === p.id);
    return { id: p.id, phase: p.id, time: p.t, title: step?.title ?? pretty(p.id), text: brief(step?.text), view: null, callouts: null };
  });
}

async function keyPointsFor(viewer, content) {
  try {
    const { buildKeyPoints } = await import('../engine/keypoints.js');
    const list = buildKeyPoints(viewer.compiled, content, viewer.rig).filter((k) => Number.isFinite(k?.time)).sort((a, b) => a.time - b.time);
    if (list.length) return list;
  } catch (e) {
    console.info('Key points are not available, using the phases:', e?.message ?? e);
  }
  return phaseKeyPoints(viewer.getPhases(), content);
}

/**
 * createDemo({ viewer, host, onStart, onSkip, tools }). `host` is the element that holds the viewer's
 * canvas container (`surface`); `tools` are extra buttons for the top of the demo.
 */
export function createDemo({ viewer, host, surface, onStart, onSkip, tools = [] }) {
  let active = false, token = 0, points = [], title = '';
  let mode = 'paused'; // 'play' | 'hold' | 'end' | 'paused'
  let at = -1; // the key point on show
  let speed = 0.5, view = 'best', last = 0, left = HOLD_MS, pinned = false, stamp = 0, timer = 0, scrubbing = false, before = null;

  // ---------------------------------------------------------------- structure
  const button = (cls, label, onclick, attrs) => h('button', { type: 'button', class: cls, onclick, ...attrs }, label);
  const heading = h('strong', { class: 'dm-title' });
  const skip = button('dm-btn dm-skip', 'Skip', () => onSkip?.(), { 'data-dm': 'skip' });
  const head = h('div', { class: 'dm-head' }, h('div', { class: 'dm-name' }, h('span', {}, 'Ideal swing'), heading), h('div', { class: 'dm-tools' }, tools, skip));
  const hole = h('div', { class: 'dm-hole' });

  const count = h('span', { class: 'dm-count' });
  const pointTitle = h('strong', { class: 'dm-point' });
  const text = h('p', { class: 'dm-text' });
  const ring = h('span', { class: 'dm-ring' });
  ring.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle class="dm-arc" cx="20" cy="20" r="17" stroke-dasharray="${RING}"/></svg><b></b>`;
  const arc = ring.querySelector('.dm-arc'), seconds = ring.querySelector('b');
  const holdLabel = h('span', {}, 'Hold');
  const holdBtn = h('button', { type: 'button', class: 'dm-btn dm-holdbtn', 'data-dm': 'hold', onclick: () => togglePin() }, ring, holdLabel);
  const again = button('dm-btn dm-again', 'Watch again', () => rewind(), { 'data-dm': 'again' });
  const card = h('div', { class: 'dm-card', 'aria-live': 'polite' }, h('div', { class: 'dm-cardhead' }, count, pointTitle), text, h('div', { class: 'dm-cardfoot' }, holdBtn, again));

  const range = h('input', { type: 'range', class: 'dm-scrub', min: 0, max: 1, step: 0.001, value: 0, 'aria-label': 'Time in the swing', 'data-dm': 'scrub' });
  const ticks = h('div', { class: 'dm-ticks', 'aria-hidden': 'true' });
  range.addEventListener('input', () => { scrubbing = true; scrub(Number(range.value)); });
  range.addEventListener('change', () => { scrubbing = false; });

  const icon = (name, label, glyph, fn) => button(`dm-btn dm-icon dm-${name}`, glyph, fn, { 'aria-label': label, title: label, 'data-dm': name });
  const playBtn = icon('play', 'Pause', '❚❚', () => togglePlay());
  const transport = h('div', { class: 'dm-group dm-transport' },
    icon('rewind', 'Back to the start', '⏮', () => rewind()),
    icon('prev', 'Previous key point', '‹', () => step(-1)),
    playBtn,
    icon('next', 'Next key point', '›', () => step(1)));
  const speedBtns = SPEEDS.map((v) => button('dm-seg', `${v}×`, () => setSpeed(v), { 'data-speed': v }));
  const viewBtns = VIEWS.map(([v, t]) => button('dm-seg', t, () => setView(v), { 'data-view': v }));
  const startBtn = button('dm-btn dm-start', 'Start drill', () => onStart?.(), { 'data-dm': 'start' });
  const bar = h('div', { class: 'dm-bar' },
    h('div', { class: 'dm-track' }, ticks, range),
    h('div', { class: 'dm-row' }, transport,
      h('div', { class: 'dm-group dm-speeds', role: 'group', 'aria-label': 'Speed' }, speedBtns),
      h('div', { class: 'dm-group dm-views', role: 'group', 'aria-label': 'Camera view' }, viewBtns),
      startBtn));

  const el = h('div', { class: 'dm', hidden: true }, head, hole, card, bar);
  host.append(el);

  // the 3D picture fills the hole in this layout, so nothing lies over the figure
  function place() {
    if (!active) return;
    const W = host.clientWidth, H = host.clientHeight;
    el.dataset.shape = W >= 560 && W > H * 1.05 ? 'land' : 'tall';
    const a = hole.getBoundingClientRect(), b = host.getBoundingClientRect();
    Object.assign(surface.style, { left: `${a.left - b.left}px`, top: `${a.top - b.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  }
  const sizes = new ResizeObserver(() => place());
  sizes.observe(host);
  sizes.observe(hole);

  // ---------------------------------------------------------------- painting
  const stepText = (i) => `${i + 1} of ${points.length}`;
  function paint() {
    el.dataset.mode = mode;
    el.dataset.step = at + 1;
    el.dataset.pinned = pinned;
    const running = mode === 'play' || (mode === 'hold' && !pinned);
    playBtn.textContent = running ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', running ? 'Pause' : 'Play');
    playBtn.title = running ? 'Pause' : 'Play';
    for (const b of speedBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === speed));
    for (const b of viewBtns) b.setAttribute('aria-pressed', String(b.dataset.view === view));
    for (const [i, t] of [...ticks.children].entries()) t.classList.toggle('on', i === at);
    holdBtn.hidden = mode !== 'hold';
    again.hidden = mode !== 'end';
    holdLabel.textContent = pinned ? 'Go on' : 'Hold';
    const kp = points[at];
    if (kp) {
      count.textContent = stepText(at);
      pointTitle.textContent = kp.title;
      text.textContent = kp.text ?? '';
    } else if (mode === 'end') {
      count.textContent = '';
      pointTitle.textContent = 'That is the whole swing';
      text.textContent = 'Watch it again, or start the drill and swing along.';
    } else {
      const next = points.findIndex((k) => k.time > viewer.time + 0.001);
      count.textContent = next < 0 ? '' : `Next: ${stepText(next)}`;
      pointTitle.textContent = next < 0 ? 'Follow through' : points[next].title;
      text.textContent = mode === 'play' ? 'Watch the whole body. It stops at each key point.' : 'Paused. Drag the picture to look around.';
    }
    paintRing();
  }
  function paintRing() {
    arc.style.strokeDashoffset = String(RING * (1 - clamp(left / HOLD_MS, 0, 1)));
    seconds.textContent = pinned ? '❚❚' : String(Math.max(1, Math.ceil(left / 1000)));
  }
  function paintScrub(t) {
    if (!scrubbing) range.value = t;
    range.style.setProperty('--p', t / (viewer.duration || 1));
  }

  // ---------------------------------------------------------------- playback
  function clearPoint() {
    at = -1;
    viewer.setCallouts?.(null);
    viewer.setFocusView?.(null);
  }
  function showPoint(i) {
    at = i;
    const kp = points[i];
    viewer.setCallouts?.(kp.callouts ?? null);
    viewer.setFocusView?.(view === 'best' ? kp.view ?? null : null);
  }
  function stopClock() { clearInterval(timer); timer = 0; }

  function play() {
    stopClock();
    clearPoint();
    pinned = false;
    mode = 'play';
    last = viewer.time;
    viewer.setSpeed(speed);
    viewer.play();
    paint();
  }
  function hold(i) {
    stopClock();
    viewer.pause();
    viewer.setTime(points[i].time);
    viewer.setSpeed(speed);
    mode = 'hold';
    left = HOLD_MS;
    showPoint(i);
    paintScrub(points[i].time);
    stamp = performance.now();
    timer = setInterval(() => {
      const now = performance.now();
      if (!pinned) left -= now - stamp;
      stamp = now;
      if (left <= 0) play();
      else paintRing();
    }, 100);
    paint();
  }
  function finish() {
    stopClock();
    viewer.pause();
    viewer.setTime(viewer.duration);
    viewer.setSpeed(speed);
    clearPoint();
    mode = 'end';
    paintScrub(viewer.duration);
    paint();
  }
  function stopHere() {
    stopClock();
    viewer.pause();
    mode = 'paused';
    paint();
  }

  function onTime() {
    if (!active || mode !== 'play') return;
    const t = viewer.time, d = viewer.duration;
    const next = points.find((k) => k.time > last + 0.001);
    const wrapped = t < last - d / 2;
    if (next && (t >= next.time - 0.002 || wrapped)) { hold(points.indexOf(next)); return; }
    if (d > 0 && (t >= d - 0.002 || wrapped)) { finish(); return; }
    // ease into the stop
    viewer.setSpeed(next ? speed * clamp((next.time - t) / EASE_S, 0.3, 1) : speed);
    paintScrub(t);
    if (at < 0) {
      const i = points.findIndex((k) => k.time > t + 0.001);
      if (el.dataset.next !== String(i)) { el.dataset.next = i; paint(); }
    }
    last = t;
  }
  viewer.addEventListener('time', onTime);

  function togglePin() {
    if (mode !== 'hold') return;
    if (pinned) { play(); return; } // "Go on"
    pinned = true;
    paint();
  }
  function togglePlay() {
    if (mode === 'play') stopHere();
    else if (mode === 'hold') togglePin();
    else if (mode === 'end') rewind();
    else play();
  }
  function rewind() {
    viewer.setTime(0);
    paintScrub(0);
    play();
  }
  function step(dir) {
    const t = viewer.time;
    let i;
    if (mode === 'hold') i = at + dir;
    else if (dir > 0) i = points.findIndex((k) => k.time > t + 0.02);
    else i = points.filter((k) => k.time < t - 0.05).length - 1;
    if (dir > 0 && (i < 0 || i >= points.length)) finish();
    else if (i < 0) rewind();
    else hold(i);
  }
  function scrub(t) {
    stopClock();
    viewer.pause();
    viewer.setTime(t);
    mode = 'paused';
    pinned = false;
    // a key point under the thumb shows its note
    const i = points.findIndex((k) => Math.abs(k.time - t) < viewer.duration * 0.012);
    if (i < 0) clearPoint();
    else if (i !== at) showPoint(i);
    paintScrub(t);
    paint();
  }
  function setSpeed(v) {
    speed = v;
    viewer.setSpeed(v);
    paint();
  }
  function setView(v) {
    view = v;
    if (v !== 'best') viewer.setView(v);
    else viewer.setFocusView?.(points[at]?.view ?? null);
    paint();
  }

  function onKey(e) {
    if (!active || e.altKey || e.ctrlKey || e.metaKey || host.closest('.sh')?.querySelector('.sh-sheet.open, .sh-settings:not([hidden])')) return;
    const tag = e.target?.tagName;
    if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') { e.preventDefault(); togglePlay(); }
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && tag !== 'INPUT') { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); }
  }
  window.addEventListener('keydown', onKey);

  // ---------------------------------------------------------------- show and hide
  async function show(strokeModule, content, opts = {}) {
    const mine = ++token;
    await loadDemoStyles();
    const list = await keyPointsFor(viewer, content ?? strokeModule?.content ?? null);
    if (mine !== token) return;
    points = list;
    title = opts.title ?? '';
    heading.textContent = title;
    startBtn.textContent = opts.startLabel ?? 'Start drill';
    before ??= { view: viewer.view };
    active = true;
    el.hidden = false;
    view = 'best';
    speed = 0.5;
    viewer.pause();
    viewer.setOption?.('ball', true);
    viewer.setView('side');
    viewer.setTime(0);
    const d = viewer.duration || 1;
    range.max = d;
    put(ticks, ...points.map((k) => h('i', { style: `--at:${k.time / d}` })));
    delete el.dataset.next;
    place();
    rewind();
    playBtn.focus({ preventScroll: true });
  }

  function hide() {
    token++;
    if (!active) return;
    stopClock();
    clearPoint();
    viewer.pause();
    viewer.setOption?.('ball', false);
    if (before) viewer.setView(before.view);
    before = null;
    active = false;
    mode = 'paused';
    el.hidden = true;
    surface.removeAttribute('style');
  }

  return {
    show,
    hide,
    get active() { return active; },
    get keyPoints() { return points; },
    dispose() {
      hide();
      sizes.disconnect();
      viewer.removeEventListener('time', onTime);
      window.removeEventListener('keydown', onKey);
      el.remove();
    },
  };
}
