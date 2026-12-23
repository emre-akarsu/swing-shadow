// Key points of the ideal swing demo (docs/DEMO.md section 1). Pure: no DOM, no scene. Player frame
// (+Y up, +Z to the net, +X the player's left), metres, degrees, seconds.
import * as THREE from 'three';

const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const MIN_PATH = 0.10;      // metres
const CLEAR = 0.19;         // sight line to trunk line, metres
const TRUNK = ['pelvis', 'spine_05', 'head'];
const TAN_HALF_FOV = Math.tan(15 * DEG);

/** Position of a joint, 'racket.head', 'racket.tip' or 'body' (pelvis lifted to chest height). */
export function pointOf(name, frame, rig) {
  if (name === 'racket.head') return frame.racket.head;
  if (name === 'racket.tip') return frame.racket.tip;
  if (name === 'body') return frame.joints.pos[rig.index.get('pelvis')].clone().add(V(0, 0.3, 0));
  const i = rig.index.get(name);
  return i === undefined ? null : frame.joints.pos[i];
}

const lineAngle = (frame, rig, of) => { // right -> left line, seen from above, as a horizontal vector
  const n = of === 'hips' ? 'thigh' : 'upper_arm';
  return pointOf(`${n}_l`, frame, rig).clone().sub(pointOf(`${n}_r`, frame, rig)).setY(0);
};

/** Degrees or centimetres of a callout in this frame; null when it has no number (path, spin). */
export function measure(callout, frame, rig) {
  switch (callout.type) {
    case 'angle': {
      const [a, b, c] = callout.joints.map((j) => pointOf(j, frame, rig));
      if (!a || !b || !c) return null;
      const u = a.clone().sub(b), v = c.clone().sub(b);
      if (u.lengthSq() < 1e-8 || v.lengthSq() < 1e-8) return null;
      const inner = u.angleTo(v) / DEG;
      return callout.show === 'bend' ? 180 - inner : inner;
    }
    case 'twist': return lineAngle(frame, rig, 'hips').angleTo(lineAngle(frame, rig, 'shoulders')) / DEG;
    case 'turn': return lineAngle(frame, rig, callout.of).angleTo(V(1, 0, 0)) / DEG;
    case 'height': {
      const p = pointOf(callout.of, frame, rig);
      return p ? p.y * 100 : null;
    }
    default: return null;
  }
}

export function phaseTime(compiled, phaseId) {
  return compiled.phases.find((p) => p.id === phaseId)?.t ?? null;
}

// ---------------------------------------------------------------- texts
function shorten(text, max = 150) {
  const sentences = String(text).replace(/\s*[\u2013\u2014]\s*/g, ', ').split(/(?<=[.!?])\s+/);
  let out = '';
  for (const s of sentences.slice(0, 2)) {
    const next = out ? `${out} ${s}` : s;
    if (next.length > max) break;
    out = next;
  }
  if (out) return out;
  const head = sentences[0].slice(0, max - 1);
  const cut = head.lastIndexOf(', ');
  return `${head.slice(0, cut > 40 ? cut : head.lastIndexOf(' '))}.`;
}

function shortTitle(title) {
  let words = title.split(' ');
  while (words.join(' ').length > 28) words = words.slice(0, -1);
  while (words.length > 1 && /^(to|the|and|of|a|out)$/i.test(words.at(-1))) words = words.slice(0, -1);
  return words.join(' ');
}

