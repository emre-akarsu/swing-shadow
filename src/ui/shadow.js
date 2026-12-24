// "Shadow coach": the live camera picture with a see-through 3D coach on top, playing a routine set by
// set so you can swing along. The camera picture stays on the device and is never uploaded. It is recorded
// only when "Record my drills" is switched on (ui/recorder.js, profile/clips.js).
import { h, put, clamp, pretty, loadData, store } from './dom.js';
import { getLook, setLook, onLook, applyLook, outfitPicker } from './outfit.js';
import { STROKES, loadStroke, loadMotion, strokeInfo } from '../data/strokes/index.js';
import { createDemo, loadDemoStyles } from './demo.js';
import { createRecording, createReportView, loadReportEngine, saveReport } from './report.js';
import { saveSession } from './save-session.js';
import { recordingType, startRecording, LIMITS } from './recorder.js';
import * as clips from '../profile/clips.js';
import { HONEST, lengthText } from './clip-view.js';

const SPEEDS = [0.25, 0.5, 0.75, 1];
const FACINGS = [['auto', 'Auto'], [180, 'Facing away'], [-90, 'Side-on left'], [90, 'Side-on right'], [0, 'Facing me']];
const FOOTWORK_IDS = ['ready_position', 'split_step', 'unit_turn', 'recovery_steps', 'approach_and_volley', 'chasing_a_lob'];
const KINDS = [['stroke', 'Strokes'], ['footwork', 'Feet'], ['drill', 'Drills']];
const ANKLE_HEIGHT = 0.045; // the ankle joint sits about this share of body height above the floor

// live coaching (docs/LIVE.md)
const COACH = [
  ['off', 'Off', 'No tracking, no cues.'],
  ['light', 'Light', 'Judges your swing, timing with the coach, knee bend, finish height and balance.'],
  ['better', 'Better', 'Adds shoulder turn, elbow and point of contact, hip to shoulder turn, and draws your skeleton.'],
];
const JUDGE_MS = 400; // wait a moment after the coach's rep so that a late swing is still counted
const CUE_MS = 4500;
const JOINT_MS = 2000;
const BONES = [[11, 12], [23, 24], [11, 23], [12, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];
const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];

/** Add up the summaries the engine gave for one set or a whole routine. */
function mergeSummaries(list) {
  if (!list.length) return null;
  const worst = new Map(), notJudged = new Set();
  let reps = 0, swung = 0;
  for (const s of list) {
    reps += s.reps ?? 0;
    swung += s.swung ?? 0;
    for (const w of s.worst ?? []) {
      const had = worst.get(w.id);
      if (had) had.count += w.count; else worst.set(w.id, { ...w });
    }
    for (const label of s.notJudged ?? []) notJudged.add(label);
  }
  return { reps, swung, top: [...worst.values()].sort((a, b) => b.count - a.count)[0] ?? null, notJudged: [...notJudged] };
}
function summaryLines(s) {
  const lines = [`${s.swung} of ${s.reps} reps swung.`];
  if (s.top) lines.push(`Most often (${s.top.count}×): ${s.top.cue}`);
  else if (s.swung) lines.push('No repeated fault seen.');
  if (s.notJudged.length) lines.push(`Not judged: ${s.notJudged.join(', ').toLowerCase()}.`);
  return lines;
}

const loadStyles = () => Promise.all(['./shadow.css', './report.css', './clips.css'].map(loadStyle));
function loadStyle(file) {
  const href = new URL(file, import.meta.url).href;
  if ([...document.querySelectorAll('link[rel=stylesheet]')].some((l) => l.href === href)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = h('link', { rel: 'stylesheet', href });
    link.onload = link.onerror = () => resolve();
    document.head.append(link);
  });
}

function fallbackRoutines() {
  const make = (id, motion, title, kind, summary) => ({
    id, title, kind, summary, focus: [],
    sets: [{ motion, reps: 5, speed: 0.5, cue: 'Half speed. Copy the shape.' }, { motion, reps: 5, speed: 1, cue: 'Full speed. Stay loose.' }],
  });
  return [
    ...STROKES.map((s) => make(s.id, s.id, s.name, 'stroke', 'Five swings at half speed, then five at full speed.')),
    ...FOOTWORK_IDS.map((id) => make(`fw_${id}`, `fw_${id}`, pretty(id), 'footwork', 'Five at half speed, then five at full speed.')),
  ];
}

async function loadRoutines() {
  const data = await loadData('shadow');
  const ok = (Array.isArray(data) ? data : []).filter((r) => r?.id && Array.isArray(r.sets) && r.sets.length && r.sets.every((s) => s?.motion));
  return ok.length ? ok : fallbackRoutines();
}

const setName = (motion) => strokeInfo(motion)?.name ?? pretty(motion);

