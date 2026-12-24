// Session history for "My progress". Contract: docs/PROFILE.md. No DOM; the storage is injected.
import { median } from '../analyse/analysis.js';
import { METRICS, rangeKey } from '../analyse/ranges.js';
import { deviation } from '../analyse/report.js';
import * as profiles from './profiles.js';

const KEY = 'swingatlas.sessions';
const REPORTS = 'swingatlas.reports';
const MIGRATED = 'swingatlas.sessionsMigrated';
const MAX = 200;

export const STROKE_LABELS = {
  forehand: 'Forehand', backhand: 'Backhand', backhand2: 'Two-handed backhand', serve: 'Serve',
  overhead: 'Overhead', volley: 'Volley', other: 'Other',
};
export const FAMILIES = ['live-light', 'live-better', 'video'];
export const AREAS = ['Timing', 'Legs', 'Turn', 'Contact', 'Finish', 'Balance', 'Other'];
const AREA = {
  timing: 'Timing', knee: 'Legs', kneeLoad: 'Legs', trophyKnee: 'Legs', turn: 'Turn', separation: 'Turn',
  elbow: 'Contact', otherElbow: 'Contact', height: 'Contact', front: 'Contact', contactRel: 'Contact', contactHeight: 'Contact', trophyElbow: 'Contact',
  finish: 'Finish', balance: 'Balance', head: 'Balance', lean: 'Balance',
};
export const areaOf = (id) => AREA[id] ?? 'Other';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const count = (v) => Math.max(0, Math.round(num(v) ?? 0));
const round = (v, d = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d + 0 : null);
const text = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const typeOf = (t) => (Object.hasOwn(STROKE_LABELS, t) ? t : 'other');

function strokeOfMotion(motion) {
  const m = String(motion ?? '');
  if (m === 'backhand_two_handed') return 'backhand2';
  if (/volley/.test(m) && !/^fw_|footwork/.test(m)) return 'volley';
  if (m.startsWith('backhand')) return 'backhand';
  if (m.startsWith('serve')) return 'serve';
  if (m.startsWith('overhead')) return 'overhead';
  if (/^(forehand|approach_shot|topspin_lob|return_of_serve)/.test(m)) return 'forehand';
  return 'other';
}

/** A copy of a session with only the known fields, or null when it is not a session. */
export function cleanSession(s) {
  if (!s || typeof s !== 'object' || s.v !== 1 || typeof s.id !== 'string' || !s.id || num(s.at) === null) return null;
  if (!FAMILIES.includes(s.family) || !Array.isArray(s.strokes) || !Array.isArray(s.checks)) return null;
  const who = (x) => ({ stroke: typeOf(x.stroke), id: text(x.id, 40), label: text(x.label, 80) });
  const checks = list(s.checks).filter((c) => text(c.id)).map((c) => {
    const good = count(c.good), off = count(c.off);
    return {
      ...who(c), area: AREAS.includes(c.area) ? c.area : areaOf(c.id), unit: text(c.unit, 12),
      target: [num(c.target?.[0]), num(c.target?.[1])], value: num(c.value), n: good + off, good, off,
      reliability: c.reliability === 'rough' ? 'rough' : 'good',
    };
  });
  return {
    v: 1, id: s.id.slice(0, 120), at: s.at, source: s.family === 'video' ? 'video' : 'live', family: s.family,
    title: text(s.title, 120), minutes: Math.max(0, num(s.minutes) ?? 0),
    state: ['ok', 'nothing_judged', 'no_reps'].includes(s.state) ? s.state : 'nothing_judged',
    strokes: list(s.strokes).map((x) => ({ type: typeOf(x.type), label: STROKE_LABELS[typeOf(x.type)], reps: count(x.reps), judged: count(x.judged), swung: count(x.swung) })),
    checks,
    mainFix: s.mainFix && text(s.mainFix.id) ? { ...who(s.mainFix), cue: text(s.mainFix.cue) } : null,
    strengths: list(s.strengths).filter((x) => text(x.id)).map(who),
    headline: text(s.headline, 400), why: typeof s.why === 'string' ? s.why.slice(0, 600) : null,
    ref: s.ref && typeof s.ref.reportId === 'string' ? { reportId: s.ref.reportId.slice(0, 120) } : null,
    // the drill recording, where there is one (profile/clips.js); older sessions have none
    ...(typeof s.clipId === 'string' && s.clipId ? { clipId: s.clipId.slice(0, 120) } : null),
  };
}

