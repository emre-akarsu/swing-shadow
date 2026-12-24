// The drill report screen of the Shadow coach (docs/REPORT.md): one routine's recording, the saved list on this
// device, and the report itself. The numbers come from analyse/live-report.js, loaded only when needed.
import { h, put, pretty } from './dom.js';
import { clipSection, recordingsList } from './clip-view.js';
import { storage as profileStorage } from '../profile/profiles.js';

const KEY = 'swingatlas.reports';
const MAX = 30;

let engine = null;
/** The report engine, or null when it cannot be loaded (the plain end screen then stays). */
export function loadReportEngine() {
  engine ??= import('../analyse/live-report.js').catch((e) => { engine = null; console.warn('The drill report is not available:', e); return null; });
  return engine;
}

/** One routine being recorded. Calls made before the engine has arrived are kept and passed on in order. */
export function createRecording(meta) {
  let recorder = null, failed = false, waiting = [];
  const pass = (name, arg) => {
    try { recorder[name](arg); } catch (e) { console.warn(`Drill report: ${name} failed:`, e); }
  };
  const ready = loadReportEngine().then((m) => {
    try { recorder = m?.createRecorder(meta) ?? null; } catch (e) { console.warn('Drill report could not start:', e); }
    failed = !recorder;
    if (recorder) for (const [name, arg] of waiting) pass(name, arg);
    waiting = [];
  });
  const call = (name, arg) => { if (recorder) pass(name, arg); else if (!failed) waiting.push([name, arg]); };
  return {
    startSet: (set) => call('startSet', set),
    addRep: (rep) => call('addRep', rep),
    note: (facts) => call('note', facts),
    async finish(end) {
      await ready;
      try { return recorder?.finish(end) ?? null; } catch (e) { console.warn('Drill report failed:', e); return null; }
    },
  };
}

