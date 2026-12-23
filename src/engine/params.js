// Parameterised stroke: sliders that reshape a motion definition. applyParams(def, values, rig) returns a
// new def (the input is never changed). Key times are remapped for the timing sliders, everything else is
// applied by def.adjust while the engine samples each channel. Scaling is relative to the stroke's own
// ready pose or contact pose, so the default value of every slider is the authored stroke.
import { compileStroke } from './motion.js';

export const GRIP_CHOICES = ['authored', 'continental', 'eastern', 'semiwestern', 'western', 'eastern_backhand'];
export const GROUPS = [['timing', 'Timing'], ['legs', 'Legs and trunk'], ['arm', 'Arm'], ['forearm', 'Forearm twist'],
  ['wrist', 'Wrist'], ['racket', 'Racket'], ['contact', 'Contact point'], ['ball', 'Ball']];

const p = (id, group, label, unit, min, max, step, def, text) => ({ id, group, label, unit, min, max, step, default: def, text });
export const PARAMS = [
  p('tempo', 'timing', 'Swing time', '×', 0.7, 1.4, 0.05, 1, 'How long the whole stroke takes. Under 1 is quicker, so the racket and ball speed up.'),
  p('prep', 'timing', 'Early preparation', 's', -0.25, 0.25, 0.01, 0, 'Moves your turn and take-back earlier (+) or later while contact stays put. The ball is not changed.'),
  p('follow', 'timing', 'Follow-through time', '×', 0.6, 1.4, 0.05, 1, 'Stretches or shortens everything after contact. The ball has already left, so it is not changed.'),
  p('knee', 'legs', 'Knee bend', '×', 0, 1.6, 0.05, 1, 'How far your hips sink below the ready height. The ball follows the racket face and path.'),
  p('drive', 'legs', 'Leg drive and jump', '×', 0, 1.5, 0.05, 1, 'How much you push up after the load. Changes contact height and can change the ball.'),
  p('hip', 'legs', 'Hip turn', '×', 0.5, 1.35, 0.05, 1, 'How far your hips rotate away from ready and back. Can change racket speed and ball speed.'),
  p('shoulder', 'legs', 'Shoulder turn', '×', 0.5, 1.3, 0.05, 1, 'How far your chest coils. A bigger coil gives a longer racket path and a faster ball.'),
  p('lean', 'legs', 'Forward lean', '°', -15, 15, 1, 0, 'Bends your trunk more (+) or keeps it more upright around contact. Can move the face and the ball.'),
  p('elbow', 'arm', 'Elbow bend at contact', '°', -30, 40, 1, 0, 'A straighter (-) or more bent (+) arm as you hit. Moves the contact point and the face.'),
  p('backswing', 'arm', 'Backswing size', '×', 0.5, 1.35, 0.05, 1, 'How far the upper arm travels before the forward swing. Bigger swings are usually faster.'),
  p('steep', 'arm', 'Low-to-high path', '', -1, 1, 0.05, 0, 'Drops the racket lower and finishes higher (+). A steeper path adds topspin.'),
  p('twist', 'forearm', 'Forearm roll', '×', 0.4, 1.6, 0.05, 1, 'How much your forearm rotates through the swing. The face at contact stays as authored.'),
  p('twistTime', 'forearm', 'Roll timing', 'ms', -60, 60, 5, 0, 'Rolls the forearm earlier (-) or later (+). This turns the face at contact and moves the ball.'),
  p('lag', 'wrist', 'Wrist lay-back', '×', 0, 1.5, 0.05, 1, 'How far the wrist lays back before contact. More lay-back means a longer, faster racket path.'),
  p('release', 'wrist', 'Wrist release', '×', 0, 2, 0.05, 1, 'How much the wrist moves through contact and just after. 0 keeps it locked.'),
  p('deviation', 'wrist', 'Wrist tilt', '°', -15, 15, 1, 0, 'Tilts the wrist toward your thumb (-) or little finger (+). Moves the racket head and the face.'),
  p('grip', 'racket', 'Grip', '', 0, 5, 1, 0, 'Turns the string face under the same arm swing, so a new grip can send the ball up or down.'),
  p('face', 'racket', 'Face at contact', '°', -20, 20, 1, 0, 'Closes (+) or opens (-) the strings. Closed goes lower, open goes higher.'),
  p('pressure', 'racket', 'Grip firmness', '×', 0.4, 1.1, 0.05, 1, 'How tightly your fingers close. This model does not change the ball with it.'),
  p('topHand', 'racket', 'Top hand firmness', '×', 0.4, 1.1, 0.05, 1, 'How tightly your second hand closes. This model does not change the ball with it.'),
  p('front', 'contact', 'Contact in front', 'm', -0.2, 0.3, 0.01, 0, 'Meets the ball further in front (+) or later (-). The face and ball can change slightly.'),
  p('height', 'contact', 'Contact height', 'm', -0.25, 0.3, 0.01, 0, 'Meets the ball higher (+) or lower (-). Your aim stays, so the launch changes.'),
  p('reach', 'contact', 'Distance from body', 'm', -0.2, 0.2, 0.01, 0, 'Meets the ball further from your body (+) or closer (-).'),
  p('spin', 'ball', 'Topspin / backspin', 'm/s²', -6, 10, 0.5, 0, 'Extra downward pull from topspin (+) or lift from backspin (-). The launch angle adjusts to your aim.'),
  p('clearance', 'ball', 'Net clearance', 'm', -1, 1.5, 0.05, 0, 'Raises or lowers the flight over the net compared with the authored stroke.'),
  p('depth', 'ball', 'Target depth', 'm', -4, 4, 0.1, 0, 'Aims deeper (+) or shorter (-).'),
  p('direction', 'ball', 'Target direction', 'm', -3, 3, 0.1, 0, 'Aims further to your left (+) or right (-).'),
  p('toss', 'ball', 'Toss time', '×', 0.85, 1.2, 0.01, 1, 'Releases the toss earlier and higher (+) or later and lower (-).'),
];
const BY_ID = new Map(PARAMS.map((x) => [x.id, x]));
const BALL_ONLY = ['spin', 'clearance', 'depth', 'direction', 'toss', 'pressure', 'topHand'];