// title and text of the footwork patterns, which have no content files
const FOOTWORK = {
  fw_ready_position: {
    sink: ['Sink', 'Bend your knees and let your weight drop onto the balls of your feet.'],
    set: ['Set', 'Feet wider than your hips, chest up, racket in front. Stay light and still.'],
    bounce: ['Light bounce', 'Keep a small spring in your knees so you can push either way.'],
  },
  fw_split_step: {
    hop: ['Small hop', 'Lift off lightly as your opponent starts the forward swing.'],
    land: ['Land wide', 'Land on the balls of your feet with knees bent, just after the hit.'],
    push: ['Push off', 'Drive from the outside leg and turn your hips toward the ball.'],
    recover: ['Balance again', 'Bring your feet back under you and get ready to split again.'],
  },
  fw_unit_turn: {
    turn_fh: ['Forehand unit turn', 'Turn hips and shoulders together and step the right foot out.'],
    hold_fh: ['Load the right leg', 'Sit into the outside leg with your back partly showing to the net.'],
    turn_bh: ['Backhand unit turn', 'Turn hips and shoulders together to the left, feet moving with them.'],
    hold_bh: ['Load the left leg', 'Sit into the outside leg and keep your head level.'],
  },
  fw_recovery_steps: {
    crossover: ['Crossover step', 'Cross one foot over the other to cover ground fast after your shot.'],
    shuffle: ['Side shuffle', 'Shuffle without crossing your feet and keep facing the net.'],
    split: ['Split again', 'Split as your opponent hits, wherever you have got to.'],
    ready: ['Back to ready', 'Knees soft, racket in front, weight forward.'],
  },
  fw_chasing_a_lob: {
    drop_step: ['Drop step', 'Turn your hips and drop the right foot back. Do not backpedal.'],
    crossover: ['Crossover', 'Run back with crossover steps, side-on, eyes on the ball.'],
    crossover2: ['Keep crossing', 'Keep moving until you are behind the ball, not under it.'],
    set: ['Set behind the ball', 'Load the back leg and be still before you swing.'],
  },
  fw_approach_and_volley: {
    run: ['Move in', 'Go forward with balanced steps and keep your head level.'],
    split: ['Split step', 'Land wide as your opponent hits, even if you are not yet at the net.'],
    step: ['Step to the volley', 'Step across and forward into the ball.'],
    set: ['Set at the net', 'Knees bent, weight forward, racket head up.'],
  },
};

// ---------------------------------------------------------------- times
function scan(compiled, from, to, score) {
  let best = from, bestScore = -Infinity, frame;
  const n = Math.max(1, Math.round((to - from) / 0.01));
  for (let i = 0; i <= n; i++) {
    const t = from + ((to - from) * i) / n;
    frame = compiled.sample(t, frame);
    const s = score(frame, t);
    if (s > bestScore) { bestScore = s; best = t; }
  }
  return best;
}

function windowOf(compiled, id) {
  const i = compiled.phases.findIndex((p) => p.id === id);
  if (i < 0) return null;
  return [compiled.phases[i].t, compiled.phases[i + 1]?.t ?? compiled.duration];
}

const KNEE = (s) => ({ type: 'angle', joints: [`thigh_${s}`, `shin_${s}`, `foot_${s}`], label: `${s === 'r' ? 'Right' : 'Left'} knee`, show: 'bend' });
const ELBOW = (s, label = 'Elbow') => ({ type: 'angle', joints: [`upper_arm_${s}`, `forearm_${s}`, `hand_${s}`], label, show: 'inner' });
const WRIST = (s, label) => ({ type: 'angle', joints: [`forearm_${s}`, `hand_${s}`, 'racket.head'], label, show: 'bend' });
const PATH = (of, from, to, label = 'Racket path') => ({ type: 'path', of, from, to, label });
const TURN = (of) => ({ type: 'turn', of, label: of === 'hips' ? 'Hip turn' : 'Shoulder turn' });
const HEIGHT = { type: 'height', of: 'racket.head', label: 'Contact height' };
const TWIST = { type: 'twist', label: 'Hip to shoulder' };

const moreBent = (frame, rig) =>
  (measure(KNEE('r'), frame, rig) >= measure(KNEE('l'), frame, rig) ? 'r' : 'l');

function mover(compiled, rig, from, to) { // the foot that travels further
  const a = compiled.sample(from), b = compiled.sample(to);
  const d = (s) => pointOf(`foot_${s}`, a, rig).distanceTo(pointOf(`foot_${s}`, b, rig));
  return d('r') >= d('l') ? 'foot_r' : 'foot_l';
}

function pathPoints(compiled, rig, c) {
  const pts = [];
  let frame;
  for (let i = 0; i <= 40; i++) {
    frame = compiled.sample(c.from + ((c.to - c.from) * i) / 40, frame);
    pts.push(pointOf(c.of, frame, rig).clone());
  }
  return pts;
}
const lengthOf = (pts) => pts.reduce((s, p, i) => (i ? s + p.distanceTo(pts[i - 1]) : 0), 0);

// ---------------------------------------------------------------- views
function segDistance(p1, q1, p2, q2) { // shortest distance between two segments
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.lengthSq(), e = d2.lengthSq(), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2);
  const den = a * e - b * b;
  let s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}

export const viewDirection = (azimuth, elevation) => V(
  Math.sin(azimuth * DEG) * Math.cos(elevation * DEG), Math.sin(elevation * DEG),
  Math.cos(azimuth * DEG) * Math.cos(elevation * DEG));