// ---------------------------------------------------------------- saved reports, newest first
export function loadReports() {
  try {
    const list = JSON.parse((profileStorage() ?? localStorage).getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((r) => r && typeof r === 'object' && r.id && r.routine) : [];
  } catch { return []; }
}
function store(list) {
  // a full store: give up the oldest reports until the rest fits
  for (let n = Math.min(list.length, MAX); n >= 0; n--) {
    try { (profileStorage() ?? localStorage).setItem(KEY, JSON.stringify(list.slice(0, n))); return n > 0 || !list.length; } catch { /* try fewer */ }
  }
  return false;
}
export const saveReport = (report) => store([report, ...loadReports().filter((r) => r.id !== report.id)]);
export const deleteReport = (id) => store(loadReports().filter((r) => r.id !== id));

// ---------------------------------------------------------------- words
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? (Math.abs(v) < 10 ? Math.round(v * 10) / 10 : Math.round(v)) : null);
function measure(v, unit) {
  const n = num(v);
  if (n === null) return '–';
  return unit === 'deg' ? `${n}°` : unit === '%' ? `${n}%` : unit ? `${n} ${unit}` : String(n);
}
function range([lo, hi] = [], unit) {
  const a = num(lo), b = num(hi);
  if (a !== null && b !== null) return `${a} to ${measure(b, unit)}`;
  if (a !== null) return `at least ${measure(a, unit)}`;
  return b !== null ? `up to ${measure(b, unit)}` : '–';
}
const clockText = (s) => { const n = Math.max(0, Math.round(s || 0)); return n < 60 ? `${n} s` : `${Math.floor(n / 60)} min ${n % 60} s`; };
function when(t) {
  const d = new Date(t ?? NaN);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
const REASONS = {
  paused: 'Not judged: the drill was paused or the speed changed.',
  setup: 'Not judged: the camera setup was not right.',
  unsupported: 'Not judged: no coaching for this movement yet.',
  no_tracking: 'Not judged: body tracking was not running.',
};
const PROBLEMS = { nobody: 'No one in the picture', feet: 'Feet not in view', too_small: 'Too far from the camera', cut_off: 'Body cut off by the edge', unsure: 'Joints not clear' };
const TREND = { better: 'getting better', worse: 'getting worse', steady: 'holding level' };
const SPREAD = { steady: 'consistent', mixed: 'mixed', 'all over': 'all over' };
const DOTS = [['good', 'Good'], ['off', 'To fix'], ['grey', 'Not judged'], ['hollow', 'No swing']];
const dotOf = (r) => (r.judged === false ? 'grey' : !r.swung ? 'hollow' : r.state === 'good' ? 'good' : r.state === 'off' ? 'off' : 'grey');
function repText(r) {
  if (r.cue) return r.cue;
  if (r.reason) return REASONS[r.reason] ?? r.reason;
  return !r.judged ? 'Not judged.' : !r.swung ? 'No swing seen.' : r.state === 'good' ? 'Good.' : 'No cue for this rep.';
}
const plainText = (r) => [r.headline, r.why, `${r.routine?.title ?? ''} ${when(r.startedAt)}`.trim()].filter(Boolean).join('\n');

// ---------------------------------------------------------------- the screen
/**
 * @param {object} o  host: element the screen covers; setName(motion); routineExists(id); onOpen(); onClose();
 *                    onAgain(report); onNext(next)
 */
export function createReportView({ host, setName = pretty, routineExists = () => true, onOpen, onClose, onAgain, onNext }) {
  const body = h('div', { class: 'rp-body' });
  const foot = h('div', { class: 'rp-foot' });
  const el = h('section', { class: 'rp', role: 'dialog', 'aria-label': 'Drill report', hidden: true }, body, foot);
  host.append(el);
  const button = (cls, label, onclick, attrs) => h('button', { type: 'button', class: cls, onclick, ...attrs }, label);
  const section = (id, title, ...kids) => h('section', { class: `rp-sec rp-${id}`, 'data-section': id }, title ? h('h3', {}, title) : null, kids);

  function open() {
    const was = !el.hidden;
    el.hidden = false;
    if (!was) onOpen?.();
    body.scrollTop = 0;
  }
  function close() {
    if (el.hidden) return;
    el.hidden = true;
    put(body);
    put(foot);
    onClose?.();
  }

  function fix(r) {
    const f = r.mainFix;
    if (!f) return section('fix', 'Main thing to fix', h('p', {}, 'No fault came up often enough to single out.'));
    const [lo, hi] = f.target ?? [];
    const known = [num(lo), num(hi), num(f.typical)].filter((v) => v !== null);
    let bar = null;
    if (num(f.typical) !== null && known.length > 1) {
      const min = Math.min(...known), max = Math.max(...known);
      const pad = (max - min) * 0.25 || Math.abs(max) * 0.25 || 1;
      const from = min - pad, span = max - min + 2 * pad;
      const at = (v) => Math.round(((v - from) / span) * 1000) / 10;
      const a = num(lo) === null ? 0 : at(lo), b = num(hi) === null ? 100 : at(hi);
      bar = h('div', { class: 'rp-bar', role: 'img', 'aria-label': `Typical ${measure(f.typical, f.unit)}, target ${range(f.target, f.unit)}` },
        h('i', { class: 'rp-band', style: `left:${a}%;width:${Math.max(1, b - a)}%` }),
        h('i', { class: 'rp-mark', style: `left:${at(f.typical)}%` }));
    }
    return section('fix', 'Main thing to fix',
      h('p', { class: 'rp-cue' }, f.cue || f.label),
      h('p', { class: 'rp-dim' }, `${f.label}: off in ${f.count} of ${f.of} reps.`),
      bar,
      h('p', { class: 'rp-values' }, h('span', {}, 'You, typically ', h('b', {}, measure(f.typical, f.unit))), h('span', {}, 'Target ', h('b', {}, range(f.target, f.unit)))));
  }

  const well = (r) => section('well', 'What went well', r.strengths?.length
    ? h('ul', {}, r.strengths.map((s) => h('li', {}, h('b', {}, s.label), ` good in ${s.count} of ${s.of} reps`)))
    : h('p', { class: 'rp-dim' }, 'Nothing was good often enough to list yet. Keep going.'));

  function reps(r) {
    const sets = (r.sets ?? []).filter((s) => s.reps?.length);
    if (!sets.length) return section('reps', 'Rep by rep', h('p', { class: 'rp-dim' }, 'No reps were recorded.'));
    return section('reps', 'Rep by rep',
      h('p', { class: 'rp-key' }, DOTS.map(([k, t]) => h('span', {}, h('i', { class: `rp-dot ${k}` }), t))),
      sets.map((s, i) => {
        const line = h('p', { class: 'rp-repcue', 'aria-live': 'polite' }, 'Tap a dot to read the cue for that rep.');
        const dots = s.reps.map((rep, n) => {
          const kind = dotOf(rep);
          const b = button('rp-rep', h('i', { class: `rp-dot ${kind}` }), () => {
            for (const d of dots) d.setAttribute('aria-pressed', String(d === b));
            line.textContent = `Rep ${n + 1}: ${repText(rep)}`;
          }, { 'data-kind': kind, 'aria-pressed': 'false', 'aria-label': `Rep ${n + 1}: ${DOTS.find(([k]) => k === kind)[1]}` });
          return b;
        });
        const about = [`Set ${Number.isFinite(s.index) ? s.index + 1 : i + 1}`, s.motion ? setName(s.motion) : null, s.speed ? `${s.speed}×` : null].filter(Boolean).join(' · ');
        return h('div', { class: 'rp-set' }, h('h4', {}, about), s.summary ? h('p', { class: 'rp-dim' }, s.summary) : null, h('div', { class: 'rp-dots' }, dots), line);
      }));
  }

  function checks(r) {
    const list = r.checks ?? [];
    if (!list.length) return section('checks', 'Checks', h('p', { class: 'rp-dim' }, 'No checks were judged.'));
    return section('checks', 'Checks', h('table', {},
      h('thead', {}, h('tr', {}, ['Check', 'Typical', 'Good', 'Pattern'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, list.map((c) => h('tr', {},
        h('th', { scope: 'row' }, c.label, h('small', {}, `target ${range(c.target, c.unit)}`)),
        h('td', {}, c.judged ? measure(c.mean, c.unit) : '–'),
        h('td', {}, c.judged ? `${c.good} of ${c.judged}` : 'not judged'),
        h('td', {}, c.consistency ? (SPREAD[c.consistency] ?? c.consistency) : c.judged ? 'too few reps' : '–', c.trend ? h('small', {}, TREND[c.trend] ?? c.trend) : null))))));
  }

  function timing(r) {
    const t = r.timing;
    if (!t?.judged) return section('timing', 'Timing', h('p', { class: 'rp-dim' }, 'Timing was not judged.'));
    const mean = num(t.meanMs);
    return section('timing', 'Timing',
      h('p', {}, `${t.onTime} on time, ${t.early} early, ${t.late} late, of ${t.judged} swings.`),
      mean === null ? null : h('p', { class: 'rp-dim' }, [
        Math.round(mean) === 0 ? 'Typically right with the coach.' : `Typically ${Math.abs(Math.round(mean))} ms ${mean > 0 ? 'after' : 'before'} the coach.`,
        num(t.spreadMs) === null ? '' : `Varies by about ${Math.round(t.spreadMs)} ms.`].join(' ').trim()));
  }

  const notJudged = (r) => section('notjudged', 'Not judged', r.notJudged?.length
    ? h('ul', {}, r.notJudged.map((n) => h('li', {}, h('b', {}, n.label), n.why ? `: ${n.why}` : '')))
    : h('p', { class: 'rp-dim' }, 'Everything this option checks was judged.'));

  function tracking(r) {
    const t = r.tracking ?? {};
    const problems = Object.entries(t.setupProblems ?? {}).filter(([, s]) => s >= 1);
    const camera = num(t.cameraSeconds) === null ? null : t.cameraSeconds;
    const lost = problems.reduce((n, [, s]) => n + s, 0);
    const facts = [
      ['Option', r.tier === 'better' ? 'Better' : r.tier === 'light' ? 'Light' : pretty(r.tier)],
      ['Frames a second', num(t.fps) ? String(Math.round(t.fps) || 'under 1') : 'not measured'],
      camera === null ? null : ['Time in view', `${clockText(camera - lost)} of ${clockText(camera)}`],
      ...problems.map(([k, s]) => [PROBLEMS[k] ?? pretty(k), clockText(s)]),
    ].filter(Boolean);
    return section('tracking', 'Tracking', h('dl', {}, facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))));
  }

  const nextStep = (r) => (r.next && (r.next.kind !== 'routine' || routineExists(r.next.id))
    ? section('next', 'Next step', r.next.why ? h('p', {}, r.next.why) : null,
      button('btn rp-next', `${r.next.kind === 'routine' ? 'Start' : 'Open'}: ${r.next.title}`, () => onNext(r.next), { 'data-act': 'next-step' }))
    : null);

  async function copy(r, box) {
    let text = null;
    try { text = (await loadReportEngine())?.toText(r); } catch (e) { console.warn('Drill report text failed:', e); }
    text ||= plainText(r);
    try {
      await navigator.clipboard.writeText(text);
      put(box, h('p', { class: 'rp-said' }, 'Copied.'));
    } catch {
      const area = h('textarea', { class: 'field', rows: 6, readonly: true, 'aria-label': 'Report as text' });
      area.value = text;
      put(box, h('p', { class: 'rp-said' }, 'Copying is not allowed here. Select the text below and copy it.'), area);
      area.select();
    }
    box.scrollIntoView({ block: 'nearest' });
  }

  /** Show one report. `saved` adds the way back to the list; `kept` false says it could not be stored. */
  function show(r, { saved = false, kept = true } = {}) {
    const ok = r.state === 'ok';
    const copyBox = h('div', { class: 'rp-copybox', 'aria-live': 'polite' });
    open();
    el.dataset.view = 'report';
    el.dataset.state = r.state;
    put(body, h('div', { class: 'rp-page' },
      h('header', { class: 'rp-sec rp-head', 'data-section': 'head' },
        h('p', { class: 'rp-when' }, [r.routine?.title, when(r.startedAt), r.completed === false ? 'stopped early' : null].filter(Boolean).join(' · ')),
        h('h2', { tabindex: -1 }, r.headline || 'Drill report')),
      kept ? null : h('p', { class: 'rp-why' }, 'This report could not be saved on this device. Copy it to keep it.'),
      clipSection({ reportId: r.id, clipId: r.clipId, cls: 'rp-sec rp-clip' }),
      !ok ? section('why', r.state === 'no_reps' ? 'No reps yet' : 'Why nothing was judged', h('p', {}, r.why || 'No rep could be judged.')) : null,
      ok ? [fix(r), well(r)] : null,
      ok || r.state === 'nothing_judged' ? reps(r) : null,
      ok ? [checks(r), timing(r)] : null,
      r.notJudged?.length || ok ? notJudged(r) : null,
      tracking(r),
      nextStep(r),
      copyBox));
    put(foot,
      saved ? button('btn', 'All reports', () => showList(), { 'data-act': 'all' }) : null,
      r.routine?.id && routineExists(r.routine.id) ? button('btn', 'Do it again', () => onAgain(r), { 'data-act': 'again' }) : null,
      button('btn', 'Copy report', () => copy(r, copyBox), { 'data-act': 'copy' }),
      button('btn primary', 'Done', close, { 'data-act': 'done' }));
    body.querySelector('h2').focus({ preventScroll: true });
  }

  function showList() {
    const list = loadReports();
    open();
    el.dataset.view = 'list';
    delete el.dataset.state;
    const row = (r) => {
      let armed = 0;
      const del = button('btn rp-del', 'Delete', () => {
        // a second press within a few seconds: one slip must not lose a report
        if (!armed) {
          del.textContent = 'Really delete?';
          armed = setTimeout(() => { armed = 0; del.textContent = 'Delete'; }, 4000);
          return;
        }
        clearTimeout(armed);
        deleteReport(r.id);
        showList();
      }, { 'data-act': 'delete' });
      return h('li', { 'data-report': r.id },
        button('rp-open-one', [h('small', {}, [when(r.startedAt), r.routine?.title].filter(Boolean).join(' · ')), h('strong', {}, r.headline || 'Drill report')],
          () => show(r, { saved: true }), { 'data-act': 'open' }),
        del);
    };
    put(body, h('div', { class: 'rp-page' },
      h('header', { class: 'rp-sec rp-head' }, h('h2', { tabindex: -1 }, 'Saved reports'), h('p', { class: 'rp-dim' }, `Kept on this device only, newest first, up to ${MAX}.`)),
      list.length ? h('ul', { class: 'rp-list' }, list.map(row))
        : h('p', {}, 'No reports yet. Turn coaching on in Coach settings and finish a routine.')));
    put(foot, button('btn primary', 'Done', close, { 'data-act': 'done' }));
    body.querySelector('h2').focus({ preventScroll: true });
  }

  /** The drill recordings kept on this device. */
  function showRecordings() {
    open();
    el.dataset.view = 'clips';
    delete el.dataset.state;
    put(body, h('div', { class: 'rp-page' },
      h('header', { class: 'rp-sec rp-head' }, h('h2', { tabindex: -1 }, 'Recordings'), h('p', { class: 'rp-dim' }, 'Kept on this device only. Nothing is uploaded.')),
      recordingsList()));
    put(foot, button('btn primary', 'Done', close, { 'data-act': 'done' }));
    body.querySelector('h2').focus({ preventScroll: true });
  }

  return { el, show, showList, showRecordings, close, get isOpen() { return !el.hidden; } };
}
