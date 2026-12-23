// Drill report built from the per-rep results of live coaching. Contract: docs/REPORT.md. Pure: no DOM.
// A "recording" is the plain object the recorder keeps; buildReport(recording) turns it into a Report.
import { TIERS } from './live.js';
import { median } from './analysis.js';
import routines from '../data/shadow.js';
import problems from '../data/diagnose.js';
import { STROKES, strokeInfo } from '../data/strokes/index.js';

const MAX_TEXT = 1199;
const SLOW_FPS = 6;

const LABEL = {
  timing: 'Timing', knee: 'Knee bend', finish: 'Finish height', balance: 'Head stillness', turn: 'Shoulder turn',
  elbow: 'Elbow bend at contact', height: 'Contact height', front: 'Hand in front at contact', separation: 'Hip to shoulder separation',
};
const IDS = Object.keys(LABEL);
// spread up to [steady, mixed] per check; timing uses its own target, which already scales with speed
const SPREAD = { knee: [7, 15], turn: [7, 15], elbow: [8, 16], separation: [7, 14], finish: [10, 25], height: [10, 22], front: [8, 18], balance: [1, 2.5] };
// how much the average miss must change before it counts as a trend
const CHANGE = { timing: 50, knee: 4, turn: 5, elbow: 5, separation: 4, finish: 5, height: 5, front: 4, balance: 0.7 };
const UNIT_TEXT = { deg: ' deg', cm: ' cm', '%': '%', ms: ' ms' };

const SETUP = {
  nobody: ['You were not in the picture', 'Stand where your whole body shows.'],
  feet: ['Your feet were not in the picture', 'Step back until your feet are in the picture.'],
  too_small: ['You were too small in the picture', 'Come closer so you fill more of the picture.'],
  cut_off: ['Part of your body was outside the picture', 'Move to the middle so your whole body is in the picture.'],
  unsure: ['You could not be seen clearly', 'Try better light and a plain background.'],
};
const REASON_CUE = {
  paused: 'Not judged: the rep was paused or the speed changed.',
  setup: 'Not judged: the camera view was not right.',
  unsupported: 'Not judged: this movement is not judged yet.',
  no_tracking: 'Not judged: body tracking was not running.',
};
const UNSUPPORTED_WHY = 'This movement is not judged yet. Live coaching judges full swings only, not volleys, half volleys, drop shots or footwork.';

const num = (v) => (Number.isFinite(v) ? v : null);
const round = (v, d = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d + 0 : null);
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : NaN);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** The most frequent item of a list (first seen wins a tie), by key. */
function mode(list, key = (x) => x) {
  const seen = new Map();
  for (const item of list) {
    const k = key(item), e = seen.get(k) ?? { item, n: 0 };
    e.n++;
    seen.set(k, e);
  }
  return [...seen.values()].sort((a, b) => b.n - a.n)[0]?.item;
}

function copyResult(r) {
  if (!r) return null;
  return {
    judged: !!r.judged, swung: !!r.swung, timingMs: num(r.timingMs), cue: r.cue ?? '', focus: r.focus ?? null,
    findings: (r.findings ?? []).map((f) => ({
      id: f.id, label: f.label ?? LABEL[f.id] ?? f.id, value: num(f.value), unit: f.unit ?? '',
      target: [num(f.target?.[0]), num(f.target?.[1])], state: f.state, why: f.why ?? '', cue: f.cue ?? '',
    })),
  };
}