/** Distance from the sight line (camera to `target`) to the trunk line pelvis..head. */
export function trunkClearance(view, target, frame, rig) {
  const focus = Array.isArray(view.focus) ? V(...view.focus) : pointOf(view.focus, frame, rig);
  const camera = focus.clone().addScaledVector(viewDirection(view.azimuth, view.elevation), view.distance);
  const pts = TRUNK.map((n) => pointOf(n, frame, rig));
  return Math.min(segDistance(camera, target, pts[0], pts[1]), segDistance(camera, target, pts[1], pts[2]));
}

/** How well a direction shows the callout, 0..1. */
function showing(callout, frame, rig, compiled) {
  if (callout.type === 'angle') {
    const [a, b, c] = callout.joints.map((j) => pointOf(j, frame, rig));
    const u = a.clone().sub(b).normalize(), w = c.clone().sub(b).normalize();
    const n = u.clone().cross(w);
    // a nearly straight joint has no clear plane: stand square to the limb
    if (n.length() < 0.25) return (d) => d.clone().cross(u).length();
    n.normalize();
    return (d) => Math.abs(d.dot(n));
  }
  if (callout.type === 'path') {
    const pts = pathPoints(compiled, rig, callout);
    const total = lengthOf(pts);
    return (d) => {
      let sum = 0;
      for (let i = 1; i < pts.length; i++) {
        const s = pts[i].clone().sub(pts[i - 1]);
        sum += s.addScaledVector(d, -s.dot(d)).length();
      }
      return sum / total;
    };
  }
  if (callout.type === 'spin' && callout.around === 'forearm_r') {
    const axis = pointOf('hand_r', frame, rig).clone().sub(pointOf('forearm_r', frame, rig)).normalize();
    return (d) => Math.abs(d.dot(axis));
  }
  if (callout.type === 'height') { // side on to the line from the hips to the racket
    const out = pointOf(callout.of, frame, rig).clone().sub(pointOf('pelvis', frame, rig)).setY(0).normalize();
    return (d) => d.clone().setY(0).normalize().cross(out).length();
  }
  return (d) => d.y; // turns, twists and rings are read from above
}

function chooseView(callouts, frame, rig, compiled) {
  const main = callouts[0];
  const height = callouts.find((c) => c.type === 'height');
  const flat = main.type === 'turn' || main.type === 'twist' || (main.type === 'spin' && main.around !== 'forearm_r');
  let focus, target, distance;
  if (flat) {
    focus = 'body';
    target = pointOf('body', frame, rig);
    distance = 3.3;
  } else if (main.type === 'path') {
    const pts = pathPoints(compiled, rig, main);
    const box = new THREE.Box3().setFromPoints([...pts, pointOf('pelvis', frame, rig)]);
    target = box.getCenter(V());
    focus = target.toArray();
    distance = Math.max(3.2, (box.getSize(V()).length() * 0.62) / TAN_HALF_FOV);
  } else {
    focus = main.type === 'angle' ? main.joints[1] : main.around;
    target = pointOf(focus, frame, rig);
    distance = main.type === 'angle' && main.joints[1].startsWith('shin') ? 2.8 : 2.5;
  }
  if (height && !flat) { // the whole line from the ground must be in view
    const top = pointOf(height.of, frame, rig);
    const mid = top.clone().lerp(pointOf('pelvis', frame, rig), 0.35);
    target = V(mid.x, Math.max(0.8, top.y * 0.55), mid.z);
    focus = target.toArray();
    distance = Math.max(3.4, (Math.max(top.y, 1.7) * 0.68) / TAN_HALF_FOV);
  }
  if (Array.isArray(focus)) focus = focus.map((x) => Math.round(x * 1000) / 1000);
  distance = Math.round(distance * 100) / 100;

  const shown = main.type === 'angle' ? pointOf(main.joints[1], frame, rig) : null;
  const fits = callouts.map((c) => showing(c, frame, rig, compiled));
  const azimuths = flat ? [180, 0, 150, -150, 30, -30] : Array.from({ length: 36 }, (_, i) => i * 10 - 170);
  const elevations = flat ? [44, 40, 50] : [8, 15, 25, 35, 45, 55];
  let best = null, bestScore = -Infinity;
  for (const azimuth of azimuths) {
    for (const elevation of elevations) {
      const view = { azimuth, elevation, distance, focus };
      const d = viewDirection(azimuth, elevation);
      let score = fits[0](d) + fits.slice(1).reduce((s, f) => s + 0.25 * f(d), 0) - 0.003 * Math.abs(elevation - (flat ? 44 : 12));
      if (!flat) {
        let clear = trunkClearance(view, target, frame, rig);
        if (shown) clear = Math.min(clear, trunkClearance(view, shown, frame, rig));
        if (clear < CLEAR) score -= 2 + (CLEAR - clear) * 10;
      }
      if (score > bestScore) { bestScore = score; best = view; }
    }
  }
  return best;
}

