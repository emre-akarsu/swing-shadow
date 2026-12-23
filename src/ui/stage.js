// The persistent 3D stage: one viewer (one WebGL context) shared by every section that needs it.
import { h, clear, put, clamp, store, pretty } from './dom.js';
import { createTelemetry } from './telemetry.js';
import { createTune } from './tune.js';
import { getLook, setLook, onLook, applyLook, outfitPicker } from './outfit.js';

export const VIEWS = ['threequarter', 'court', 'side', 'behind', 'front', 'top', 'contact', 'wrist'];
export const DEFAULT_VIEW = 'threequarter';
const VIEW_LABELS = { threequarter: 'Angled', court: 'Wide', side: 'Side on', behind: 'From behind', front: 'Face on', top: 'Bird’s eye', contact: 'At contact', wrist: 'Hand cam' };
export const SPEEDS = [1, 0.5, 0.25, 0.1];

export function createStage(root) {
  const events = new EventTarget();
  const state = {
    key: null, duration: 1, contact: 0, phases: [], view: DEFAULT_VIEW, speed: 1, t: 0, phase: null, ready: false,
    opts: { trail: true, ball: true, muscles: store.get('muscles', true), ghostContact: store.get('ghost', false) },
    hand: store.get('hand', 'right'), gender: store.get('gender', 'male'),
    compare: null, // the faults.js entry on show next to the stroke
  };
  let lastError = null, viewer = null, viewerPromise = null, sampling = false, queue = Promise.resolve(), ticket = 0, lastT = -1, scrubbing = false, anatomy = null;

  // ---------- DOM ----------
  const mount = h('div', { class: 'viewport-canvas' });
  const overlay = h('div', { class: 'overlay', role: 'status' }, 'Preparing the court…');
  const nameTag = h('div', { class: 'stage-name' });
  const phaseTag = h('div', { class: 'stage-phase' });
  // wrist view: the three numbers that matter and the micro movement of this phase
  const microTitle = h('strong', { class: 'wc-title' });
  const wcValues = [['wristExtension', 'Wrist lay-back'], ['forearmPronation', 'Forearm rotation'], ['shoulderRotation', 'Shoulder rotation']]
    .map(([key, label]) => ({ key, out: h('b', {}, '–'), label }));
  const wristCard = h('div', { class: 'wrist-card', hidden: true }, microTitle,
    h('dl', {}, wcValues.map((v) => h('div', {}, h('dt', {}, v.label), v.out))));
  // ghost compare (common error next to the model swing): one sentence for each figure
  const cmpFault = h('p', { class: 'cmp-fault' }), cmpRight = h('p', { class: 'cmp-right' }), cmpTitle = h('strong', { class: 'cmp-title' });
  const compareCard = h('aside', { class: 'compare-card', 'aria-label': 'Ghost compare: common error and model swing', hidden: true },
    h('div', { class: 'cmp-head' }, cmpTitle, h('button', { type: 'button', class: 'btn small cmp-close', onclick: () => clearCompare() }, 'Close compare')),
    cmpFault, cmpRight);
  const viewport = h('div', { class: 'viewport' }, mount, h('div', { class: 'hud' }, nameTag, phaseTag), wristCard, compareCard, overlay);

  const viewButtons = VIEWS.map((v) => h('button', { type: 'button', class: 'chip', 'data-view': v, 'aria-pressed': 'false', onclick: () => setView(v) }, VIEW_LABELS[v]));
  const viewbar = h('div', { class: 'viewbar', role: 'toolbar', 'aria-label': 'Camera view' }, viewButtons,
    h('button', { type: 'button', class: 'chip quiet', id: 'reset-view', onclick: () => setView(DEFAULT_VIEW) }, 'Recentre'));

  const tog = (id, label, on, fn) => h('button', { type: 'button', class: 'toggle', 'data-toggle': id, 'aria-pressed': String(on), onclick: (e) => fn(e.currentTarget) }, label);
  const flag = (id, label) => tog(id, label, state.opts[id], (b) => setOption(id, b.getAttribute('aria-pressed') !== 'true'));
  const handBtn = tog('hand', '', state.hand === 'left', () => setHand(state.hand === 'right' ? 'left' : 'right'));
  const genderBtn = tog('gender', '', state.gender === 'female', () => setGender(state.gender === 'male' ? 'female' : 'male'));
  let tune = null; // the "Tune stroke" panel (ui/tune.js)
  const tuneBtn = tog('tune', 'Tune stroke', false, () => tune?.toggle());
  const bodyBtns = [['muscles', 'Muscles'], ['mannequin', 'Mannequin']].map(([v, label]) =>
    h('button', { type: 'button', class: 'toggle', 'data-body': v, 'aria-pressed': 'false', onclick: () => setLook({ style: v }) }, label));
  const bodyChoice = h('div', { class: 'body-choice', role: 'group', 'aria-label': 'Body' }, h('span', {}, 'Body'), bodyBtns);
  const outfits = outfitPicker();
  const musclesFlag = flag('muscles', 'Muscle load'); // lights up the working muscles, so only on the muscle figure
  const options = h('div', { class: 'options', role: 'group', 'aria-label': 'Display options' },
    flag('trail', 'Racket path'), flag('ball', 'Ball'), musclesFlag, flag('ghostContact', 'Contact ghost'), handBtn, genderBtn, tuneBtn,
    bodyChoice, outfits.el);
  function paintLook(look = getLook()) {
    for (const b of bodyBtns) b.setAttribute('aria-pressed', String(b.dataset.body === look.style));
    musclesFlag.hidden = outfits.el.hidden = false;
    outfits.el.hidden = look.style !== 'mannequin';
    musclesFlag.hidden = look.style === 'mannequin';
    outfits.repaint(look);
  }
  paintLook();
  onLook((look) => { paintLook(look); applyLook(viewer, look)?.then(fitInsets); });

  const playBtn = h('button', { type: 'button', class: 'btn primary play', 'aria-label': 'Play', onclick: () => toggle() }, '▶');
  const back = h('button', { type: 'button', class: 'btn icon', 'aria-label': 'One frame back', onclick: () => step(-1) }, '‹');
  const fwd = h('button', { type: 'button', class: 'btn icon', 'aria-label': 'One frame forward', onclick: () => step(1) }, '›');
  const toContact = h('button', { type: 'button', class: 'btn', onclick: () => { pause(); seek(state.contact); } }, 'Contact');
  const speedButtons = SPEEDS.map((x) => h('button', { type: 'button', class: 'seg', 'data-speed': x, onclick: () => setSpeed(x) }, `${x}×`));
  const ttc = h('output', { class: 'ttc', title: 'Time to contact' }, '0.000 s');
  const loopTag = h('span', { class: 'loop', title: 'The stroke repeats from ready to ready' }, '↻ Loop');

  const segs = h('div', { class: 'phase-track' });
  const range = h('input', { type: 'range', class: 'scrub', min: 0, max: 1, step: 0.001, value: 0, 'aria-label': 'Time in the stroke' });
  const marker = h('i', { class: 'contact-mark', title: 'Contact' });
  const chips = h('div', { class: 'phase-chips', role: 'group', 'aria-label': 'Jump to phase' });
  range.addEventListener('input', () => { scrubbing = true; pause(); seek(Number(range.value)); });
  range.addEventListener('change', () => { scrubbing = false; });

  const transport = h('div', { class: 'transport' },
    h('div', { class: 'timeline' }, segs, h('div', { class: 'scrub-wrap' }, range, marker)),
    h('div', { class: 'controls' }, back, playBtn, fwd, toContact,
      h('div', { class: 'speeds', role: 'group', 'aria-label': 'Playback speed' }, speedButtons),
      loopTag, ttc),
    chips);

  const tele = createTelemetry({ onSeek: (t) => { pause(); seek(t); } });
  const extra = h('div', { class: 'stage-extra' }, options, tele.el);
  put(root, viewbar, viewport, transport, extra);
  // desktop: the display options sit on the picture so that the picture can be tall
  const narrow = matchMedia('(max-width: 760px)');
  const placeOptions = () => {
    // on a phone the caption goes under the transport, where it does not cover the two figures
    if (narrow.matches) { extra.prepend(compareCard, options); } else { viewport.insertBefore(compareCard, overlay); viewport.insertBefore(options, overlay); }
    fitInsets();
  };
  narrow.addEventListener('change', placeOptions);
  placeOptions();
  new ResizeObserver(() => fitInsets()).observe(compareCard);
  /** Keep the figures clear of the caption and the option chips that lie over the picture. */
  function fitInsets() {
    const over = !compareCard.hidden && compareCard.parentElement === viewport;
    viewer?.setInsets?.(over ? compareCard.offsetTop + compareCard.offsetHeight - 16 : 0, over ? options.offsetHeight : 0);
  }

  // ---------- viewer ----------
  async function makeViewer() {
    let mod = null, note = '';
    if (!new URLSearchParams(location.search).has('stub')) {
      try { mod = await import('../scene/viewer.js'); } catch (e) { note = String(e?.message ?? e); }
    }
    const build = async (Cls) => {
      const v = new Cls(mount);
      v.addEventListener('error', (e) => { lastError = e.detail?.message ?? e.message ?? 'unknown error'; });
      lastError = null;
      applyLook(v);
      await v.init({ gender: state.gender, lite: matchMedia('(max-width: 760px)').matches });
      if (lastError) { v.dispose?.(); throw new Error(lastError); } // the viewer reports, rather than throws, start-up failures
      return v;
    };
    if (mod?.StrokeViewer) {
      try { return await build(mod.StrokeViewer); }
      catch (e) { console.warn('3D viewer failed to start:', e); clear(mount); }
    } else if (note) console.warn('3D viewer unavailable:', note);
    const stub = await import('./_stubViewer.js');
    return build(stub.StrokeViewer);
  }

  function ensureViewer() {
    viewerPromise ??= makeViewer().then((v) => {
      viewer = v;
      v.addEventListener('time', (e) => { if (!sampling) refresh(e.detail?.t ?? v.time); });
      v.addEventListener('phase', () => { if (!sampling) refresh(v.time, true); });
      v.setTheme?.(document.documentElement.dataset.theme);
      v.setHand?.(state.hand);
      applyLook(v); // in case it was changed while the figure loaded
      queueMicrotask(fitInsets);
      for (const [k, on] of Object.entries(state.opts)) v.setOption?.(k, on);
      return v;
    });
    return viewerPromise;
  }

  function showOverlay(text) { overlay.hidden = !text; overlay.textContent = text || ''; }

  // ---------- loading ----------
  /**
   * Show a motion. opts: {t, phase, view, speed, play, compare}. `compare` is a faults.js entry with its
   * `motion`; a load without one ends any comparison. Calls are serialised; only the newest one wins.
   */
  function load(key, mod, label, opts = {}) {
    const mine = ++ticket;
    state.micro = mod.content?.micro ?? [];
    const compare = opts.compare ?? null;
    wantCompare(compare);
    tune?.onLoad(); // any new load shows the authored stroke
    queue = queue.then(async () => {
      if (mine !== ticket) return;
      const v = await ensureViewer();
      if (mine !== ticket) return;
      nameTag.textContent = label;
      const reload = state.key !== key || state.tuned;
      if (!compare || reload) await applyCompare(v, null); // never carry one stroke's fault over to another
      tele.setMode(key.startsWith('fw_') ? 'footwork' : 'stroke');
      root.classList.toggle('footwork', key.startsWith('fw_'));
      if (reload) {
        v.pause(); state.ready = false; state.key = null;
        if (!mod.motion && !v.isStub) {
          showOverlay(`The 3D motion for “${label}” is coming soon.`);
          root.classList.add('no-motion');
          state.phases = []; state.duration = 1; state.contact = 0; paintTimeline(); tele.setSamples([], 1, 0); tele.update(null, 0);
          events.dispatchEvent(new Event('loaded'));
          return;
        }
        root.classList.remove('no-motion');
        showOverlay('Loading the stroke…');
        lastError = null;
        try {
          const shown = { motion: mod.motion, content: mod.content ?? { id: key, name: label, muscles: [] } };
          await v.setStroke(shown);
          if (lastError) throw new Error(lastError);
          state.module = shown; state.tuned = false;
        } catch (e) {
          console.warn('setStroke failed:', e);
          showOverlay(`“${label}” could not be shown in 3D yet.`);
          root.classList.add('no-motion');
          return;
        }
        showOverlay('');
        state.key = key; state.ready = true;
        readTiming(v, mod.motion);
        v.setSpeed(state.speed);
        v.showAnatomy?.(anatomy);
        sample(v);
      }
      if (compare && compare === state.compare) await applyCompare(v, compare);
      if (mine !== ticket) return;
      apply(v, opts);
      events.dispatchEvent(new Event('loaded'));
    }).catch((e) => { console.error(e); showOverlay('The 3D stage could not start.'); });
    return queue;
  }

  function readTiming(v, motion) {
    state.duration = v.duration || motion?.duration || 1;
    state.contact = v.contactTime ?? motion?.contactTime ?? state.duration / 2;
    const ph = v.getPhases?.() ?? motion?.phases ?? [];
    state.phases = ph.map((p) => ({ id: p.id, t: p.t ?? p.start ?? 0 }));
    paintTimeline();
  }

  /**
   * Replace the motion on show with build(rig, authoredMotion), keeping the moment of the stroke, the
   * camera and play state. Returns the compiled stroke and the authored motion (null if not possible).
   */
  function retune(key, build) {
    const job = queue.then(() => {
      const v = viewer;
      if (!v?.updateMotion || state.key !== key) return null;
      const authored = state.module.motion;
      const motion = build(v.rig, authored);
      if (motion !== authored || state.tuned) {
        const t = v.time, was = state.contact, total = state.duration;
        const next = motion.contactTime, end = motion.duration;
        // same moment: the same share of the way to contact, or from contact to the end
        const at = t <= was ? (t / was) * next : next + ((t - was) / (total - was)) * (end - next);
        if (!v.updateMotion({ motion, content: state.module.content }, at)) return null;
        state.tuned = motion !== authored;
        readTiming(v, motion);
        sample(v);
        lastT = -1;
        refresh(v.time, true);
      }
      return { compiled: v.compiled, authored, rig: v.rig };
    });
    queue = job.then(() => {}, (e) => console.warn('retune failed:', e));
    return job;
  }

  function wantCompare(fault) {
    if (fault === state.compare) return;
    state.compare = fault;
    if (!fault) paintCompare();
    events.dispatchEvent(new CustomEvent('compare', { detail: { id: fault?.id ?? null } }));
  }

  async function applyCompare(v, fault) {
    if (!fault && !v.comparing) return;
    if (fault) showOverlay('Setting up the comparison…');
    if (!fault || v.getInfo?.().comparing !== fault.id) await v.setCompare?.(fault?.motion ?? null);
    showOverlay('');
    paintCompare();
  }

  function paintCompare() {
    const f = viewer?.comparing ? state.compare : null;
    compareCard.hidden = !f;
    root.classList.toggle('comparing', !!f);
    if (f) {
      cmpTitle.textContent = f.title;
      put(cmpFault, h('b', {}, 'Common error'), ' ', f.fault);
      put(cmpRight, h('b', {}, 'Model swing'), ' ', f.right);
    }
    fitInsets();
  }

  function clearCompare() {
    if (!state.compare) return queue;
    wantCompare(null);
    queue = queue.then(async () => { if (viewer && !state.compare) await applyCompare(viewer, null); }).catch((e) => console.error(e));
    return queue;
  }

  function sample(v) {
    const n = 121, at = v.time, was = v.playing, list = [];
    sampling = true;
    try {
      v.pause();
      for (let i = 0; i < n; i++) {
        v.setTime((state.duration * i) / (n - 1));
        list.push({ ...v.getTelemetry() });
      }
      // head speed changes fast near contact: look there closely for the peak
      let peak = Math.max(0, ...list.map((x) => x.headSpeed).filter(Number.isFinite));
      for (let dt = -0.15; dt <= 0.1; dt += 0.005) {
        v.setTime(clamp(state.contact + dt, 0, state.duration - 1e-4));
        peak = Math.max(peak, v.getTelemetry().headSpeed || 0);
      }
      state.peakSpeed = peak;
      v.setTime(at);
      if (was) v.play();
    } catch (e) { console.warn('Telemetry sampling failed:', e); }
    sampling = false;
    tele.setSamples(list, state.duration, state.contact);
  }

  function apply(v, o) {
    if (o.speed) setSpeed(o.speed);
    if (o.view) setView(o.view); // first: the contact view moves the time itself
    const t = o.t ?? (o.phase ? phaseTime(o.phase) : null);
    if (t != null) seek(t);
    if (o.play === true) v.play();
    else if (o.play === false) v.pause();
    refresh(v.time, true);
  }

  const phaseTime = (id) => (id === 'contact' ? state.contact : state.phases.find((p) => p.id === id)?.t ?? null);

  // ---------- painting ----------
  function paintTimeline() {
    const d = state.duration;
    range.max = d; marker.style.setProperty('--at', state.contact / d);
    marker.hidden = !state.phases.length;
    put(segs, ...state.phases.map((p, i) => {
      const end = state.phases[i + 1]?.t ?? d;
      return h('button', { type: 'button', class: 'phase-seg', 'data-phase': p.id, title: pretty(p.id), tabindex: -1, style: `width:${((end - p.t) / d) * 100}%`, onclick: () => jump(p.id) }, h('span', {}, pretty(p.id)));
    }));
    put(chips, ...state.phases.map((p) => h('button', { type: 'button', class: 'chip small', 'data-phase': p.id, onclick: () => jump(p.id) }, pretty(p.id))));
    requestAnimationFrame(fitLabels);
  }
  function fitLabels() {
    for (const seg of segs.children) {
      const span = seg.firstChild;
      span.style.visibility = '';
      if (span.offsetWidth > seg.clientWidth - 4) span.style.visibility = 'hidden';
    }
  }
  new ResizeObserver(fitLabels).observe(segs);
  // the phone layout pins the coaching tabs just under the transport, so publish its height
  new ResizeObserver(() => document.documentElement.style.setProperty('--transport-h', `${transport.offsetHeight}px`)).observe(transport);

  function phaseAt(t) {
    let id = null;
    for (const p of state.phases) if (t >= p.t - 1e-4) id = p.id;
    return id;
  }

  function paintPlay() {
    const on = !!viewer?.playing;
    if (playBtn.dataset.on === String(on)) return;
    playBtn.dataset.on = String(on);
    playBtn.textContent = on ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
  }

  function refresh(t, force) {
    paintPlay();
    if (!viewer || !state.ready || (!force && t === lastT)) return;
    lastT = t; state.t = t;
    if (!scrubbing) range.value = t;
    range.style.setProperty('--p', t / state.duration);
    const tm = viewer.getTelemetry?.();
    tele.update(tm, t);
    paintWristCard(tm);
    const dt = t - state.contact;
    ttc.textContent = `${dt >= 0.0005 ? '+' : dt <= -0.0005 ? '-' : '±'}${Math.abs(dt).toFixed(3)} s`;
    ttc.classList.toggle('at', Math.abs(dt) < 0.02);
    const phase = tm?.phase ?? phaseAt(t);
    if (phase !== state.phase || force) {
      state.phase = phase;
      phaseTag.textContent = pretty(phase);
      for (const el of [...segs.children, ...chips.children]) el.classList.toggle('on', el.dataset.phase === phase);
      const cur = chips.querySelector('.on');
      if (cur && chips.scrollWidth > chips.clientWidth) chips.scrollLeft = cur.offsetLeft - chips.offsetLeft - chips.clientWidth / 2;
    }
    events.dispatchEvent(new CustomEvent('time', { detail: { t, phase } }));
  }

  function microTitleFor(phase) {
    const items = state.micro ?? [];
    const order = state.phases.map((p) => p.id);
    const now = order.indexOf(phase);
    const exact = items.find((m) => m.phase === phase);
    if (exact) return exact.title;
    // between two items: keep showing the one that is being carried through
    const before = items.filter((m) => order.indexOf(m.phase) < now).sort((a, b) => order.indexOf(b.phase) - order.indexOf(a.phase))[0];
    return (before ?? items[0])?.title ?? pretty(phase);
  }
  function paintWristCard(tm) {
    wristCard.hidden = !(state.view === 'wrist' && state.ready && !anatomy && !state.compare && !state.key?.startsWith('fw_'));
    if (wristCard.hidden) return;
    microTitle.textContent = microTitleFor(tm?.phase ?? state.phase);
    for (const v of wcValues) {
      const x = tm?.[v.key];
      v.out.textContent = Number.isFinite(x) ? `${Math.round(x)}°` : '–';
    }
  }

  function paintViews() { for (const b of viewButtons) b.setAttribute('aria-pressed', String(b.dataset.view === state.view)); }
  function paintOptions() {
    handBtn.textContent = state.hand === 'right' ? 'Right-handed' : 'Left-handed';
    handBtn.setAttribute('aria-pressed', String(state.hand === 'left'));
    genderBtn.textContent = state.gender === 'male' ? 'Male body' : 'Female body';
    genderBtn.setAttribute('aria-pressed', String(state.gender === 'female'));
    for (const [k, on] of Object.entries(state.opts)) options.querySelector(`[data-toggle="${k}"]`)?.setAttribute('aria-pressed', String(on));
    for (const b of speedButtons) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === state.speed));
  }
  paintViews(); paintOptions();
  tune = createTune({ retune, button: tuneBtn, hand: () => state.hand });

  // ---------- commands ----------
  function seek(t) { if (!viewer || !state.ready) return; viewer.setTime(clamp(t, 0, state.duration - 1e-4)); refresh(viewer.time, true); }
  function play() { viewer?.play(); paintPlay(); }
  function pause() { viewer?.pause(); paintPlay(); }
  function toggle() { if (state.ready) { viewer.toggle(); paintPlay(); } }
  function step(d) { if (!state.ready) return; viewer.pause(); viewer.stepFrame(d); refresh(viewer.time, true); }
  function setSpeed(x) { state.speed = x; viewer?.setSpeed(x); paintOptions(); }
  function setView(v) { if (!VIEWS.includes(v)) return; state.view = v; viewer?.setView(v); paintViews(); if (viewer && state.ready) { paintPlay(); refresh(viewer.time, true); } else wristCard.hidden = true; }
  function cycleView() { setView(VIEWS[(VIEWS.indexOf(state.view) + 1) % VIEWS.length]); }
  function setOption(k, on) { state.opts[k] = on; if (k === 'muscles') store.set('muscles', on); if (k === 'ghostContact') store.set('ghost', on); viewer?.setOption?.(k, on); paintOptions(); }
  function setHand(v) { state.hand = v; store.set('hand', v); viewer?.setHand?.(v); paintOptions(); tune?.repaint(); if (state.ready) { sample(viewer); refresh(viewer.time, true); } }
  async function setGender(v) {
    state.gender = v; store.set('gender', v); paintOptions();
    try { await viewer?.setGender?.(v); viewer?.showAnatomy?.(anatomy); } catch (e) { console.warn(e); }
  }
  function jump(id) { const t = phaseTime(id); if (t != null) { pause(); seek(t); } }

  return {
    el: root, state, events, load, clearCompare, seek, play, pause, toggle, step, setSpeed, setView, cycleView, jump, setOption, phaseTime,
    setTheme(t) { viewer?.setTheme?.(t); },
    showAnatomy(m) { anatomy = m; root.classList.toggle('anatomy', !!m); if (m) wristCard.hidden = true; viewer?.showAnatomy?.(m); },
    get viewer() { return viewer; },
    tune,
  };
}