const isVolley = (def) => /volley$/.test(def.id) && def.id !== 'half_volley';
const isServe = (def) => def.ball?.kind === 'toss';

/** The parameters that make sense for this stroke. */
export function paramsFor(def) {
  return PARAMS.filter(({ id }) => {
    if (id === 'toss') return isServe(def);
    if (id === 'topHand') return !!def.twoHanded;
    if (id === 'steep') return !isServe(def) && !isVolley(def) && def.id !== 'overhead_smash';
    if (id === 'release') return !isVolley(def);
    return true;
  });
}

/** One-tap settings. A preset replaces every value. */
export function presetsFor(def) {
  const attacking = !isVolley(def) && !((def.ball?.outgoing?.spin?.top ?? 0) < 0);
  return [
    ['authored', 'Authored', {}],
    ['compact', 'Compact / beginner', { backswing: 0.75, lag: 0.6, tempo: 1.15, follow: 0.85 }],
    attacking && ['topspin', 'Heavy topspin', { spin: 5, steep: 0.5, lag: 1.15, knee: 1.15, clearance: 0.4 }],
    attacking && ['flat', 'Flat and hard', { spin: -3, steep: -0.5, tempo: 0.9, clearance: -0.3 }],
    isServe(def) && ['legs', 'More legs', { knee: 1.3, drive: 1.35, toss: 1.04 }],
  ].filter(Boolean).map(([id, label, values]) => ({ id, label, values: clean(def, values) }));
}

/** Keep only known, applicable, non-default values, clamped to their ranges. */
export function clean(def, values = {}) {
  const out = {};
  for (const q of paramsFor(def)) {
    const v = Number(values[q.id]);
    if (values[q.id] === undefined || !Number.isFinite(v)) continue;
    let c = Math.min(q.max, Math.max(q.min, v));
    if (q.id === 'grip') c = Math.round(c);
    if (Math.abs(c - q.default) > 1e-9) out[q.id] = c;
  }
  return out;
}

export const encode = (values) => Object.entries(values).map(([k, v]) => `${k}:${+v.toFixed(3)}`).join(',');
export const decode = (text) => Object.fromEntries(String(text ?? '').split(',').map((x) => x.split(':')).filter(([k, v]) => BY_ID.has(k) && v !== undefined).map(([k, v]) => [k, Number(v)]));

