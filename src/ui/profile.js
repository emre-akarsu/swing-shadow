// "My progress" (docs/PROFILE.md): one history of live drills and analysed videos, kept on this device.
// The numbers come from profile/store.js and profile/scorecard.js; this file only draws them.
import { h, s, put, pretty } from './dom.js';
import { createReportView, loadReports } from './report.js';
import * as profs from '../profile/profiles.js';
import { clipSection } from './clip-view.js';

const FAMILY = { 'live-light': 'Live · Light', 'live-better': 'Live · Better', video: 'Video' };
const FAMILIES = Object.keys(FAMILY);
const STROKE = { forehand: 'Forehand', backhand: 'Backhand', backhand2: 'Two-handed backhand', serve: 'Serve', overhead: 'Overhead', volley: 'Volley', other: 'Other stroke' };
const UNIT_NAME = { deg: 'degrees', ms: 'milliseconds', '%': 'percent', cm: 'centimetres', s: 'seconds' };
const AREA = { timing: 'Timing', knee: 'Legs', turn: 'Turn', separation: 'Turn', finish: 'Finish', balance: 'Balance' };
const NEED = { sessions: 3, reps: 12, score: 10, overall: 30 };

let example = false; // showing made-up data; kept while moving between the list and one session
let said = null; // the result of the last import or delete, shown once
let allHistory = false;
let scrollBack = 0;

const num = (v) => (Number.isFinite(v) ? (Math.abs(v) < 10 ? Math.round(v * 10) / 10 : Math.round(v)) : null);
function measure(v, unit) {
  const n = num(v);
  if (n === null) return 'n/a';
  if (unit === 'deg' || unit === '°') return `${n}°`;
  return unit === '%' ? `${n}%` : unit ? `${n} ${unit}` : String(n);
}
function range([lo, hi] = [], unit) {
  const a = num(lo), b = num(hi);
  if (a !== null && b !== null) return `${a} to ${measure(b, unit)}`;
  if (a !== null) return `at least ${measure(a, unit)}`;
  return b !== null ? `up to ${measure(b, unit)}` : 'none';
}
const date = (t, more) => {
  const d = new Date(t ?? NaN);
  return Number.isNaN(d.getTime()) ? 'unknown date' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...more });
};
const fullDate = (t) => date(t, { year: 'numeric' });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const strokeName = (t) => STROKE[t] ?? pretty(t);
const family = (f) => FAMILY[f] ?? pretty(f);

/** Marker of a family: circle, square or triangle, so colour is not the only cue. */
function marker(fam, x, y, r, attrs = {}) {
  if (fam === 'live-better') return s('rect', { x: x - r * 0.9, y: y - r * 0.9, width: r * 1.8, height: r * 1.8, ...attrs });
  if (fam === 'video') return s('path', { d: `M${x} ${y - r * 1.25}L${x + r * 1.15} ${y + r * 0.85}H${x - r * 1.15}Z`, ...attrs });
  return s('circle', { cx: x, cy: y, r, ...attrs });
}
const key = (fam) => s('svg', { class: `pf-mk fam-${fam}`, viewBox: '0 0 12 12', 'aria-hidden': 'true' }, marker(fam, 6, 6.5, 4.6));

function loadStyle(file) {
  const href = new URL(file, import.meta.url).href;
  if ([...document.querySelectorAll('link[rel=stylesheet]')].some((l) => l.href === href)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = h('link', { rel: 'stylesheet', href });
    link.onload = link.onerror = () => resolve();
    document.head.append(link);
  });
}

async function optional(load) {
  try { return await load(); } catch (e) { console.warn('Part of My progress is not available:', e); return null; }
}

