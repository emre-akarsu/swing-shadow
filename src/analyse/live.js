// Live coaching for the Shadow coach: one short cue after each rep from the person's own tracked movement.
// Contract: docs/LIVE.md. No DOM. Frames are kept in a rolling buffer; each rep is judged on a copy resampled
// to 30 Hz, so the Light (about 12 fps) and Better (up to 30 fps) tiers go through the same maths.
import { L, angleAt, cameraView, cleanFrames, measure, median, quantile } from './analysis.js';
import { METRICS, RANGES, reliability } from './ranges.js';
import { deviation } from './report.js';

export const TIERS = {
  light: { model: 'lite', fps: 12, checks: ['timing', 'knee', 'finish', 'balance'] },
  better: { model: 'full', fps: 30, checks: ['timing', 'knee', 'finish', 'balance', 'turn', 'elbow', 'height', 'front', 'separation'] },
};

// Motions that can be judged: full swings only. Volleys, half volley and drop shot are too short for the swing
// detector, and the fw_* footwork drills have no swing to anchor a rep on.
const forehand = (turn, finish) => ({ type: 'forehand', turn, finish, checks: ['timing', 'knee', 'finish', 'balance', 'turn', 'elbow', 'height', 'front', 'separation'] });
const backhand = (type, turn, finish) => ({ ...forehand(turn, finish), type });
const SERVE = { type: 'serve', checks: ['timing', 'knee', 'elbow', 'height'] };
const MOTIONS = {
  forehand_topspin: forehand([60, 120], 85),
  approach_shot: forehand([45, 120], 80),
  topspin_lob: forehand([60, 120], 105),
  return_of_serve: forehand([45, 110], 75),
  backhand_one_handed: backhand('backhand', [70, 130], 100),
  backhand_two_handed: backhand('backhand2', [65, 120], 80),
  // a slice travels forward and finishes around shoulder height, so finish height is not judged
  backhand_slice: { type: 'backhand', turn: [65, 120], checks: ['timing', 'knee', 'balance', 'turn', 'elbow', 'height', 'front'] },
  serve_flat: SERVE, serve_slice: SERVE, serve_kick: SERVE,
  overhead_smash: { type: 'overhead', checks: ['timing', 'balance', 'elbow', 'height'] },
};

export function supports(motionId) { return Object.hasOwn(MOTIONS, motionId); }

const LABEL = {
  timing: 'Timing', knee: 'Knee bend', finish: 'Finish height', balance: 'Head stillness', turn: 'Shoulder turn',
  elbow: 'Elbow bend at contact', height: 'Contact height', front: 'Hand in front at contact', separation: 'Hip to shoulder separation',
};
const UNIT = { timing: 'ms', knee: 'deg', finish: '%', balance: '%', turn: 'deg', elbow: 'deg', height: '%', front: 'cm', separation: 'deg' };
const PRIORITY = { timing: 1, front: 0.95, knee: 0.85, turn: 0.82, finish: 0.75, height: 0.7, elbow: 0.68, balance: 0.6, separation: 0.4 };
// how far outside the range a value must be before it is called off (from a clear view; 1.6x when 'rough')
// Margins beyond the target range before a cue is given. Set from docs/LIVE_VALIDATION.md (4 forehands): the
// elbow moved 16 degrees when the full model ran at 12 instead of 30 frames a second, and the Light set-up
// (lite model, 12 fps) differed from the full model at 30 fps by up to 15 degrees at the knee (p90) and
// 133 ms in the time of the fastest wrist moment (p90).
const MARGIN = { timing: 0, knee: 12, finish: 15, balance: 1.5, turn: 15, elbow: 18, height: 15, front: 12, separation: 12 };
const LIGHT_MARGIN = { knee: 16, timing: 135 };
const CUES = {
  timing: ['You are early. Wait for the coach, then swing.', 'You are late. Start your swing with the coach.'],
  knee: ['Bend your knees more as you turn.', 'Stay a little taller so you can push up.'],
  finish: ['Finish higher, hand over your shoulder.', 'Let the finish settle around your shoulder.'],
  balance: ['', 'Keep your head still as you swing.'],
  turn: ['Turn your shoulders more before you swing.', 'Turn a little less so you can swing on time.'],
  elbow: ['Keep your elbow a little softer at contact.', 'Reach out more, with a longer arm at contact.'],
  height: ['Meet the ball higher, about waist height.', 'Meet the ball lower, about waist height.'],
  front: ['Hit further out in front of you.', 'Let the ball come a bit closer before you hit.'],
  separation: ['Lead with your hips, shoulders staying back.', 'Let your hips turn with your shoulders a bit more.'],
};
const OVERHEAD_CUES = {
  knee: ['Bend your knees more before you drive up.', 'Bend a little less and drive up in one motion.'],
  elbow: CUES.elbow,
  height: ['Reach up higher to meet the ball.', 'Meet the ball just below full stretch.'],
};
const SETUP_TEXT = {
  nobody: 'I cannot see you. Stand where your whole body shows.',
  feet: 'Step back until your feet are in the picture.',
  too_small: 'Come closer so you fill more of the picture.',
  cut_off: 'Move to the middle so your whole body is in the picture.',
  unsure: 'I cannot see you clearly. Try better light and a plain background.',
};