// ---------------------------------------------------------------- maths
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a || 1e-9), 0, 1); return u * u * (3 - 2 * u); };
/** 0 → 1 over a..b, holds, 1 → 0 over c..d */
const span = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
const G = 9.81, BALL_R = 0.033, NET = 0.914;

// joint ranges (docs/RIG_CHEATSHEET.md)
const LIMITS = {
  'upper_arm_r.flexion': [-130, 180], 'upper_arm_r.abduction': [-40, 170], 'upper_arm_r.rotation': [-90, 90], 'upper_arm_r.horizontal': [-45, 90],
  'forearm_r.flexion': [-8, 150], 'radius_r.supination': [-170, 10], 'hand_r.flexion': [-95, 80], 'hand_r.deviation': [-25, 40],
  'scapula_r.protraction': [-20, 25], 'spine.flexion': [-60, 90], 'spine.rotation': [-50, 50], 'spine.side_bend': [-45, 45],
};

// unknowns of the numeric solves: [channel, probe step, how freely it may move]
const ARM_DOFS = [
  ['angles.upper_arm_r.flexion', 1, 25], ['angles.upper_arm_r.abduction', 1, 20], ['angles.upper_arm_r.horizontal', 1, 20],
  ['angles.upper_arm_r.rotation', 1, 25], ['angles.forearm_r.flexion', 1, 20], ['angles.radius_r.supination', 1, 30],
  ['angles.hand_r.flexion', 1, 14], ['angles.hand_r.deviation', 1, 8],
];
const BODY_DOFS = [
  ['angles.scapula_r.protraction', 1, 8], ['angles.spine.flexion', 1, 6], ['angles.spine.rotation', 1, 6],
  ['angles.spine.side_bend', 1, 6], ['pelvis.pos.y', 0.004, 0.04],
];

function copy(v) {
  if (Array.isArray(v)) return v.map(copy);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)]));
  return v;
}

/** Small dense linear solve (Gaussian elimination with pivoting). */
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / (A[i][i] || 1e-12);
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
    x[i] = s / (A[i][i] || 1e-12);
  }
  return x;
}

/** Damped least squares on the offsets q so that residuals(q) gets small. */
function fit(dofs, q, residuals) {
  const full = () => [...residuals(), ...dofs.map(([name, , free]) => (0.02 * q[name]) / free)];
  const cost = (r) => r.reduce((a, x) => a + x * x, 0);
  let r = full(), damping = 1e-4;
  for (let it = 0; it < 7; it++) {
    const J = dofs.map(([name, step]) => {
      q[name] += step;
      const r1 = full();
      q[name] -= step;
      return r1.map((x, i) => (x - r[i]) / step);
    });
    const scale = dofs.map(([, , free]) => free);
    const A = J.map((a, i) => J.map((b, j) => a.reduce((s, x, k) => s + x * b[k], 0) * scale[i] * scale[j] + (i === j ? damping : 0)));
    const g = J.map((a, i) => -a.reduce((s, x, k) => s + x * r[k], 0) * scale[i]);
    const dq = solve(A, g);
    const before = dofs.map(([n]) => q[n]);
    dofs.forEach(([n, , free], i) => { q[n] += clamp(dq[i], -1.5, 1.5) * free; q[n] = clamp(q[n], -3 * free, 3 * free); });
    const r1 = full();
    if (cost(r1) < cost(r)) { r = r1; damping = Math.max(1e-6, damping / 4); } else { dofs.forEach(([n], i) => { q[n] = before[i]; }); damping *= 20; }
  }
}

// ---------------------------------------------------------------- the authored stroke, measured once
const cache = new WeakMap();
function baseOf(def, rig) {
  let b = cache.get(def);
  if (b && b.rig === rig) return b;
  const c = compileStroke(def, rig);
  b = { rig, compiled: c, normal: c.sample(c.contactTime).racket.normal.clone(), tm: c.telemetry(c.contactTime), ball: c.ballInfo() };
  cache.set(def, b);
  return b;
}
/** Length of the string-centre path just before contact: how much swing there is to fit into the time. */
function pathLength(compiled, c, s) {
  let len = 0, prev = null;
  for (let i = 0; i <= 40; i++) {
    const h = compiled.sample(c - 0.45 * s + (0.47 * s * i) / 40).racket.head.clone();
    if (prev) len += h.distanceTo(prev);
    prev = h;
  }
  return len;
}

