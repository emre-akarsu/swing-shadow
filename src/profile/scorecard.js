// The "My progress" scorecard. Contract: docs/PROFILE.md. Pure.
// The families live-light, live-better and video are never averaged into one series or trend.
import routines from '../data/shadow.js';
import problems from '../data/diagnose.js';
import { STROKES } from '../data/strokes/index.js';
import { AREAS, FAMILIES, STROKE_LABELS, areaOf, cleanSession } from './store.js';

const MIN_SCORE = 10, MIN_OVERALL = 30, TREND_SESSIONS = 3, TREND_REPS = 12;
export const FAMILY_LABELS = { 'live-light': 'Live · Light', 'live-better': 'Live · Better', video: 'Video' };
const NOISE = { knee: 15, elbow: 18, turn: 15, separation: 12, height: 15, front: 12, finish: 15, balance: 1.5 };
// video ids that are not angles borrow the noise of the live check that measures the same thing
const VIDEO_NOISE = { front: NOISE.front, contactRel: NOISE.height, contactHeight: NOISE.height, trophyElbow: NOISE.height, head: NOISE.balance };

export function noiseOf(family, id, reliability = 'good') {
  if (id === 'timing') return family === 'live-light' ? 135 : 60;
  if (family !== 'video') return NOISE[id] ?? 15;
  const rough = reliability === 'rough';
  return VIDEO_NOISE[id] !== undefined ? VIDEO_NOISE[id] * (rough ? 2 : 1) : rough ? 20 : 10;
}

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const round = (v, d = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d + 0 : null);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const keyOf = (...parts) => parts.join('|');
function groupBy(list, key) {
  const out = new Map();
  for (const x of list) {
    const k = key(x);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(x);
  }
  return out;
}

/** Share of check results inside the target; n is the number of judged reps behind it. */
function tally(rows) {
  const total = sum(rows, (r) => r.check.n);
  const reps = [...groupBy(rows, (r) => keyOf(r.session.id, r.check.stroke)).values()]
    .reduce((n, g) => n + Math.max(...g.map((r) => r.check.n)), 0);
  return { share: total ? sum(rows, (r) => r.check.good) / total : null, n: reps };
}
const scoreOf = (t, min) => (t.share === null || t.n < min ? null : Math.round(t.share * 100));

/** Live results (Light and Better weighted by n) when there are enough, else video alone. Never both. */
function pick(rows, min) {
  const live = tally(rows.filter((r) => r.session.source === 'live'));
  const video = tally(rows.filter((r) => r.session.source === 'video'));
  const useVideo = video.n > 0 && (live.n === 0 || (live.n < min && video.n >= min));
  const t = useVideo ? video : live;
  return { score: scoreOf(t, min), n: t.n, from: useVideo ? 'video' : 'live' };
}

const noTrend = (sessions = 0) => ({ state: 'not enough data', change: null, unit: '', sessions });
const miss = (v, [lo, hi]) => Math.max(0, (lo ?? v) - v, v - (hi ?? v));

/** Later half against earlier half, by how far outside the target the values are. */
function trendOf(points, noise, unit) {
  if (points.length < TREND_SESSIONS || sum(points, (p) => p.n) < TREND_REPS) return noTrend(points.length);
  const half = Math.floor(points.length / 2);
  const early = points.slice(0, half), late = points.slice(-half);
  const avg = (list, f) => sum(list, (p) => f(p) * p.n) / sum(list, (p) => p.n);
  const gap = avg(late, (p) => miss(p.value, p.target)) - avg(early, (p) => miss(p.value, p.target));
  return {
    state: gap < -noise ? 'better' : gap > noise ? 'worse' : 'steady',
    change: round(avg(late, (p) => p.value) - avg(early, (p) => p.value)), unit, sessions: points.length,
  };
}

function seriesOf(rows) {
  return [...groupBy(rows.filter((r) => r.check.n && r.check.value !== null), (r) => keyOf(r.session.family, r.check.stroke, r.check.id))]
    .map(([key, group]) => {
      const { session, check } = group.at(-1);
      const noise = noiseOf(session.family, check.id, group.some((r) => r.check.reliability === 'rough') ? 'rough' : 'good');
      const points = group.map((r) => ({ at: r.session.at, value: r.check.value, n: r.check.n, sessionId: r.session.id, target: r.check.target }));
      return {
        key, family: session.family, stroke: check.stroke, id: check.id, label: check.label, unit: check.unit, target: check.target, noise,
        points: points.map(({ target, ...p }) => p), trend: trendOf(points, noise, check.unit),
      };
    }).sort((a, b) => sum(b.points, (p) => p.n) - sum(a.points, (p) => p.n));
}