export function createRecorder({ routine, tier, hand = 'right', startedAt = Date.now() } = {}) {
  const data = {
    version: 1,
    routine: { id: routine?.id ?? '', title: routine?.title ?? '', kind: routine?.kind ?? '' },
    tier, hand, startedAt, endedAt: null, completed: false, sets: [],
    tracking: { fps: null, setupProblems: {}, cameraSeconds: 0 },
  };
  const newSet = ({ index = data.sets.length, motion = null, speed = null, reps = null, supported = true } = {}) => {
    const set = { index, motion, speed, reps, supported: !!supported, results: [] };
    data.sets.push(set);
    return set;
  };
  return {
    startSet(set) { newSet(set); },
    addRep({ index, at = null, result = null, reason = null } = {}) {
      const set = data.sets.at(-1) ?? newSet();
      set.results.push({ index: index ?? set.results.length, at, result: copyResult(result), reason });
    },
    // trackingFps keeps the latest real reading; the seconds are added up, so pass only the time since the last call
    note({ trackingFps, setupProblems, cameraSeconds } = {}) {
      const t = data.tracking;
      if (trackingFps > 0) t.fps = trackingFps;
      for (const [k, s] of Object.entries(setupProblems ?? {})) if (s > 0) t.setupProblems[k] = (t.setupProblems[k] ?? 0) + s;
      if (cameraSeconds > 0) t.cameraSeconds += cameraSeconds;
    },
    /** The plain object to save; buildReport() gives the same report from it. */
    recording() { return structuredClone(data); },
    finish({ endedAt = Date.now(), completed = false } = {}) {
      data.endedAt = endedAt;
      data.completed = !!completed;
      return buildReport(data);
    },
  };
}

/** Why a rep has no judgement (a code), or null when it was judged and a swing was seen. */
function reasonOf(entry, set) {
  const r = entry.result;
  if (!r) return entry.reason ?? (set.supported ? 'no_tracking' : 'unsupported');
  if (!r.judged) {
    if (entry.reason) return entry.reason;
    return !set.supported || /cannot coach/i.test(r.cue) ? 'unsupported' : 'setup';
  }
  if (r.swung) return null;
  return /hitting arm/i.test(r.cue) ? 'arm_hidden' : 'no_swing';
}
const problemOf = (cue) => Object.keys(SETUP).find((k) => cue === SETUP[k][1] || (k === 'nobody' && /cannot see you\./i.test(cue)) || (k === 'unsure' && /see you clearly/i.test(cue))) ?? null;

function repRow(entry, set) {
  const r = entry.result;
  const judged = !!r?.judged, swung = !!r?.swung;
  const states = judged ? r.findings.map((f) => f.state) : [];
  const state = !swung || !judged ? 'none' : states.includes('off') ? 'off' : states.includes('good') ? 'good' : 'none';
  const reason = reasonOf(entry, set);
  return { index: entry.index, swung, judged, state, cue: r?.cue || REASON_CUE[reason] || 'Not judged.', focus: r?.focus ?? null, reason };
}

/** Standard deviation around each motion's own mean, so a change of stroke does not look like inconsistency. */
function pooledSpread(items) {
  const groups = new Map();
  for (const x of items) groups.set(x.motion, [...(groups.get(x.motion) ?? []), x.value]);
  let sum = 0, free = 0;
  for (const values of groups.values()) {
    const m = mean(values);
    for (const v of values) sum += (v - m) ** 2;
    free += values.length - 1;
  }
  return free ? Math.sqrt(sum / free) : null;
}

const missBy = (f) => Math.max(0, f.target[0] - f.value, f.value - f.target[1]) || 0;

function checkRow(id, rows) {
  const items = rows.flatMap((row, i) => {
    const f = row.entry.result?.findings.find((x) => x.id === id);
    return f ? [{ ...f, rep: i, motion: row.set.motion }] : [];
  });
  const judged = items.filter((f) => (f.state === 'good' || f.state === 'off') && Number.isFinite(f.value));
  const values = rows.map(() => null);
  for (const f of judged) values[f.rep] = f.value;
  const spread = pooledSpread(judged);
  let consistency = null, trend = null;
  if (judged.length >= 3 && spread !== null) {
    const limit = median(judged.map((f) => f.target[1]));
    const [steady, mixed] = id === 'timing' ? [limit * 0.5, limit] : SPREAD[id] ?? [7, 15];
    consistency = spread <= steady ? 'steady' : spread <= mixed ? 'mixed' : 'all over';
  }
  if (judged.length >= 6) {
    const third = Math.floor(judged.length / 3);
    const change = mean(judged.slice(-third).map(missBy)) - mean(judged.slice(0, third).map(missBy));
    const limit = CHANGE[id] ?? 5;
    trend = change <= -limit ? 'better' : change >= limit ? 'worse' : 'steady';
  }
  const shown = judged.length ? judged : items;
  return {
    row: {
      id, label: items[0]?.label ?? LABEL[id], unit: items[0]?.unit ?? '',
      target: mode(shown, (f) => f.target.join())?.target.slice() ?? [null, null],
      judged: judged.length, good: judged.filter((f) => f.state === 'good').length, off: judged.filter((f) => f.state === 'off').length,
      notJudged: items.length - judged.length, mean: round(mean(judged.map((f) => f.value))), spread: round(spread), trend, consistency, values,
    },
    judged, items,
  };
}