export async function shadow(ctx, id) {
  ctx.layout('one');
  let alive = true;
  let cleanup = () => {};
  ctx.onLeave(() => { alive = false; cleanup(); });
  await Promise.all([loadStyles(), loadDemoStyles()]);
  const [routines, footwork] = await Promise.all([loadRoutines(), loadData('footwork')]);
  if (!alive || !ctx.alive()) return;

  const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const saved = store.get('shadow', {});
  const prefs = {
    camera: saved.camera === 'environment' ? 'environment' : 'user',
    mode: saved.mode === 'onme' ? 'onme' : 'beside',
    facing: FACINGS.some(([v]) => v === saved.facing) ? saved.facing : 'auto',
    // 0.55 was the old, faint default: anyone still on it moves to the stronger one
    opacity: Number.isFinite(saved.opacity) && saved.opacity !== 0.55 ? clamp(saved.opacity, 0.15, 1) : 0.9,
    parts: saved.parts !== false,
    hand: saved.hand === 'left' ? 'left' : 'right',
    speech: saved.speech === true,
    demo: saved.demo !== false,
    record: saved.record === true,
    recordNoted: saved.recordNoted === true,
    coach: COACH.some(([v]) => v === saved.coach) ? saved.coach : phone ? 'light' : 'better',
    spot: saved.spot && Number.isFinite(saved.spot.x + saved.spot.y + saved.spot.height) ? saved.spot : null,
    routine: saved.routine,
  };
  const save = () => store.set('shadow', prefs);

  // ---------------------------------------------------------------- structure
  const button = (cls, label, onclick, attrs) => h('button', { type: 'button', class: cls, onclick, ...attrs }, label);
  const video = h('video', { class: 'sh-video', playsinline: true, muted: true, autoplay: true, 'aria-label': 'Your camera picture' });
  video.muted = true;
  const coachHost = h('div', { class: 'sh-coach' });
  const touch = h('div', { class: 'sh-touch', 'aria-hidden': 'true' });
  const title = h('span', { class: 'sh-title' });
  const setCount = h('span', { class: 'sh-set' });
  const repCount = h('strong', { class: 'sh-rep', 'aria-live': 'polite' });
  const speedNote = h('span', { class: 'sh-speednote' });
  const banner = h('div', { class: 'sh-banner', hidden: true });
  const note = h('div', { class: 'sh-note', role: 'status', hidden: true });
  const capPhase = h('span', { class: 'sh-phase' });
  const capCue = h('strong', { class: 'sh-cue' });
  const capText = h('span', { class: 'sh-text' });
  const caption = h('button', { type: 'button', class: 'sh-caption', 'aria-expanded': 'false', title: 'Show the whole coaching note' }, capPhase, capCue, capText);
  const message = h('div', { class: 'sh-message', hidden: true });
  const flip = button('sh-pill sh-flip', 'Switch camera', () => switchCamera());
  const routineBtn = button('sh-pill sh-pick', 'Routines', () => openSheet(picker), { 'aria-haspopup': 'true' });
  const fullBtn = button('sh-pill sh-full-btn', 'Full screen', () => setFull(!root.classList.contains('sh-full')), { 'aria-pressed': 'false', 'data-act': 'full' });
  const tipsBtn = button('sh-pill sh-tips-btn', 'Show tips', () => { const on = !root.classList.contains('sh-tips'); root.classList.toggle('sh-tips', on); tipsBtn.textContent = on ? 'Hide tips' : 'Show tips'; showControls(); }, { 'data-act': 'tips' });
  const sideBtn = button('sh-pill sh-side-btn', 'Coach to side', () => fitSide(spot().x > 0.5 && fitted ? 'left' : 'right'), { 'data-act': 'side', title: 'Stand the coach at the side of the picture, sized to fit. Press again for the other side.' });
  const watchBtn = button('sh-pill sh-watch', 'Watch ideal swing', () => watchIdeal(), { 'data-act': 'watch' });
  const setupLine = h('div', { class: 'sh-setup', role: 'status', hidden: true });
  // always on show: whether coaching is running, what it sees and what it made of the last rep
  const liveLine = h('span', { class: 'sh-live', 'data-state': 'off' });
  const recTime = h('span', {});
  const recLine = h('span', { class: 'sh-rec', hidden: true }, h('i', { 'aria-hidden': 'true' }), recTime);
  const cueIcon = h('b', { class: 'sh-chip-icon', 'aria-hidden': 'true' });
  const cueText = h('span', {});
  const cueChip = h('div', { class: 'sh-chip', 'aria-live': 'polite', hidden: true }, cueIcon, cueText);
  const coachBox = h('div', { class: 'sh-coaching' }, setupLine, cueChip);
  const stageEl = h('div', { class: 'sh-stage' }, video, coachHost, touch,
    h('div', { class: 'sh-top' }, h('div', { class: 'sh-left' }, h('div', { class: 'sh-count' }, title, repCount, setCount, speedNote, liveLine, recLine), watchBtn), h('div', { class: 'sh-tools' }, fullBtn, sideBtn, tipsBtn, routineBtn, flip)),
    coachBox, banner, h('div', { class: 'sh-lower' }, note, caption), message);

  const playBtn = button('btn primary sh-play', 'Pause', () => togglePlay());
  const speedBtns = SPEEDS.map((v) => button('seg', `${v}×`, () => setSpeed(v), { 'data-speed': v, 'aria-pressed': 'false' }));
  const bar = h('div', { class: 'sh-bar' },
    h('div', { class: 'sh-transport' },
      button('btn', '‹ Set', () => goSet(run.set - 1), { 'data-act': 'prev', 'aria-label': 'Previous set' }),
      playBtn,
      button('btn', 'Set ›', () => goSet(run.set + 1), { 'data-act': 'next', 'aria-label': 'Next set' }),
      button('btn', 'Restart', () => goSet(0, true), { 'data-act': 'restart' })),
    h('div', { class: 'speeds', role: 'group', 'aria-label': 'Speed' }, speedBtns),
    button('btn sh-settings-btn', 'Coach settings', () => openSheet(settings), { 'aria-haspopup': 'true' }));

  // settings sheet
  const modeBtns = [['beside', 'Beside me'], ['onme', 'On me']].map(([v, t]) => button('chip', t, () => setMode(v), { 'data-mode': v }));
  const facingBtns = FACINGS.map(([v, t]) => button('chip', t, () => { prefs.facing = v; save(); paintSettings(); applyAnchor(); }, { 'data-facing': v }));
  const range = (name, label, min, max, step, value, oninput) => {
    const input = h('input', { type: 'range', min, max, step, value, 'data-range': name, oninput: (e) => oninput(Number(e.target.value)) });
    return [h('label', { class: 'sh-range' }, h('span', {}, label), input), input];
  };
  const [sizeRow, sizeInput] = range('size', 'Coach size', 0.25, 1.2, 0.01, 0.65, (v) => { spot().height = v; fitted = false; save(); applyAnchor(); });
  const [opacityRow] = range('opacity', 'Coach strength', 0.15, 1, 0.05, prefs.opacity, (v) => { prefs.opacity = v; save(); applyAR(); });
  const handBtn = button('toggle', 'Left-handed', () => { prefs.hand = prefs.hand === 'left' ? 'right' : 'left'; save(); viewer?.setHand(prefs.hand); ensureCoach(); paintSettings(); }, { 'data-toggle': 'hand' });
  const speechBtn = button('toggle', 'Spoken cues', () => { prefs.speech = !prefs.speech; save(); paintSettings(); if (prefs.speech) say(run.def?.cue ?? 'Spoken cues on.'); else hush(); }, { 'data-toggle': 'speech' });
  // how the coach looks: coloured body parts, the mannequin (shared with the stroke lab), or a one-colour shadow
  const chooseLook = (kind) => {
    if (kind !== 'mannequin') { prefs.parts = kind === 'parts'; save(); }
    setLook({ style: kind === 'mannequin' ? 'mannequin' : 'muscles' });
  };
  const lookKind = () => (getLook().style === 'mannequin' ? 'mannequin' : prefs.parts ? 'parts' : 'plain');
  // pressing "Colour parts" again switches the colours off, as the old toggle did
  const partsBtn = button('toggle', 'Colour parts', () => chooseLook(lookKind() === 'parts' ? 'plain' : 'parts'), { 'data-toggle': 'parts' });
  const mannequinBtn = button('toggle', 'Mannequin', () => chooseLook('mannequin'), { 'data-look': 'mannequin' });
  const plainBtn = button('toggle', 'Plain shadow', () => chooseLook('plain'), { 'data-look': 'plain' });
  const outfits = outfitPicker();
  const coachBtns = COACH.map(([v, t, about]) => button('sh-choice', [h('strong', {}, t), h('span', {}, about)], () => setCoach(v), { 'data-coach': v }));
  const rateLine = h('p', { class: 'muted sh-rate' });
  const demoBtn = button('toggle', 'Show the ideal swing first', () => { prefs.demo = !prefs.demo; save(); paintSettings(); }, { 'data-toggle': 'demo' });
  const recordBtn = button('toggle', 'Record my drills', () => setRecording(!prefs.record), { 'data-toggle': 'record' });
  const recordFirst = h('div', { class: 'sh-recnote', hidden: true, role: 'status' },
    h('p', {}, 'The clip stays on this device. Nothing is uploaded. About 20 MB a minute.'),
    button('btn small', 'OK', () => { recordFirst.hidden = true; }, { 'data-act': 'record-ok' }));
  const recordAbout = h('p', { class: 'muted sh-recabout' });
  const recordingsBtn = button('btn small rp-openlist', 'Recordings', () => openRecordings(), { 'data-act': 'recordings' });
  const privacyLines = [h('p', { class: 'sh-privacy' }), h('p', { class: 'sh-privacy' })];
  const legend = h('div', { class: 'sh-legend' }, [['#ff7a1a', 'Racket arm'], ['#ffd21a', 'Other arm'], ['#1e9bff', 'Trunk'], ['#ff3d8b', 'Racket-side leg'], ['#a374ff', 'Other leg']]
    .map(([c, t]) => h('span', {}, h('i', { style: `background:${c}` }), t)));
  const modeHelp = h('p', { class: 'muted' });
  const sheetHead = (text, el, extra) => h('div', { class: 'sh-sheet-head' }, h('h2', {}, text), extra, button('btn small sh-close', 'Close', () => closeSheet(el)));
  const reportsBtn = () => button('btn small rp-openlist', 'Reports', () => openReports(), { 'data-act': 'reports' });
  const finishBtn = button('btn primary rp-finish', 'Finish and see report', () => finishRoutine(), { 'data-act': 'finish' });
  const settings = h('div', { class: 'sh-sheet sh-settings', role: 'dialog', 'aria-label': 'Coach settings', hidden: true });
  put(settings, sheetHead('Coach settings', settings),
    h('div', { class: 'rp-actions' }, finishBtn, reportsBtn()),
    h('h3', {}, 'Coach me'), h('div', { class: 'sh-choices', role: 'group', 'aria-label': 'Coach me' }, coachBtns),
    h('p', { class: 'muted' }, 'Better needs a recent phone and more battery.'), rateLine,
    h('h3', {}, 'Where the coach stands'), h('div', { class: 'chiprow' }, modeBtns), modeHelp,
    h('h3', {}, 'Which way the coach faces'), h('div', { class: 'chiprow' }, facingBtns),
    sizeRow, opacityRow,
    h('div', { class: 'chiprow' }, demoBtn),
    h('div', { class: 'chiprow' }, handBtn, 'speechSynthesis' in window ? speechBtn : null),
    h('h3', {}, 'Recording'), h('div', { class: 'chiprow' }, recordBtn, recordingsBtn), recordFirst, recordAbout,
    h('h3', {}, 'How the coach looks'), h('div', { class: 'chiprow', role: 'group', 'aria-label': 'How the coach looks' }, partsBtn, mannequinBtn, plainBtn),
    outfits.el,
    legend,
    privacyLines[0],
    h('p', { class: 'muted' }, 'You can also lay the shadow coach over a video you already filmed, in ', h('a', { href: '#/analyse' }, 'My swing'), '.'));

  // routine picker
  const routineList = h('div', { class: 'sh-list' });
  const picker = h('aside', { class: 'sh-sheet sh-picker', 'aria-label': 'Routines' });
  put(picker, sheetHead('Shadow coach', picker, reportsBtn()),
    h('p', { class: 'muted' }, 'Pick a routine, stand where your feet show, and swing with the coach. Leave room around you.'),
    privacyLines[1],
    routineList);
  for (const [kind, label] of KINDS) {
    const items = routines.filter((r) => (KINDS.some(([k]) => k === r.kind) ? r.kind : 'drill') === kind);
    if (!items.length) continue;
    routineList.append(h('h3', {}, label), ...items.map((r) => h('button', {
      type: 'button', class: 'sh-routine', 'data-routine': r.id, 'data-kind': kind,
      onclick: () => { closeSheet(picker); choose(r, true); },
    }, h('strong', {}, r.title), r.summary ? h('span', {}, r.summary) : null)));
  }

  const root = h('div', { class: 'sh', 'data-source': 'starting' }, picker, h('div', { class: 'sh-main' }, stageEl, bar), settings);
  put(ctx.panel, root);

  function openSheet(el) {
    paintFinish();
    for (const s of [picker, settings]) if (s !== el) closeSheet(s);
    el.hidden = false;
    el.classList.add('open');
    el.querySelector('.sh-close').focus({ preventScroll: true });
  }
  function closeSheet(el) {
    el.classList.remove('open');
    if (el === settings) el.hidden = true;
  }
  const onKey = (e) => { if (e.key === 'Escape') { if (report.isOpen) report.close(); closeSheet(picker); closeSheet(settings); } };
  window.addEventListener('keydown', onKey);

  let noteTimer = 0;
  function showNote(text, ms = 7000) {
    clearTimeout(noteTimer);
    clearTimeout(idleTimer);
    note.textContent = text;
    note.hidden = !text;
    if (text && ms) noteTimer = setTimeout(() => { note.hidden = true; }, ms);
  }

  // ---------------------------------------------------------------- speech
  function say(text, after) {
    if (!prefs.speech || !text || !('speechSynthesis' in window)) return;
    if (!after) speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }
  function hush() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }

  // ---------------------------------------------------------------- coach placement
  let demo = null, demoing = false, refit = false;
  let viewer = null, stream = null, mirrored = true, source = 'starting';
  let tracked = null, shown = null, anchorRaf = 0, lastAnchor = null, poseFacing = null;

  // the fixed spot is kept separately for tall and wide pictures
  const shapeOf = () => (stageEl.clientHeight > stageEl.clientWidth ? 'tall' : 'wide');
  // a spot at the side of the picture where the whole coach, feet to raised racket, stays in view
  const sideSpot = (shape, side) => {
    const full = root.classList.contains('sh-full');
    // the feet stay above the coaching caption, the head below the buttons
    // a phone held sideways is very short: the coach gets its own column, the controls keep to the other side
    const short = shape === 'wide' && full && stageEl.clientHeight < 520;
    const low = shape === 'wide' && !full && innerHeight <= 520;
    // full screen shows the drill and little else, so the coach can be large
    const at = shape === 'tall' ? (full ? { x: 0.66, y: 0.9, height: 0.56 } : { x: 0.67, y: 0.72, height: 0.4 })
      : short ? { x: 0.8, y: 0.96, height: 0.84 } : low ? { x: 0.82, y: 0.97, height: 0.68 } : full ? { x: 0.8, y: 0.93, height: 0.74 } : { x: 0.83, y: 0.9, height: 0.6 };
    root.dataset.side = side;
    return side === 'left' ? { ...at, x: 1 - at.x } : at;
  };
  let fitted = true;
  function fitSide(side) {
    if (prefs.mode === 'onme') setMode('beside');
    prefs.spot = { shape: shapeOf(), ...sideSpot(shapeOf(), side) };
    fitted = true;
    save();
    applyAnchor();
  }
  // in full screen the buttons fade away after a few seconds; a tap on the picture brings them back
  let idleTimer = 0;
  function showControls() {
    root.classList.remove('sh-idle');
    clearTimeout(idleTimer);
    if (root.classList.contains('sh-full')) idleTimer = setTimeout(() => { if (alive && !root.querySelector('.sh-sheet.open, .sh-settings:not([hidden])') && message.hidden) root.classList.add('sh-idle'); }, 3500);
  }
  /** Full screen: the picture fills the whole screen and the controls float over it. */
  function setFull(on) {
    root.classList.toggle('sh-full', on);
    document.documentElement.classList.toggle('sh-noscroll', on);
    fullBtn.setAttribute('aria-pressed', on);
    fullBtn.textContent = on ? 'Exit full screen' : 'Full screen';
    if (demoing) refit = true;
    demoFullBtn.textContent = on ? 'Exit full screen' : 'Full screen';
    showControls();
    // real browser full screen where it exists (not on iPhone); the page layout above works either way
    if (on && !document.fullscreenElement) root.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {});
    setTimeout(() => { if (alive && fitted && !demoing) fitSide(root.dataset.side === 'left' ? 'left' : 'right'); }, 450);
    requestAnimationFrame(() => { if (!alive || demoing) return; if (fitted) fitSide(spot().x > 0.5 ? 'right' : 'left'); else applyAnchor(); });
  }
  const onFullChange = () => { if (!document.fullscreenElement && root.classList.contains('sh-full')) setFull(false); };
  document.addEventListener('fullscreenchange', onFullChange);
  root.addEventListener('pointerdown', showControls, true);
  function spot() {
    const shape = shapeOf();
    if (!prefs.spot || prefs.spot.shape !== shape) {
      prefs.spot = { shape, ...sideSpot(shape, 'right') };
      if (source === 'practice') prefs.spot.x = 0.5;
    }
    return prefs.spot;
  }
  const autoFacing = () => (source === 'camera' && mirrored ? 0 : 180);
  function facing() {
    if (prefs.facing !== 'auto') return prefs.facing;
    return prefs.mode === 'onme' && poseFacing !== null ? poseFacing : autoFacing();
  }
  function applyAnchor() {
    const fixed = spot();
    const at = prefs.mode === 'onme' && shown ? shown : fixed;
    lastAnchor = { x: at.x, y: at.y, height: at.height, facing: facing(), elevation: 4, mirror: source === 'camera' && mirrored };
    sizeInput.value = fixed.height;
    viewer?.setARAnchor?.(lastAnchor);
  }
  function applyAR() {
    if (demoing) return; // the demo shows the normal scene
    viewer?.setAR?.({ ghost: true, opacity: prefs.opacity, color: '#39d0ff', racket: true, ball: false, trail: false, parts: prefs.parts });
  }
  function glide(now, last) {
    anchorRaf = 0;
    if (!alive || prefs.mode !== 'onme' || !tracked) return;
    const k = 1 - Math.exp(-clamp((now - last) / 1000, 0, 0.2) * 9);
    shown ??= { ...spot() };
    let moved = 0;
    for (const key of ['x', 'y', 'height']) {
      const d = (tracked[key] - shown[key]) * k;
      shown[key] += d;
      moved = Math.max(moved, Math.abs(d));
    }
    if (moved > 0.0005) applyAnchor();
    if (Math.abs(tracked.x - shown.x) + Math.abs(tracked.y - shown.y) + Math.abs(tracked.height - shown.height) > 0.002) {
      anchorRaf = requestAnimationFrame((n) => glide(n, now));
    }
  }

  // drag to move, pinch or wheel to resize
  const pointers = new Map();
  let pinch = 0;
  const span = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  touch.addEventListener('pointerdown', (e) => {
    touch.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) pinch = span();
    if (prefs.mode === 'onme') showNote('“On me” follows your body. Switch to “Beside me” to move the coach.', 4000);
  });
  const resize = (factor) => { const s = spot(); s.height = clamp(s.height * factor, 0.25, 1.2); applyAnchor(); };
  touch.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p || prefs.mode === 'onme') return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 1) {
      const s = spot();
      fitted = false;
      s.x = clamp(s.x + dx / stageEl.clientWidth, 0.04, 0.96);
      s.y = clamp(s.y + dy / stageEl.clientHeight, 0.2, 1.1);
      applyAnchor();
    } else if (pointers.size === 2 && pinch > 0) {
      const next = span();
      if (next > 0) { resize(next / pinch); pinch = next; }
    }
  });
  for (const type of ['pointerup', 'pointercancel']) touch.addEventListener(type, (e) => { pointers.delete(e.pointerId); pinch = 0; save(); });
  touch.addEventListener('wheel', (e) => {
    if (prefs.mode === 'onme') return;
    e.preventDefault();
    resize(Math.exp(-e.deltaY * 0.001));
    save();
  }, { passive: false });

  // ---------------------------------------------------------------- live coaching
  let live = null, liveLoad = null, coach = null, coachKey = '', coachFailed = false, told = false;
  let setup = null, setupBad = 0, cueTimer = 0, okTimer = 0;
  let setData = [], allData = []; // engine summaries of the current set and of the finished sets
  let skeleton = null, lastPose = null, amber = { joints: [], until: 0 };
  const coaching = () => prefs.coach !== 'off' && !coachFailed;
  const clock = () => performance.now() / 1000;

  function loadEngine() {
    liveLoad ??= import('../analyse/live.js').then((m) => { live = m; }).catch((e) => { liveLoad = null; throw e; });
    return liveLoad;
  }
  /** Keep what the engine has counted so far, then let it count afresh. */
  function bank() {
    if (!coach) return;
    try {
      const sum = coach.summary();
      if (sum?.reps) setData.push(sum);
      coach.reset();
    } catch (e) { console.warn('Coaching summary failed:', e); }
  }
  /** The engine judges one movement at one speed: make a new one when any of that changes. */
  function ensureCoach() {
    const motion = run.def?.motion;
    const key = coaching() && live && motion && live.supports(motion) ? [prefs.coach, motion, prefs.hand, speedOf()].join('|') : '';
    if (key === coachKey) return;
    bank();
    coachKey = key;
    coach = null;
    if (key) coach = live.createLiveCoach({ tier: prefs.coach, motion, hand: prefs.hand, speed: speedOf() });
    else showSetup(null);
  }
  function hideCue() {
    clearTimeout(cueTimer);
    cueChip.hidden = true;
    root.classList.remove('sh-cueing');
  }
  /** The coaching line goes just under the rep count, and lower where a button is in its way. */
  function placeCoaching() {
    const from = stageEl.getBoundingClientRect().top;
    let top = repCount.parentElement.getBoundingClientRect().bottom - from + 6;
    coachBox.style.top = `${Math.round(top)}px`;
    const lines = [setupLine, cueChip].filter((e) => !e.hidden);
    if (!lines.length) return;
    const around = () => {
      const r = lines.map((e) => e.getBoundingClientRect());
      return { left: Math.min(...r.map((b) => b.left)), right: Math.max(...r.map((b) => b.right)), top: r[0].top, bottom: r.at(-1).bottom };
    };
    const pills = [watchBtn, ...stageEl.querySelectorAll('.sh-tools .sh-pill')].map((e) => e.getBoundingClientRect()).filter((r) => r.width).sort((a, b) => a.top - b.top);
    for (const o of pills) {
      const r = around();
      if (o.left < r.right && o.right > r.left && o.top < r.bottom && o.bottom > r.top) {
        top = o.bottom - from + 6;
        coachBox.style.top = `${Math.round(top)}px`;
      }
    }
    // a very short picture: stay on it, over the caption for the few seconds it shows
    const { top: first, bottom: end } = around();
    const room = stageEl.clientHeight - (end - first) - 4;
    if (top > room) coachBox.style.top = `${Math.max(0, Math.round(room))}px`;
  }
  function showSetup(next) {
    if (!next) {
      setup = null;
      setupBad = 0;
      clearTimeout(okTimer);
      setupLine.hidden = true;
      root.classList.remove('sh-unset');
      return;
    }
    if (next.ok) {
      setupBad = 0;
      if (setup?.ok) return;
      root.classList.remove('sh-unset');
      setupLine.textContent = 'Tracking you';
      setupLine.classList.add('ok');
      setupLine.hidden = false;
      placeCoaching();
      clearTimeout(okTimer);
      okTimer = setTimeout(() => { setupLine.hidden = true; placeCoaching(); }, 1600);
    } else {
      setupBad ||= performance.now();
      // one poor frame is not worth a message
      if (performance.now() - setupBad < 500) return;
      clearTimeout(okTimer);
      hideCue();
      setupLine.textContent = next.text;
      setupLine.classList.remove('ok');
      setupLine.hidden = false;
      root.classList.add('sh-unset');
      placeCoaching();
    }
    setup = next;
  }
  function showCue(kind, text) {
    hideCue();
    cueChip.dataset.kind = kind;
    cueIcon.textContent = kind === 'good' ? '✓' : kind === 'off' ? '!' : '–';
    cueText.textContent = text;
    cueChip.hidden = false;
    root.classList.add('sh-cueing');
    placeCoaching();
    cueTimer = setTimeout(hideCue, CUE_MS);
  }
  /** Judge the person against the coach's rep that has just ended. */
  function judge(times, entry = null) {
    if (demoing) return;
    judging = entry;
    // every rep of the coach goes into the report, judged or not
    const seen = !!rateTimer && source === 'camera';
    const missed = (reason) => record(null, reason);
    if (!coaching()) { missed('no_tracking'); return; }
    if (!times) { missed('paused'); lastSeen = 'last rep not judged (paused or speed changed)'; paintLive(); return; }
    ensureCoach();
    if (!coach) {
      missed(live && !live.supports(run.def.motion) ? 'unsupported' : 'no_tracking');
      if (live && !live.supports(run.def.motion) && run.reps === 1) showCue('none', 'Not judged: no coaching for this movement yet.');
      return;
    }
    let got;
    try { got = coach.rep(times); } catch (e) { missed('no_tracking'); coachingBroke(e); return; }
    if (!seen) missed('no_tracking');
    else if (setup && !setup.ok) missed('setup');
    else if (!got?.judged) missed(got ? 'setup' : 'no_tracking');
    else record(got);
    if (!got || (setup && !setup.ok)) return; // the setup line says what to fix
    lastSeen = !got.judged ? 'last rep not judged' : !got.swung ? 'last rep: no swing seen' : `last rep: ${got.cue}`;
    paintLive();
    const findings = got.findings ?? [];
    const kind = !got.judged ? 'none' : !got.swung || findings.some((f) => f.state === 'off') ? 'off' : findings.some((f) => f.state === 'good') ? 'good' : 'none';
    const text = kind === 'none' ? (got.cue ? `Not judged. ${got.cue.replace(/^not judged[.:]? */i, '')}`.trim() : 'Not judged') : got.cue;
    showCue(kind, text);
    say(got.cue);
    amber = { joints: got.judged ? got.joints ?? [] : [], until: performance.now() + JOINT_MS };
    drawPose();
    setTimeout(() => { if (alive) drawPose(); }, JOINT_MS + 30);
  }
  function coachingBroke(e) {
    console.warn('Coaching is not available:', e);
    if (!alive) return;
    coachFailed = true;
    coach = null;
    coachKey = '';
    hideCue();
    showSetup(null);
    removeSkeleton();
    if (!told) showNote('Coaching could not start on this device. Carry on without it.');
    told = true;
    paintSettings();
    stopTracking();
    startTracking(); // "On me" still needs it
  }
  function setCoach(value) {
    if (value === prefs.coach && !coachFailed) return;
    bank();
    coach = null;
    coachKey = '';
    prefs.coach = value;
    save();
    coachFailed = told = false;
    hideCue();
    showSetup(null);
    removeSkeleton();
    stopTracking();
    showNote('');
    paintSettings();
    startTracking();
  }

  // the person's skeleton over their own picture ("Better" only)
  function removeSkeleton() {
    skeleton?.remove();
    skeleton = null;
  }
  function drawPose() {
    if (prefs.coach !== 'better' || !coaching() || source !== 'camera' || demoing || !rateTimer) { removeSkeleton(); return; }
    if (!skeleton) {
      skeleton = h('canvas', { class: 'sh-skeleton', 'aria-hidden': 'true' });
      video.after(skeleton);
    }
    const W = stageEl.clientWidth, H = stageEl.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (skeleton.width !== Math.round(W * dpr) || skeleton.height !== Math.round(H * dpr)) {
      skeleton.width = Math.round(W * dpr);
      skeleton.height = Math.round(H * dpr);
    }
    const g = skeleton.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, skeleton.width, skeleton.height);
    const lm = lastPose, vw = video.videoWidth, vh = video.videoHeight;
    if (!lm || !vw) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // the video covers the stage, cropped about its centre, and the front camera is shown mirrored
    const k = Math.max(W / vw, H / vh);
    const pt = (i) => {
      const x = lm[i].x * vw * k - (vw * k - W) / 2;
      return [mirrored ? W - x : x, lm[i].y * vh * k - (vh * k - H) / 2];
    };
    const sure = (i) => (lm[i]?.visibility ?? 0) > 0.5;
    const marked = performance.now() < amber.until ? new Set(amber.joints) : new Set();
    g.lineCap = 'round';
    for (const [a, b] of BONES) {
      if (!sure(a) || !sure(b)) continue;
      g.strokeStyle = marked.has(a) && marked.has(b) ? '#ffb020' : '#ffffffcc';
      g.lineWidth = marked.has(a) && marked.has(b) ? 6 : 3;
      g.beginPath(); g.moveTo(...pt(a)); g.lineTo(...pt(b)); g.stroke();
    }
    for (const i of JOINTS) {
      if (!sure(i)) continue;
      g.fillStyle = marked.has(i) ? '#ffb020' : '#ffffff';
      g.beginPath(); g.arc(...pt(i), marked.has(i) ? 8 : 4, 0, 7); g.fill();
    }
  }

  // ---------------------------------------------------------------- pose tracking, for coaching and "On me"
  let poseName = '', poseLoad = null, poseTimer = 0, poseRun = 0, seen = 0, lost = 0, stamp = 0;
  let marks = [], rateTimer = 0;

  /** One pose model at a time; asking for the other one closes the old. */
  function getPose(name) {
    if (name !== poseName) {
      poseName = name;
      poseLoad?.then((old) => old.close(), () => {});
      poseLoad = import('../analyse/pose.js').then(({ loadModel }) => loadModel(name)).then((m) => m.landmarker);
      poseLoad.catch(() => { if (poseName === name) { poseName = ''; poseLoad = null; } });
    }
    return poseLoad;
  }
  let lastSeen = '', liveRate = 0;
  /** One short line that never hides: is coaching on, what does it see, what did it make of the last rep. */
  function paintLive() {
    const name = prefs.coach === 'better' ? 'Better' : 'Light';
    const motion = run?.def?.motion;
    let state = 'on', text;
    if (prefs.coach === 'off') { state = 'off'; text = 'Coaching off (turn on in Coach settings)'; }
    else if (coachFailed) { state = 'bad'; text = 'Coaching could not start on this device'; }
    else if (demoing) { state = 'wait'; text = `Coaching ${name}: starts with the drill`; }
    else if (source !== 'camera') { state = 'wait'; text = `Coaching ${name}: needs the camera`; }
    else if (!rateTimer || !live) { state = 'wait'; text = `Coaching ${name}: loading the body tracker`; }
    else if (motion && !live.supports(motion)) { state = 'wait'; text = 'Coaching: this movement is not judged yet'; }
    else if (!liveRate) { state = 'wait'; text = `Coaching ${name}: waiting for the camera picture`; }
    else if (setup && !setup.ok) { state = 'bad'; text = `Coaching ${name}: ${setup.text}`; }
    else text = `Coaching ${name} · ${Math.max(1, Math.round(liveRate))} fps · ${lastSeen || 'sees you, swing with the coach'}`;
    if (liveLine.textContent !== text) liveLine.textContent = text;
    liveLine.dataset.state = state;
  }
  const liveTimer = setInterval(() => { if (alive) paintLive(); else clearInterval(liveTimer); }, 1000);
  function paintRate() {
    const now = performance.now();
    while (marks.length && now - marks[0] > 4000) marks.shift();
    const span = marks.length > 1 ? marks[marks.length - 1] - marks[0] : 0;
    const n = span ? ((marks.length - 1) * 1000) / span : 0;
    rateLine.textContent = !rateTimer ? (prefs.coach === 'off' ? '' : 'Tracking: not running')
      : n ? `Tracking: ${n < 1 ? 'under 1 frame' : n < 1.5 ? '1 frame' : `${Math.round(n)} frames`} a second` : 'Tracking: starting';
    liveRate = rateTimer ? n : 0;
    paintLive();
  }

  async function startTracking() {
    const mine = ++poseRun;
    clearTimeout(poseTimer);
    const onme = () => prefs.mode === 'onme';
    if ((!onme() && !coaching()) || source !== 'camera' || demoing || report.isOpen) { removeSkeleton(); return; }
    const keep = () => !note.hidden && note.textContent.startsWith('Coaching'); // said once: let it be read
    if (onme() && !keep()) showNote('Finding you…', 0);
    if (coaching()) {
      try { await loadEngine(); } catch (e) {
        if (alive && mine === poseRun) coachingBroke(e);
        return; // coachingBroke has started tracking again where "On me" needs it
      }
      if (!alive || mine !== poseRun) return;
      ensureCoach();
    }
    let pose;
    const tier = () => (coaching() ? live.TIERS[prefs.coach] : null);
    try {
      pose = await getPose(tier()?.model ?? (phone ? 'lite' : 'full'));
    } catch (e) {
      console.warn('Body tracking is not available:', e);
      if (!alive || mine !== poseRun) return;
      const why = onme() ? 'Body tracking could not start on this device, so the coach stands beside you.' : '';
      if (coaching()) coachingBroke(e);
      if (why) fallBackToBeside(why);
      return;
    }
    if (mine !== poseRun || !alive) return;
    let lastTime = -1, failures = 0;
    marks = [];
    clearInterval(rateTimer);
    rateTimer = setInterval(paintRate, 500);
    const period = tier() ? 1000 / tier().fps : 90;
    const tick = () => {
      if (!alive || mine !== poseRun) return;
      let wait = Math.min(period, 30); // no new picture yet: look again soon
      if (!document.hidden && video.readyState >= 2 && video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        const began = performance.now();
        try {
          stamp = Math.max(stamp + 1, began);
          const result = pose.detectForVideo(video, stamp);
          const lm = result.landmarks?.[0] ?? null, wl = result.worldLandmarks?.[0] ?? null;
          marks.push(began);
          if (onme()) readPose(lm, wl);
          lastPose = lm;
          if (coaching()) {
            ensureCoach();
            if (coach) {
              try {
                coach.push({ t: began / 1000, lm, wl, width: video.videoWidth, height: video.videoHeight });
                showSetup(coach.setup());
              } catch (e) { coachingBroke(e); return; }
            }
          }
          drawPose();
          failures = 0;
        } catch (e) {
          console.warn('Body tracking failed on a frame:', e);
          if (++failures > 3) {
            const why = onme() ? 'Body tracking stopped working, so the coach stands beside you.' : '';
            if (coaching()) coachingBroke(e);
            if (why) fallBackToBeside(why);
            return;
          }
        }
        const took = performance.now() - began;
        // leave time for drawing the coach
        wait = tier() ? Math.max(period - took, took, 5) : Math.max(period, took * 2);
      }
      poseTimer = setTimeout(tick, wait);
    };
    tick();
  }
  function stopTracking() {
    poseRun++;
    clearTimeout(poseTimer);
    clearInterval(rateTimer);
    rateTimer = 0;
    cancelAnimationFrame(anchorRaf);
    anchorRaf = 0;
    tracked = shown = null;
    poseFacing = null;
    seen = lost = 0;
    lastPose = null;
    removeSkeleton();
    showSetup(null);
    paintRate();
  }
  function fallBackToBeside(why) {
    stopTracking();
    prefs.mode = 'beside'; // not saved: try again next time
    paintSettings();
    applyAnchor();
    showNote(why);
    startTracking();
  }

  /** Home point and standing height of the person, in picture coordinates of the stage. */
  function readPose(lm, wl) {
    const vw = video.videoWidth, vh = video.videoHeight, W = stageEl.clientWidth, H = stageEl.clientHeight;
    const vis = (i) => (lm?.[i] ? lm[i].visibility ?? 1 : 0);
    const bodySeen = lm && vis(11) + vis(12) > 1 && vis(23) + vis(24) > 1;
    const feetSeen = bodySeen && vis(27) > 0.45 && vis(28) > 0.45 && lm[27].y < 1.03 && lm[28].y < 1.03;
    if (!feetSeen) {
      // while coaching, the setup line at the top says what to fix
      if (++lost === 8 && !coach) showNote(bodySeen ? 'Step back until your feet are in the picture.' : 'No one found yet. Stand where your whole body shows.', 0);
      return;
    }
    lost = 0;
    const pt = (i) => ({ x: lm[i].x * vw, y: lm[i].y * vh });
    const mid = (a, b) => ({ x: (pt(a).x + pt(b).x) / 2, y: (pt(a).y + pt(b).y) / 2 });
    const len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const ankles = mid(27, 28);
    // limb lengths hold up when the knees bend; nose to ankle holds up when the person leans toward the camera
    const limbs = len(mid(11, 12), mid(23, 24)) + (len(pt(23), pt(25)) + len(pt(24), pt(26)) + len(pt(25), pt(27)) + len(pt(26), pt(28))) / 2;
    const tall = Math.max(limbs / 0.77, vis(0) > 0.5 ? (ankles.y - pt(0).y) / 0.89 : 0);
    if (!(tall > 0)) return;
    // the video covers the stage, cropped about its centre
    const k = Math.max(W / vw, H / vh);
    let x = (ankles.x * k - (vw * k - W) / 2) / W;
    if (mirrored) x = 1 - x;
    const y = ((ankles.y + ANKLE_HEIGHT * tall) * k - (vh * k - H) / 2) / H;
    const height = (tall * k) / H;
    if (tracked) {
      tracked.x += (x - tracked.x) * 0.55;
      tracked.y += (y - tracked.y) * 0.55;
      tracked.height += (height - tracked.height) * (height > tracked.height ? 0.35 : 0.1);
    } else tracked = { x, y, height };

    if (wl) {
      // same idea as facingDeg in analyse/analysis.js: 0 toward the camera, +90 toward the right of the raw picture
      const lx = wl[11].x - wl[12].x, lz = wl[11].z - wl[12].z;
      let angle = (Math.atan2(lz, lx) * 180) / Math.PI;
      if (mirrored) angle = -angle;
      const away = (a) => Math.abs(((angle - a + 540) % 360) - 180);
      const nearest = [0, 90, 180, -90].reduce((best, a) => (away(a) < away(best) ? a : best), 0);
      // change only when clearly past the half-way line
      if (poseFacing === null || (nearest !== poseFacing && away(poseFacing) > 60)) { poseFacing = nearest; applyAnchor(); }
    }
    if ((++seen === 1 || (!coach && !note.hidden)) && !note.textContent.startsWith('Coaching')) showNote('');
    if (!anchorRaf) anchorRaf = requestAnimationFrame((n) => glide(n, n - 33));
  }

  function setMode(mode) {
    if (mode === 'onme' && source !== 'camera') { showNote('“On me” needs the camera.'); return; }
    prefs.mode = mode;
    save();
    stopTracking();
    showNote('');
    paintSettings();
    applyAnchor();
    startTracking();
  }

  function paintSettings() {
    for (const b of modeBtns) b.setAttribute('aria-pressed', String(b.dataset.mode === prefs.mode));
    for (const b of facingBtns) b.setAttribute('aria-pressed', String(b.dataset.facing === String(prefs.facing)));
    handBtn.setAttribute('aria-pressed', String(prefs.hand === 'left'));
    const look = lookKind();
    partsBtn.setAttribute('aria-pressed', String(look === 'parts'));
    mannequinBtn.setAttribute('aria-pressed', String(look === 'mannequin'));
    plainBtn.setAttribute('aria-pressed', String(look === 'plain'));
    outfits.el.hidden = look !== 'mannequin';
    outfits.repaint();
    legend.hidden = look !== 'parts';
    speechBtn.setAttribute('aria-pressed', String(prefs.speech));
    demoBtn.setAttribute('aria-pressed', String(prefs.demo));
    modeHelp.textContent = prefs.mode === 'onme'
      ? 'The coach follows your feet and takes your height, so the shadow sits on you. Stay fully in view, head to feet.'
      : 'Drag on the picture to move the coach. Pinch, scroll or use the slider to resize.';
    sizeRow.hidden = prefs.mode === 'onme';
    for (const b of coachBtns) b.setAttribute('aria-pressed', String(b.dataset.coach === prefs.coach));
    paintRate();
  }

  // ---------------------------------------------------------------- recording the camera (ui/recorder.js)
  const mime = recordingType();
  let canStore = null; // null until known
  let take = null; // the clip being recorded
  let recordBlocked = false; // after a limit or a failure: no new part until the routine starts again
  let freeBytes = null, recTimer = 0, judging = null;
  const checkSpace = () => clips.freeSpace().then((n) => { freeBytes = n; });
  clips.available().then((ok) => { canStore = ok; if (!alive) return; paintRecordSettings(); if (ok) { checkSpace(); syncRecording(); } });

  function paintRecordSettings() {
    const why = !mime ? 'Recording is not offered here: this browser cannot record video.'
      : canStore === false ? 'Recording is not offered here: this browser will not store video files (private browsing can cause this).' : '';
    recordBtn.hidden = !!why;
    recordingsBtn.hidden = canStore === false;
    recordBtn.setAttribute('aria-pressed', String(prefs.record));
    recordAbout.textContent = why || HONEST;
    for (const line of privacyLines) {
      line.textContent = prefs.record && !why
        ? 'The camera picture stays on your device. Your drills are recorded and kept here; nothing is uploaded.'
        : 'The camera picture stays on your device. Nothing is recorded or uploaded.';
    }
  }
  function setRecording(on) {
    prefs.record = on;
    if (on) {
      if (!prefs.recordNoted) { recordFirst.hidden = false; prefs.recordNoted = true; }
      clips.persist().then(checkSpace);
      recordBlocked = false;
    } else recordFirst.hidden = true;
    save();
    paintRecordSettings();
    if (on) syncRecording(); else stopTake();
  }
  function paintRec() {
    recLine.hidden = !take;
    if (take) recTime.textContent = `${take.rec.paused ? 'Recording paused' : 'Recording'} ${lengthText(take.rec.seconds)}`;
  }
  /** Start, pause or go on recording, to match what is on screen. */
  function syncRecording() {
    if (!alive) return;
    const away = demoing || report.isOpen;
    if (take) {
      if (away) take.rec.pause(); else take.rec.resume();
      paintRec();
      return;
    }
    // only the real camera: the sample video and practice mode have no stream
    if (away || !prefs.record || !mime || !canStore || recordBlocked || !stream || source !== 'camera' || document.hidden) return;
    if (!['ready', 'playing', 'settling'].includes(run.state)) return;
    startTake();
  }
  function startTake() {
    const injected = window.__recordLimits; // tools/record-test.mjs tries the limits with small ones
    const limits = { ...LIMITS, ...injected };
    if (freeBytes !== null) limits.bytes = Math.min(limits.bytes, freeBytes - 30e6);
    if (limits.bytes < 5e6 && !injected) {
      recordBlocked = true;
      showNote('Not recording: there is too little free space on this device. Delete some recordings.');
      return;
    }
    const size = stream.getVideoTracks()[0]?.getSettings?.() ?? {};
    const { id: routineId, title: name } = run.routine;
    const meta = {
      id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), routineId, title: name,
      motions: [...new Set(run.routine.sets.map((s) => s.motion))], seconds: 0, bytes: 0, mime: '',
      width: video.videoWidth || size.width || 0, height: video.videoHeight || size.height || 0, mirrored, reportId: null,
      sidecar: { routine: { id: routineId, title: name }, tier: prefs.coach, hand: prefs.hand, camera: mirrored ? 'front' : 'back', trackingFps: null, reps: [] },
    };
    const mine = { meta, rec: null, saving: null, fps: [] };
    let failed = false;
    const snapshot = () => Object.assign(meta, { seconds: Math.round(mine.rec.seconds * 10) / 10, bytes: mine.rec.bytes });
    try {
      mine.rec = startRecording(stream, {
        limits,
        onChunk: (blob, n) => {
          snapshot();
          mine.saving = mine.saving.then(() => (failed ? null : clips.addChunk(meta, n, blob))).catch((e) => {
            console.warn('A recording could not be saved:', e);
            failed = true;
            mine.rec.stop('full');
          });
        },
        onStop: (info) => {
          if (take === mine) endTake(info.reason); // stopped by itself: a limit, the camera or an error
        },
      });
    } catch (e) {
      console.warn('Recording could not start:', e);
      recordBlocked = true;
      showNote('Recording could not start on this device.');
      return;
    }
    meta.mime = mine.rec.mime;
    mine.saving = clips.begin(meta).catch((e) => { console.warn('A recording could not be saved:', e); failed = true; mine.rec.stop('full'); });
    take = mine;
    clearInterval(recTimer);
    recTimer = setInterval(paintRec, 500);
    paintRec();
  }
  /** Close the current clip and save it. Resolves to its id, or null when nothing was kept. */
  function endTake(reason = 'stopped') {
    const done = take;
    if (!done) return Promise.resolve(null);
    take = null;
    clearInterval(recTimer);
    paintRec();
    const why = { time: `Recording stopped at the limit of ${Math.round((window.__recordLimits?.seconds ?? LIMITS.seconds) / 60)} minutes. The clip is saved.`,
      size: 'Recording stopped at the size limit. The clip is saved.', full: 'Recording stopped: the device would not store more.',
      error: 'Recording stopped because of an error.' }[reason];
    if (why) { recordBlocked = true; if (alive) showNote(why, 12000); }
    const saved = done.rec.stop(reason).then(async (info) => {
      await done.saving;
      const { meta, fps } = done;
      const kept = (await clips.get(meta.id))?.blob.size ?? 0;
      // nothing stored, or a second or two without a single rep (a restart just after the start): not worth a row
      if (!kept || (info.seconds < 2 && !meta.sidecar.reps.length)) { await clips.remove(meta.id); return null; }
      meta.seconds = Math.round(info.seconds * 10) / 10;
      meta.bytes = kept;
      meta.sidecar.trackingFps = fps.length ? Math.round((fps.reduce((a, b) => a + b, 0) / fps.length) * 10) / 10 : null;
      await clips.finish(meta);
      checkSpace();
      return meta.id;
    }).catch((e) => { console.warn('A recording could not be saved:', e); if (alive) showNote('The recording could not be saved.'); return null; });
    session?.clips.push(saved);
    return saved;
  }
  const stopTake = () => { endTake(); };
  /** One coach rep in the clip's own time. Null when not recording. */
  function markRep(timing, rate) {
    if (!take) return null;
    const at = (s) => Math.round(take.rec.timeAt(s * 1000) * 100) / 100;
    const end = clock();
    const start = timing?.start ?? end - viewer.duration / rate;
    const entry = {
      set: run.set, motion: run.def.motion, rep: run.reps, speed: speedOf(),
      start: Math.max(0, at(start)), contact: Math.max(0, at(timing?.contact ?? start + viewer.contactTime / rate)), end: Math.max(0, at(end)),
      interrupted: !timing?.ok || at(start) < 0, judged: false, reason: coaching() ? null : 'coaching_off',
    };
    take.meta.sidecar.reps.push(entry);
    return entry;
  }

  // ---------------------------------------------------------------- drill report (docs/REPORT.md)
  let session = null; // the routine being recorded, from its start until the report is made
  let heldForReport = false;
  function newSession() {
    const { id, title: name, kind } = run.routine;
    return { recording: createRecording({ routine: { id, title: name, kind }, tier: prefs.coach, hand: prefs.hand, startedAt: Date.now() }), clips: [], set: -1, problems: {}, camera: 0, last: performance.now() };
  }
  function startSet() {
    if (session.set === run.set) return;
    session.set = run.set;
    session.recording.startSet({ index: run.set, motion: run.def.motion, speed: speedOf(), reps: repsOf(), supported: live ? live.supports(run.def.motion) : true });
  }
  function record(result, reason) {
    // the same outcome goes beside the rep in the recording
    if (judging) {
      const states = (result?.findings ?? []).map((f) => f.state);
      Object.assign(judging, result
        ? { judged: !!result.judged, swung: !!result.swung, state: states.includes('off') ? 'off' : states.includes('good') ? 'good' : 'none', cue: result.cue ?? '', reason: null }
        : { judged: false, reason: coaching() ? reason : 'coaching_off' });
      judging = null;
    }
    if (coaching() && run.state !== 'done') session ??= newSession();
    if (!session) return;
    startSet();
    session.recording.addRep({ index: run.reps - 1, at: Date.now(), result, ...(result ? null : { reason }) });
  }
  /** About once a second: frame rate, time the camera ran and time lost to each setup problem. */
  function noteTracking() {
    if (!session) { if (take && liveRate) take.fps.push(liveRate); return; }
    const now = performance.now(), dt = Math.min(3, (now - session.last) / 1000);
    session.last = now;
    if (!rateTimer || source !== 'camera' || document.hidden) return;
    const problem = setup && !setup.ok ? setup.problem || 'unsure' : null;
    if (take && liveRate) take.fps.push(liveRate);
    // whole seconds for each call, whatever the engine does with them
    session.recording.note({ ...(liveRate ? { trackingFps: Math.round(liveRate * 10) / 10 } : null), setupProblems: problem ? { [problem]: dt } : {}, cameraSeconds: dt });
  }
  const noteTimerId = setInterval(() => { if (alive) noteTracking(); else clearInterval(noteTimerId); }, 1000);
  function paintFinish() {
    finishBtn.hidden = !(run.routine && !demoing && run.state !== 'done' && run.state !== 'loading' && (session || coaching()));
  }
  /** Close the recording, keep the report and show it. False when there is nothing to show. */
  async function makeReport(done, completed) {
    noteTracking();
    const seq = run.seq;
    const made = await done.recording.finish({ endedAt: Date.now(), completed });
    if (!made) return false;
    made.id ??= `r${Date.now()}`;
    let kept = saveReport(made);
    // the clips of this drill: linked from the report, the session in My progress and the clip itself
    const ids = (await Promise.all(done.clips)).filter(Boolean);
    if (ids.length) {
      made.clipId = ids[0];
      kept = saveReport(made);
      await Promise.all(ids.map((cid) => clips.update(cid, { reportId: made.id }).catch(() => {})));
    }
    saveSession((m) => m.fromLiveReport(made)); // also into My progress
    // another routine or set was started meanwhile: it is in the saved list
    if (!alive || seq !== run.seq || demoing) return true;
    closeSheet(settings);
    closeSheet(picker);
    report.show(made, { kept });
    return true;
  }
  function takeSession() {
    if (!session && coaching()) session = newSession();
    if (session && session.set < 0 && run.def) startSet(); // no rep yet: still say which movement
    const done = session;
    session = null;
    return done;
  }
  /** "Finish and see report": stop the routine here. */
  function finishRoutine() {
    if (!run.routine || demoing || run.state === 'done' || run.state === 'loading') return;
    clearTimers(); // judges a rep that was waiting
    if (!session && coaching()) session = newSession(); // so that the clip is linked to the report
    stopTake();
    const done = takeSession();
    if (!done) return;
    closeSheet(settings);
    viewer?.pause();
    times = null;
    bank();
    allData.push(...setData);
    setData = [];
    showEnd('Routine stopped', false);
    makeReport(done, false);
  }
  function openRecordings() {
    if (demoing) return;
    closeSheet(settings);
    closeSheet(picker);
    report.showRecordings();
  }
  function openReports() {
    if (demoing) return;
    closeSheet(settings);
    closeSheet(picker);
    report.showList();
  }
  const report = createReportView({
    host: root,
    setName,
    routineExists: (rid) => routines.some((r) => r.id === rid),
    onOpen() {
      flushJudge(); // a rep that is waiting is judged while tracking still runs
      stopTracking();
      hideCue();
      showNote('');
      hush();
      root.querySelector('.sh-main').inert = picker.inert = true;
      // the routine waits behind the report
      heldForReport = run.state !== 'done' && !run.held;
      if (heldForReport) holdRun();
      syncRecording();
    },
    onClose() {
      root.querySelector('.sh-main').inert = picker.inert = false;
      startTracking();
      if (heldForReport) resume();
      heldForReport = false;
      syncRecording();
      showControls();
    },
    onAgain(made) {
      report.close();
      if (made.routine.id === run.routine?.id) { run.paused = false; goSet(0, true); } else choose(routines.find((r) => r.id === made.routine.id), true);
    },
    onNext(next) {
      report.close();
      if (next.kind === 'routine') { const r = routines.find((x) => x.id === next.id); if (r) choose(r, true); return; }
      location.hash = `#/${next.kind === 'stroke' ? 'strokes' : 'diagnose'}/${next.id}`;
    },
  });

  // ---------------------------------------------------------------- camera
  let cameraSeq = 0;
  const stopCamera = () => {
    stopTake(); // a switch of camera starts a new part
    for (const t of stream?.getTracks() ?? []) t.stop();
    stream = null;
    video.srcObject = null;
    if (video.getAttribute('src')) { video.pause(); video.removeAttribute('src'); video.load(); }
  };

  function setSource(next) {
    source = next;
    root.dataset.source = next;
    video.hidden = next !== 'camera';
    flip.hidden = next !== 'camera';
  }

  async function startCamera() {
    const seq = ++cameraSeq;
    stopTracking();
    stopCamera();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      cameraProblem('This page cannot reach a camera', 'Browsers only allow the camera on a secure address (https, or localhost).');
      return;
    }
    const waiting = setTimeout(() => {
      if (alive && seq === cameraSeq) showMessage('Waiting for the camera', 'If your browser asks, allow the camera. The picture stays on your device.', false);
    }, 1200);
    try {
      const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: prefs.camera }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (!alive || seq !== cameraSeq) { for (const t of got.getTracks()) t.stop(); return; }
      stream = got;
      const track = got.getVideoTracks()[0];
      const reported = track.getSettings?.().facingMode;
      mirrored = reported ? reported !== 'environment' : (prefs.camera === 'user' || !phone);
      video.srcObject = got;
      video.classList.toggle('mirrored', mirrored);
      await video.play().catch(() => {});
      if (!alive || seq !== cameraSeq) return;
      track.addEventListener('ended', () => {
        if (alive && seq === cameraSeq) cameraProblem('The camera stopped', 'Another app may have taken it, or access was turned off.');
      });
      setSource('camera');
      message.hidden = true;
      applyAnchor();
      startTracking();
      resume();
      syncRecording();
    } catch (e) {
      if (!alive || seq !== cameraSeq) return;
      const framed = window.self !== window.top;
      const why = e.name === 'NotAllowedError' || e.name === 'SecurityError'
        ? (framed ? 'The camera is blocked inside this embedded view. Open the page in its own browser tab and allow the camera.' : 'Camera access was not allowed. You can turn it on in the site settings next to the address bar, then try again.')
        : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'No camera was found on this device.'
          : 'The camera could not be started. Close other apps that use it and try again.';
      cameraProblem('No camera picture', why);
    } finally {
      clearTimeout(waiting);
    }
  }

  function showMessage(head, text, retry) {
    put(message, h('h2', {}, head), h('p', {}, text),
      h('div', { class: 'sh-actions' },
        hasSample ? button('btn primary', 'Use the sample video', () => useSample(), { 'data-act': 'sample' }) : null,
        button(hasSample ? 'btn' : 'btn primary', 'Practice without camera', () => practiceWithout(), { 'data-act': 'practice' }),
        retry ? button('btn', 'Try the camera again', () => { message.hidden = true; startCamera(); }, { 'data-act': 'retry' }) : null),
      h('p', { class: 'sh-small' }, 'You can also lay the shadow coach over a video you already filmed, in ', h('a', { href: '#/analyse' }, 'My swing'), '.'));
    message.hidden = false;
  }
  let hasSample = false;
  fetch(new URL('../../assets/sample/forehand.mp4', import.meta.url)).then((r) => { hasSample = r.ok; if (r.ok && !message.hidden && !message.querySelector('[data-act=sample]')) { message.querySelector('[data-act=practice]')?.classList.remove('primary'); message.querySelector('.sh-actions')?.prepend(button('btn primary', 'Use the sample video', () => useSample(), { 'data-act': 'sample' })); } }).catch(() => {});
  /** A short built-in clip of a player stands in for the camera picture, so the coach can be tried anywhere. */
  async function useSample() {
    const seq = ++cameraSeq;
    stopTracking();
    stopCamera();
    mirrored = false;
    video.classList.remove('mirrored');
    video.loop = true;
    video.muted = true;
    video.src = new URL('../../assets/sample/forehand.mp4', import.meta.url).href;
    await video.play().catch(() => {});
    if (!alive || seq !== cameraSeq) return;
    setSource('camera');
    flip.hidden = true;
    message.hidden = true;
    put(routineBtnNote, button('sh-pill', 'Use camera', () => { setSource('starting'); put(routineBtnNote); startCamera(); }, { 'data-act': 'camera' }));
    applyAnchor();
    startTracking();
    resume();
  }
  function cameraProblem(head, text) {
    stopTracking();
    stopCamera();
    setSource('none');
    showMessage(head, text, true);
    holdRun();
  }
  function practiceWithout() {
    cameraSeq++;
    stopTracking();
    stopCamera();
    setSource('practice');
    if (prefs.mode === 'onme') prefs.mode = 'beside';
    if (prefs.spot) prefs.spot.x = 0.5;
    message.hidden = true;
    paintSettings();
    applyAnchor();
    put(routineBtnNote, button('sh-pill', 'Use camera', () => { setSource('starting'); put(routineBtnNote); startCamera(); }, { 'data-act': 'camera' }));
    resume();
  }
  const routineBtnNote = h('span');
  routineBtn.after(routineBtnNote);

  function switchCamera() {
    prefs.camera = prefs.camera === 'user' ? 'environment' : 'user';
    save();
    startCamera();
  }

  // ---------------------------------------------------------------- routine player
  const run = { routine: null, def: null, set: 0, reps: 0, state: 'loading', paused: false, held: false, speed: null, last: 0, content: null, seq: 0 };
  let readyTimer = 0;
  const repsOf = () => Math.max(1, Math.round(run.def?.reps ?? 5));
  const speedOf = () => run.speed ?? clamp(Number(run.def?.speed) || 1, 0.1, 1);

  function paintRun() {
    const n = run.routine?.sets.length ?? 0;
    title.textContent = run.routine?.title ?? '';
    setCount.textContent = run.def ? `Set ${run.set + 1} of ${n} · ${setName(run.def.motion)}` : '';
    repCount.textContent = run.state === 'done' ? 'Done' : run.def ? `Rep ${Math.min(repsOf(), run.reps + 1)} of ${repsOf()}` : '';
    speedNote.textContent = run.def ? `Speed ${speedOf()}×` : '';
    for (const b of speedBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === speedOf()));
    playBtn.textContent = run.state === 'done' ? 'Again' : run.paused ? 'Play' : 'Pause';
    root.dataset.state = run.state;
    root.dataset.set = run.set + 1;
    root.dataset.reps = run.reps;
    for (const b of routineList.querySelectorAll('[data-routine]')) {
      if (b.dataset.routine === run.routine?.id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    }
  }

  function setSpeed(v) {
    run.speed = v;
    if (times) times.ok = false; // a rep played at two speeds is not judged
    viewer?.setSpeed(speedOf());
    ensureCoach();
    paintRun();
  }

  function paintCaption(phase) {
    const c = run.content;
    const step = c?.steps?.find((s) => s.phase === phase);
    const micro = (c?.micro ?? []).filter((m) => m.phase === phase);
    const fw = footwork?.find((f) => (f.motion ?? `fw_${f.id}`) === run.def?.motion);
    capPhase.textContent = step?.title ?? pretty(phase ?? '');
    capCue.textContent = micro.map((m) => m.cue).filter(Boolean).join(' ') || (fw?.cues?.length ? fw.cues[run.reps % fw.cues.length] : run.def?.cue ?? '');
    capText.textContent = step?.text ?? micro[0]?.text ?? run.def?.cue ?? '';
  }
  caption.addEventListener('click', () => {
    const open = caption.getAttribute('aria-expanded') !== 'true';
    caption.setAttribute('aria-expanded', String(open));
    if (open && !run.paused) togglePlay();
  });

  function showBanner(head, text, extra) {
    put(banner, h('strong', {}, head), text ? h('span', {}, text) : null, extra ?? null);
    banner.hidden = false;
  }

  let times = null, judgeTimer = 0, lastSet = null; // lastSet: what to show about the set just finished

  /** Stand still for a moment, then play one rep. */
  function getReady(ms, first) {
    clearTimeout(readyTimer);
    run.state = 'ready';
    syncRecording();
    if (first) {
      const focus = run.set === 0 && run.routine.focus?.length ? h('small', {}, `Think about: ${run.routine.focus.join(' · ')}`) : null;
      const sum = lastSet ? h('div', { class: 'sh-summary' }, h('b', {}, `Set ${lastSet.set} coaching`), lastSet.lines.map((t) => h('small', {}, t))) : null;
      if (sum) { hideCue(); ms = Math.max(ms, 7000); }
      // the pause between two sets is a good place to stop
      const stop = run.set > 0 && session ? button('btn small rp-finish', 'Finish and see report', () => finishRoutine(), { 'data-act': 'finish-pause' }) : null;
      if (stop) ms = Math.max(ms, 7000);
      showBanner(`Get ready · ${setName(run.def.motion)}`, run.def.cue, [sum ?? focus, stop]);
      banner.classList.toggle('sh-has-summary', !!(sum || stop));
      caption.hidden = true; // the banner carries the cue until the first rep starts
      say(run.def.cue, !!sum);
    } else showBanner('Get ready', `Rep ${run.reps + 1} of ${repsOf()}`);
    paintRun();
    if (run.paused || run.held) return;
    readyTimer = setTimeout(() => {
      if (!alive) return;
      banner.hidden = true;
      banner.classList.remove('sh-has-summary');
      lastSet = null;
      caption.hidden = false;
      caption.setAttribute('aria-expanded', 'false');
      run.state = 'playing';
      run.last = 0;
      times = null;
      viewer.setTime(0);
      viewer.play();
      times = { start: clock(), contact: null, ok: true };
      paintRun();
    }, ms);
    // show the start pose while waiting, after a short look at the finish
    if (!first) readyTimer2 = setTimeout(() => { if (alive && run.state === 'ready') viewer.setTime(0); }, ms * 0.45);
  }
  let readyTimer2 = 0;
  let pending = null; // the rep waiting to be judged
  function flushJudge() {
    clearTimeout(judgeTimer);
    const due = pending;
    pending = null;
    if (due && alive) due();
  }
  const clearTimers = () => { clearTimeout(readyTimer); clearTimeout(readyTimer2); flushJudge(); };

  function onTime(t) {
    if (run.state !== 'playing' || !viewer) return;
    const d = viewer.duration;
    const rate = viewer.speed || speedOf();
    if (times && times.contact === null && t >= viewer.contactTime) times.contact = clock() - (t - viewer.contactTime) / rate;
    const finished = d > 0 && (t >= d - 0.002 || t < run.last - d / 2);
    run.last = t;
    if (!finished) return;
    viewer.pause();
    run.reps++;
    const rep = times?.ok ? { start: times.start, contact: times.contact ?? times.start + viewer.contactTime / rate, end: clock() } : null;
    const entry = markRep(times, rate);
    times = null;
    const last = run.reps >= repsOf();
    if (!coaching()) { judging = entry; record(null, 'no_tracking'); if (last) endSet(); else getReady(1300, false); return; }
    flushJudge();
    if (last) {
      run.state = 'settling';
      pending = () => { judge(rep, entry); endSet(); };
      judgeTimer = setTimeout(flushJudge, JUDGE_MS);
      paintRun();
    } else {
      getReady(1300, false); // clears the timers, so it comes before the rep is left to be judged
      pending = () => judge(rep, entry);
      judgeTimer = setTimeout(flushJudge, JUDGE_MS);
    }
  }

  function endSet() {
    bank();
    const sum = mergeSummaries(setData);
    allData.push(...setData);
    setData = [];
    const unjudged = coaching() && live && !live.supports(run.def.motion);
    lastSet = sum ? { set: run.set + 1, lines: summaryLines(sum) } : unjudged ? { set: run.set + 1, lines: ['This movement is not judged yet.'] } : null;
    if (run.set + 1 < run.routine.sets.length) { goSet(run.set + 1); return; }
    stopTake();
    const done = session;
    session = null;
    showEnd('Routine done', true);
    if (done) makeReport(done, true);
  }

  /** The plain end screen. The report, when there is one, opens over it. */
  function showEnd(head, completed) {
    run.state = 'done';
    stopTake();
    const total = mergeSummaries(allData);
    const line = total ? summaryLines(total).join(' ') : lastSet?.lines.join(' ');
    lastSet = null;
    if (line) hideCue();
    banner.classList.toggle('sh-has-summary', !!line);
    showBanner(head, completed ? `${run.routine.title}. Shake your arm out, then go again or pick another.` : `${run.routine.title}. Go again or pick another.`,
      [line ? h('small', { class: 'sh-coaching-total' }, `Coaching: ${line}`) : null,
        h('span', { class: 'sh-actions' }, button('btn primary', 'Again', () => goSet(0, true)), button('btn', 'Pick a routine', () => openSheet(picker)))]);
    if (completed) say('Routine done.', !!line);
    paintRun();
  }

  // ---------------------------------------------------------------- the ideal swing, before the camera view
  let resumeTo = null;
  const demoFullBtn = button('dm-full', 'Full screen', () => setFull(!root.classList.contains('sh-full')), { 'data-dm': 'full' });
  const demoPickBtn = button('dm-routines', 'Routines', () => openSheet(picker), { 'data-dm': 'routines' });

  /** Hide the camera view. `wait` while the movement is still loading. */
  function hideDrill(wait) {
    demoing = true;
    root.classList.add('sh-demo');
    root.classList.toggle('sh-demo-wait', wait);
    syncRecording();
  }
  /** Back to the camera view, with the coach placed as before. */
  function closeDemo() {
    if (!demoing) return;
    demo?.hide();
    demoing = false;
    resumeTo = null;
    root.classList.remove('sh-demo', 'sh-demo-wait');
    syncRecording();
    applyAR();
    // full screen was switched during the demo: fit the coach to the new picture
    if (refit && fitted && prefs.mode !== 'onme') fitSide(root.dataset.side === 'left' ? 'left' : 'right'); else applyAnchor();
    refit = false;
    viewer?.setSpeed(speedOf());
    startTracking();
    showControls();
  }
  function openDemo(startLabel) {
    report.close();
    closeSheet(settings);
    closeSheet(picker);
    stopTracking();
    hideCue();
    showNote('');
    hush();
    hideDrill(false);
    viewer.setAR(null);
    demo ??= createDemo({ viewer, host: stageEl, surface: coachHost, onStart: leaveDemo, onSkip: leaveDemo, tools: [demoFullBtn, demoPickBtn] });
    run.state = 'demo';
    paintRun();
    demo.show({ content: run.content }, run.content, { title: setName(run.def.motion), startLabel })
      .catch((e) => { console.error(e); leaveDemo(); });
  }
  function leaveDemo() {
    if (!demoing) return;
    const back = resumeTo;
    closeDemo();
    if (!back) { // the start of a routine or of a new movement
      run.paused = false;
      viewer.setTime(0);
      paintCaption(viewer.getPhases()[0]?.id);
      getReady(2600, true);
      return;
    }
    run.state = back.state;
    paintCaption(viewer.getPhases()[0]?.id);
    if (back.state === 'playing') {
      viewer.setTime(back.time);
      run.last = back.time;
      paintCaption(viewer.compiled?.sample(back.time)?.phase);
      if (!run.paused && !run.held) viewer.play();
      paintRun();
    } else if (back.state === 'ready') {
      viewer.setTime(0);
      getReady(1500, run.reps === 0);
    } else {
      viewer.setTime(back.time);
      paintRun();
    }
  }
  /** The "Watch ideal swing" button: the routine waits until the demo is left. */
  function watchIdeal() {
    if (!viewer || demoing || !run.def || run.state === 'loading' || run.state === 'settling') return;
    const back = { state: run.state, time: viewer.time };
    clearTimers();
    if (times) times.ok = false;
    viewer.pause();
    resumeTo = back;
    openDemo('Back to drill');
  }

  async function goSet(index, restart) {
    if (!run.routine) return;
    const next = clamp(index, 0, run.routine.sets.length - 1);
    if (next !== index && !restart) return;
    const seq = ++run.seq;
    clearTimers();
    // a demo comes first for a newly chosen routine, and when a set brings a different movement
    const motion = run.routine.sets[next].motion;
    const wantDemo = prefs.demo && (run.fresh || (!restart && motion !== run.motion));
    closeDemo();
    viewer?.pause();
    if (wantDemo) hideDrill(true);
    bank();
    allData.push(...setData);
    setData = [];
    if (restart) { stopTake(); recordBlocked = false; allData = []; lastSet = null; session = null; }
    hideCue();
    times = null;
    run.set = next;
    run.def = run.routine.sets[next];
    run.reps = 0;
    run.state = 'loading';
    if (restart) run.paused = false;
    paintRun();
    banner.classList.remove('sh-has-summary');
    showBanner('Loading', setName(run.def.motion));
    caption.hidden = true;
    // footwork patterns have a motion file only
    const mv = run.def.motion;
    const mod = mv.startsWith('fw_') ? { motion: await loadMotion(mv), content: null } : await loadStroke(mv);
    if (!alive || seq !== run.seq) return;
    if (!mod.motion) { closeDemo(); showBanner('This movement could not be loaded', 'Check your connection, or pick another routine.'); return; }
    run.content = mod.content;
    await viewerReady;
    if (!alive || seq !== run.seq) return;
    if (!viewer) { closeDemo(); return; }
    await viewer.setStroke(mod);
    if (!alive || seq !== run.seq) return;
    viewer.pause();
    run.fresh = false;
    run.motion = run.def.motion;
    if (wantDemo && viewer.duration > 0) { banner.hidden = true; openDemo('Start drill'); return; }
    closeDemo();
    if ((restart || index === 0) && coaching()) session ??= newSession();
    viewer.setSpeed(speedOf());
    viewer.setTime(0);
    applyAR();
    applyAnchor();
    paintCaption(viewer.getPhases()[0]?.id);
    ensureCoach();
    getReady(2600, true);
  }

  function choose(routine, fromUser) {
    pending = null; // a rep of the routine being left
    stopTake();
    recordBlocked = false;
    run.routine = routine;
    run.speed = null;
    run.fresh = true;
    bank();
    allData = [];
    setData = [];
    lastSet = null;
    session = null;
    if (fromUser) {
      run.paused = false;
      prefs.routine = routine.id;
      save();
      history.replaceState(null, '', `#/shadow/${routine.id}`);
    }
    goSet(0);
  }

  function togglePlay() {
    if (!run.routine || run.state === 'loading' || demoing) return;
    if (run.state === 'done') { goSet(0, true); return; }
    run.paused = !run.paused;
    if (run.paused) {
      if (run.state !== 'settling') clearTimers(); // a finished set still moves on, then waits
      if (times) times.ok = false;
      viewer?.pause();
      hush();
    } else {
      caption.setAttribute('aria-expanded', 'false');
      if (run.state === 'ready') getReady(800, false);
      else if (run.state === 'playing') viewer?.play();
    }
    paintRun();
  }
  // the routine waits while there is no picture to practise against
  function holdRun() {
    run.held = true;
    if (run.state !== 'settling') clearTimers();
    if (times) times.ok = false;
    if (!demoing) viewer?.pause(); // the demo needs no camera and keeps playing
  }
  function resume() {
    if (!run.held || !alive || source === 'none' || report.isOpen) return;
    run.held = false;
    if (run.paused || !run.routine) return;
    if (run.state === 'ready') getReady(1500, run.reps === 0);
    else if (run.state === 'playing') viewer?.play();
  }

  // ---------------------------------------------------------------- start-up
  let wake = null;
  const keepAwake = async () => { try { wake = await navigator.wakeLock?.request('screen'); if (!alive) wake?.release(); } catch { /* optional */ } };
  // a hidden page loses the camera on phones: the clip is closed and saved, a new part starts on return
  const onVisible = () => { if (!document.hidden) { keepAwake(); syncRecording(); } else { hush(); stopTake(); } };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pagehide', stopTake);
  keepAwake();

  cleanup = () => {
    stopTake();
    window.removeEventListener('pagehide', stopTake);
    document.removeEventListener('fullscreenchange', onFullChange);
    document.documentElement.classList.remove('sh-noscroll');
    if (document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {});
    cameraSeq++;
    run.seq++;
    pending = session = null;
    clearInterval(noteTimerId);
    demo?.dispose();
    demo = null;
    clearTimers();
    clearTimeout(noteTimer);
    stopTracking();
    hideCue();
    stopCamera();
    hush();
    poseLoad?.then((p) => p.close(), () => {});
    poseLoad = null;
    viewer?.dispose();
    viewer = null;
    wake?.release().catch(() => {});
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisible);
  };
  // for tools/shadow-test.mjs
  window.shadowCoach = {
    get viewer() { return viewer; }, get stream() { return stream; }, get anchor() { return lastAnchor; },
    get demo() { return demo; }, get state() { return run.state; },
    get mirrored() { return mirrored; }, get tracked() { return tracked; }, get source() { return source; },
    get coach() { return coach; }, get tracking() { return !!rateTimer; }, get recording() { return !!session; },
    get taping() { return take ? { seconds: take.rec.seconds, paused: take.rec.paused, mime: take.meta.mime } : null; },
  };

  const viewerReady = (async () => {
    try {
      const { StrokeViewer } = await import('../scene/viewer.js');
      if (!alive) return;
      const made = new StrokeViewer(coachHost);
      viewer = made;
      made.addEventListener('time', (e) => onTime(e.detail.t));
      made.addEventListener('phase', (e) => paintCaption(e.detail.phase));
      made.addEventListener('error', (e) => showNote(e.detail.message, 0));
      made.setHand(prefs.hand);
      applyLook(made);
      await made.init({ lite: phone });
      if (!alive) return;
      made.setOption('trail', false);
      made.setOption('ball', false);
      applyLook(made);
      applyAR();
      applyAnchor();
    } catch (e) {
      console.warn('The 3D coach could not start:', e);
      showNote('The 3D coach could not start on this device.', 0);
    }
  })();

  const watcher = new ResizeObserver(() => { if (alive && stageEl.clientWidth) { tracked = shown = null; applyAnchor(); placeCoaching(); drawPose(); } });
  watcher.observe(stageEl);
  const offLook = onLook((look) => { applyLook(viewer, look); applyAR(); applyAnchor(); paintSettings(); });
  const release = cleanup;
  cleanup = () => { watcher.disconnect(); offLook(); release(); };

  loadReportEngine(); // fetched early, so that the report is there when the routine ends
  setSource('starting');
  paintSettings();
  paintRecordSettings();
  const first = routines.find((r) => r.id === id) ?? routines.find((r) => r.id === prefs.routine) ?? routines[0];
  run.held = true; // nothing plays until there is a picture
  choose(first, false);
  startCamera();
}