// ---------------------------------------------------------------- from a live drill report
export function fromLiveReport(report) {
  const r = report ?? {};
  const rows = list(r.sets).flatMap((set) => list(set.reps).map((rep) => ({ rep, stroke: strokeOfMotion(set.motion) })));
  const strokes = new Map();
  for (const { rep, stroke } of rows) {
    const s = strokes.get(stroke) ?? { type: stroke, label: STROKE_LABELS[stroke], reps: 0, judged: 0, swung: 0 };
    s.reps++;
    if (rep.judged) s.judged++;
    if (rep.swung) s.swung++;
    strokes.set(stroke, s);
  }
  const checks = [];
  for (const c of list(r.checks)) {
    const [lo, hi] = c.target ?? [];
    const miss = (v) => Math.max(0, (num(lo) ?? v) - v, v - (num(hi) ?? v));
    const items = (c.values ?? []).map((value, i) => ({ value, stroke: rows[i]?.stroke ?? 'other' })).filter((x) => num(x.value) !== null);
    // the report keeps only the total of misses; the live margin makes those the values furthest outside the target
    const off = new Set([...items].sort((a, b) => miss(b.value) - miss(a.value)).slice(0, count(c.off)));
    for (const stroke of new Set(items.map((x) => x.stroke))) {
      const mine = items.filter((x) => x.stroke === stroke);
      const bad = mine.filter((x) => off.has(x)).length;
      checks.push({
        stroke, id: c.id, area: areaOf(c.id), label: c.label, unit: c.unit, target: [num(lo), num(hi)],
        value: round(median(mine.map((x) => x.value))), n: mine.length, good: mine.length - bad, off: bad, reliability: 'good',
      });
    }
  }
  let mainFix = null;
  if (r.mainFix) {
    const at = checks.filter((c) => c.id === r.mainFix.id).sort((a, b) => b.off - a.off)[0];
    mainFix = { stroke: at?.stroke ?? 'other', id: r.mainFix.id, label: r.mainFix.label, cue: r.mainFix.cue ?? '' };
  }
  const strong = new Set(list(r.strengths).map((s) => s.id));
  const ms = num(r.endedAt) !== null && num(r.startedAt) !== null ? r.endedAt - r.startedAt : 0;
  return cleanSession({
    v: 1, id: String(r.id), at: num(r.startedAt) ?? Date.now(), family: r.tier === 'better' ? 'live-better' : 'live-light',
    title: r.routine?.title || 'Shadow drill', minutes: round(Math.max(0, ms) / 60000) ?? 0, state: r.state,
    strokes: [...strokes.values()], checks, mainFix,
    strengths: checks.filter((c) => strong.has(c.id) && c.good / c.n >= 0.7).map(({ stroke, id, label }) => ({ stroke, id, label })),
    headline: r.headline, why: r.why ?? null, ref: { reportId: String(r.id) }, clipId: r.clipId,
  });
}

// ---------------------------------------------------------------- from an analysed video
// offline ratios are shown in the same units as the live checks, so the noise table applies
const VIDEO_UNIT = { front: ['cm', 100], contactRel: ['%', 100], contactHeight: ['%', 100], head: ['%', 100], trophyElbow: ['%', 100] };

function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function fromVideo({ result, report, name, duration, at = Date.now() } = {}) {
  const found = list(result?.strokes);
  const seconds = num(duration) ?? num(result?.stats?.duration) ?? 0;
  const strokes = [], checks = [];
  for (const group of list(report?.types)) {
    const stroke = typeOf(group.type);
    const mine = found.filter((s) => rangeKey(s) === group.type);
    const judged = new Set();
    for (const m of list(group.metrics)) {
      if (m.reliability === 'unreliable') continue;
      const items = mine.map((s, i) => ({ i, value: s.values?.[m.id] })).filter((x) => Number.isFinite(x.value));
      if (!items.length) continue;
      // the same tolerance buildReport() uses before a miss is worth acting on
      const limit = m.reliability === 'good' ? 0.2 : 0.6;
      const offCount = items.filter((x) => Math.abs(deviation(x.value, m.range, METRICS[m.id]?.scale ?? 1)) >= limit).length;
      items.forEach((x) => judged.add(x.i));
      const [unit, k] = VIDEO_UNIT[m.id] ?? ['deg', 1];
      checks.push({
        stroke, id: m.id, area: areaOf(m.id), label: m.label, unit, target: [round(m.range.lo * k), round(m.range.hi * k)],
        value: round(median(items.map((x) => x.value)) * k), n: items.length, good: items.length - offCount, off: offCount,
        reliability: m.reliability,
      });
    }
    strokes.push({ type: stroke, reps: mine.length, judged: judged.size, swung: mine.length });
  }
  const f = report?.fixFirst;
  const mainFix = f ? { stroke: typeOf(f.type), id: f.metric, label: f.label, cue: f.todo } : null;
  const state = !found.length ? 'no_reps' : checks.length ? 'ok' : 'nothing_judged';
  const headline = state === 'no_reps' ? 'No swings were found in this video.'
    : state === 'nothing_judged' ? `Nothing could be judged in ${plural(found.length, 'swing')}.`
    : mainFix ? `${plural(found.length, 'swing')} analysed. Fix first: ${mainFix.label}.`
    : `${plural(found.length, 'swing')} analysed, and nothing stood out.`;
  const why = state === 'no_reps' ? (result?.error === 'no-person' ? 'No player could be seen.' : 'No wrist movement was fast enough to count.')
    : state === 'nothing_judged' ? 'The camera angle or the picture did not allow a measurement.' : null;
  return cleanSession({
    v: 1, id: `video-${hash(`${name ?? ''}|${seconds.toFixed(1)}|${found.length}`)}`, at: num(at) ?? Date.now(), family: 'video',
    title: name || 'Video', minutes: round(seconds / 60) ?? 0, state, strokes, checks, mainFix,
    strengths: checks.filter((c) => c.n >= 2 && c.good / c.n >= 0.7).map(({ stroke, id, label }) => ({ stroke, id, label })),
    headline, why, ref: null,
  });
}

