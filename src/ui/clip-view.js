// Drill recordings on screen: one card for each clip (play, save, rep times, analyse, delete), used by the
// drill report, a session in My progress and the "Recordings" list.
import { h, put } from './dom.js';
import * as clips from '../profile/clips.js';

export const HONEST = 'Only the camera picture is recorded, not the 3D coach. The front camera picture is saved unmirrored, as the camera gives it (on screen you see it mirrored). Clips can be lost if the browser clears site data. Safari and the Home Screen app do not share recordings.';

export const lengthText = (s) => { const n = Math.max(0, Math.round(s || 0)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
export const sizeText = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(b >= 1e7 ? 0 : 1)} MB` : `${Math.max(b > 0 ? 1 : 0, Math.round(b / 1e3))} KB`);
const when = (t) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const two = (n) => String(n).padStart(2, '0');
export function baseName(at) {
  const d = new Date(at);
  return `swing-atlas-drill-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;
}
const extOf = (mime) => (mime.startsWith('video/mp4') ? 'mp4' : 'webm');

function loadStyle() {
  const href = new URL('./clips.css', import.meta.url).href;
  if ([...document.querySelectorAll('link[rel=stylesheet]')].some((l) => l.href === href)) return;
  document.head.append(h('link', { rel: 'stylesheet', href }));
}

function download(file) {
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/** Phones get the share sheet (Files, AirDrop, a computer) where it takes files; otherwise a plain download. */
async function saveFile(file) {
  if (matchMedia('(pointer: coarse)').matches && navigator.share && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'Shared.'; } catch (e) {
      if (e.name === 'AbortError') return '';
      console.info('Sharing did not work, downloading instead:', e.message);
    }
  }
  download(file);
  return `Saved as ${file.name}.`;
}

function card(meta, onDeleted) {
  const base = baseName(meta.at);
  // fetched now, so that a press can open the share sheet at once
  const ready = clips.get(meta.id).then((c) => c && new File([c.blob], `${base}.${extOf(meta.mime)}`, { type: c.blob.type }));
  ready.catch(() => {});
  const said = h('p', { class: 'cl-said', role: 'status' });
  const stage = h('div', { class: 'cl-player' });
  let url = null, armed = 0;
  const button = (label, act, onclick, cls = 'btn') => h('button', { type: 'button', class: cls, 'data-clip-act': act, onclick }, label);
  const withFile = async (work) => {
    said.textContent = '';
    try {
      const file = await ready;
      if (!file) { said.textContent = 'This clip is no longer on the device.'; return; }
      await work(file);
    } catch (e) {
      console.warn('Recording:', e);
      said.textContent = 'That did not work. The clip could not be read.';
    }
  };
  const stopPlaying = () => { if (url) URL.revokeObjectURL(url); url = null; put(stage); play.textContent = 'Play'; };
  const play = button('Play', 'play', () => {
    if (url) { stopPlaying(); return; }
    withFile((file) => {
      url = URL.createObjectURL(file);
      const video = h('video', { controls: true, playsinline: true, autoplay: true, muted: true, src: url, 'aria-label': 'Your recording' });
      video.muted = true;
      put(stage, video);
      play.textContent = 'Close video';
    });
  }, 'btn primary');
  const save = button('Save to this device', 'save', () => withFile(async (file) => { said.textContent = await saveFile(file); }));
  const times = button('Save rep times (JSON)', 'json', () => withFile(async (file) => {
    const out = {
      app: 'swing-atlas', kind: 'drill-recording', version: 1,
      clip: { file: file.name, id: meta.id, at: meta.at, seconds: meta.seconds, bytes: meta.bytes, mime: meta.mime, width: meta.width, height: meta.height, shownMirrored: !!meta.mirrored, savedMirrored: false },
      ...meta.sidecar,
    };
    said.textContent = await saveFile(new File([JSON.stringify(out, null, 2)], `${base}.json`, { type: 'application/json' }));
  }));
  const analyse = button('Analyse with the full model', 'analyse', () => withFile(async (file) => {
    const { handOver } = await import('../analyse/index.js');
    handOver(file);
    location.hash = '#/analyse';
  }));
  const del = button('Delete', 'delete', async () => {
    // a second press within a few seconds: one slip must not lose a recording
    if (!armed) {
      del.textContent = 'Really delete?';
      armed = setTimeout(() => { armed = 0; del.textContent = 'Delete'; }, 4000);
      return;
    }
    clearTimeout(armed);
    try { await clips.remove(meta.id); } catch { said.textContent = 'This clip could not be deleted.'; return; }
    stopPlaying();
    el.remove();
    onDeleted?.();
  });
  const el = h('li', { class: 'cl-card', 'data-clip': meta.id },
    h('p', { class: 'cl-name' }, h('b', {}, meta.title || 'Drill'), h('span', {}, [when(meta.at), lengthText(meta.seconds), sizeText(meta.bytes), meta.recovered ? 'cut off early' : null].filter(Boolean).join(' · '))),
    h('div', { class: 'cl-actions' }, play, save, times, analyse, del),
    stage, said);
  return el;
}

const LONG = 'My swing analyses 60 seconds at a time. For a later part of a long clip, set "Start at (seconds)" there and pick the saved file.';

/** The clips of one drill, for the report and My progress. Stays hidden when there are none. */
export function clipSection({ reportId, clipId, tag = 'section', cls = '' }) {
  loadStyle();
  const el = h(tag, { class: `cl-sec ${cls}`, hidden: true });
  clips.list().then((all) => {
    const mine = all.filter((m) => (clipId && m.id === clipId) || (reportId && m.reportId === reportId)).reverse();
    if (!mine.length) return;
    const rows = h('ul', { class: 'cl-list' }, mine.map((m) => card(m, () => { if (!rows.children.length) { el.hidden = true; el.removeAttribute('data-section'); } })));
    put(el, h('h3', {}, mine.length > 1 ? `Recording, ${mine.length} parts` : 'Recording'), rows,
      mine.some((m) => m.seconds > 60) ? h('p', { class: 'cl-dim' }, LONG) : null);
    el.dataset.section = 'clip';
    el.hidden = false;
  }).catch((e) => console.warn('Recordings are not available:', e));
  return el;
}

/** Every clip on the device, with the space used and left. */
export function recordingsList() {
  loadStyle();
  const totals = h('p', { class: 'cl-totals', role: 'status' }, 'Looking…');
  const rows = h('ul', { class: 'cl-list' });
  const empty = h('p', { hidden: true }, 'No recordings yet. Switch on "Record my drills" in Coach settings and do a routine with the camera.');
  async function count(all) {
    const free = await clips.freeSpace();
    totals.textContent = `${all.length} ${all.length === 1 ? 'clip' : 'clips'}, ${sizeText(all.reduce((n, m) => n + (m.bytes || 0), 0))} used. ${free === null ? 'This browser does not say how much space is free.' : `About ${sizeText(free)} free.`}`;
    empty.hidden = all.length > 0;
  }
  (async () => {
    if (!(await clips.available())) { totals.textContent = 'This browser will not store video files on the device (private browsing can cause this).'; return; }
    const all = await clips.list();
    put(rows, all.map((m) => card(m, async () => count(await clips.list()))));
    await count(all);
  })().catch((e) => { console.warn('Recordings:', e); totals.textContent = 'The recordings could not be read.'; });
  return h('div', { class: 'cl-page' }, totals, empty, rows, h('p', { class: 'cl-dim' }, LONG), h('p', { class: 'cl-dim' }, HONEST));
}