function findMainFix(checks) {
  const found = checks.filter((c) => c.row.off >= 2 && c.row.off / c.row.judged >= 0.3)
    .sort((a, b) => b.row.off - a.row.off || b.row.off / b.row.judged - a.row.off / a.row.judged || IDS.indexOf(a.row.id) - IDS.indexOf(b.row.id))[0];
  if (!found) return null;
  const off = found.judged.filter((f) => f.state === 'off');
  // if the misses go both ways, describe the commoner side only
  const high = off.filter((f) => f.value > f.target[1]).length * 2 > off.length;
  const side = off.filter((f) => (f.value > f.target[1]) === high);
  const same = side.length ? side : off;
  return {
    id: found.row.id, label: found.row.label, cue: mode(same.map((f) => f.cue)), count: found.row.off, of: found.row.judged,
    typical: round(median(same.map((f) => f.value))), unit: found.row.unit, target: mode(same, (f) => f.target.join()).target.slice(),
  };
}

function trackingOf(t) {
  const setupProblems = {};
  for (const [k, s] of Object.entries(t?.setupProblems ?? {})) if (Math.round(s) > 0) setupProblems[k] = Math.round(s);
  return { fps: round(t?.fps), setupProblems, cameraSeconds: Math.round(t?.cameraSeconds ?? 0) };
}

function setupSentence(problem, tracking) {
  const [what, todo] = SETUP[problem] ?? ['The camera view was not right', 'Show your whole body, feet included.'];
  const s = tracking.setupProblems[problem];
  return `${what}${s ? ` for ${s} s` : ''}. ${todo}`;
}
const worstProblem = (tracking) => Object.entries(tracking.setupProblems).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

function explain(state, rows, tracking, tier) {
  if (state === 'ok') return null;
  const slow = tracking.fps !== null && tracking.fps < SLOW_FPS
    ? ` Tracking was slow at ${tracking.fps} frames a second. Close other apps or try the Light option.` : '';
  if (tier === 'off') return 'Coaching was off. Choose Light or Better in Coach settings.';
  if (state === 'no_reps') {
    const problem = worstProblem(tracking);
    return `No reps were finished. ${problem ? setupSentence(problem, tracking) : 'Play the routine and swing along with the coach.'}${slow}`;
  }
  const reason = mode(rows.map((r) => r.view.reason).filter(Boolean));
  const all = rows.every((r) => r.view.reason === reason) ? `all ${plural(rows.length, 'rep')}` : 'most reps';
  if (reason === 'unsupported') return UNSUPPORTED_WHY;
  if (reason === 'setup') {
    const fromCues = mode(rows.map((r) => problemOf(r.view.cue)).filter(Boolean));
    return setupSentence(fromCues ?? worstProblem(tracking), tracking) + slow;
  }
  if (reason === 'no_swing') return `No swing was seen in ${all}. Swing fully along with the coach, keeping your hitting arm in view.${slow}`;
  if (reason === 'arm_hidden') return `Your hitting arm was not clearly seen in ${all}. Turn so it shows to the camera.${slow}`;
  if (reason === 'paused') return `The routine was paused or its speed changed during ${all}. Let each rep play through.`;
  return `Body tracking was not running during ${all}. Allow the camera, keep coaching on and wait for it to say it sees you.${slow}`;
}

function notJudgedList(checks, rows, tier) {
  const out = [];
  const does = TIERS[tier]?.checks;
  if (does) {
    for (const id of IDS) if (!does.includes(id)) out.push({ label: LABEL[id], why: 'The Light option does not measure this. Choose Better to have it judged.' });
  }
  for (const c of checks) {
    if (c.row.judged || (does && !does.includes(c.row.id))) continue;
    out.push({ label: c.row.label, why: mode(c.items.map((f) => f.why).filter(Boolean)) ?? 'Could not be measured.' });
  }
  const names = new Set(rows.filter((r) => r.view.reason === 'unsupported').map((r) => strokeInfo(r.set.motion)?.name
    ?? routines.find((x) => x.id === `footwork_${String(r.set.motion).replace(/^fw_/, '')}`)?.title ?? 'This movement'));
  for (const label of names) out.push({ label, why: UNSUPPORTED_WHY });
  return out;
}