const BUFFER = 12, GRID = 30, MIN_HEIGHT = 0.22, SWING_SPEED = 0.8, SWING_TRAVEL = 0.2, VIS = 0.5;
const DEG = 180 / Math.PI;
const TORSO = [L.lShoulder, L.rShoulder, L.lHip, L.rHip];

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z ?? 0) - (b.z ?? 0) });
const len = (a) => Math.hypot(a.x, a.y, a.z ?? 0);
const wrap = (d) => ((d + 540) % 360) - 180;
const compact = (list) => list?.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0, v: p.visibility ?? p.v ?? 1 })) ?? null;

// same convention as facingDeg in analysis.js: 0 = toward the camera
function facing(wl, a, b) {
  const d = sub(wl[a], wl[b]);
  return Math.atan2(d.z, d.x) * DEG;
}
function meanAngle(list) {
  if (!list.length) return NaN;
  let s = 0, c = 0;
  for (const a of list) { s += Math.sin(a / DEG); c += Math.cos(a / DEG); }
  return Math.atan2(s, c) * DEG;
}

// standing height in pixels from a cleaned (pixel) skeleton: trunk + thigh + shank, as in analysis.js
function sizePx(lm) {
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  return (d(mid(lm[11], lm[12]), mid(lm[23], lm[24])) + (d(lm[23], lm[25]) + d(lm[24], lm[26]) + d(lm[25], lm[27]) + d(lm[26], lm[28])) / 2) / 0.78;
}
function worldSize(w) {
  const s = (a, b) => len(sub(w[a], w[b]));
  return (len(sub(mid(w[11], w[12]), mid(w[23], w[24]))) + (s(23, 25) + s(24, 26) + s(25, 27) + s(26, 28)) / 2) / 0.78;
}

/** Problem with the picture over a set of raw frames, or null. */
function setupProblem(frames) {
  const found = frames.filter((f) => f.lm);
  if (!found.length || found.length < frames.length * 0.4) return 'nobody';
  const most = (test) => found.filter(test).length > found.length / 2;
  if (most((f) => [27, 28].some((i) => f.lm[i].v <= VIS || f.lm[i].y > 1.01))) return 'feet';
  const height = median(found.map((f) => sizePx(f.lm.map((p) => ({ x: p.x * f.width, y: p.y * f.height }))) / f.height));
  if (height < MIN_HEIGHT) return 'too_small';
  if (most((f) => [0, ...TORSO, 27, 28].some((i) => f.lm[i].x < 0 || f.lm[i].x > 1 || f.lm[i].y < 0))) return 'cut_off';
  if (most((f) => TORSO.some((i) => f.lm[i].v <= VIS))) return 'unsure';
  return null;
}