/** One word for an area, taken from a single family: the one with the most judged results that can show a trend. */
function areaTrend(series) {
  if (!series.length) return noTrend();
  const ready = series.filter((s) => s.trend.state !== 'not enough data');
  if (!ready.length) return noTrend(Math.max(...series.map((s) => s.points.length)));
  const weight = (f) => sum(ready.filter((s) => s.family === f), (s) => sum(s.points, (p) => p.n));
  const family = [...FAMILIES].sort((a, b) => weight(b) - weight(a))[0];
  const mine = ready.filter((s) => s.family === family);
  const has = (state) => mine.some((s) => s.trend.state === state);
  const state = has('better') && !has('worse') ? 'better' : has('worse') && !has('better') ? 'worse' : 'steady';
  const lead = mine.find((s) => s.trend.state === state);
  // a mix of better and worse has no single number
  return lead ? { ...lead.trend } : { state, change: null, unit: '', sessions: Math.max(...mine.map((s) => s.trend.sessions)) };
}

const isMain = (session, check) => session.mainFix?.stroke === check.stroke && session.mainFix.id === check.id;
const bad = (r) => isMain(r.session, r.check) || r.check.off / r.check.n > 0.3;
const RANK = { 'still there': 0, improving: 1, fixed: 2 };

function recurringOf(rows, series) {
  const perFamily = [...groupBy(rows.filter((r) => r.check.n), (r) => keyOf(r.session.family, r.check.stroke, r.check.id))]
    .map(([key, group]) => {
      const wrong = group.filter(bad);
      if (wrong.length < 2) return null;
      const last2 = group.slice(-2);
      const fixed = last2.length === 2 && last2.every((r) => !bad(r) && r.check.n >= 2);
      const better = series.find((s) => s.key === key)?.trend.state === 'better';
      const { session, check } = group.at(-1);
      const cue = wrong.map((r) => (isMain(r.session, r.check) ? r.session.mainFix.cue : '')).filter(Boolean).at(-1);
      return {
        stroke: check.stroke, id: check.id, label: check.label, family: session.family,
        cue: cue || (check.target?.[0] == null && check.target?.[1] == null ? `Work on: ${check.label}.` : `Bring ${check.label.charAt(0).toLowerCase()}${check.label.slice(1)} inside the target.`),
        sessions: wrong.length, of: group.length, lastAt: wrong.at(-1).session.at,
        status: fixed ? 'fixed' : better || !bad(group.at(-1)) ? 'improving' : 'still there',
        seenAt: session.at,
      };
    }).filter(Boolean);
  // one row per stroke and check: the family measured most recently speaks for it
  return [...groupBy(perFamily, (x) => keyOf(x.stroke, x.id)).values()]
    .map((g) => g.sort((a, b) => b.seenAt - a.seenAt)[0])
    .map(({ seenAt, ...x }) => x)
    .sort((a, b) => RANK[a.status] - RANK[b.status] || b.sessions - a.sessions || b.lastAt - a.lastAt);
}

const STROKE_PAGE = { forehand: 'forehand_topspin', backhand: 'backhand_one_handed', backhand2: 'backhand_two_handed', serve: 'serve_flat', overhead: 'overhead_smash', volley: 'forehand_volley' };

function nextFor(stroke, id, point) {
  const problem = (pid) => { const p = problems.find((x) => x.id === pid); return p ? { kind: 'problem', id: p.id, title: p.problem } : null; };
  const low = point && point.value < point.target[0], high = point && point.value > point.target[1];
  let next = null;
  if ((id === 'timing' && high) || (id === 'front' && low)) next = problem('late_contact');
  else if (/knee/i.test(id) && low) next = problem(stroke === 'serve' ? 'serve_no_power' : 'into_the_net');
  else if (id === 'finish' && low) next = problem('no_topspin');
  else if (id === 'balance' || id === 'head') next = problem('mishits');
  else if (id === 'turn' && low) {
    const r = routines.find((x) => x.id === 'footwork_unit_turn');
    next = r ? { kind: 'routine', id: r.id, title: r.title } : null;
  }
  if (next) return next;
  const page = STROKES.find((s) => s.id === STROKE_PAGE[stroke]);
  return page ? { kind: 'stroke', id: page.id, title: page.name } : null;
}