function suggestion(state, mainFix, rows) {
  const problem = (id, why) => {
    const p = problems.find((x) => x.id === id);
    return p ? { kind: 'problem', id, title: p.problem, why } : null;
  };
  const routine = (id, why) => {
    const r = routines.find((x) => x.id === id);
    return r ? { kind: 'routine', id, title: r.title, why } : null;
  };
  if (state !== 'ok') {
    return rows.length && rows.every((r) => r.view.reason === 'unsupported')
      ? routine('drill_shadow_forehand', 'These are full swings, so live coaching can judge them.') : null;
  }
  if (!mainFix) return null;
  const offRows = rows.filter((r) => r.entry.result?.findings.some((f) => f.id === mainFix.id && f.state === 'off'));
  const motion = mode(offRows.map((r) => r.set.motion));
  const serve = String(motion).startsWith('serve_');
  const why = `${mainFix.label} was off in ${mainFix.count} of ${mainFix.of} judged reps.`;
  const late = mainFix.typical > mainFix.target[1];
  const low = mainFix.typical < mainFix.target[0];
  let next = null;
  if (mainFix.id === 'timing' && late) next = problem('late_contact', why);
  else if (mainFix.id === 'front' && low) next = problem('late_contact', why);
  else if (mainFix.id === 'knee' && low) next = problem(serve ? 'serve_no_power' : 'into_the_net', why);
  else if (mainFix.id === 'finish' && low) next = problem('no_topspin', why);
  else if (mainFix.id === 'turn' && low) next = routine('footwork_unit_turn', why);
  else if (mainFix.id === 'balance') next = problem('mishits', why);
  if (next) return next;
  const stroke = STROKES.find((s) => s.id === motion);
  return stroke ? { kind: 'stroke', id: stroke.id, title: stroke.name, why } : null;
}