/** Linear resampling to GRID Hz; holes longer than 0.34 s stay empty. */
function resample(raw) {
  if (raw.length < 2) return raw;
  const out = [], from = raw[0].t, to = raw.at(-1).t;
  let j = 0;
  for (let k = 0; from + k / GRID <= to + 1e-6; k++) {
    const t = from + k / GRID;
    while (j < raw.length - 2 && raw[j + 1].t <= t) j++;
    const a = raw[j], b = raw[j + 1], u = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t)));
    const near = u < 0.5 ? a : b;
    let lm = near.lm, wl = near.wl;
    if (a.lm && b.lm && a.wl && b.wl && b.t - a.t <= 0.34) {
      const lerp = (p, q) => p.map((m, i) => ({ x: m.x + (q[i].x - m.x) * u, y: m.y + (q[i].y - m.y) * u, z: m.z + (q[i].z - m.z) * u, v: u < 1e-3 ? m.v : u > 0.999 ? q[i].v : Math.min(m.v, q[i].v) }));
      lm = lerp(a.lm, b.lm);
      wl = lerp(a.wl, b.wl);
    }
    out.push({ t, lm, wl });
  }
  return out;
}

export function createLiveCoach({ tier = 'light', motion, hand = 'right', speed = 1 } = {}) {
  if (!TIERS[tier]) throw new Error('Unknown tier: ' + tier);
  const spec = MOTIONS[motion];
  const pace = Math.max(0.1, Math.min(1, speed || 1));
  const factor = 1 / pace; // analysis.js "slowmo": times slower than life
  const keep = Math.max(BUFFER, 4 * factor + 4); // a quarter-speed rep needs more than 12 s
  const dom = hand === 'left' ? { s: 11, e: 13, w: 15, k: [23, 25, 27] } : { s: 12, e: 14, w: 16, k: [24, 26, 28] };
  const overhead = spec?.type === 'serve' || spec?.type === 'overhead';
  let buffer = [], history = [];

  const setup = () => {
    const last = buffer.at(-1)?.t;
    const problem = setupProblem(buffer.filter((f) => last - f.t <= 1));
    return { ok: !problem, problem, text: problem ? SETUP_TEXT[problem] : 'Good. I can see you.' };
  };

  /** Life-equivalent hip-relative speed of the hitting wrist, in body heights a second. NaN when not seen. */
  function wristSpeed(frames, px, world) {
    const half = Math.max(1, Math.round(Math.min(0.25, 0.07 * factor) * GRID));
    const rel = (f) => sub(f.lm[dom.w], mid(f.lm[23], f.lm[24]));
    const raw = frames.map((_, i) => {
      const a = frames[Math.max(0, i - half)], b = frames[Math.min(frames.length - 1, i + half)];
      if (!a.lm || !b.lm || !(b.t > a.t) || a.lm[dom.w].v <= VIS || b.lm[dom.w].v <= VIS) return NaN;
      const ra = rel(a), rb = rel(b), dt = (b.t - a.t) * pace;
      return Math.max(Math.hypot(rb.x - ra.x, rb.y - ra.y) / px[i] / dt, (0.7 * len(sub(b.wl[dom.w], a.wl[dom.w]))) / world / dt);
    });
    return raw.map((v, i) => {
      const p = Number.isFinite(raw[i - 1]) ? raw[i - 1] : v, n = Number.isFinite(raw[i + 1]) ? raw[i + 1] : v;
      return (2 * v + p + n) / 4;
    });
  }

  function prepare() {
    if (buffer.length < 4) return null;
    const { width, height } = buffer.at(-1);
    const { frames } = cleanFrames(resample(buffer), width, height);
    const seen = frames.filter((f) => f.lm);
    if (seen.length < 4) return null;
    const size = quantile(seen.map((f) => sizePx(f.lm)), 0.75);
    const world = quantile(seen.map((f) => worldSize(f.wl)), 0.6) || 1.7;
    const px = frames.map(() => size);
    return { frames, px, world, speed: wristSpeed(frames, px, world) };
  }

  /** Direction the person faces when standing ready (taken as the direction of the net). */
  function neutral(data, start) {
    const quiet = (f, i) => f.wl && !(data.speed[i] > 0.4);
    let set = data.frames.filter((f, i) => quiet(f, i) && (start == null || (f.t >= start - 1.5 * factor && f.t <= start + 0.1)));
    if (set.length < 8) set = data.frames.filter(quiet);
    if (!set.length) set = data.frames.filter((f) => f.wl);
    return meanAngle(set.map((f) => facing(f.wl, 11, 12)));
  }

  function view() {
    const data = prepare();
    const v = data ? cameraView(neutral(data)) : 'unknown';
    return v === 'side' || v === 'behind' || v === 'front' ? v : null;
  }

  const target = (id) => {
    const set = RANGES[spec.type];
    const both = (key, scale = 1) => (set[key] ? [set[key].lo * scale, set[key].hi * scale] : null);
    if (id === 'timing') { const tol = Math.round(180 * factor); return [-tol, tol]; }
    if (id === 'knee') return both(spec.type === 'serve' ? 'trophyKnee' : 'kneeLoad');
    if (id === 'finish') return [spec.finish, 220];
    if (id === 'balance') return both('head', 100);
    if (id === 'turn') return spec.turn;
    if (id === 'elbow') return both('elbow');
    if (id === 'height') return both(overhead ? 'contactHeight' : 'contactRel', 100).map(Math.round);
    if (id === 'front') return both('front', 100);
    return both('separation');
  };
  const metricId = (id) => ({
    knee: spec.type === 'serve' ? 'trophyKnee' : 'kneeLoad', finish: 'contactRel', balance: 'head', turn: 'separation',
    elbow: 'elbow', height: overhead ? 'contactHeight' : 'contactRel', front: 'front', separation: 'separation',
  })[id];

  const jointsFor = (id) => {
    const kneeSides = spec.type === 'forehand' ? dom.k : [23, 24, 25, 26, 27, 28];
    return {
      timing: [dom.w], knee: kneeSides, finish: [dom.e, dom.w], balance: [0], turn: [11, 12], elbow: [dom.s, dom.e, dom.w],
      height: [dom.w], front: [dom.w], separation: TORSO,
    }[id] ?? [];
  };
  // what must be seen, and when (life-time seconds around the person's contact)
  const needs = (id) => ({
    knee: [-1, -0.05, jointsFor('knee').concat(spec.type === 'forehand' ? [] : [23, 25, 27])],
    finish: [0.05, 0.6, [dom.w, ...TORSO]],
    balance: [-0.1, 0.15, [0]],
    turn: [-1, -0.05, TORSO],
    separation: [-1, -0.05, TORSO],
    elbow: [-0.07, 0.07, [dom.s, dom.e, dom.w]],
    height: [-0.07, 0.07, overhead ? [dom.w, 27, 28] : [dom.w, ...TORSO]],
    front: [-0.07, 0.07, [dom.w, 23, 24]],
  })[id];

  function seenEnough(frames, t, [from, to, joints]) {
    const a = t + from * factor, b = t + to * factor;
    let n = 0, ok = 0;
    for (const f of frames) {
      if (f.t < a || f.t > b) continue;
      n++;
      if (f.lm && joints.every((j) => f.lm[j].v > VIS)) ok++;
    }
    const expected = Math.max(1, Math.floor((b - a) * GRID));
    return ok >= Math.max(1, 0.7 * Math.max(n, expected * 0.8));
  }

  /** The person's swing inside the coach's rep, or why there is none. */
  function findSwing(data, { start, contact, end }) {
    const { frames, speed: v, px, world } = data;
    const from = (start ?? contact - factor) - 0.2 * factor, to = (end ?? contact + factor) + 0.4 * factor;
    let c = -1, n = 0, hidden = 0;
    for (let i = 0; i < frames.length; i++) {
      if (frames[i].t < from || frames[i].t > to) continue;
      n++;
      if (!Number.isFinite(v[i])) { hidden++; continue; }
      if (c < 0 || v[i] > v[c]) c = i;
    }
    if (!n || hidden > n * 0.5) return { c: -1, blind: true };
    if (c < 0 || v[c] < SWING_SPEED) return { c: -1 };
    const pts = [], wpts = [];
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      if (!f.lm || f.lm[dom.w].v <= VIS || Math.abs(f.t - frames[c].t) > 0.5 * factor) continue;
      const r = sub(f.lm[dom.w], mid(f.lm[23], f.lm[24]));
      pts.push({ x: r.x / px[i], y: r.y / px[i], z: 0 });
      wpts.push({ x: f.wl[dom.w].x / world, y: f.wl[dom.w].y / world, z: f.wl[dom.w].z / world });
    }
    const extent = (list) => len({ x: span(list, 'x'), y: span(list, 'y'), z: span(list, 'z') });
    if (Math.max(extent(pts), extent(wpts)) < SWING_TRAVEL) return { c: -1 };
    // serve and smash: contact is where the hand is highest, just before the fastest moment
    if (overhead) {
      const peak = frames[c].t;
      frames.forEach((f, i) => {
        if (f.lm && f.lm[dom.w].v > VIS && f.t >= peak - 0.2 * factor && f.t <= peak + 0.05 * factor && f.lm[dom.w].y < frames[c].lm[dom.w].y) c = i;
      });
    }
    return { c };
  }
  const span = (list, k) => (list.length ? Math.max(...list.map((p) => p[k])) - Math.min(...list.map((p) => p[k])) : 0);

  function values(data, c, netDeg) {
    const { frames, px, world } = data;
    const m = measure(frames, data.speed, c, spec.type === 'backhand2' ? 'backhand' : spec.type, { scale: { px, world }, hand, factor, netDeg }).values;
    const t = frames[c].t;
    const win = (a, b) => frames.filter((f) => f.lm && f.t >= t + a * factor && f.t <= t + b * factor);
    return {
      knee: spec.type === 'serve' ? m.trophyKnee : m.kneeLoad,
      finish: quantile(win(0, 0.7).filter((f) => f.lm[dom.w].v > VIS).map((f) => {
        const hip = mid(f.lm[23], f.lm[24]), sh = mid(f.lm[11], f.lm[12]);
        return ((hip.y - f.lm[dom.w].y) / Math.max(1, hip.y - sh.y)) * 100;
      }), 0.95),
      balance: m.head * 100,
      turn: quantile(win(-1, -0.05).map((f) => Math.abs(wrap(facing(f.wl, 11, 12) - netDeg))), 0.9),
      elbow: m.elbow,
      height: (overhead ? m.contactHeight : m.contactRel) * 100,
      front: m.front * 100,
      separation: m.separation,
    };
  }

  function judge(id, value, rel) {
    const [lo, hi] = target(id), off = { id, label: LABEL[id], value: Math.round(value * 10) / 10, unit: UNIT[id], target: [lo, hi] };
    const margin = (tier === 'light' && LIGHT_MARGIN[id] !== undefined ? LIGHT_MARGIN[id] : MARGIN[id]) * (rel === 'rough' ? 1.6 : 1);
    if (value >= lo - margin && value <= hi + margin) {
      const inside = value >= lo && value <= hi;
      return { ...off, state: 'good', why: inside ? 'Inside the target.' : 'Close enough to the target.', cue: '' };
    }
    const high = value > hi ? 1 : 0;
    const cue = (overhead && OVERHEAD_CUES[id]?.[high]) || CUES[id][high];
    return { ...off, state: 'off', why: `${LABEL[id]} is ${high ? 'above' : 'below'} the target.`, cue };
  }
  const unjudged = (id, why) => ({ id, label: LABEL[id], value: null, unit: UNIT[id], target: target(id), state: 'not_judged', why, cue: '' });

  function size(f) { // how far outside, in units of the metric's usual spread
    const scale = f.id === 'timing' ? 150 * factor : f.id === 'turn' ? 15 : f.id === 'finish' ? 25 : f.id === 'balance' ? 2
      : METRICS[metricId(f.id)].scale * (f.unit === 'cm' || f.unit === '%' ? 100 : 1);
    return Math.min(2.5, Math.abs(deviation(f.value, { lo: f.target[0], hi: f.target[1] }, scale)));
  }

  function rep(times) {
    const { start = times.contact - factor, contact, end = times.contact + factor } = times;
    const during = buffer.filter((f) => f.t >= start && f.t <= end);
    const problem = spec ? setupProblem(during) : null;
    const result = { judged: false, swung: false, timingMs: null, findings: [], cue: '', focus: null, joints: [] };
    const done = () => { history.push(result); return result; };
    if (!spec) { result.cue = 'I cannot coach this drill yet.'; return done(); }
    if (problem) { result.cue = SETUP_TEXT[problem]; return done(); }
    const data = prepare();
    if (!data) { result.cue = SETUP_TEXT.nobody; return done(); }
    result.judged = true;
    const ids = spec.checks.filter((id) => TIERS[tier].checks.includes(id));
    const swing = findSwing(data, { start, contact, end });
    if (swing.c < 0) {
      const why = swing.blind ? 'The hitting arm was not clearly seen.' : 'No swing was seen.';
      result.findings = ids.map((id) => unjudged(id, why));
      result.cue = swing.blind ? 'I could not see your hitting arm. Turn so it shows.' : 'I did not see a swing. Swing along with the coach.';
      return done();
    }
    result.swung = true;
    const t = data.frames[swing.c].t;
    result.timingMs = Math.round((t - contact) * 1000);
    const netDeg = neutral(data, start), seenFrom = cameraView(netDeg);
    const v = values(data, swing.c, netDeg);
    result.findings = ids.map((id) => {
      if (id === 'timing') return judge(id, result.timingMs, 'good');
      const rel = reliability(metricId(id), seenFrom);
      if (rel === 'unreliable') return unjudged(id, 'Cannot be judged from this camera angle.');
      if (!seenEnough(data.frames, t, needs(id))) return unjudged(id, 'The joints it needs were not clearly seen.');
      return Number.isFinite(v[id]) ? judge(id, v[id], rel) : unjudged(id, 'Could not be measured.');
    });
    const rank = (f) => size(f) * PRIORITY[f.id];
    const worst = result.findings.filter((f) => f.state === 'off').sort((a, b) => rank(b) - rank(a))[0];
    if (worst) {
      result.focus = worst.id;
      result.cue = worst.cue;
      result.joints = jointsFor(worst.id);
    } else {
      result.cue = result.findings.some((f) => f.state === 'good' && f.id !== 'timing') ? 'Good. Same again.'
        : result.findings.some((f) => f.state === 'good') ? 'Good timing. Same again.' : 'Swing seen. I cannot judge more from this view.';
    }
    return done();
  }

  function summary() {
    const off = new Map(), weight = new Map(), skipped = new Map(), judged = new Set();
    for (const r of history) {
      for (const f of r.findings) {
        if (f.state === 'not_judged') { skipped.set(f.id, f.label); continue; }
        judged.add(f.id);
        if (f.state !== 'off') continue;
        const item = off.get(f.id) ?? { id: f.id, label: f.label, count: 0, cue: f.cue };
        item.count++;
        weight.set(f.id, (weight.get(f.id) ?? 0) + size(f) * PRIORITY[f.id]); // ties: same order as the rep cue
        item.cue = f.cue;
        off.set(f.id, item);
      }
    }
    const worst = [...off.values()].sort((a, b) => b.count - a.count || weight.get(b.id) - weight.get(a.id));
    const notJudged = [...skipped].filter(([id]) => !judged.has(id)).map(([, label]) => label);
    const reps = history.length, swung = history.filter((r) => r.swung).length, unseen = history.filter((r) => !r.judged).length;
    const parts = [`${reps} ${reps === 1 ? 'rep' : 'reps'}, ${swung} with a swing.`];
    if (unseen) parts.push(`${unseen} not judged because of the camera setup.`);
    if (worst.length) parts.push(`Work on ${worst[0].label.toLowerCase()} (off in ${worst[0].count} of ${reps}).`);
    else if (judged.size) parts.push('Nothing stood out in what I could judge.');
    if (notJudged.length) parts.push(`Not judged: ${notJudged.join(', ').toLowerCase()}.`);
    return { reps, swung, text: parts.join(' '), worst, notJudged };
  }

  return {
    push({ t, lm, wl, width, height }) {
      const last = buffer.at(-1)?.t;
      if (!Number.isFinite(t) || t <= last) return;
      const ok = lm?.length >= 33 && wl?.length >= 33;
      buffer.push({ t, lm: ok ? compact(lm) : null, wl: ok ? compact(wl) : null, width, height });
      let n = 0;
      while (t - buffer[n].t > keep) n++;
      if (n) buffer = buffer.slice(n);
    },
    setup,
    view,
    rep,
    summary,
    reset() { buffer = []; history = []; },
  };
}