export async function profile(ctx, id) {
  const { panel } = ctx;
  ctx.layout('one');
  const root = h('div', { class: 'pf' }, h('p', { class: 'pf-dim' }, 'Loading…'));
  put(panel, root);
  const [storeMod, cardMod] = await Promise.all([
    optional(() => import('../profile/store.js')), optional(() => import('../profile/scorecard.js')),
    loadStyle('./profile.css'),
  ]);
  if (!ctx.alive()) return;
  let store = null;
  try {
    store = storeMod.createStore();
    store.migrate();
  } catch (e) { console.warn('My progress could not read its history:', e); }
  if (!store) {
    put(root, h('h1', {}, 'My progress'), h('p', {}, 'The session history could not be loaded. Reload the page to try again; the drill and the video analysis work as usual.'));
    return;
  }

  const observers = [];
  const drop = () => { for (const o of observers.splice(0)) o.disconnect(); };
  ctx.onLeave(drop);

  const sessions = () => {
    try { return example ? [...(cardMod?.demoSessions(Date.now()) ?? [])].sort((a, b) => b.at - a.at) : store.list(); } catch (e) { console.warn('My progress:', e); return []; }
  };

  const chip = () => (example ? h('span', { class: 'pf-ex' }, 'Example data') : null);
  const section = (name, title, ...kids) => h('section', { class: `pf-sec pf-${name}`, 'data-section': name },
    title || example ? h('div', { class: 'pf-head' }, title ? h('h2', {}, title) : h('span'), chip()) : null, kids);
  const button = (cls, label, onclick, attrs) => h('button', { type: 'button', class: cls, onclick, ...attrs }, label);
  const link = (cls, label, href, attrs) => h('a', { class: cls, href, ...attrs }, label);
  const banner = () => (example ? h('div', { class: 'pf-banner', 'data-section': 'banner' },
    h('strong', {}, 'Example data. These sessions are made up to show the page. Nothing is saved.'),
    button('btn', 'Hide the example', () => { example = false; render(); }, { 'data-act': 'example-off' })) : null);

  // ---------------------------------------------------------------- one session
  function detail(x) {
    document.title = `${x.title || 'Session'} · Swing Atlas`;
    const report = !example && x.source === 'live' && x.ref?.reportId ? loadReports().find((r) => r.id === x.ref.reportId) : null;
    const back = link('btn pf-back', 'Back to My progress', '#/profile', { 'data-act': 'back' });
    const checks = x.checks ?? [];
    put(root, banner(), back,
      section('detail', null,
        h('p', { class: 'pf-dim' }, [fullDate(x.at), family(x.family), x.minutes ? `${num(x.minutes)} min` : null].filter(Boolean).join(' · ')),
        h('h1', {}, x.title || 'Session'),
        x.headline ? h('p', {}, x.headline) : null,
        x.why ? h('p', {}, x.why) : null,
        x.source === 'live' && !report && !example ? h('p', { class: 'pf-dim' }, 'The full drill report is no longer saved on this device. This is the summary kept in My progress.') : null,
        x.source === 'video' ? h('p', { class: 'pf-dim' }, 'The video itself is not stored. This is the summary of its analysis.') : null),
      !example && (x.clipId || x.ref?.reportId) ? clipSection({ clipId: x.clipId, reportId: x.ref?.reportId, cls: 'pf-sec pf-clip' }) : null,
      x.mainFix ? section('mainfix', 'Main thing to fix', h('p', { class: 'pf-cue' }, x.mainFix.cue || x.mainFix.label), h('p', { class: 'pf-dim' }, `${strokeName(x.mainFix.stroke)}: ${x.mainFix.label}`)) : null,
      section('sstrokes', 'Strokes', (x.strokes ?? []).length ? h('ul', { class: 'pf-rows' }, x.strokes.map((t) => h('li', {}, h('div', {}, h('b', {}, t.label || strokeName(t.type))), h('span', { class: 'pf-dim' }, `${plural(t.reps, 'rep')}, ${t.judged} judged`)))) : h('p', {}, 'No strokes were counted.')),
      section('schecks', `Checks (${family(x.family)})`, checks.length ? h('table', {},
        h('thead', {}, h('tr', {}, ['Check', 'Typical', 'In target'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, checks.map((c) => h('tr', {},
          h('th', { scope: 'row' }, `${strokeName(c.stroke)}: ${c.label}`, h('small', {}, `target ${range(c.target, c.unit)}${c.reliability === 'rough' ? ', rough estimate' : ''}`)),
          h('td', {}, measure(c.value, c.unit)),
          h('td', {}, c.good + c.off ? `${c.good} of ${c.good + c.off}` : 'not judged'))))) : h('p', {}, 'No checks were judged.')),
      x.strengths?.length ? section('sgood', 'What went well', h('ul', { class: 'pf-rows' }, x.strengths.map((g) => h('li', {}, `${strokeName(g.stroke)}: ${g.label}`)))) : null);
    if (report) openReport(report);
  }

  /** The saved drill report itself, as the Shadow coach shows it. */
  async function openReport(made) {
    const [routines] = await Promise.all([optional(async () => (await import('../data/shadow.js')).default), loadStyle('./report.css')]);
    if (!ctx.alive()) return;
    const over = h('div', { class: 'pf-over' });
    root.append(over);
    const go = (hash) => { location.hash = hash; };
    const view = createReportView({
      host: over,
      routineExists: (rid) => !!routines?.some((r) => r.id === rid),
      onClose: () => go('#/profile'),
      onAgain: (r) => go(`#/shadow/${r.routine.id}`),
      onNext: (next) => go(`#/${next.kind === 'routine' ? 'shadow' : next.kind === 'stroke' ? 'strokes' : 'diagnose'}/${next.id}`),
    });
    const onKey = (e) => { if (e.key === 'Escape') view.close(); };
    window.addEventListener('keydown', onKey);
    ctx.onLeave(() => { drop(); window.removeEventListener('keydown', onKey); });
    view.show(made);
  }

  // ---------------------------------------------------------------- scorecard parts
  const needs = (have, want, what) => `Needs ${want} ${what}; you have ${have}.`;

  /** Words for a trend of one family's series; says what is missing instead of guessing. */
  function trendWords(t, points, unit) {
    const reps = points.reduce((n, p) => n + (p.n || 0), 0);
    if (t && t.state !== 'not enough data') {
      const by = Number.isFinite(t.change) && t.state !== 'steady' && unit ? `, typical value ${t.change > 0 ? 'up' : 'down'} ${measure(Math.abs(t.change), unit)}` : '';
      return [h('b', {}, pretty(t.state)), `${by} over ${plural(t.sessions, 'session')}`];
    }
    if (points.length < NEED.sessions) return `No trend yet. ${needs(points.length, NEED.sessions, 'sessions')}`;
    if (reps < NEED.reps) return `No trend yet. ${needs(reps, NEED.reps, 'judged reps')}`;
    return 'Not enough data yet to tell a change from measuring noise.';
  }

  const ring = (score) => {
    const r = 50, len = 2 * Math.PI * r;
    return s('svg', { class: 'pf-ring', viewBox: '0 0 120 120', role: 'img', 'aria-label': `Score ${Math.round(score)} out of 100` },
      s('circle', { class: 'track', cx: 60, cy: 60, r }),
      s('circle', { class: 'fill', cx: 60, cy: 60, r, 'stroke-dasharray': `${(len * Math.max(0, Math.min(100, score))) / 100} ${len}`, transform: 'rotate(-90 60 60)', opacity: score > 0 ? 1 : 0 }),
      s('text', { x: 60, y: 60 }, String(Math.round(score))));
  };

  /** Which families a pooled score rests on: live drills together, or video alone, never both (scorecard.js). */
  function basis(byFamily, min) {
    const live = byFamily.filter((b) => b.family !== 'video' && b.n), video = byFamily.find((b) => b.family === 'video' && b.n);
    const liveN = live.reduce((n, b) => n + b.n, 0);
    const alone = video && (!liveN || (liveN < min && video.n >= min));
    return (alone ? [video] : live).map((b) => family(b.family)).join(' and ');
  }
  /** Judged reps of each family, for one stroke or for all of them. */
  const judgedBy = (list, type) => FAMILIES.map((f) => ({ family: f, n: list.filter((x) => x.family === f).reduce((n, x) => n + (x.strokes ?? []).reduce((m, t) => m + (!type || t.type === type ? t.judged : 0), 0), 0) }));

  function overall(card, list) {
    const o = card.overall ?? {};
    const by = judgedBy(list);
    const has = Number.isFinite(o.score);
    return section('score', 'Overall score', h('div', { class: 'pf-scorebox' },
      has ? ring(o.score) : null,
      h('div', {},
        has ? h('p', {}, h('b', {}, `${Math.round(o.score)} of 100`), `: the share of judged checks inside their target (n = ${o.n}).`)
          : [h('p', { class: 'pf-none' }, 'Not enough data yet'), h('p', {}, needs(o.n ?? 0, NEED.overall, 'judged reps'))],
        has ? h('p', { class: 'pf-basis' }, h('b', {}, basis(by, NEED.overall))) : null,
        has && o.note ? h('p', { class: 'pf-dim' }, o.note) : null,
        by.some((b) => b.n) ? h('p', { class: 'pf-dim' }, `Judged reps: ${by.filter((b) => b.n).map((b) => `${family(b.family)} ${b.n}`).join(', ')}.`) : null)));
  }

  /** Share of checks inside target, one value per session of a family that judged this area. */
  function areaLine(list, area, fam) {
    return [...list].reverse().flatMap((x) => {
      if (x.family !== fam) return [];
      let good = 0, all = 0;
      for (const c of x.checks ?? []) if ((c.area ?? AREA[c.id] ?? 'Contact') === area) { good += c.good; all += c.good + c.off; }
      return all ? [good / all] : [];
    });
  }
  function miniLine(values, fam) {
    const x = (i) => 3 + (i * 50) / (values.length - 1), y = (v) => 17 - v * 14;
    return s('svg', { class: `pf-line fam-${fam}`, viewBox: '0 0 56 20', role: 'img', 'aria-label': `In target per session: ${values.map((v) => `${Math.round(v * 100)}%`).join(', ')}` },
      s('polyline', { points: values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ') }));
  }

  /** The family an area's trend word comes from: the one with the most judged reps among lines that show a trend. */
  function trendFamily(card, area) {
    const ready = (card.series ?? []).filter((x) => (storeMod.areaOf?.(x.id) ?? AREA[x.id]) === area && x.trend?.state !== 'not enough data');
    const weight = (f) => ready.filter((x) => x.family === f).reduce((n, x) => n + x.points.reduce((m, p) => m + p.n, 0), 0);
    const best = [...FAMILIES].sort((a, b) => weight(b) - weight(a))[0];
    return weight(best) ? family(best) : null;
  }

  function areas(card, list) {
    return section('areas', 'Areas',
      h('p', { class: 'pf-dim' }, 'Share of judged checks inside target. The small lines show it session by session.'),
      h('div', { class: 'pf-tiles' }, (card.areas ?? []).map((a) => {
        const t = a.trend;
        return h('div', { class: 'pf-tile', 'data-area': a.area },
          h('h3', {}, a.area),
          Number.isFinite(a.score) ? h('p', { class: 'pf-big' }, String(Math.round(a.score)), h('small', {}, `n = ${a.n}, ${basis(a.byFamily ?? [], NEED.score)}`))
            : h('p', { class: 'pf-dim' }, `Not enough data yet. ${needs(a.n ?? 0, NEED.score, 'judged reps')}`),
          (a.byFamily ?? []).map((b) => {
            const values = areaLine(list, a.area, b.family);
            return h('p', { class: 'pf-fam' }, key(b.family),
              h('span', {}, `${family(b.family)}: `, Number.isFinite(b.score) ? `${Math.round(b.score)} (n = ${b.n})` : `no score, ${b.n} of ${NEED.score} judged reps`),
              values.length > 1 ? miniLine(values, b.family) : null);
          }),
          h('p', { class: 'pf-trend' }, t && t.state !== 'not enough data' ? [trendFamily(card, a.area) ? `${trendFamily(card, a.area)}: ` : null, h('b', {}, pretty(t.state)), ` over ${plural(t.sessions, 'session')}`]
            : (t?.sessions ?? 0) < NEED.sessions ? `No trend yet. ${needs(t?.sessions ?? 0, NEED.sessions, 'sessions of one family')}`
              : `No trend yet. It needs ${NEED.reps} judged reps of one check and a change larger than the measuring noise.`));
      })));
  }

  const familiesOf = (list, stroke, cid) => FAMILIES.filter((f) => list.some((x) => x.family === f && (x.checks ?? []).some((c) => c.stroke === stroke && c.id === cid))).map(family).join(', ');
  const about = (list, x) => [strokeName(x.stroke), x.label, x.family ? family(x.family) : familiesOf(list, x.stroke, x.id)].filter(Boolean).join(' · ');

  function focus(card, list) {
    const f = card.focus;
    if (!f) return section('focus', 'Work on this next', h('p', {}, 'Nothing stands out yet. This fills in once a fault shows up often enough in your sessions.'));
    const n = f.next;
    const to = n ? `#/${n.kind === 'routine' ? 'shadow' : n.kind === 'stroke' ? 'strokes' : 'diagnose'}/${n.id}` : null;
    return section('focus', 'Work on this next',
      h('p', { class: 'pf-cue' }, f.cue || f.label),
      h('p', { class: 'pf-dim' }, about(list, f)),
      f.why ? h('p', {}, f.why) : null,
      n ? h('div', { class: 'pf-actions' }, link('btn primary', `${n.kind === 'routine' ? 'Start' : 'Open'}: ${n.title}`, to, { 'data-act': 'next' })) : null);
  }

  const STATUS = { 'still there': 'Still there', improving: 'Improving', fixed: 'Fixed' };
  const recurring = (card, list) => section('recurring', 'Recurring errors', card.recurring?.length
    ? h('ul', { class: 'pf-rows' }, card.recurring.map((r) => h('li', {},
      h('div', {}, h('b', {}, r.cue || r.label), h('p', { class: 'pf-dim' }, `${about(list, r)} · in ${r.sessions} of ${plural(r.of, 'session')}, last ${date(r.lastAt)}`)),
      h('span', { class: `pf-status ${r.status === 'still there' ? 'still' : r.status}` }, STATUS[r.status] ?? r.status))))
    : h('p', {}, 'No error has come back across sessions yet. It needs the same fault in at least 2 sessions.'));

  const strengths = (card, list) => section('strengths', 'Strengths', card.strengths?.length
    ? h('ul', { class: 'pf-rows' }, card.strengths.map((g) => h('li', {}, h('div', {}, h('b', {}, g.label), h('p', { class: 'pf-dim' }, `${strokeName(g.stroke)} · ${familiesOf(list, g.stroke, g.id)}`)), h('span', { class: 'pf-dim' }, `good in ${plural(g.sessions, 'session')}`))))
    : h('p', {}, 'No strength listed yet. Keep training and they will show here.'));

  // ---------------------------------------------------------------- charts
  function niceAxis(min, max) {
    if (max - min < 1e-9) { min -= 1; max += 1; }
    const raw = (max - min) / 2, base = 10 ** Math.floor(Math.log10(raw));
    for (const m of [1, 2, 2.5, 5, 10, 20, 25, 50]) {
      const step = m * base, lo = Math.floor(min / step) * step;
      if (lo + 2 * step >= max - 1e-9) return [lo, lo + step, lo + 2 * step];
    }
    return [min, (min + max) / 2, max];
  }

  function chart(group) {
    const series = FAMILIES.flatMap((f) => group.filter((g) => g.family === f && g.points.length));
    if (!series.length) return null;
    const { stroke, label, unit } = series[0];
    const newest = [...series].sort((a, b) => b.points.at(-1).at - a.points.at(-1).at)[0];
    const target = newest.target ?? [null, null];
    const sameTarget = series.every((x) => String(x.target) === String(target));
    // one column per session, in the order they happened, whatever the family
    const times = new Map();
    for (const x of series) for (const p of x.points) times.set(p.sessionId, p.at);
    const order = [...times].sort((a, b) => a[1] - b[1]);
    const column = new Map(order.map(([sid], i) => [sid, i]));
    const seen = series.flatMap((x) => x.points.map((p) => p.value));
    const low = Math.min(...seen), high = Math.max(...seen);
    const reach = Math.max(high - low, Math.abs(high) * 0.5, 1);
    const values = [...seen, ...target.filter((v) => Number.isFinite(v) && v >= low - reach && v <= high + reach)];
    const ticks = niceAxis(Math.min(...values), Math.max(...values));
    const title = `${strokeName(stroke)}: ${label}`;
    const summary = `${title}, in ${UNIT_NAME[unit] ?? (unit || 'units')}. Target ${range(target, unit)}. ${series.map((x) => {
      const a = x.points[0], b = x.points.at(-1);
      return x.points.length > 1 ? `${family(x.family)}: ${x.points.length} sessions, from ${measure(a.value, unit)} on ${date(a.at)} to ${measure(b.value, unit)} on ${date(b.at)}.` : `${family(x.family)}: one session, ${measure(a.value, unit)} on ${date(a.at)}.`;
    }).join(' ')}`;
    const read = h('p', { class: 'pf-read', 'aria-live': 'polite' }, 'Tap or point at a mark to read it.');
    const plot = h('div', { class: 'pf-plot' });
    const tip = (x, p) => `${fullDate(p.at)}, ${family(x.family)}: ${measure(p.value, unit)}, ${plural(p.n, 'judged rep')}`;

    let drawn = 0;
    function draw(width, height) {
      if (width < 100 || width === drawn) return;
      drawn = width;
      const left = 48, right = width - 10, top = 10, bottom = height - 22;
      const inner = right - left - 16;
      const x = (i) => (order.length < 2 ? (left + right) / 2 : left + 8 + (inner * i) / (order.length - 1));
      const y = (v) => bottom - ((v - ticks[0]) / (ticks[2] - ticks[0])) * (bottom - top);
      const [lo, hi] = target;
      const within = (v) => Math.min(ticks[2], Math.max(ticks[0], v));
      const bandTop = y(within(Number.isFinite(hi) ? hi : ticks[2])), bandBottom = y(within(Number.isFinite(lo) ? lo : ticks[0]));
      const shownEdge = (v) => Number.isFinite(v) && v >= ticks[0] && v <= ticks[2];
      const every = Math.max(1, Math.ceil((order.length * 46) / Math.max(1, inner)));
      const marks = [];
      const svg = s('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': summary },
        Number.isFinite(lo) || Number.isFinite(hi) ? [
          s('rect', { class: 'band', x: left, width: right - left, y: bandTop, height: Math.max(1, bandBottom - bandTop) }),
          [[hi, bandTop], [lo, bandBottom]].map(([v, at]) => (shownEdge(v) ? s('line', { class: 'edge', x1: left, x2: right, y1: at, y2: at }) : null)),
          s('text', { class: 'bandlabel', x: right - 3, y: Math.min(bottom - 3, bandTop + 11), 'text-anchor': 'end' }, 'target'),
        ] : null,
        ticks.map((v) => [s('line', { class: 'grid', x1: left, x2: right, y1: y(v), y2: y(v) }),
          s('text', { class: 'ytick', x: left - 5, y: y(v) + 4, 'text-anchor': 'end' }, measure(v, unit))]),
        // the last date is always written; the others count back from it so they never collide
        order.map(([, at], i) => ((order.length - 1 - i) % every ? null : s('text', { class: 'xtick', x: x(i), y: height - 6, 'text-anchor': order.length < 2 ? 'middle' : i === order.length - 1 ? 'end' : i === 0 ? 'start' : 'middle' }, date(at)))),
        series.map((line) => s('polyline', { class: `fam-${line.family}`, 'data-family': line.family, points: line.points.map((p) => `${x(column.get(p.sessionId)).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ') })),
        series.map((line) => line.points.map((p) => {
          const cx = x(column.get(p.sessionId)), cy = y(p.value);
          const el = marker(line.family, cx, cy, Math.min(6, 4 + (p.n || 0) / 12), { class: `pt fam-${line.family}` });
          el.append(s('title', {}, tip(line, p)));
          marks.push({ el, cx, cy, text: tip(line, p) });
          return el;
        })));
      const pick = (e) => {
        const box = svg.getBoundingClientRect(), px = e.clientX - box.left, py = e.clientY - box.top;
        const near = marks.map((m) => [Math.hypot(m.cx - px, m.cy - py), m]).sort((a, b) => a[0] - b[0])[0];
        if (!near || near[0] > 36) return;
        for (const m of marks) m.el.classList.toggle('on', m === near[1]);
        read.textContent = near[1].text;
      };
      svg.addEventListener('pointermove', pick);
      svg.addEventListener('pointerdown', pick);
      put(plot, svg);
    }
    const watch = new ResizeObserver(() => draw(Math.floor(plot.clientWidth), plot.clientHeight));
    watch.observe(plot);
    observers.push(watch);

    return h('figure', { class: 'pf-chart', 'data-chart': `${stroke}:${series[0].id}` },
      h('h3', {}, `${title} (${UNIT_NAME[unit] ?? (unit || 'value')})`),
      h('div', { class: 'pf-legend' },
        series.map((x) => h('span', {}, key(x.family), family(x.family))),
        h('span', {}, h('i'), `Target ${range(target, unit)}${sameTarget ? '' : ' (latest session)'}`)),
      plot, read,
      series.map((x) => h('p', { class: 'pf-trend' }, `${family(x.family)}: `, trendWords(x.trend, x.points, unit))),
      h('details', {}, h('summary', {}, 'Show the numbers'), h('table', {},
        h('thead', {}, h('tr', {}, ['Date', 'Family', 'Typical', 'Judged'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, series.flatMap((x) => x.points.map((p) => ({ ...p, family: x.family }))).sort((a, b) => a.at - b.at).map((p) => h('tr', {},
          h('td', {}, date(p.at)), h('td', {}, family(p.family)), h('td', {}, measure(p.value, unit)), h('td', {}, String(p.n))))))));
  }

  function charts(card) {
    const groups = new Map();
    for (const x of card.series ?? []) {
      const k = `${x.stroke}|${x.id}`;
      groups.set(k, [...(groups.get(k) ?? []), x]);
    }
    const made = [...groups.values()].map(chart).filter(Boolean);
    return section('charts', 'Checks over time',
      made.length ? [h('p', { class: 'pf-dim' }, 'Each family has its own line. Live · Light, Live · Better and Video measure differently, so do not compare them.'), h('div', { class: 'pf-chartgrid' }, made)]
        : h('p', {}, 'No check has been judged yet. Charts appear after a session with at least one judged rep.'));
  }

  function strokes(card, list) {
    const fams = (type) => FAMILIES.filter((f) => list.some((x) => x.family === f && x.strokes?.some((t) => t.type === type))).map(family).join(', ');
    return section('strokes', 'By stroke', card.strokes?.length ? h('table', {},
      h('thead', {}, h('tr', {}, ['Stroke', 'Sessions', 'Score', 'Main fix'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, card.strokes.map((t) => h('tr', {},
        h('th', { scope: 'row' }, t.label || strokeName(t.type), h('small', {}, fams(t.type))),
        h('td', {}, String(t.sessions), h('small', {}, plural(t.reps, 'rep'))),
        h('td', {}, Number.isFinite(t.score) ? [String(Math.round(t.score)), h('small', {}, `n = ${t.n}, ${basis(judgedBy(list, t.type), NEED.score)}`)] : h('small', {}, `Needs ${NEED.score} judged reps; you have ${t.n ?? 0}`)),
        h('td', {}, t.mainFix ? [t.mainFix.cue || t.mainFix.label, h('small', {}, `in ${plural(t.mainFix.sessions, 'session')}`)] : h('small', {}, 'none yet')))))) : h('p', {}, 'No strokes counted yet.'));
  }

  function history(rows) {
    const shown = allHistory ? rows : rows.slice(0, 12);
    return section('history', 'Session history',
      h('ul', { class: 'pf-rows' }, shown.map((x) => h('li', {}, link('', [
        h('span', { class: 'pf-dim' }, `${fullDate(x.at)} · `, h('span', { class: 'pf-tag' }, key(x.family), family(x.family))),
        h('b', {}, x.title || 'Session'),
        h('span', {}, x.headline || (x.state === 'no_reps' ? 'No reps.' : x.state === 'nothing_judged' ? 'Nothing judged.' : `${x.judged} of ${x.reps} reps judged.`))],
      `#/profile/${encodeURIComponent(x.id)}`, { 'data-session': x.id, onclick: () => { scrollBack = window.scrollY || panel.scrollTop; } })))),
      rows.length > shown.length ? button('btn', `Show all ${rows.length} sessions`, () => { allHistory = true; render(); }, { 'data-act': 'all-history' }) : null);
  }

  // ---------------------------------------------------------------- files
  const tell = (text) => { said = text; render(); root.querySelector('.pf-msg')?.scrollIntoView({ block: 'nearest' }); };

  function exportFile() {
    const d = new Date(), two = (n) => String(n).padStart(2, '0');
    const a = h('a', { href: URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' })), download: `swing-atlas-progress-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json` });
    root.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  async function importFile(file) {
    let r;
    try { r = store.importText(await file.text()); } catch (e) { r = { error: e.message || 'the file could not be read' }; }
    if (!ctx.alive()) return;
    tell(r.error ? `Could not import ${file.name}: ${r.error}` : `Imported ${file.name}: ${r.added} added, ${r.replaced} replaced, ${r.skipped} skipped.`);
  }

  function files(count) {
    const confirm = h('div', { class: 'pf-confirm', hidden: true },
      h('p', {}, h('b', {}, `Delete all ${plural(count, 'session')} from this device? This cannot be undone.`), ' Drill reports and recordings saved in the Shadow coach stay; delete them there.'),
      h('div', { class: 'pf-actions' },
        button('btn primary', 'Delete everything', () => { store.clear(); allHistory = false; tell(store.list().length ? 'The history could not be deleted.' : 'All sessions were deleted.'); }, { 'data-act': 'delete-yes' }),
        button('btn', 'Keep them', () => { confirm.hidden = true; }, { 'data-act': 'delete-no' })));
    const msg = said ? h('p', { class: 'pf-msg', role: 'status' }, said) : null;
    said = null;
    return section('foot', 'Your data',
      example ? h('p', {}, 'Hide the example to export, import or delete your own sessions.') : h('div', { class: 'pf-actions' },
        count ? button('btn', 'Export file', exportFile, { 'data-act': 'export' }) : null,
        h('label', { class: 'btn' }, 'Import file', h('input', { type: 'file', accept: '.json,application/json', 'data-act': 'import', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); } })),
        count ? button('btn', 'Delete all', () => { confirm.hidden = false; confirm.scrollIntoView({ block: 'nearest' }); }, { 'data-act': 'delete' }) : null),
      confirm, msg,
      h('p', { class: 'pf-dim' }, 'This history lives only in this browser on this device. It is lost if you clear site data or the browser removes it, and the Safari page and the Home Screen app do not share it. Export a file to keep a copy or to move it.'));
  }

  // ---------------------------------------------------------------- the page
  // ---------------------------------------------------------------- profiles
  let askRemove = false, profileMsg = '';
  function profileBar() {
    const rows = profs.list(), cur = profs.active();
    const name = h('input', { type: 'text', maxlength: '30', placeholder: 'Name', 'aria-label': 'Profile name', 'data-act': 'profile-name' });
    const done = (text) => { profileMsg = text; askRemove = false; example = false; allHistory = false; render(); };
    const select = h('select', { 'aria-label': 'Profile', 'data-act': 'profile-pick', onchange: (e) => { profs.setActive(e.target.value); try { store.migrate(); } catch { /* history still loads */ } done(''); } },
      rows.map((p) => h('option', { value: p.id, selected: p.id === cur.id }, p.name)));
    const confirm = h('div', { class: 'pf-pconfirm', hidden: !askRemove },
      h('p', {}, h('b', {}, `Remove ${cur.name} and all its sessions from this device? This cannot be undone.`)),
      h('div', { class: 'pf-actions' },
        button('btn primary', 'Remove profile', () => done(profs.remove(cur.id) ? `Removed ${cur.name}.` : 'The profile could not be removed.'), { 'data-act': 'profile-remove-yes' }),
        button('btn', 'Keep it', () => done(''), { 'data-act': 'profile-remove-no' })));
    return h('section', { class: 'pf-sec pf-profiles', 'data-section': 'profiles' },
      h('div', { class: 'pf-actions' }, h('label', {}, 'Profile ', select),
        cur.id !== profs.DEFAULT_ID ? button('btn', 'Remove', () => { askRemove = true; render(); }, { 'data-act': 'profile-remove' }) : null),
      h('div', { class: 'pf-actions' }, name,
        button('btn', 'Add profile', () => { const id = profs.create(name.value); if (id) { profs.setActive(id); done(`Created ${name.value.trim()}. It starts empty.`); } else tellProfile(name.value ? 'That name is taken, or the limit of 12 profiles is reached.' : 'Type a name first.'); }, { 'data-act': 'profile-add' }),
        button('btn', 'Rename', () => { if (profs.rename(cur.id, name.value)) done(`Renamed to ${name.value.trim()}.`); else tellProfile(name.value ? 'That name is taken.' : 'Type the new name first.'); }, { 'data-act': 'profile-rename' })),
      confirm,
      profileMsg ? h('p', { class: 'pf-msg', role: 'status' }, profileMsg) : null,
      h('p', { class: 'pf-dim' }, 'Each profile has its own sessions, scorecard and drill reports. Settings, and the recordings list in the Shadow coach, are shared on this device.'));
  }
  function tellProfile(text) { profileMsg = text; render(); }

  const heading = () => [h('h1', {}, 'My progress'), h('p', { class: 'pf-dim' }, 'Your live drills and analysed videos in one place.'), profileBar()];

  function emptyState() {
    return [h('section', { class: 'pf-sec pf-empty', 'data-section': 'empty' },
      h('h2', {}, 'No sessions yet'),
      h('p', {}, 'Finish a drill in the Shadow coach with coaching set to Light or Better, or analyse a video in My swing. Each one is saved here, and after a few you can see what keeps coming back and what is getting better.'),
      h('div', { class: 'pf-actions' },
        link('btn primary', 'Open Shadow coach', '#/shadow'),
        link('btn', 'Open My swing', '#/analyse'),
        cardMod?.demoSessions ? button('btn', 'Show an example', () => { example = true; render(); }, { 'data-act': 'example' }) : null)),
    files(0)];
  }

  function render() {
    drop();
    const list = sessions();
    if (!list.length) { example = false; put(root, heading(), emptyState()); return; }
    let card = null;
    try { card = cardMod.buildScorecard(list, { now: Date.now() }); } catch (e) { console.warn('The scorecard is not available:', e); }
    const rows = card?.history ?? list.map((x) => ({ ...x, reps: x.strokes?.reduce((n, t) => n + t.reps, 0), judged: x.strokes?.reduce((n, t) => n + t.judged, 0) }));
    if (!card || card.empty) { put(root, heading(), banner(), card ? null : h('p', {}, 'The scorecard could not be worked out. Your sessions are listed below.'), history(rows), files(list.length)); return; }
    const t = card.totals;
    const part = (make) => { try { return make(); } catch (e) { console.warn('Part of the scorecard could not be shown:', e); return null; } };
    put(root, heading(), banner(),
      part(() => section('totals', null,
        h('dl', { class: 'pf-stats' }, [['Sessions', t.sessions], ['Reps', t.reps], ['Days trained', t.daysTrained], ['Last session', date(t.lastAt)]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v))))),
        h('p', { class: 'pf-dim' }, [`${t.live} live, ${t.video} video`, `${plural(t.judged, 'rep')} judged`, Math.round(t.minutes) ? `${Math.round(t.minutes)} minutes` : null, t.streakDays > 1 ? `${t.streakDays} days in a row` : null].filter(Boolean).join(' · ')))),
      part(() => overall(card, list)),
      part(() => focus(card, list)),
      part(() => areas(card, list)),
      part(() => recurring(card, list)),
      part(() => strengths(card, list)),
      part(() => charts(card)),
      part(() => strokes(card, list)),
      part(() => history(rows)),
      card.notes?.length ? section('notes', 'Good to know', h('ul', { class: 'pf-rows' }, card.notes.map((n) => h('li', {}, n)))) : null,
      files(list.length));
  }

  if (id) {
    let wanted = id;
    try { wanted = decodeURIComponent(id); } catch { /* keep it as typed */ }
    const found = sessions().find((x) => x.id === wanted);
    if (found) { detail(found); window.scrollTo(0, 0); panel.scrollTop = 0; return; }
  }
  render();
  if (scrollBack) { window.scrollTo(0, scrollBack); panel.scrollTop = scrollBack; scrollBack = 0; }
}