export function buildReport(recording) {
  const rec = recording ?? {};
  const routine = { id: rec.routine?.id ?? '', title: rec.routine?.title ?? '', kind: rec.routine?.kind ?? '' };
  const used = (rec.sets ?? []).filter((s) => s.results?.length);
  const sets = [], rows = [];
  for (const set of used) {
    const reps = set.results.map((entry) => {
      const view = repRow(entry, set);
      rows.push({ entry, set, view });
      return view;
    });
    const swung = reps.filter((r) => r.swung).length;
    const good = reps.filter((r) => r.state === 'good').length;
    const off = reps.filter((r) => r.state === 'off').length;
    const focus = mode(reps.filter((r) => r.state === 'off' && r.focus).map((r) => r.focus));
    const summary = reps.every((r) => !r.judged)
      ? `${plural(reps.length, 'rep')}, none judged.`
      : `${plural(reps.length, 'rep')}, ${swung} with a swing, ${good} good, ${off} to work on${focus && LABEL[focus] ? ` (mostly ${lower(LABEL[focus])})` : ''}.`;
    sets.push({ index: set.index, motion: set.motion ?? null, speed: set.speed ?? null, reps, swung, good, off, summary });
  }

  const count = (test) => rows.filter((r) => test(r.view)).length;
  const totals = {
    sets: sets.length, reps: rows.length, judged: count((r) => r.judged), swung: count((r) => r.swung),
    good: count((r) => r.state === 'good'), off: count((r) => r.state === 'off'), notJudged: count((r) => !r.judged),
  };
  const present = new Set(rows.flatMap((r) => r.entry.result?.findings.map((f) => f.id) ?? []));
  const all = [...IDS.filter((id) => present.has(id)), ...[...present].filter((id) => !IDS.includes(id))].map((id) => checkRow(id, rows));
  const checks = all.filter((c) => c.row.judged).map((c) => c.row);
  const tracking = trackingOf(rec.tracking);
  const state = !rows.length ? 'no_reps' : checks.length ? 'ok' : 'nothing_judged';
  const mainFix = findMainFix(all.filter((c) => c.row.judged));
  const strengths = checks.filter((c) => c.judged >= 2 && c.good / c.judged >= 0.7)
    .sort((a, b) => b.good / b.judged - a.good / a.judged || b.judged - a.judged)
    .map((c) => ({ id: c.id, label: c.label, count: c.good, of: c.judged }));

  let timing = null;
  const t = all.find((c) => c.row.id === 'timing');
  if (t?.judged.length) {
    const ms = t.judged.map((f) => f.value);
    const off = t.judged.filter((f) => f.state === 'off');
    timing = {
      judged: ms.length, early: off.filter((f) => f.value < 0).length, late: off.filter((f) => f.value > 0).length,
      onTime: t.row.good, meanMs: Math.round(mean(ms)) + 0, spreadMs: t.row.spread === null ? null : Math.round(t.row.spread),
    };
  }

  const swungText = `${totals.swung} of ${plural(totals.reps, 'rep')} swung.`;
  const headline = state === 'no_reps' ? 'No reps were recorded this time.'
    : state === 'nothing_judged' ? `Nothing could be judged in ${plural(totals.reps, 'rep')}.`
    : mainFix ? `${totals.swung} of ${plural(totals.reps, 'rep')} swung, and the main thing is this: ${lower(mainFix.cue.replace(/\.$/, '').replace(/\. (\w)/g, (_, c) => `, ${c.toLowerCase()}`))}.`
    : totals.off ? `${swungText.slice(0, -1)}, with no single thing going wrong often enough to single out.`
    : `${swungText.slice(0, -1)}, and nothing stood out in what could be judged.`;

  return {
    version: 1,
    id: `${routine.id || 'drill'}-${rec.startedAt}`,
    routine, tier: rec.tier ?? null, hand: rec.hand ?? 'right',
    startedAt: rec.startedAt ?? null, endedAt: rec.endedAt ?? null, completed: !!rec.completed,
    totals, headline, state,
    why: explain(state, rows, tracking, rec.tier),
    mainFix, strengths, checks, timing, sets,
    notJudged: notJudgedList(all, rows, rec.tier),
    next: suggestion(state, mainFix, rows),
    tracking,
  };
}

export function toText(report) {
  const r = report;
  const amount = (v, unit) => `${v}${UNIT_TEXT[unit] ?? ''}`;
  const lines = [`Swing Atlas drill report: ${r.routine.title || 'Shadow drill'}`, r.headline];
  if (r.why) lines.push(r.why);
  if (r.totals.reps) lines.push(`Reps ${r.totals.reps}, swung ${r.totals.swung}, good ${r.totals.good}, to work on ${r.totals.off}, not judged ${r.totals.notJudged}.`);
  const m = r.mainFix;
  if (m) lines.push(`Fix first: ${m.label}, off in ${m.count} of ${m.of}. Typical ${amount(m.typical, m.unit)}, target ${m.target[0]} to ${amount(m.target[1], m.unit)}. ${m.cue}`);
  if (r.strengths.length) lines.push(`Went well: ${r.strengths.map((s) => `${lower(s.label)} ${s.count}/${s.of}`).join(', ')}.`);
  if (r.checks.length) {
    lines.push('Checks:');
    for (const c of r.checks) {
      const extra = [c.consistency, c.trend && `trend ${c.trend}`].filter(Boolean).join(', ');
      lines.push(`- ${c.label}: ${c.good} of ${c.judged} good, average ${amount(c.mean, c.unit)}${extra ? `, ${extra}` : ''}`);
    }
  }
  if (r.timing) lines.push(`Timing: ${r.timing.onTime} on time, ${r.timing.early} early, ${r.timing.late} late.`);
  if (r.notJudged.length) lines.push(`Not judged: ${r.notJudged.map((x) => lower(x.label)).join(', ')}.`);
  if (r.next) lines.push(`Next: ${r.next.title}`);
  // drop whole lines rather than cut a sentence in half
  let text = '';
  for (const line of lines) if (text.length + line.length + 1 <= MAX_TEXT) text += (text ? '\n' : '') + line;
  return text;
}