// ---------------------------------------------------------------- time
function timeMap(def, v) {
  const c = def.contactTime;
  const turn = (def.phases.find((x) => x.id === 'turn') ?? def.phases[1])?.t ?? c * 0.3;
  const end = c - 0.32, mid = (turn + end) / 2;
  const shift = end > mid ? clamp(v.prep, -0.65 * (end - mid), 0.65 * mid) : 0;
  return (t) => {
    let u = t;
    if (shift && t > 0 && t < end) u = t <= mid ? (t * (mid - shift)) / mid : mid - shift + ((t - mid) * (end - mid + shift)) / (end - mid);
    if (t > c) u = c + (t - c) * v.follow;
    return u * v.tempo;
  };
}

function retimed(def, v) {
  const T = timeMap(def, v);
  const d = copy(def);
  if (v.prep === 0 && v.follow === 1 && v.tempo === 1) return { d, T };
  for (const k of d.keys) k.t = T(k.t);
  for (const ph of d.phases) ph.t = T(ph.t);
  d.duration = T(def.duration);
  d.contactTime = T(def.contactTime);
  if (d.jumpBoost) { d.jumpBoost.from = T(d.jumpBoost.from); d.jumpBoost.to = T(d.jumpBoost.to); }
  if (d.ball?.kind === 'toss') {
    if (d.ball.release !== undefined) d.ball.release = T(d.ball.release);
    if (d.ball.incoming?.release !== undefined) d.ball.incoming.release = T(d.ball.incoming.release);
  }
  return { d, T };
}

// ---------------------------------------------------------------- channel reshaping
/** Returns { adjust, offsets } for the pose sliders on the re-timed def `d`. */
function shaper(def, d, v, s) {
  const c = d.contactTime;
  const offsets = []; // { q: {channel: value}, w: (t) => weight } from the numeric solves

  // where the legs are lowest before contact (for the drive)
  let low = 0, yLow = Infinity;
  const ready = d.keys[0].pelvis?.pos?.[1] ?? 0.92;
  const knee = (y) => (y < ready ? Math.max(0.55, ready - (ready - y) * v.knee) : y);
  for (const k of d.keys) {
    const y = k.pelvis?.pos?.[1];
    if (y !== undefined && k.t >= 0.3 * c && k.t <= c && y < yLow) { yLow = y; low = k.t; }
  }
  if (!Number.isFinite(yLow)) { yLow = ready; low = 0.6 * c; }
  const yLow2 = knee(yLow);
  const driveW = (t) => span(t, low, low + 0.6 * (c - low), c + 0.45 * s, c + 0.9 * s);
  let pelvisTrack = null; // sampleAt for pelvis height, kept from the last call

  const bump = (t, before, after) => span(t, c - before * s, c, c, c + after * s);
  const shape = {
    'pelvis.pos.y': (t, x, at) => {
      pelvisTrack = at;
      let y = knee(x);
      if (v.drive !== 1) y += (v.drive - 1) * Math.max(0, y - yLow2) * driveW(t);
      return y;
    },
    'pelvis.yaw': (t, x, at) => at(0) + (x - at(0)) * v.hip,
    'pelvis.pitch': (t, x) => x + 0.2 * v.lean * bump(t, 0.45, 0.4),
    'angles.spine.flexion': (t, x) => x + 0.7 * v.lean * bump(t, 0.45, 0.4),
    'angles.spine.rotation': (t, x, at) => at(0) + (x - at(0)) * v.shoulder,
    'angles.forearm_r.flexion': (t, x) => x + v.elbow * bump(t, 0.35, 0.35),
    'angles.radius_r.supination': (t, x, at) => {
      const w = span(t, c - 0.6 * s, c - 0.35 * s, c + 0.3 * s, c + 0.55 * s);
      let y = x;
      if (v.twistTime) y = at(t - (v.twistTime / 1000) * s * bump(t, 0.3, 0.3));
      if (v.twist !== 1) { const vc = at(c); y = vc + (y - vc) * (1 + (v.twist - 1) * w); }
      return y;
    },
    'angles.hand_r.flexion': (t, x, at) => {
      let y = x;
      const r = at(0);
      // lay-back: the extension beyond ready, before contact
      if (v.lag !== 1 && y < r) y += (y - r) * (v.lag - 1) * span(t, c - 0.6 * s, c - 0.4 * s, c - 0.07 * s, c - 0.005 * s);
      if (v.release !== 1) { const vc = at(c); y += (y - vc) * (v.release - 1) * span(t, c - 0.05 * s, c - 0.01 * s, c + 0.3 * s, c + 0.6 * s); }
      return y;
    },
    'angles.hand_r.deviation': (t, x) => x + v.deviation * bump(t, 0.5, 0.45),
    gripR: (t, x) => clamp(x * v.pressure, 0, 1),
    gripL: (t, x) => clamp(x * v.topHand, 0, 1),
  };
  for (const dof of ['flexion', 'abduction', 'rotation', 'horizontal']) {
    shape[`angles.upper_arm_r.${dof}`] = (t, x, at) => at(0) + (x - at(0)) * (1 + (v.backswing - 1) * (1 - smooth(c - 0.2 * s, c - 0.02 * s, t)));
  }
  for (const f of ['footR', 'footL']) {
    shape[`${f}.lift`] = (t, x) => {
      if (v.drive === 1) return x;
      const w = driveW(t);
      let lift = x * (1 + (v.drive - 1) * w);
      // hips pushed above what straight legs can reach take the feet off the ground
      if (v.drive > 1 && pelvisTrack) {
        const y = knee(pelvisTrack(t));
        lift += Math.max(0, y + (v.drive - 1) * Math.max(0, y - yLow2) * w - Math.max(0.93, y));
      }
      return lift;
    };
  }

  const adjust = (name, t, x, at) => {
    let y = shape[name] ? shape[name](t, x, at) : x;
    for (const o of offsets) if (o.q[name]) y += o.q[name] * o.w(t);
    if (y === x) return x;
    const lim = LIMITS[name.slice(7)];
    return lim ? clamp(y, Math.min(lim[0], x), Math.max(lim[1], x)) : y;
  };
  return { adjust, offsets };
}