// ---------------------------------------------------------------- key points
function strokePlan(compiled, rig) {
  const def = compiled.def;
  const id = String(def.id), two = !!def.twoHanded, tc = compiled.contactTime;
  const has = (p) => !!windowOf(compiled, p);
  const at = (p, f) => { const [a, b] = windowOf(compiled, p); return a + (b - a) * f; };
  const serve = has('trophy');
  const volley = has('step') && has('hold') && !has('drop');
  const spin = (around, from, to) => {
    const a = compiled.telemetry(from), b = compiled.telemetry(to);
    const delta = around === 'forearm_r' ? b.forearmPronation - a.forearmPronation
      : around === 'pelvis' ? b.hipYaw - a.hipYaw : b.shoulderYaw - a.shoulderYaw;
    const dir = delta < 0 ? -1 : 1;
    const label = around === 'forearm_r' ? (dir > 0 ? 'Forearm turns in' : 'Forearm turns out')
      : around === 'pelvis' ? 'Hips turn' : 'Chest turns';
    return { type: 'spin', around, dir, label };
  };
  const elbows = two ? [ELBOW('r', 'Right elbow'), ELBOW('l', 'Left elbow')] : [ELBOW('r')];
  const lowest = (phase) => scan(compiled, windowOf(compiled, phase)[0], tc - 0.06, (f) => -f.racket.head.y);
  const turned = (phase) => scan(compiled, ...windowOf(compiled, phase),
    (f, t) => measure(TURN('shoulders'), f, rig) - t * 0.01);
  const list = [];
  const add = (phase, time, callouts) => list.push({ phase, time, callouts });

  if (serve) {
    const trophy = scan(compiled, at('trophy', 0.2), at('trophy', 1), (f) => measure(KNEE('r'), f, rig));
    add('trophy', trophy, [KNEE('r'), ELBOW('r'), TWIST]);
    const drop = lowest('drop');
    add('drop', drop, [ELBOW('r'), PATH('racket.head', trophy, drop)]);
    const drive = Math.max(drop + 0.05, at('drive', 0.6));
    add('drive', drive, [PATH('racket.head', drop, drive), ELBOW('r')]);
    add('contact', tc, [ELBOW('r'), HEIGHT, spin('forearm_r', tc - 0.06, tc + 0.03)]);
    const pro = at('pronate', 0.6);
    add('pronate', pro, [spin('forearm_r', tc - 0.02, pro), PATH('racket.head', tc, pro)]);
    const land = at('land', 0.6);
    add('land', land, [KNEE('l'), PATH('racket.head', pro, land)]);
    return list;
  }

  if (volley) {
    const turn = at('turn', 0.9);
    add('turn', turn, [TURN('shoulders'), ELBOW('r')]);
    const step = at('step', 0.8);
    const foot = mover(compiled, rig, at('step', 0), tc);
    add('step', step, [PATH(foot, at('step', 0), step, 'Step'), KNEE(foot.slice(-1))]);
    add('contact', tc, [ELBOW('r'), WRIST('r', 'Firm wrist'), HEIGHT]);
    const hold = at('hold', 0.7);
    add('hold', hold, [PATH('racket.head', tc - 0.08, hold, 'Short punch'), WRIST('r', 'Firm wrist')]);
    return list;
  }

  const turnAt = turned('turn');
  add('turn', turnAt, [TURN('shoulders'), ...(has('load') ? [] : [TWIST])]);
  let previous = turnAt;
  if (has('load') || has('set')) {
    const p = has('load') ? 'load' : 'set';
    previous = Math.max(turnAt + 0.12, at(p, 0.65));
    add(p, previous, [TWIST, KNEE(moreBent(compiled.sample(previous), rig))]);
  }
  if (has('lower')) {
    previous = at('lower', 0.85);
    add('lower', previous, [KNEE(moreBent(compiled.sample(previous), rig)), ELBOW('r'), { type: 'height', of: 'racket.head', label: 'Racket height' }]);
  }
  if (has('drop')) {
    const from = previous;
    previous = Math.max(from + 0.08, lowest('drop'));
    add('drop', previous, [ELBOW('r', two ? 'Right elbow' : 'Elbow'), PATH('racket.head', from, previous, 'Racket drop')]);
  }
  if (has('swing')) {
    const a = Math.max(windowOf(compiled, 'swing')[0], previous + 0.04), b = tc - 0.04;
    let t = (a + b) / 2;
    if (has('drop') && b > a) {
      let best = -Infinity;
      for (let u = a; u <= b; u += 0.01) { const w = compiled.telemetry(u).wristExtension; if (w > best) { best = w; t = u; } }
    }
    const main = id === 'overhead_smash' ? ELBOW('r') : id === 'backhand_slice' || id === 'drop_shot'
      ? ELBOW('r') : WRIST(two ? 'l' : 'r', two ? 'Left wrist' : 'Wrist lay-back');
    add('swing', t, [main, PATH('racket.head', previous, tc)]); // the arrow runs on to the ball
    previous = t;
  }
  add('contact', tc, [...elbows, HEIGHT]);

  const after = ['cradle', 'lift', 'finish', 'carry', 'extend'].filter(has);
  const last = after.includes('finish') ? 'finish' : after[0];
  if (after.includes('cradle')) {
    const t = at('cradle', 0.6);
    add('cradle', t, [PATH('racket.head', tc, t, 'Cradle'), ELBOW('r')]);
  }
  if (last && last !== 'cradle') {
    const t = Math.min(compiled.duration - 0.05, at(last, last === 'lift' ? 0.7 : 0.6));
    const second = last === 'lift' || id === 'drop_shot' ? KNEE('r')
      : id === 'backhand_slice' ? ELBOW('r') : spin(two || id === 'backhand_one_handed' ? 'spine_05' : 'forearm_r', tc, t);
    add(last, t, [PATH('racket.head', tc - 0.04, t, last === 'lift' ? 'Lift' : 'Follow through'), second]);
  }
  // at most seven stops
  return list.length > 7 ? list.filter((k) => k.phase !== 'load') : list;
}