function focusOf(recurring, sessions, series) {
  const item = recurring.find((x) => x.status !== 'fixed');
  let found = item, why = item && `Off in ${item.sessions} of ${plural(item.of, 'session')} where it was measured (${FAMILY_LABELS[item.family]}).`;
  if (!found) {
    const last = [...sessions].reverse().find((s) => s.mainFix
      && !recurring.some((x) => x.status === 'fixed' && x.stroke === s.mainFix.stroke && x.id === s.mainFix.id));
    if (!last) return null;
    found = { ...last.mainFix, family: last.family };
    why = `It was the main thing to fix in your latest session that had one (${FAMILY_LABELS[last.family]}).`;
  }
  const { stroke, id, label, cue } = found;
  const line = series.find((s) => s.key === keyOf(found.family, stroke, id));
  const point = line ? { value: line.points.at(-1).value, target: line.target } : null;
  return { stroke, id, label, cue, why, next: nextFor(stroke, id, point) };
}

function daysOf(sessions, now) {
  const day = (t) => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  const days = new Set(sessions.map((s) => day(s.at)));
  let at = day(now), streak = 0;
  // the streak is still alive when the last training day was yesterday
  if (!days.has(at)) at--;
  while (days.has(at)) { streak++; at--; }
  return { daysTrained: days.size, streakDays: streak };
}

export function buildScorecard(input, { now = Date.now() } = {}) {
  const sessions = (input ?? []).map(cleanSession).filter(Boolean).sort((a, b) => a.at - b.at);
  const rows = sessions.flatMap((session) => session.checks.map((check) => ({ session, check })));
  const reps = (s) => sum(s.strokes, (x) => x.reps);
  const judged = (s) => sum(s.strokes, (x) => x.judged);
  const totals = {
    sessions: sessions.length, live: sessions.filter((s) => s.source === 'live').length, video: sessions.filter((s) => s.source === 'video').length,
    reps: sum(sessions, reps), judged: sum(sessions, judged), minutes: round(sum(sessions, (s) => s.minutes)) ?? 0,
    lastAt: sessions.at(-1)?.at ?? null, ...daysOf(sessions, now),
  };

  const all = pick(rows, MIN_OVERALL);
  const overall = {
    score: all.score, n: all.n,
    note: all.score === null ? `Not enough data yet. A score needs ${MIN_OVERALL} judged reps and there ${all.n === 1 ? 'is' : 'are'} ${all.n}.`
      : all.from === 'video' ? `Share of checks inside the target, from ${all.n} judged swings on video only.`
      : `Share of checks inside the target, from ${all.n} judged reps in live drills.${totals.video ? ' Video is scored separately.' : ''}`,
  };

  const series = seriesOf(rows);
  const areas = AREAS.map((area) => {
    const mine = rows.filter((r) => r.check.area === area && r.check.n);
    if (!mine.length) return null;
    const p = pick(mine, MIN_SCORE);
    const byFamily = FAMILIES.map((family) => {
      const t = tally(mine.filter((r) => r.session.family === family));
      return t.n ? { family, score: scoreOf(t, MIN_SCORE), n: t.n } : null;
    }).filter(Boolean);
    return { area, score: p.score, n: p.n, byFamily, trend: areaTrend(series.filter((s) => areaOf(s.id) === area)) };
  }).filter(Boolean);

  const strokes = Object.keys(STROKE_LABELS).map((type) => {
    const with_ = sessions.filter((s) => s.strokes.some((x) => x.type === type && x.reps));
    if (!with_.length) return null;
    const p = pick(rows.filter((r) => r.check.stroke === type && r.check.n), MIN_SCORE);
    const fixes = [...groupBy(with_.filter((s) => s.mainFix?.stroke === type).map((s) => s.mainFix), (f) => f.id).values()]
      .sort((a, b) => b.length - a.length)[0];
    return {
      type, label: STROKE_LABELS[type], sessions: with_.length,
      reps: sum(with_, (s) => sum(s.strokes.filter((x) => x.type === type), (x) => x.reps)),
      score: p.score, n: p.n,
      mainFix: fixes ? { id: fixes.at(-1).id, label: fixes.at(-1).label, cue: fixes.at(-1).cue, sessions: fixes.length } : null,
    };
  }).filter(Boolean).sort((a, b) => b.reps - a.reps);

  const recurring = recurringOf(rows, series);
  const strengths = [...groupBy(sessions.flatMap((s) => s.strengths.map((x) => ({ ...x, sessionId: s.id }))), (x) => keyOf(x.stroke, x.id)).values()]
    .map((g) => ({ stroke: g[0].stroke, id: g[0].id, label: g.at(-1).label, sessions: new Set(g.map((x) => x.sessionId)).size }))
    .filter((x) => !recurring.some((r) => r.status === 'still there' && r.stroke === x.stroke && r.id === x.id))
    .sort((a, b) => b.sessions - a.sessions);

  const notes = [];
  if (sessions.length) {
    if (overall.score === null) notes.push('There are too few judged reps for an overall score yet.');
    const families = FAMILIES.filter((f) => sessions.some((s) => s.family === f));
    if (families.length > 1) notes.push(`${families.map((f) => FAMILY_LABELS[f]).join(', ')} measure differently, so their values and trends are kept apart.`);
    if (!series.some((s) => s.trend.state !== 'not enough data')) notes.push(`A trend needs ${TREND_SESSIONS} sessions of the same kind and ${TREND_REPS} judged reps.`);
    if (rows.some((r) => r.check.reliability === 'rough')) notes.push('Some video measurements are rough because of the camera angle.');
    const empty = sessions.filter((s) => s.state !== 'ok').length;
    if (empty) notes.push(`${plural(empty, 'session')} had nothing that could be judged.`);
  }

  return {
    empty: !sessions.length, totals, overall, areas, strokes, recurring, strengths, series,
    focus: focusOf(recurring, sessions, series),
    history: [...sessions].reverse().map((s) => ({
      id: s.id, at: s.at, source: s.source, family: s.family, title: s.title, headline: s.headline, state: s.state, reps: reps(s), judged: judged(s),
    })),
    notes,
  };
}