// ---------------------------------------------------------------- numeric solves
const zero = (dofs) => Object.fromEntries(dofs.map(([n]) => [n, 0]));
const lhShort = (f) => f.warnings.reduce((n, w) => n + (/left hand cannot reach/.test(w) ? Number(w.match(/[\d.]+(?= cm)/)?.[0] ?? 0) : 0), 0);

/** Low-to-high: arm offsets at the bottom of the drop, in the finish and about contact, all zero at contact. */
function solveSteep(probe, offsets, v, c, s) {
  let tDrop = c - 0.15 * s, best = Infinity;
  for (let t = c - 0.35 * s; t <= c - 0.06 * s; t += 0.01 * s) {
    const y = probe.sample(t).racket.head.y;
    if (y < best) { best = y; tDrop = t; }
  }
  const tFin = c + 0.25 * s;
  const lead = tDrop - 0.35 * s;
  // the authored travel through the ball, before any offset
  const half = 0.02 * s;
  const at = (t) => probe.sample(t).racket.head.clone();
  const travel = at(c + half).sub(at(c - half));
  const windows = [
    [tDrop, -0.22 * v.steep, (t) => (t <= tDrop ? smooth(lead, tDrop, t) : t < c ? Math.sin((Math.PI / 2) * ((c - t) / (c - tDrop))) : 0)],
    [tFin, 0.2 * v.steep, (t) => (t <= c ? 0 : t <= tFin ? Math.sin((Math.PI / 2) * ((t - c) / (tFin - c))) : 1 - smooth(tFin, tFin + 0.4 * s, t))],
  ];
  for (const [t, dy, w] of windows) {
    const h0 = at(t);
    const goal = h0.clone().setY(Math.max(Math.min(h0.y, 0.15), h0.y + dy));
    const o = { q: zero(ARM_DOFS), w };
    offsets.push(o);
    fit(ARM_DOFS, o.q, () => {
      const f = probe.sample(t);
      const h = f.racket.head;
      return [(h.x - goal.x) * 0.6, (h.y - goal.y) * 2, (h.z - goal.z) * 0.6, lhShort(f) * 0.03];
    });
  }
  // last, tilt the travel through the ball itself by the asked angle (odd about contact, zero on it)
  const flat = Math.hypot(travel.x, travel.z);
  const rise = clamp(Math.atan2(travel.y, flat) + (v.steep * 9 * Math.PI) / 180, -1.45, 1.45);
  const want = travel.clone().setY(flat * Math.tan(rise));
  const o = { q: zero(ARM_DOFS), w: (t) => { const u = (t - c) / half; return Math.abs(u) <= 1 ? u : Math.sign(u) * (1 - smooth(1, 5, Math.abs(u))); } };
  offsets.push(o);
  fit(ARM_DOFS, o.q, () => {
    const d = at(c + half).sub(at(c - half));
    return [(d.x - want.x) * 12, (d.y - want.y) * 12, (d.z - want.z) * 12];
  });
}