function footworkPlan(compiled, rig) {
  const texts = FOOTWORK[compiled.def.id] ?? {};
  const ids = Object.keys(texts).length ? Object.keys(texts) : compiled.phases.slice(1, 5).map((p) => p.id);
  return ids.filter((p) => windowOf(compiled, p)).map((phase) => {
    const [a, b] = windowOf(compiled, phase);
    let time = a + (b - a) * 0.6;
    if (phase === 'hop') time = scan(compiled, a, b, (f) => pointOf('pelvis', f, rig).y);
    if (phase === 'land') time = scan(compiled, a, b, (f) => measure(KNEE('r'), f, rig) + measure(KNEE('l'), f, rig));
    time = Math.min(time, compiled.duration - 0.02);
    const frame = compiled.sample(time);
    const knee = KNEE(moreBent(frame, rig));
    const from = Math.max(0, Math.min(a - 0.15, time - 0.35));
    const foot = mover(compiled, rig, from, time);
    const path = PATH(foot, from, time, 'Foot path');
    const moving = /push|crossover|shuffle|drop_step|run|step|recover/.test(phase);
    const turning = /turn|push|drop_step/.test(phase);
    const callouts = turning ? [TURN('hips'), path, knee] : moving ? [path, knee] : [knee, TURN('hips'), path];
    return { phase, time, callouts, title: texts[phase]?.[0], text: texts[phase]?.[1] };
  });
}

/** 4 to 7 key points (3 or 4 for footwork), sorted by time. */
export function buildKeyPoints(compiled, content, rig) {
  const footwork = String(compiled.def.id).startsWith('fw_');
  const plan = footwork ? footworkPlan(compiled, rig) : strokePlan(compiled, rig);
  const out = [];
  for (const k of plan) {
    const time = Math.round(clamp(k.time, 0, compiled.duration) * 1000) / 1000;
    if (out.length && time <= out[out.length - 1].time) continue;
    const step = content?.steps?.find((s) => s.phase === k.phase) ?? content?.micro?.find((s) => s.phase === k.phase);
    const fallback = k.phase[0].toUpperCase() + k.phase.slice(1).replace(/_/g, ' ');
    const frame = compiled.sample(time);
    const callouts = k.callouts.filter((c) => (c.type === 'path'
      ? c.to > c.from && lengthOf(pathPoints(compiled, rig, c)) >= MIN_PATH
      : c.type === 'spin' || measure(c, frame, rig) !== null)).slice(0, 3);
    if (!callouts.length) continue;
    out.push({
      id: k.phase,
      time,
      phase: k.phase,
      title: shortTitle(k.title ?? step?.title ?? fallback),
      text: shorten(k.text ?? step?.text ?? `Watch the ${fallback.toLowerCase()} position.`),
      view: chooseView(callouts, frame, rig, compiled),
      callouts,
    });
  }
  return out;
}