// ---------------------------------------------------------------- the store
export function createStore(storage) {
  if (storage === undefined) {
    try { storage = profiles.storage(); } catch { storage = null; }
  }
  const readArray = (key) => {
    try {
      const v = JSON.parse(storage.getItem(key) ?? '[]');
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  };
  const newest = (a, b) => b.at - a.at;
  const all = () => readArray(KEY).map(cleanSession).filter(Boolean).sort(newest);
  const write = (sessions) => {
    try { storage.setItem(KEY, JSON.stringify(sessions)); return true; } catch { return false; }
  };

  const store = {
    list: all,
    get: (id) => all().find((s) => s.id === id) ?? null,
    add(session) {
      const s = cleanSession(session);
      if (!s) return false;
      const kept = [s, ...all().filter((x) => x.id !== s.id)].sort(newest).slice(0, MAX);
      return kept.includes(s) && write(kept);
    },
    remove: (id) => write(all().filter((s) => s.id !== id)),
    clear: () => write([]),
    exportText: () => JSON.stringify({ app: 'swing-atlas', version: 1, exportedAt: Date.now(), profile: profiles.active()?.name ?? null, sessions: all() }),
    importText(input) {
      const fail = (error) => ({ added: 0, replaced: 0, skipped: 0, error });
      let file;
      try { file = JSON.parse(input); } catch { return fail('This file could not be read. Choose a file exported from Swing Atlas.'); }
      if (file?.app !== 'swing-atlas' || !Array.isArray(file.sessions)) return fail('This is not a Swing Atlas progress file.');
      if (file.version !== 1) return fail('This file comes from a different version of Swing Atlas and cannot be read.');
      const byId = new Map(all().map((s) => [s.id, s]));
      const had = new Set(byId.keys()), incoming = new Set();
      let skipped = 0;
      for (const raw of file.sessions) {
        const s = cleanSession(raw);
        if (!s) { skipped++; continue; }
        byId.set(s.id, s);
        incoming.add(s.id);
      }
      const kept = [...byId.values()].sort(newest).slice(0, MAX);
      if (!write(kept)) return { added: 0, replaced: 0, skipped: file.sessions.length, error: 'The browser would not save the sessions. Storage may be full or turned off.' };
      let added = 0, replaced = 0;
      const ids = new Set(kept.map((s) => s.id));
      for (const id of incoming) {
        if (!ids.has(id)) skipped++;
        else if (had.has(id)) replaced++;
        else added++;
      }
      return { added, replaced, skipped, error: null };
    },
    migrate() {
      try { if (storage.getItem(MIGRATED)) return 0; } catch { return 0; }
      const have = new Set(all().map((s) => s.id));
      let added = 0, ok = true;
      for (const report of readArray(REPORTS)) {
        if (!report?.id || !report.routine || have.has(String(report.id))) continue;
        let session = null;
        try { session = fromLiveReport(report); } catch { /* a damaged report is left out */ }
        if (!session) continue;
        if (store.add(session)) added++;
        else if (all().length < MAX) ok = false;
      }
      // marked done only when everything was saved, so deleted sessions do not come back later
      if (ok) { try { storage.setItem(MIGRATED, '1'); } catch { /* tried again next time */ } }
      return added;
    },
  };
  return store;
}