/** A player keeps the strings aimed when posture or elbow change: wrist and forearm take up most of it. */
function keepFace(probe, offsets, c, s, normal) {
  const dofs = ARM_DOFS.filter(([n]) => /radius|hand|rotation/.test(n));
  const head = probe.sample(c).racket.head.clone();
  const o = { q: zero(dofs), w: (t) => span(t, c - 0.35 * s, c, c, c + 0.4 * s) };
  offsets.push(o);
  fit(dofs, o.q, () => {
    const f = probe.sample(c), h = f.racket.head, n = f.racket.normal;
    return [(h.x - head.x) * 0.8, (h.y - head.y) * 0.8, (h.z - head.z) * 0.8, (n.x - normal.x) * 0.7, (n.y - normal.y) * 0.7, (n.z - normal.z) * 0.7];
  });
}

/** Contact point and face: move the string centre by the asked amounts and turn the face, at contact. */
function solveContact(probe, offsets, v, c, s, base) {
  const rig = probe.rig, pelvis = rig.index.get('pelvis'), hips = [rig.index.get('thigh_r'), rig.index.get('thigh_l')];
  const frontHip = (f) => Math.max(f.joints.pos[hips[0]].z, f.joints.pos[hips[1]].z);
  const f0 = probe.sample(c);
  const head0 = f0.racket.head.clone(), n0 = f0.racket.normal.clone();
  const dx = head0.x - f0.joints.pos[pelvis].x;
  const away = Math.abs(dx) < 0.2 ? -1 : Math.sign(dx); // overhead: the racket side is "away"
  const goal = {
    x: head0.x + away * v.reach,
    y: Math.max(Math.min(head0.y, 0.16), head0.y + v.height),
    front: head0.z - frontHip(f0) + v.front,
  };
  if (goal.y < 0.16) goal.y = 0.16; // never dig the racket into the court
  let normal = n0;
  if (v.face) {
    // which side of the strings hits, then tip that face by the asked angle
    const h = (base.tm.faceHeading * Math.PI) / 180;
    const sign = n0.x * Math.sin(h) + n0.z * Math.cos(h) < 0 ? -1 : 1;
    const n = n0.clone().multiplyScalar(sign);
    const tilt = -Math.asin(clamp(n.y, -1, 1)) + (v.face * Math.PI) / 180, head = Math.atan2(n.x, n.z);
    normal = n.set(Math.sin(head) * Math.cos(tilt), -Math.sin(tilt), Math.cos(head) * Math.cos(tilt)).multiplyScalar(sign);
  }
  const dofs = [...ARM_DOFS, ...BODY_DOFS];
  const o = { q: zero(dofs), w: (t) => span(t, c - 0.35 * s, c, c, c + 0.4 * s) };
  offsets.push(o);
  const wn = v.face ? 1 : 0.3;
  fit(dofs, o.q, () => {
    const f = probe.sample(c);
    const h = f.racket.head, n = f.racket.normal;
    return [(h.x - goal.x) * 2, (h.y - goal.y) * 2, (h.z - frontHip(f) - goal.front) * 2,
      (n.x - normal.x) * wn, (n.y - normal.y) * wn, (n.z - normal.z) * wn, lhShort(f) * 0.03];
  });
}