// ---------------------------------------------------------------- example data
export function demoSessions(now = Date.now()) {
  const LABEL = { timing: 'Timing', knee: 'Knee bend', finish: 'Finish height', elbow: 'Elbow bend at contact', balance: 'Head stillness', kneeLoad: 'Knee bend while loading', front: 'Hand ahead of hips at contact' };
  const UNIT = { timing: 'ms', knee: 'deg', finish: '%', elbow: 'deg', balance: '%', kneeLoad: 'deg', front: 'cm' };
  const TARGET = { timing: [-180, 180], knee: [25, 60], finish: [85, 220], elbow: [15, 50], balance: [0, 3], kneeLoad: [55, 70], front: [35, 60] };
  const CUE = { knee: 'Bend your knees more as you turn.', elbow: 'Reach out more, with a longer arm at contact.', finish: 'Finish higher, hand over your shoulder.', front: 'Prepare earlier and meet the ball out in front of the leading hip.' };
  const make = (i, daysAgo, family, title, stroke, n, checks, fix = null) => {
    const rows = checks.map(([id, value, off]) => ({
      stroke, id, area: areaOf(id), label: LABEL[id], unit: UNIT[id], target: TARGET[id], value, n, good: n - off, off, reliability: 'good',
    }));
    const video = family === 'video';
    return cleanSession({
      v: 1, id: `demo-${i}`, at: now - daysAgo * 864e5, family, title, minutes: video ? 1 : 8, state: 'ok',
      strokes: [{ type: stroke, reps: n, judged: n, swung: n }], checks: rows,
      mainFix: fix ? { stroke, id: fix, label: LABEL[fix], cue: CUE[fix] } : null,
      strengths: rows.filter((c) => c.good / c.n >= 0.7).map(({ id, label }) => ({ stroke, id, label })),
      headline: video ? `${n} swings analysed.${fix ? ` Fix first: ${LABEL[fix]}.` : ''}`
        : `${n} of ${n} reps swung${fix ? `, and the main thing is this: ${CUE[fix].charAt(0).toLowerCase()}${CUE[fix].slice(1)}` : ', and nothing stood out.'}`,
      why: null, ref: null,
    });
  };
  // Live · Better forehands: the knees get better and stay good, the elbow stays bent
  const better = [[34, 4, 9, 72], [30, 6, 9, 70], [23, 9, 8, 74], [16, 24, 3, 71], [9, 34, 1, 73], [4, 38, 0, 69], [0, 40, 0, 72]]
    .map(([day, knee, off, elbow], i) => make(i, day, 'live-better', 'Mirror forehands', 'forehand', 12,
      [['knee', knee, off], ['elbow', elbow, 7], ['finish', 98, 1], ['timing', 40, 1]], off > 3 ? 'knee' : 'elbow'));
  const light = [[27, 190, 4], [13, 120, 3], [2, 90, 2]].map(([day, ms, off], i) =>
    make(7 + i, day, 'live-light', 'Mirror backhands', 'backhand2', 10, [['timing', ms, off], ['knee', 38, 1], ['finish', 96, 1], ['balance', 2, 1]]));
  const videos = [[20, 44, 3, 22], [1, 58, 1, 28]].map(([day, knee, off, front], i) =>
    make(10 + i, day, 'video', `Practice clip ${i + 1}`, 'forehand', 5, [['kneeLoad', knee, off], ['front', front, 4]], 'front'));
  return [...better, ...light, ...videos].sort((a, b) => b.at - a.at);
}
