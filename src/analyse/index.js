// Video analysis: mountAnalyse(container, { theme }) renders the whole feature. The video stays on the device.
import { analyse } from './analysis.js';
import { buildReport, labLink } from './report.js';
import { METRICS, STROKE_TYPES, VIEW_TEXT, rangeKey } from './ranges.js';
import { extractPoses, openVideo, CancelledError, FPS, MAX_SECONDS } from './pose.js';
import { drawOverlay, drawSkeleton, phaseAt } from './overlay.js';
import { createSideBySide } from './mirror.js';
import { saveSession, removeSession } from '../ui/save-session.js';

function h(tag, attrs, ...kids) {
  const el = tag.startsWith('svg:') ? document.createElementNS('http://www.w3.org/2000/svg', tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
  return el;
}

function loadStyles() {
  const href = new URL('./analyse.css', import.meta.url).href;
  const existing = [...document.querySelectorAll('link[rel=stylesheet]')].find((l) => l.href === href);
  if (existing) return Promise.resolve();
  return new Promise((resolve) => {
    const link = h('link', { rel: 'stylesheet', href });
    link.onload = link.onerror = () => resolve();
    document.head.append(link);
  });
}

const prefs = {
  get() { try { return JSON.parse(localStorage.getItem('swingatlas.analyse')) || {}; } catch { return {}; } },
  set(v) { try { localStorage.setItem('swingatlas.analyse', JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const fmt = (v, id) => (Number.isFinite(v) ? `${v.toFixed(METRICS[id].digits)}${METRICS[id].unit}` : 'n/a');
const TYPE_OPTIONS = ['forehand', 'backhand', 'serve', 'overhead', 'groundstroke'];
const RELIABILITY = { good: 'reliable from this angle', rough: 'rough estimate', unreliable: 'not reliable from this angle' };

const TIPS = [
  'Put the phone on a tripod or fence, behind the baseline or directly side-on. Side-on gives the best elbow, knee and contact-point readings.',
  'Keep your whole body, head to feet, in the picture for the whole swing, and only you in the foreground.',
  'Film in good light, against a plain background if you can. The player should fill at least a third of the frame height.',
  `Use clips of 5 to ${MAX_SECONDS} seconds. 30 or 60 frames per second is ideal. Keep the camera still.`,
  'Three or more swings of the same stroke give a much better picture than one.',
];

// a clip handed over from elsewhere in the app (a drill recording), opened when this view next appears
let handed = null;
export function handOver(file) { handed = file; }

export async function mountAnalyse(container, { theme } = {}) {
  await loadStyles();
  if (theme && !document.documentElement.dataset.theme) document.documentElement.dataset.theme = theme;

  const saved = prefs.get();
  const settings = { hand: saved.hand === 'left' ? 'left' : 'right', model: saved.model === 'lite' ? 'lite' : 'full', slowmo: 1, start: 0 };
  let url = null, abort = null, data = null, selected = -1, replay = false, raf = 0, alive = true, fileName = '';

  // ---------------------------------------------------------------- static structure
  const select = (key, label, options, onchange) => {
    const el = h('select', { 'data-setting': key, onchange: (e) => onchange(key, e.target.value) },
      options.map(([v, t]) => h('option', { value: v, selected: String(settings[key]) === String(v) }, t)));
    return h('label', { class: 'an-field' }, h('span', {}, label), el);
  };
  const change = (key, value) => {
    settings[key] = key === 'slowmo' || key === 'start' ? Number(value) || 0 : value;
    prefs.set({ ...prefs.get(), hand: settings.hand, model: settings.model });
    for (const el of root.querySelectorAll(`[data-setting="${key}"]`)) el.value = value;
    if (data && (key === 'hand' || key === 'slowmo')) { data.overrides = {}; data.contacts = {}; recompute(); }
  };
  const handField = () => select('hand', 'You hit with', [['right', 'Right hand'], ['left', 'Left hand']], change);
  const speedField = () => select('slowmo', 'Footage speed', [[1, 'Normal speed'], [2, 'Slow motion 2×'], [4, 'Slow motion 4×'], [8, 'Slow motion 8×']], change);

  const fileInput = h('input', { type: 'file', accept: 'video/*,.mp4,.mov,.webm,.m4v', class: 'sr-only', id: 'an-file', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) run(f); } });
  const drop = h('label', { class: 'an-drop', for: 'an-file' },
    h('strong', {}, 'Choose a video of your strokes'),
    h('span', {}, 'or drag and drop it here'),
    h('span', { class: 'btn primary', 'aria-hidden': 'true' }, 'Choose video'));
  fileInput.addEventListener('focus', () => drop.classList.add('focus'));
  fileInput.addEventListener('blur', () => drop.classList.remove('focus'));
  for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) run(f); });

  // the sample clip is optional: a copy of the site without it simply does not offer it
  const sampleBox = h('div', { hidden: true },
    h('p', { class: 'muted' }, 'No clip to hand? Open the built-in sample forehand to see the whole analysis, the 3D model beside it and the shadow coach.'),
    h('button', { type: 'button', class: 'btn', 'data-action': 'sample', onclick: runSample }, 'Try the sample clip'));
  fetch(new URL('../../assets/sample/forehand.frames.json', import.meta.url)).then((r) => { sampleBox.hidden = !r.ok; }).catch(() => {});
  const startInput = h('input', { type: 'number', min: 0, step: 1, value: 0, 'data-setting': 'start', onchange: (e) => change('start', e.target.value) });
  const setup = h('section', { class: 'an-setup' },
    h('div', { class: 'card' }, fileInput, drop,
      h('div', { class: 'an-options' }, handField(), speedField(),
        select('model', 'Pose model', [['full', 'Full (more accurate)'], ['lite', 'Lite (faster)']], change),
        h('label', { class: 'an-field' }, h('span', {}, 'Start at (seconds)'), startInput))),
    h('div', { class: 'card' }, h('h2', {}, 'How to film'), h('ul', { class: 'ticks' }, TIPS.map((t) => h('li', {}, t))),
      sampleBox));

  const errorBox = h('div', { class: 'callout warn an-error', role: 'alert', hidden: true });

  const bar = h('progress', { max: 1, value: 0, 'aria-label': 'Analysis progress' });
  const status = h('p', { class: 'an-status', 'aria-live': 'polite' });
  const preview = h('canvas', { class: 'an-preview', 'aria-hidden': 'true' });
  const working = h('section', { class: 'card an-working', hidden: true },
    h('h2', {}, 'Analysing on your device'), bar, status, preview,
    h('button', { type: 'button', class: 'btn', 'data-action': 'cancel', onclick: () => abort?.abort() }, 'Cancel'));

  const video = h('video', { muted: true, playsinline: true, preload: 'auto' });
  video.muted = true;
  const overlay = h('canvas', { class: 'an-overlay', 'aria-hidden': 'true' });
  const screen = h('div', { class: 'an-screen' }, video, overlay);
  // "My swing" mode: the 3D model of the same stroke beside the video, locked to the same moment
  const sbs = createSideBySide({ h, fmt, overlayHost: screen, onSeek: (fromContact) => {
    const s = data?.result.strokes[selected];
    if (!s) return;
    video.pause(); replay = false;
    video.currentTime = Math.max(0, Math.min(video.duration || 0, s.phases.contact + fromContact * (settings.slowmo || 1)));
    paintButtons();
    pair.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } });
  const pair = h('div', { class: 'an-pair' }, screen, sbs.el);
  let modelMode = ['beside', 'overlay', 'off'].includes(saved.model3d) ? saved.model3d : 'beside';

  const playBtn = h('button', { type: 'button', class: 'btn primary', onclick: () => { replay = false; if (video.paused) { video.playbackRate = Number(rate.value); video.play(); } else video.pause(); paintButtons(); } }, 'Play');
  const rate = h('select', { 'aria-label': 'Playback speed', onchange: () => { video.playbackRate = Number(rate.value); } },
    [['1', '1×'], ['0.5', '0.5×'], ['0.25', '0.25×']].map(([v, t]) => h('option', { value: v }, t)));
  const step = (d) => { video.pause(); replay = false; video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + d / FPS)); paintButtons(); };
  const replayBtn = h('button', { type: 'button', class: 'btn', 'data-action': 'replay', 'aria-pressed': 'false', onclick: toggleReplay }, 'Slow replay of stroke');
  const pinBtn = h('button', { type: 'button', class: 'btn', 'data-action': 'pin', title: 'Step to the frame where the ball meets the strings, then press this', onclick: pinContact }, 'Contact is this frame');
  const skeletonBtn = h('button', { type: 'button', class: 'toggle', 'aria-pressed': 'true', onclick: () => { skeletonBtn.setAttribute('aria-pressed', skeletonBtn.getAttribute('aria-pressed') !== 'true'); draw(); } }, 'Skeleton');
  const modelBtn = h('label', { class: 'an-field an-model-pick' }, h('span', {}, 'Coach'),
    h('select', { 'data-action': 'model', onchange: (e) => { modelMode = e.target.value; prefs.set({ ...prefs.get(), model3d: modelMode }); showModel(); } },
      [['beside', '3D model beside my swing'], ['overlay', 'Shadow coach on my swing'], ['off', 'Off']].map(([v, t]) => h('option', { value: v, selected: v === modelMode }, t))));
  const controls = h('div', { class: 'an-controls' },
    playBtn,
    h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Back one frame', onclick: () => step(-1) }, '‹'),
    h('button', { type: 'button', class: 'btn icon', 'aria-label': 'Forward one frame', onclick: () => step(1) }, '›'),
    rate, replayBtn, pinBtn, skeletonBtn, modelBtn,
    h('span', { class: 'an-time' }));
  const timeline = h('div', { class: 'an-timeline' });
  const actions = h('div', { class: 'an-actions' },
    h('button', { type: 'button', class: 'btn', 'data-action': 'png', onclick: savePng }, 'Save frame (PNG)'),
    h('button', { type: 'button', class: 'btn', 'data-action': 'json', onclick: saveJson }, 'Export report (JSON)'),
    h('button', { type: 'button', class: 'btn', 'data-action': 'new', onclick: reset }, 'Analyse another video'));
  const player = h('div', { class: 'an-player card' }, pair, sbs.cue, controls, timeline,
    h('div', { class: 'an-options' }, handField(), speedField()), actions);
  const summary = h('div', { class: 'an-summary' });
  // one entry in My progress for each analysed clip; a correction (stroke type, hand, speed) replaces it
  const savedNote = h('p', { class: 'note an-saved', role: 'status', hidden: true });
  const progressHref = () => (document.querySelector('.nav') ? '#/profile' : new URL('../../index.html#/profile', import.meta.url).href);
  let saving = Promise.resolve();
  function keep(clip) {
    const result = clip.result, report = clip.report;
    saving = saving.then(async () => {
      const id = await saveSession((m) => m.fromVideo({ result, report, name: clip.name, duration: clip.meta.duration, at: clip.at }));
      if (id && clip.saved && clip.saved !== id) await removeSession(clip.saved);
      clip.saved = id ?? clip.saved;
      if (data !== clip) return;
      savedNote.replaceChildren(...(id ? ['Saved to My progress. ', h('a', { href: progressHref() }, 'See your progress')] : ['This analysis could not be saved to My progress.']));
      savedNote.hidden = false;
    });
  }
  const results = h('section', { class: 'an-results', hidden: true }, player, summary);

  const root = h('div', { class: 'an-root' },
    h('header', {}, h('p', { class: 'eyebrow' }, 'Video analysis'), h('h1', {}, 'Check your own strokes'),
      h('p', { class: 'lead' }, 'Your video is processed in this browser and is not uploaded. Free, no account, works offline.')),
    errorBox, setup, working, results);
  root.dataset.state = 'idle';
  container.append(root);

  // ---------------------------------------------------------------- flow
  function show(state) {
    root.dataset.state = state;
    setup.hidden = state !== 'idle';
    working.hidden = state !== 'working';
    results.hidden = state !== 'done';
    // the video element must stay rendered while frames are read from it (Safari)
    if (state === 'working') { results.hidden = false; results.classList.add('offscreen'); } else results.classList.remove('offscreen');
  }

  function fail(message) {
    errorBox.replaceChildren(h('strong', {}, 'That did not work'), h('span', {}, message));
    errorBox.hidden = false;
  }

  function reset() {
    abort?.abort();
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (url) URL.revokeObjectURL(url);
    url = null; data = null; selected = -1; replay = false;
    savedNote.hidden = true;
    cancelAnimationFrame(raf);
    errorBox.hidden = true;
    show('idle');
  }

  /** The built-in sample: a short forehand clip with its pose frames already worked out, so it opens at once. */
  async function runSample() {
    reset();
    show('working');
    status.textContent = 'Opening the sample clip…';
    try {
      const base = new URL('../../assets/sample/', import.meta.url);
      const [clip, frames] = await Promise.all([
        fetch(new URL('forehand.mp4', base)).then((r) => { if (!r.ok) throw new Error('The sample clip could not be loaded.'); return r.blob(); }),
        fetch(new URL('forehand.frames.json', base)).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      await run(new File([clip], 'sample-forehand.mp4', { type: 'video/mp4' }), frames);
    } catch (error) { reset(); fail(error.message || String(error)); }
  }

  async function run(file, savedFrames = null) {
    reset();
    if (file.type && !file.type.startsWith('video/')) { fail(`“${file.name}” is not a video file.`); return; }
    const mine = (abort = new AbortController());
    const { signal } = mine;
    fileName = file.name;
    url = URL.createObjectURL(file);
    bar.value = 0;
    status.textContent = 'Opening the video…';
    preview.width = 0;
    show('working');
    try {
      const meta = await openVideo(video, url, signal);
      const start = !savedFrames && settings.start > 0 && settings.start < meta.duration - 1 ? settings.start : 0;
      const poses = savedFrames ? { frames: savedFrames, delegate: 'saved', seconds: 0 } : await extractPoses(video, {
        model: settings.model, start, signal,
        onStatus: (t) => { status.textContent = t; },
        onProgress: ({ done, total, elapsed, canvas, landmarks, delegate }) => {
          bar.value = done / total;
          if (done % 5 && done !== total) return;
          const left = Math.ceil((elapsed / done) * (total - done));
          status.textContent = `Frame ${done} of ${total} (${delegate}) · about ${left > 90 ? `${Math.round(left / 60)} min` : `${left} s`} left${meta.duration - start > MAX_SECONDS ? ` · only the first ${MAX_SECONDS} s are analysed` : ''}`;
          preview.width = Math.min(480, canvas.width);
          preview.height = Math.round((preview.width * canvas.height) / canvas.width);
          const g = preview.getContext('2d');
          g.drawImage(canvas, 0, 0, preview.width, preview.height);
          if (landmarks) drawSkeleton(g, landmarks.map((p) => ({ x: p.x * preview.width, y: p.y * preview.height, v: p.visibility })), preview.height * 0.45);
        },
      });
      if (!alive || signal.aborted) return;
      data = { raw: poses.frames, meta, start, delegate: poses.delegate, seconds: poses.seconds, model: settings.model, overrides: {}, contacts: {} };
      const result = analyse(data.raw, { width: meta.width, height: meta.height, hand: settings.hand, slowmo: settings.slowmo });
      if (result.error === 'no-person') {
        reset();
        fail('No person could be followed in this video. Film with your whole body visible, in good light, large enough in the frame, and try the full model.');
        return;
      }
      overlay.width = meta.width;
      overlay.height = meta.height;
      screen.style.setProperty('--ar', meta.width / meta.height);
      show('done');
      apply(result);
      data.name = file.name === 'sample-forehand.mp4' ? 'Sample clip' : file.name;
      data.at = Date.now();
      keep(data);
      if (result.strokes.length) choose(0, false); else video.currentTime = start;
      loop();
      root.dispatchEvent(new CustomEvent('analyse:done', { bubbles: true, detail: { raw: data.raw, result, report: data.report, delegate: poses.delegate, seconds: poses.seconds } }));
    } catch (error) {
      if (signal.aborted && abort !== mine) return; // superseded by a newer run
      reset();
      if (!(error instanceof CancelledError)) { console.error(error); fail(error.message || String(error)); }
    }
  }

  function recompute() {
    const result = analyse(data.raw, { width: data.meta.width, height: data.meta.height, hand: settings.hand, slowmo: settings.slowmo || 1, overrides: data.overrides, contacts: data.contacts });
    apply(result);
    keep(data);
    selected = Math.min(selected, result.strokes.length - 1);
    if (selected < 0 && result.strokes.length) selected = 0;
    paintSelection();
    draw();
  }

  function apply(result) {
    data.result = result;
    data.report = buildReport(result);
    renderTimeline();
    renderSummary();
  }

  // ---------------------------------------------------------------- playback
  const frameIndex = (t) => Math.max(0, Math.min(data.result.frames.length - 1, Math.round((t - data.start) * FPS - 0.5)));

  function strokeAt(t) {
    const list = data.result.strokes;
    const s = list[selected];
    if (s && phaseAt(s, t)) return s;
    return list.find((x) => phaseAt(x, t)) ?? null;
  }

  function draw() {
    if (!data?.result) return;
    const g = overlay.getContext('2d');
    g.clearRect(0, 0, overlay.width, overlay.height);
    // while seeking the picture still shows the old moment: draw nothing rather than a misplaced skeleton
    if (video.seeking && !replay) return;
    const t = video.currentTime, i = frameIndex(t);
    const frame = t >= data.start - 0.05 && t <= data.start + data.result.frames.length / FPS + 0.05 ? data.result.frames[i] : null;
    const stroke = strokeAt(t);
    const shown = overlay.getBoundingClientRect().width || overlay.width;
    const lm = frame?.lm;
    const size = lm ? Math.max(overlay.height * 0.2, Math.abs(lm[27].y - lm[0].y)) : overlay.height * 0.4;
    drawOverlay(g, skeletonBtn.getAttribute('aria-pressed') === 'true' ? frame : null, {
      t, stroke, size, hand: settings.hand, px: Math.max(11, 13 * (overlay.width / shown) * (shown < 500 ? 0.85 : 1)),
      label: stroke ? STROKE_TYPES[rangeKey(stroke)].label : '',
      angles: Boolean(stroke) && (replay || video.paused),
    });
    const mine = data.result.strokes[selected];
    if (mine && modelMode !== 'off') sbs.sync((t - mine.phases.contact) / (settings.slowmo || 1));
    root.querySelector('.an-time').textContent = `${clock(t)} / ${clock(video.duration || 0)}`;
    const cursor = timeline.querySelector('.an-cursor');
    if (cursor) cursor.style.left = `${(100 * (t - data.start)) / span()}%`;
  }

  function loop() {
    cancelAnimationFrame(raf);
    const tick = () => {
      if (!alive || !data) return;
      const s = data.result.strokes[selected];
      if (replay && s && !video.seeking && (video.currentTime >= s.phases.finishEnd || video.ended || video.currentTime < s.phases.prepStart - 0.1)) {
        video.currentTime = s.phases.prepStart;
        video.play();
      }
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function paintButtons() {
    playBtn.textContent = video.paused ? 'Play' : 'Pause';
    replayBtn.setAttribute('aria-pressed', replay);
    replayBtn.textContent = replay ? 'Stop replay' : 'Slow replay of stroke';
  }
  video.addEventListener('play', paintButtons);
  video.addEventListener('pause', paintButtons);

  function toggleReplay() {
    const s = data?.result.strokes[selected];
    if (!s) return;
    replay = !replay;
    if (replay) { video.playbackRate = 0.25; video.currentTime = s.phases.prepStart; video.play(); }
    else { video.pause(); video.playbackRate = Number(rate.value); }
    paintButtons();
  }

  function pinContact() {
    const s = data?.result.strokes[selected];
    if (!s) return;
    const at = video.currentTime;
    if (Math.abs(at - s.time) / (settings.slowmo || 1) > 0.5) { pinBtn.textContent = 'Too far from this stroke'; setTimeout(() => { pinBtn.textContent = 'Contact is this frame'; }, 1800); return; }
    video.pause();
    replay = false;
    data.contacts[s.peakIndex] = frameIndex(at);
    recompute();
  }

  function choose(i, scroll = true) {
    const s = data.result.strokes[i];
    if (!s) return;
    selected = i;
    video.pause();
    replay = false;
    video.currentTime = s.phases.contact;
    paintSelection();
    paintButtons();
    if (scroll) screen.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /** Put the model of the selected stroke beside the video and list all coaching for it. */
  function showModel() {
    const s = data?.result?.strokes[selected];
    const key = s ? rangeKey(s) : null;
    const has = Boolean(key && STROKE_TYPES[key].lab) && modelMode !== 'off';
    pair.classList.toggle('with-model', has && modelMode === 'beside');
    pair.classList.toggle('with-shadow', has && modelMode === 'overlay');
    sbs.setMode(modelMode);
    if (has) sbs.setAnchor(coachAnchor(s));
    pair.classList.toggle('wide', (data?.meta.width ?? 16) > (data?.meta.height ?? 9));
    modelBtn.hidden = !(key && STROKE_TYPES[key].lab);
    sbs.cue.hidden = sbs.cue.hidden || !has;
    const group = key ? data.report.types.find((g) => g.type === key) : null;
    sbs.show(has ? key : null, { hand: settings.hand, view: data?.result.view }).then(() => { if (alive && data) sbs.renderCoach(group, { view: data.result.view }); });
  }

  /** Where the shadow coach stands on the video: on the player's feet at contact, at the player's size. */
  function coachAnchor(s) {
    const { frames, netDeg } = data.result, { width, height } = data.meta;
    const from = frameIndex(s.phases.prepStart), to = frameIndex(s.phases.finishEnd);
    const seen = frames.slice(from, to + 1).filter((f) => f?.lm);
    if (!seen.length) return null;
    const feet = (f) => ({ x: (f.lm[27].x + f.lm[28].x) / 2, y: Math.max(f.lm[27].y, f.lm[28].y) });
    // stand the coach where the player's feet are around contact, so the two bodies overlap at the hit
    const ci = frameIndex(s.phases.contact);
    const near = frames.slice(Math.max(0, ci - 3), ci + 4).filter((f) => f?.lm);
    const first = (near.length ? near : seen).map(feet);
    const mid = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
    // nose to ankle is about 0.87 of body height; the tallest moments of the swing are the most upright
    const tall = seen.map((f) => Math.max(f.lm[27].y, f.lm[28].y) - f.lm[0].y).sort((a, b) => a - b);
    const stature = tall[Math.floor(tall.length * 0.9)] / 0.87;
    return { x: mid(first.map((p) => p.x)) / width, y: mid(first.map((p) => p.y)) / height + 0.015, height: stature / height,
      facing: Number.isFinite(netDeg) ? netDeg : 180, elevation: 4, mirror: false };
  }

  function paintSelection() {
    showModel();
    for (const el of root.querySelectorAll('[data-stroke]')) el.setAttribute('aria-current', Number(el.dataset.stroke) === selected ? 'true' : 'false');
    replayBtn.disabled = pinBtn.disabled = !data?.result.strokes[selected];
  }

  // ---------------------------------------------------------------- rendering
  const span = () => Math.max(1 / FPS, data.result.frames.length / FPS);

  function renderTimeline() {
    const { result, start } = data;
    const total = span(), pct = (t) => `${(100 * (t - start)) / total}%`;
    const top = Math.max(result.threshold * 1.4, ...result.speed);
    const line = result.speed.map((v, i) => `${((1000 * i) / Math.max(1, result.speed.length - 1)).toFixed(1)},${(46 - (44 * v) / (top || 1)).toFixed(1)}`).join(' ');
    const track = h('div', {
      class: 'an-track',
      onclick: (e) => {
        if (e.target.closest('button')) return;
        const box = track.getBoundingClientRect();
        video.pause(); replay = false;
        video.currentTime = start + ((e.clientX - box.left) / box.width) * total;
      },
    },
    h('svg:svg', { viewBox: '0 0 1000 48', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      h('svg:line', { class: 'thr', x1: 0, x2: 1000, y1: 46 - (44 * result.threshold) / (top || 1), y2: 46 - (44 * result.threshold) / (top || 1) }),
      h('svg:polyline', { points: line })),
    result.strokes.map((s, i) => h('button', {
      type: 'button', class: `an-mark ${s.type}`, style: `left:${pct(s.time)}`, 'data-stroke': i, onclick: () => choose(i),
      'aria-label': `${STROKE_TYPES[rangeKey(s)].label} at ${clock(s.time)}`, title: `${STROKE_TYPES[rangeKey(s)].label} ${clock(s.time)}`,
    }, String(i + 1))),
    h('span', { class: 'an-cursor' }));
    timeline.replaceChildren(track, h('p', { class: 'muted' }, `Line: speed of your hitting wrist. ${result.strokes.length} swing${result.strokes.length === 1 ? '' : 's'} above the dashed threshold.`));
  }

  function meter(m) {
    const meta = METRICS[m.id];
    const lo = Math.min(meta.axis[0], m.value, m.range.lo), hi = Math.max(meta.axis[1], m.value, m.range.hi);
    const at = (v) => (100 * (v - lo)) / (hi - lo);
    const inside = m.value >= m.range.lo && m.value <= m.range.hi;
    const verdict = m.reliability === 'unreliable' ? 'not judged' : inside ? 'in range' : m.value < m.range.lo ? 'below range' : 'above range';
    const range = `${m.range.lo} to ${m.range.hi}${meta.unit}`;
    return h('div', { class: `an-metric ${m.reliability}${inside ? ' ok' : ''}`, 'data-metric': m.id },
      h('div', { class: 'an-metric-head' }, h('span', {}, m.label), h('b', {}, fmt(m.value, m.id))),
      h('div', { class: 'an-bar', role: 'img', 'aria-label': `You ${fmt(m.value, m.id)}, ${verdict}. Range ${range}.` },
        h('i', { class: 'band', style: `left:${at(m.range.lo)}%;width:${at(m.range.hi) - at(m.range.lo)}%` }),
        h('i', { class: 'you', style: `left:${at(m.value)}%` })),
      h('p', { class: 'muted' }, `${verdict} · ${m.range.src.includes('model') ? 'Swing Atlas model range' : m.range.src.includes('spec') ? 'Swing Atlas model range (spec)' : 'Swing Atlas guidance range'} ${range} · ${RELIABILITY[m.reliability]}${m.n > 1 ? ` · median of ${m.n}, ${fmt(m.min, m.id)} to ${fmt(m.max, m.id)}` : ''}`));
  }

  function fixCard(fix, strokes) {
    if (!strokes.length) return null;
    if (!fix) return h('div', { class: 'card an-fix ok' }, h('p', { class: 'eyebrow' }, 'Your next rep'), h('h2', {}, 'Nothing stands out'),
      h('p', {}, 'No measurement that can be trusted from this camera angle is clearly outside the Swing Atlas range. Film from side-on to check more of your technique.'));
    const meta = METRICS[fix.metric];
    const lo = Math.min(meta.axis[0], fix.value, fix.range.lo), hi = Math.max(meta.axis[1], fix.value, fix.range.hi);
    const at = (v) => (100 * (v - lo)) / (hi - lo);
    const bar = h('div', { class: 'an-bar an-fix-bar', role: 'img', 'aria-label': `Measured ${fmt(fix.value, fix.metric)}. Target range ${fix.range.lo} to ${fix.range.hi}${meta.unit}.` },
      h('i', { class: 'band', style: `left:${at(fix.range.lo)}%;width:${at(fix.range.hi) - at(fix.range.lo)}%` }),
      h('i', { class: 'you', style: `left:${at(fix.value)}%` }));
    return h('div', { class: 'card an-fix' },
      h('p', { class: 'eyebrow' }, 'Your next rep'),
      h('h2', {}, `${fix.typeLabel}: ${fix.label.toLowerCase()} is ${fix.direction} range`),
      bar,
      h('p', { class: 'muted' }, `Measured: ${fmt(fix.value, fix.metric)} · target range ${fix.range.lo} to ${fix.range.hi}${meta.unit}${fix.reliability === 'rough' ? ' · rough estimate from this angle, check it by eye' : ''}${fix.small ? ` · small sample (${fix.sample})` : ''}`),
      ['front', 'elbow', 'otherElbow', 'contactRel', 'contactHeight'].includes(fix.metric) && h('p', { class: 'note' }, 'This reading depends on the exact contact frame. Step through the stroke first, and press “Contact is this frame” if the estimate is early or late.'),
      h('p', {}, h('strong', {}, 'Because. '), fix.why),
      h('p', {}, h('strong', {}, 'Try this. '), fix.todo),
      h('div', { class: 'chiprow' },
        fix.links.stroke && h('a', { class: 'btn primary', href: fix.links.stroke }, 'See it in the 3D lab'),
        fix.links.glossary && h('a', { class: 'btn', href: fix.links.glossary }, 'Read about it')));
  }

  function strokeItem(s, i) {
    const key = rangeKey(s), v = s.values;
    const facts = [
      s.type === 'serve' || s.type === 'overhead' ? ['Trophy knees', v.trophyKnee, 'trophyKnee'] : ['Knee bend', v.kneeLoad, 'kneeLoad'],
      ['Elbow at contact', v.elbow, 'elbow'], ['Separation', v.separation, 'separation'],
    ].filter(([, x]) => Number.isFinite(x)).map(([n, x, id]) => `${n} ${fmt(x, id)}`);
    const t = s.timing;
    return h('li', { class: 'an-stroke', 'data-stroke': i },
      h('button', { type: 'button', class: 'an-go', onclick: () => choose(i) },
        h('span', { class: 'n' }, String(i + 1)), h('strong', {}, STROKE_TYPES[key].label), h('span', { class: 'muted' }, clock(s.time))),
      h('label', { class: 'an-type' }, h('span', { class: 'sr-only' }, `Type of stroke ${i + 1}`),
        h('select', { onchange: (e) => { data.overrides[s.peakIndex] = e.target.value; recompute(); } },
          TYPE_OPTIONS.map((o) => h('option', { value: o, selected: o === s.type }, STROKE_TYPES[o].label.replace(' (one hand)', ''))))),
      h('p', { class: 'muted' }, `${s.contactPinned ? 'Contact set by you. ' : ''}${s.certain ? '' : 'Type uncertain, correct it if wrong. '}${facts.join(' · ')}`),
      h('p', { class: 'muted' }, `Timing: preparation ${t.preparation.toFixed(2)} s · forward swing ${t.forwardSwing.toFixed(2)} s · contact at ${clock(s.time)} · finish ${t.finish.toFixed(2)} s`));
  }

  function renderSummary() {
    const { result, report } = data;
    const s = result.stats;
    const seen = Math.round((100 * s.detected) / s.frames);
    const depth = result.view === 'behind' || result.view === 'front';
    summary.replaceChildren(
      ...[
        savedNote,
        h('p', { class: 'note' }, `Camera looks ${VIEW_TEXT[result.view]}. Player found in ${seen}% of ${s.frames} frames${s.rejected ? ` (${s.rejected} jumps to another person ignored)` : ''}. ${depth ? 'From this angle the depth direction is guessed: contact in front or behind is not judged, and knee, elbow and rotation angles are rough.' : result.view === 'side' ? 'Side-on suits contact point, knees and elbows; hip-shoulder separation is not reliable.' : 'At an angle, contact point and rotation are rough estimates.'} The racket and ball are not tracked: contact is estimated from the fastest wrist moment and your hand stands in for the racket. Elbow angle and contact position change quickly, so step to the true contact frame and press “Contact is this frame” if the estimate is off.`),
        seen < 70 && h('p', { class: 'note warn' }, 'The player was lost often, so treat the numbers with care.'),
        result.maybeSlowMotion && h('div', { class: 'callout warn an-slowmo' },
          h('strong', {}, 'This looks like slow-motion footage'),
          h('span', {}, 'No wrist movement is as fast as a real swing. If the video is slowed down, say so to find the strokes and time them correctly.'),
          h('div', { class: 'chiprow' }, [2, 4, 8].map((n) => h('button', { type: 'button', class: 'btn small', 'data-slowmo': n, onclick: () => change('slowmo', n) }, `It is ${n}× slow motion`)))),
        !result.strokes.length && h('div', { class: 'callout warn' }, h('strong', {}, 'No swings found'), h('span', {}, 'No wrist movement was fast enough to count. Check that the hitting hand setting is right, and if this is slow-motion footage set the footage speed.')),
        fixCard(report.fixFirst, result.strokes),
        sbs.coach,
        result.strokes.length > 0 && h('div', {}, h('h2', {}, `Strokes found: ${result.strokes.length}`), h('ol', { class: 'an-strokes' }, result.strokes.map(strokeItem))),
        ...report.types.map((g) => h('div', { class: 'card an-type-report' },
          h('h2', {}, `${g.label} (${g.count})`),
          g.small && h('p', { class: 'note warn' }, `Small sample: ${g.count} stroke${g.count === 1 ? '' : 's'}. Film at least 3 before drawing conclusions.`),
          g.metrics.length ? g.metrics.map(meter) : h('p', { class: 'muted' }, 'The side of this swing could not be told, so no ranges are applied. Choose the stroke type in the list above to compare it.'),
          g.metrics.length && labLink(g.type, 'elbow').stroke ? h('a', { href: labLink(g.type, 'elbow').stroke }, 'Open this stroke in the 3D lab') : null)),
        h('p', { class: 'muted' }, 'Ranges come from Swing Atlas’s own 3D stroke models and specification (a strong club-level player). They are not measurements of professional players. Slice and topspin, or serve types, cannot be told apart without the racket.'),
      ].filter(Boolean));
    paintSelection();
  }

  // ---------------------------------------------------------------- export
  function download(blob, name) {
    const a = h('a', { href: URL.createObjectURL(blob), download: name });
    root.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  function savePng() {
    if (!data) return;
    if (video.seeking) { video.addEventListener('seeked', () => requestAnimationFrame(savePng), { once: true }); return; }
    draw();
    const canvas = document.createElement('canvas');
    canvas.width = data.meta.width;
    canvas.height = data.meta.height;
    const g = canvas.getContext('2d');
    g.drawImage(video, 0, 0, canvas.width, canvas.height);
    g.drawImage(overlay, 0, 0);
    canvas.toBlob((blob) => blob && download(blob, `swing-atlas-frame-${video.currentTime.toFixed(2)}s.png`), 'image/png');
  }

  function saveJson() {
    if (!data) return;
    const { result, report, meta } = data;
    const out = {
      app: 'Swing Atlas video analysis', created: new Date().toISOString(),
      video: { name: fileName, width: meta.width, height: meta.height, duration: meta.duration, analysedFrom: data.start, framesPerSecond: FPS },
      settings: { hand: settings.hand, footageSlowdown: settings.slowmo, model: data.model, delegate: data.delegate },
      cameraView: result.view, stats: result.stats,
      strokes: result.strokes.map((s) => ({ time: s.time, type: rangeKey(s), typeCertain: s.certain, contactSetByUser: s.contactPinned, phases: s.phases, timingSeconds: s.timing, measurements: s.values })),
      report,
      limitations: 'Single camera pose estimate. No racket or ball tracking. Ranges are Swing Atlas model ranges, not professional motion capture.',
    };
    download(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }), 'swing-atlas-report.json');
  }

  if (handed) {
    const file = handed;
    handed = null;
    settings.model = 'full'; // what the button promised; not saved as a preference
    for (const el of root.querySelectorAll('[data-setting="model"]')) el.value = 'full';
    run(file);
  }

  return {
    /** Current analysis and report, for tests and for the host app. */
    inspect: () => (data ? { result: data.result, report: data.report } : null),
    unmount() {
      alive = false;
      reset();
      sbs.dispose();
      root.remove();
    },
  };
}