// ---------------------------------------------------------------- ball
const accel = (spin) => ({ x: spin.side ?? 0, y: -G - (spin.top ?? 0), z: 0 });
const launch = (from, target, T, a) => ({
  x: (target[0] - from.x) / T - 0.5 * a.x * T, y: (BALL_R - from.y) / T - 0.5 * a.y * T, z: (target[1] - from.z) / T,
});
function netClearance(from, target, T, spin, netZ) {
  const a = accel(spin), v = launch(from, target, T, a), u = (netZ - from.z) / v.z;
  return u > 0 && u <= T ? from.y + v.y * u + 0.5 * a.y * u * u - NET : -Infinity;
}

/** The new outgoing flight: the authored aim, the ball sliders, then what the changed swing does to it. */
function outgoingFor(def, v, contact, base, tm) {
  const src = def.ball.outgoing;
  const out = { ...src, target: [...src.target], spin: { ...(src.spin ?? {}) } };
  const netZ = def.home?.z ?? 11.885;
  if (v.spin) out.spin.top = (out.spin.top ?? 0) + v.spin;
  out.target[0] += v.direction;
  out.target[1] += v.depth;
  if (v.clearance && base.ball.net) {
    const want = base.ball.net.clearance + v.clearance;
    let lo = Math.max(0.12, 0.65 * src.flight), hi = 5; // no flatter than about 1.5 times the pace
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (netClearance(contact, out.target, m, out.spin, netZ) < want) lo = m; else hi = m; }
    out.flight = hi;
  }
  if (!tm) return out;
  // Approximate racket-to-ball response, relative to the authored swing (not an impact model)
  const wrap = (x) => ((x + 540) % 360) - 180;
  const ratio = clamp(tm.headSpeed / Math.max(1, base.tm.headSpeed), 0.5, 1.6);
  const dTilt = clamp(wrap(tm.faceTilt - base.tm.faceTilt), -30, 30);
  const dHeading = clamp(wrap(tm.faceHeading - base.tm.faceHeading), -25, 25);
  const dRise = clamp(tm.pathRise - base.tm.pathRise, -30, 30);
  const speedK = 1 + 0.6 * (ratio - 1), dLaunch = 0.6 * -dTilt + 0.15 * dRise, dTurn = 0.6 * dHeading;
  const dTop = def.ball.kind === 'toss' ? 0 : clamp(0.1 * dRise, -3, 3);
  if (Math.abs(speedK - 1) < 0.005 && Math.abs(dLaunch) < 0.15 && Math.abs(dTurn) < 0.15 && Math.abs(dTop) < 0.05) return out;
  const vel = launch(contact, out.target, out.flight, accel(out.spin));
  const flat = Math.hypot(vel.x, vel.z);
  const speed = Math.hypot(flat, vel.y) * speedK;
  const up = Math.atan2(vel.y, flat) + (dLaunch * Math.PI) / 180;
  const head = Math.atan2(vel.x, vel.z) + (dTurn * Math.PI) / 180;
  if (dTop) out.spin.top = (out.spin.top ?? 0) + dTop;
  const a = accel(out.spin);
  const w = { x: speed * Math.cos(up) * Math.sin(head), y: speed * Math.sin(up), z: speed * Math.cos(up) * Math.cos(head) };
  const T = (-w.y - Math.sqrt(Math.max(0, w.y * w.y - 2 * a.y * (contact.y - BALL_R)))) / a.y;
  out.flight = Math.max(0.05, T);
  out.target = [contact.x + w.x * T + 0.5 * a.x * T * T, contact.z + w.z * T];
  return out;
}

// ---------------------------------------------------------------- apply
/** A new motion def with the parameter values applied. `rig` is needed when any value is not the default. */
export function applyParams(def, values = {}, rig) {
  const set = clean(def, values);
  if (!Object.keys(set).length) return copy(def);
  if (!rig) throw new Error('applyParams needs the rig');
  const v = Object.fromEntries(PARAMS.map((q) => [q.id, set[q.id] ?? q.default]));
  const base = baseOf(def, rig);
  const { d, T } = retimed(def, v);
  const s = v.tempo;
  const swings = Object.keys(set).some((k) => !BALL_ONLY.includes(k));
  if (v.grip) d.grip = GRIP_CHOICES[v.grip];
  if (d.jumpBoost) d.jumpBoost.height *= v.drive;
  if (d.ball?.kind === 'toss' && v.toss !== 1) {
    const rel = d.ball.release ?? d.ball.incoming.release;
    const next = d.contactTime - (d.contactTime - rel) * v.toss;
    if (d.ball.release !== undefined) d.ball.release = next; else d.ball.incoming.release = next;
  }

  const { adjust, offsets } = shaper(def, d, v, s);
  d.adjust = adjust;
  d.adjustChannels = [...new Set([...ARM_DOFS, ...BODY_DOFS].map(([n]) => n)
    .concat('angles.hand_r.flexion', 'angles.radius_r.supination').filter((n) => n.startsWith('angles.')))];

  // a probe without re-timing or ball is cheap to sample; the solves edit `offsets` in place
  const c = d.contactTime;
  const probe = () => compileStroke({ ...d, retime: false, ball: undefined }, rig);
  const pr = probe();
  if (v.steep) solveSteep(pr, offsets, v, c, s);
  if (v.lean || v.elbow) keepFace(pr, offsets, c, s, base.normal);
  if (v.front || v.height || v.reach || v.face || pr.sample(c).racket.head.y < 0.16) solveContact(pr, offsets, v, c, s, base);

  // swing re-timing: keep contact on its marker and let peak head speed follow the length of the swing
  if (swings) {
    const r = base.compiled.retime;
    if (!r) d.retime = false;
    else {
      const ratio = pathLength(pr, c, s) / Math.max(0.05, pathLength(compileStroke({ ...def, retime: false, ball: undefined }, rig), def.contactTime, 1));
      d.retime = { from: T(r.from), to: T(r.to), peak: ((def.retime?.peak ?? r.peakIn) * clamp(ratio, 0.75, 1.35)) / s };
    }
  }

  // if the reshaped path cannot reach that speed from there, try starting the re-timed window a little
  // later (denser path) or earlier (more path)
  if (swings && d.retime) {
    const want = d.retime.peak, from = d.retime.from;
    let best = 0, pick = from;
    for (const shift of [0, 0.04, 0.08, 0.12, -0.04, -0.08]) {
      d.retime.from = clamp(from + shift * s, 0.01, c - 0.06 * s);
      const got = compileStroke(d, rig).retime?.peakIn ?? 0;
      if (got > best) { best = got; pick = d.retime.from; }
      if (got >= 0.93 * want) break;
    }
    d.retime.from = pick;
  }

  if (d.ball?.outgoing && base.ball) {
    const now = compileStroke(d, rig);
    const contact = now.sample(c).racket.head.clone();
    d.ball.outgoing = outgoingFor(def, v, contact, base, swings ? now.telemetry(c) : null);
  }
  return d;
}

/** Numbers for the read-outs, from a compiled stroke. `authored` is the compiled authored stroke. */
export function readout(compiled, authored) {
  const c = compiled.contactTime, tm = compiled.telemetry(c), f = compiled.sample(c), b = compiled.ballInfo();
  const pelvis = f.joints.pos[compiled.rig.index.get('pelvis')];
  const out = {
    headSpeed: tm.headSpeed, pathRise: tm.pathRise, faceTilt: tm.faceTilt, height: tm.contactHeight, front: tm.contactFront,
    side: pelvis.x - f.racket.head.x, // + = the racket side of a right-hander
    ballSpeed: null, launch: null, clearance: null, depth: null, lateral: null, result: null,
  };
  if (!b) return out;
  const serve = compiled.def.ball.kind === 'toss';
  const x = b.landingCourt.x, z = b.landingCourt.z;
  Object.assign(out, { ballSpeed: b.speedOut, launch: b.launchAngle, clearance: b.net?.clearance ?? null, depth: -z, lateral: x });
  const aim = authored?.ballInfo()?.landingCourt.x ?? 0;
  if (!b.net || b.net.clearance < 0) out.result = 'into the net';
  else if (z < (serve ? -6.4 : -11.885)) out.result = 'long';
  else if (Math.abs(x) > 4.115 || (serve && Math.sign(x) !== Math.sign(aim) && Math.abs(x) > 0.05 && Math.abs(aim) > 0.2)) out.result = 'wide';
  else out.result = 'in';
  return out;
}
