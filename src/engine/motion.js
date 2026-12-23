// compileStroke: turns a motion file (docs/PLAN.md) into a sampled 3D performance. All maths in the
// player frame (+Y up, +Z to the net, +X the player's left), metres, seconds, degrees.
import * as THREE from 'three';
import { Track } from './interp.js';
import { solveTwoBone, twistAngle, alignBasis } from './ik.js';
import { RACKET, BALL_RADIUS, GRIPS, gripTransform, fingerAngles } from './racketSpec.js';

const DEG = Math.PI / 180;
const G = 9.81;
const NET_HEIGHT = 0.914;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrapDeg = (a) => ((a + 180) % 360 + 360) % 360 - 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Zneg = V(0, 0, -1);
const HALF_TURN = Q().setFromAxisAngle(Y, Math.PI);
const fmt = (n) => (Math.round(n * 10) / 10).toString();

const CHANNEL_DEFAULTS = {
  'pelvis.pos.x': 0, 'pelvis.pos.y': 0.92, 'pelvis.pos.z': 0, 'pelvis.yaw': 0, 'pelvis.pitch': 0, 'pelvis.roll': 0,
  'footR.x': -0.2, 'footR.z': 0, 'footR.yaw': 0, 'footR.heel': 0, 'footR.lift': 0,
  'footL.x': 0.2, 'footL.z': 0, 'footL.yaw': 0, 'footL.heel': 0, 'footL.lift': 0,
  gripR: 1, gripL: 0.3, leftOnRacket: 0, lookAtBall: 0,
};
const DISTRIBUTED = { spine: ['spine_01', 'spine_02', 'spine_03', 'spine_04', 'spine_05'], neck: ['neck_01', 'neck_02', 'head'] };
const IK_LEG = /^(thigh|shin|foot|toes)(_ease\d)?_[rl]$/;
const LEFT_CHAIN = ['scapula_l', 'upper_arm_l', 'forearm_l', 'radius_l', 'hand_l'];

// ---------------------------------------------------------------- definition -> tracks
function flatten(def, rig, errors) {
  const data = new Map(); // channel -> { t: [], v: [] }
  const put = (name, t, v) => {
    if (v === undefined) return;
    if (typeof v !== 'number' || !Number.isFinite(v)) { errors.push(`t=${t}: ${name} is not a number (${v})`); return; }
    let d = data.get(name);
    if (!d) data.set(name, (d = { t: [], v: [] }));
    if (d.t.length && d.t[d.t.length - 1] >= t) return;
    d.t.push(t);
    d.v.push(v);
  };
  const keys = Array.isArray(def.keys) ? def.keys : [];
  if (!keys.length) errors.push('no keys');
  keys.forEach((k, i) => {
    if (typeof k?.t !== 'number') errors.push(`key ${i}: missing t`);
    else if (i && !(k.t > keys[i - 1].t)) errors.push(`key ${i}: time ${k.t} does not increase (previous ${keys[i - 1].t})`);
  });
  const known = (t, path, obj, allowed) => {
    for (const k in obj) if (!allowed.includes(k)) errors.push(`t=${t}: unknown channel ${path}${k}`);
  };
  for (const key of [...keys].filter((k) => typeof k?.t === 'number').sort((a, b) => a.t - b.t)) {
    const t = key.t;
    known(t, '', key, ['t', 'pelvis', 'footR', 'footL', 'angles', 'gripR', 'gripL', 'leftOnRacket', 'lookAtBall']);
    const p = key.pelvis;
    if (p) {
      known(t, 'pelvis.', p, ['pos', 'yaw', 'pitch', 'roll']);
      if (p.pos) ['x', 'y', 'z'].forEach((a, i) => put(`pelvis.pos.${a}`, t, p.pos[i]));
      for (const a of ['yaw', 'pitch', 'roll']) put(`pelvis.${a}`, t, p[a]);
    }
    for (const foot of ['footR', 'footL']) {
      const f = key[foot];
      if (!f) continue;
      known(t, `${foot}.`, f, ['pos', 'yaw', 'heel', 'lift']);
      if (f.pos) {
        if (f.pos.length !== 2) errors.push(`t=${t}: ${foot}.pos must be [x, z]`);
        put(`${foot}.x`, t, f.pos[0]);
        put(`${foot}.z`, t, f.pos[1]);
      }
      for (const a of ['yaw', 'heel', 'lift']) put(`${foot}.${a}`, t, f[a]);
    }
    for (const joint in key.angles ?? {}) {
      const dist = DISTRIBUTED[joint];
      const i = rig.index.get(dist ? dist[0] : joint);
      if (i === undefined) { errors.push(`t=${t}: unknown joint ${joint}`); continue; }
      if (IK_LEG.test(joint)) { errors.push(`t=${t}: angles.${joint} is ignored (legs are solved from pelvis + feet)`); continue; }
      if (joint === 'root' || joint === 'pelvis') { errors.push(`t=${t}: angles.${joint} is ignored (use the pelvis channel)`); continue; }
      const dofs = rig.joints[i].dof.map((d) => d[0]);
      for (const dof in key.angles[joint]) {
        if (!dofs.includes(dof)) errors.push(`t=${t}: unknown rotation ${joint}.${dof} (has: ${dofs.join(', ') || 'none'})`);
        else put(`angles.${joint}.${dof}`, t, key.angles[joint][dof]);
      }
    }
    for (const c of ['gripR', 'gripL', 'leftOnRacket', 'lookAtBall']) put(c, t, key[c]);
  }
  const tracks = new Map();
  for (const [name, d] of data) tracks.set(name, new Track(d.t, d.v));
  return tracks;
}

function validate(def, tracks, errors) {
  const dur = def.duration;
  if (!(dur > 0)) errors.push('duration must be > 0');
  if (!(def.contactTime >= 0 && def.contactTime <= dur)) errors.push('contactTime must lie within duration');
  if (def.grip && !(def.grip in GRIPS)) errors.push(`unknown grip ${def.grip} (${Object.keys(GRIPS).join(', ')})`);
  if (!Array.isArray(def.phases) || !def.phases.length) errors.push('phases missing');
  else def.phases.forEach((p, i) => {
    if (i && !(p.t > def.phases[i - 1].t)) errors.push(`phase ${p.id}: times do not increase`);
    if (p.t > dur) errors.push(`phase ${p.id} starts after the end`);
  });
  const keys = def.keys ?? [];
  if (keys.length) {
    if (keys[0].t !== 0) errors.push(`first key is at t=${keys[0].t}, expected 0`);
    if (Math.abs(keys[keys.length - 1].t - dur) > 1e-6) errors.push(`last key is at t=${keys[keys.length - 1].t}, duration is ${dur}`);
  }
  if (def.loop) {
    for (const [name, tr] of tracks) {
      const a = tr.v[0], b = tr.v[tr.v.length - 1];
      if (Math.abs(a - b) > 1e-6) errors.push(`loop mismatch: ${name} starts at ${a} and ends at ${b}`);
    }
  }
  const ball = def.ball;
  if (!ball) return;
  if (!['rally', 'volley', 'toss'].includes(ball.kind)) errors.push(`ball.kind '${ball.kind}' unknown (rally, volley, toss)`);
  if (ball.kind === 'toss') {
    const rel = ball.release ?? ball.incoming?.release;
    if (!(rel >= 0 && rel < def.contactTime)) errors.push('ball: toss needs incoming.release before contactTime');
  } else {
    const inc = ball.incoming;
    if (!inc?.from || !(inc.flight > 0)) errors.push('ball: incoming needs from and flight');
    if (ball.kind === 'rally' && (!inc?.bounce || !(inc.afterBounce > 0))) errors.push('ball: rally needs incoming.bounce and afterBounce');
  }
  if (!ball.outgoing?.target || !(ball.outgoing?.flight > 0)) errors.push('ball: outgoing needs target and flight');
}

// ---------------------------------------------------------------- ball flight
// A flight segment has a constant acceleration: gravity, plus the spin force (Magnus) for a struck ball,
// approximated as a steady extra push down (topspin), up (backspin) or sideways (sidespin).
const GRAVITY = V(0, -G, 0);
/** spin: { top, side } in m/s^2. top > 0 pushes the ball down, top < 0 holds it up, side > 0 curves to the player's left. */
const spinAccel = (spin) => V(spin?.side ?? 0, -G - (spin?.top ?? 0), 0);
const segment = (t0, t1, p0, p1, a = GRAVITY) => {
  const T = t1 - t0;
  const v0 = p1.clone().sub(p0).divideScalar(T).addScaledVector(a, -0.5 * T);
  return { t0, t1, p0: p0.clone(), v0, a };
};
const segPos = (s, t, out) => {
  const u = t - s.t0;
  return out.copy(s.p0).addScaledVector(s.v0, u).addScaledVector(s.a ?? GRAVITY, 0.5 * u * u);
};
const segVel = (s, t, out = V()) => out.copy(s.v0).addScaledVector(s.a ?? GRAVITY, t - s.t0);

// ---------------------------------------------------------------- compile
export function compileStroke(def, rig) {
  const errors = [];
  const tracks = flatten(def, rig, errors);
  validate(def, tracks, errors);
  const meta = rig.meta;
  const J = (n) => rig.index.get(n);
  const jp = (n) => rig.joints[J(n)].position;
  const axisOf = (n, d) => rig.joints[J(n)].dof.find((x) => x[0] === d)[1];
  const floorOffset = meta.poses?.stand?.rootTranslation?.[1] ?? meta.poses?.rest?.rootTranslation?.[1] ?? 0.0742;
  const duration = def.duration, contactTime = def.contactTime;
  let phases = (def.phases ?? []).map((p) => ({ ...p }));
  let warp = (t) => t; // swing re-timing, see buildRetime()
  let retimeInfo = null;

  // def.jumpBoost { from, to, height }: a smooth extra rise of the whole body while it is in the air
  const jumpBoost = (t) => {
    const j = def.jumpBoost;
    if (!j || t <= j.from || t >= j.to) return 0;
    const s = Math.sin((Math.PI * (t - j.from)) / (j.to - j.from));
    return j.height * s * s;
  };
  // def.adjust(name, t, value, sampleAt) may reshape any channel (engine/params.js); absent on authored files
  const adjusted = (name, t, tr) => {
    const at = (u) => (tr ? tr.sample(u) : CHANNEL_DEFAULTS[name] ?? 0);
    return def.adjust ? def.adjust(name, t, at(t), at) : at(t);
  };
  const channel = (name, t) => adjusted(name, t, tracks.get(name));

  // authored joint angle channels
  const authored = [];
  for (const [name, track] of tracks) {
    if (!name.startsWith('angles.')) continue;
    const [, joint, dof] = name.split('.');
    authored.push({ name, joint, dof, track });
  }
  for (const name of def.adjustChannels ?? []) { // angle channels a def.adjust needs that no key sets
    const [, joint, dof] = name.split('.');
    if (!tracks.has(name)) authored.push({ name, joint, dof, track: null });
  }

  // ---- constant geometry
  const grip = gripTransform(meta, 'r', def.grip ?? 'eastern');
  const leftGrip = gripTransform(meta, 'l', 'eastern');
  const leftGripInv = leftGrip.quat.clone().invert();

  const legs = ['r', 'l'].map((s) => {
    const thigh = J(`thigh_${s}`), shin = J(`shin_${s}`), foot = J(`foot_${s}`), toes = J(`toes_${s}`);
    const heel = meta.anchors[`heel_${s}`].offset, ball = meta.anchors[`ball_${s}`].offset;
    const hp = jp(`foot_${s}`).clone().add(V(...heel)), bp = jp(`toes_${s}`).clone().add(V(...ball));
    const heading = Math.atan2(bp.x - hp.x, bp.z - hp.z); // rest toe-out
    const align = Q().setFromAxisAngle(Y, -heading);
    return {
      s, key: s === 'r' ? 'footR' : 'footL', thigh, shin, foot, toes, align,
      u0: rig.joints[shin].offset.clone(), f0: rig.joints[foot].offset.clone(),
      axis: axisOf(`shin_${s}`, 'flexion'), range: rig.limit(shin, 'flexion'),
      rel: jp(`foot_${s}`).clone().sub(jp(`toes_${s}`)).applyQuaternion(align),
      ankleHeight: jp(`foot_${s}`).y + floorOffset,
    };
  });

  const armL = {
    scap: J('scapula_l'), upper: J('upper_arm_l'), fore: J('forearm_l'), radius: J('radius_l'), hand: J('hand_l'),
    spine: J('spine_05'),
  };
  armL.u0 = rig.joints[armL.fore].offset.clone();
  armL.f0 = rig.joints[armL.radius].offset.clone().add(rig.joints[armL.hand].offset);
  armL.axis = axisOf('forearm_l', 'flexion');
  armL.range = rig.limit(armL.fore, 'flexion');
  armL.supAxis = axisOf('radius_l', 'supination');
  armL.supRange = rig.limit(armL.radius, 'supination');
  armL.rhythm = rig.arms.find((a) => a.arm === armL.upper);
  const handBasisL = (() => { // rest directions of the left hand: fingers, thumb side, palm anchor
    const d = jp('hand_l').clone().sub(jp('forearm_l')).normalize();
    const r = jp('index_01_l').clone().sub(jp('little_01_l'));
    r.addScaledVector(d, -r.dot(d)).normalize();
    return { d, r, anchor: V(...meta.anchors.palm_l.offset) };
  })();
  const palmBall = V(...meta.anchors.flat_palm_l.offset)
    .addScaledVector(V(...meta.anchors.palm_l.back).normalize(), -BALL_RADIUS);

  // ---- per-frame pose
  const angleStore = {};
  const slot = (j) => (angleStore[j] ??= {});

  function newFrame() {
    return {
      t: 0, phase: phases[0]?.id ?? '',
      quats: rig.joints.map(() => Q()), rootPos: V(),
      joints: { pos: rig.joints.map(() => V()), rot: rig.joints.map(() => Q()) },
      racket: { pos: V(), quat: Q(), head: V(), tip: V(), butt: V(), normal: V() },
      ball: { pos: V(), visible: false },
      warnings: [], info: {},
    };
  }

  function phaseAt(t) {
    let id = phases[0]?.id ?? '';
    for (const p of phases) if (t >= p.t - 1e-9) id = p.id;
    return id;
  }

  const forward = (yawDeg, out) => out.set(Math.sin(yawDeg * DEG), 0, Math.cos(yawDeg * DEG));
  const tq = Q(), tq2 = Q(), tq3 = Q(), tv = V(), tv2 = V(), tv3 = V();

  function updateRacket(f) {
    const hand = J('hand_r');
    const r = f.racket;
    r.pos.copy(grip.pos).applyQuaternion(f.joints.rot[hand]).add(f.joints.pos[hand]);
    r.quat.multiplyQuaternions(f.joints.rot[hand], grip.quat);
    r.head.set(0, RACKET.stringCentre, 0).applyQuaternion(r.quat).add(r.pos);
    r.tip.set(0, RACKET.tip, 0).applyQuaternion(r.quat).add(r.pos);
    r.butt.set(0, RACKET.butt, 0).applyQuaternion(r.quat).add(r.pos);
    r.normal.set(0, 0, 1).applyQuaternion(r.quat);
  }

  function solveLegs(f, rootQ, pelvisPos, pelvisYaw, t) {
    const pelvisRest = jp('pelvis');
    for (const leg of legs) {
      const x = channel(`${leg.key}.x`, t), z = channel(`${leg.key}.z`, t);
      const yaw = channel(`${leg.key}.yaw`, t), heel = channel(`${leg.key}.heel`, t), lift = channel(`${leg.key}.lift`, t) + jumpBoost(t);
      const Qyaw = tq.setFromAxisAngle(Y, yaw * DEG);
      // heel raise pivots about the toe joint, so the toes stay where they are
      const ankle = V(x, leg.ankleHeight + lift, z);
      const pivot = tv.copy(leg.rel).applyQuaternion(Qyaw).negate().add(ankle);
      const Qpitched = tq2.copy(Qyaw).multiply(tq3.setFromAxisAngle(X, heel * DEG));
      ankle.copy(leg.rel).applyQuaternion(Qpitched).add(pivot);
      const Qfoot = Qpitched.multiply(leg.align).clone();
      const toeFollow = clamp(lift / 0.15, 0, 1);
      const Qtoes = Qyaw.clone().multiply(tq3.setFromAxisAngle(X, heel * toeFollow * DEG)).multiply(leg.align);

      const hip = tv2.copy(jp(`thigh_${leg.s}`)).sub(pelvisRest).applyQuaternion(rootQ).add(pelvisPos);
      const target = ankle.sub(hip);
      const pole = forward(yaw, tv3).multiplyScalar(0.65).addScaledVector(forward(pelvisYaw, V()), 0.35);
      const Qthigh = Q();
      const res = solveTwoBone(leg.u0, leg.f0, leg.axis, leg.range, target, pole, Qthigh);
      if (res.shortfall > 0.005) f.warnings.push(`leg ${leg.s.toUpperCase()} overstretched by ${fmt(res.shortfall * 100)} cm`);
      if (res.excess > 0.01) f.warnings.push(`leg ${leg.s.toUpperCase()} over-folded by ${fmt(res.excess * 100)} cm`);
      f.info[`knee${leg.s.toUpperCase()}`] = res.flexion;
      f.quats[leg.thigh].copy(rootQ).invert().multiply(Qthigh);
      f.quats[leg.shin].setFromAxisAngle(leg.axis, res.flexion * DEG);
      f.quats[leg.foot].copy(Qthigh).multiply(f.quats[leg.shin]).invert().multiply(Qfoot);
      f.quats[leg.toes].copy(Qfoot).invert().multiply(Qtoes);
    }
  }

  // ---- left hand on the racket
  function leftHandTarget(f, outQ, outPos) {
    const r = f.racket;
    const shaft = tv.set(0, 1, 0).applyQuaternion(r.quat);
    if (def.twoHanded) {
      // an eastern forehand grip for the left hand: its forehand face is the racket's backhand face
      outQ.copy(r.quat).multiply(HALF_TURN).multiply(leftGripInv);
      outPos.copy(leftGrip.pos).applyQuaternion(outQ).negate().add(r.pos).addScaledVector(shaft, RACKET.topHand);
    } else {
      // cradle the throat: fingers across the shaft, thumb towards the tip, palm facing back at the body
      const throat = V().copy(r.pos).addScaledVector(shaft, RACKET.throat);
      const thorax = f.joints.rot[armL.spine];
      const d = throat.clone().sub(f.joints.pos[armL.upper]).normalize();
      d.add(tv2.set(-0.35, 0.1, 0.25).applyQuaternion(thorax));
      d.addScaledVector(shaft, -d.dot(shaft)).normalize();
      alignBasis(handBasisL.d, handBasisL.r, d, shaft, outQ);
      outPos.copy(handBasisL.anchor).applyQuaternion(outQ).negate().add(throat);
    }
  }

  // One arm solution for a given swivel of the elbow about the shoulder-wrist line.
  function armSolution(f, handQ, wristPos, swivel, sol) {
    const thorax = f.joints.rot[armL.spine];
    const thoraxPos = f.joints.pos[armL.spine];
    const scapPivot = tv.copy(rig.joints[armL.scap].offset).applyQuaternion(thorax).add(thoraxPos);
    const scapAngles = angleStore.scapula_l;
    const keyedQ = rig.compose(armL.scap, scapAngles, sol.scapQ);
    const A = sol.A.identity();
    const S = V(), target = V(), pole = V();
    for (let it = 0; it < 3; it++) {
      S.copy(rig.joints[armL.upper].offset).applyQuaternion(it ? sol.scapQ : keyedQ).applyQuaternion(thorax).add(scapPivot);
      target.copy(wristPos).sub(S);
      pole.set(0.6, -1, -0.45).applyQuaternion(thorax);
      if (swivel) pole.applyQuaternion(tq.setFromAxisAngle(tv2.copy(target).normalize(), swivel * DEG));
      const Qupper = Q();
      sol.res = solveTwoBone(armL.u0, armL.f0, armL.axis, armL.range, target, pole, Qupper);
      A.copy(thorax).invert().multiply(Qupper);
      const turn = armL.rhythm ? rig.rhythmTurn(armL.rhythm, A) : 0;
      if (armL.rhythm) rig.composeGirdle(armL.rhythm.girdle[0], scapAngles, turn, sol.scapQ);
    }
    sol.upperQ.copy(sol.scapQ).invert().multiply(A);
    sol.foreQ.setFromAxisAngle(armL.axis, sol.res.flexion * DEG);
    const foreWorld = tq2.copy(thorax).multiply(A).multiply(sol.foreQ);
    const R = tq3.copy(foreWorld).invert().multiply(handQ);
    // forearm twist about the radius axis, the rest is the wrist
    let twist = twistAngle(R, armL.supAxis) / DEG;
    const [lo, hi] = armL.supRange;
    if (twist < lo || twist > hi) {
      const alt = twist > 0 ? twist - 360 : twist + 360;
      const dist = (a) => (a < lo ? lo - a : a > hi ? a - hi : 0);
      if (dist(alt) < dist(twist)) twist = alt;
    }
    const sup = clamp(twist, lo, hi);
    sol.twistOver = Math.abs(twist - sup);
    sol.radiusQ.setFromAxisAngle(armL.supAxis, sup * DEG);
    sol.handQ.copy(sol.radiusQ).invert().multiply(R);
    sol.wristBend = 2 * Math.acos(Math.min(1, Math.abs(sol.handQ.w))) / DEG;
  }

  const sol = { scapQ: Q(), upperQ: Q(), foreQ: Q(), radiusQ: Q(), handQ: Q(), A: Q() };
  const SWIVELS = [-90, -70, -50, -35, -20, -8, 0, 8, 20, 35, 50, 70, 90];

  function solveLeftArm(f, weight) {
    const handQ = Q(), pos = V();
    leftHandTarget(f, handQ, pos);
    // choose the elbow swivel as a soft minimum of wrist strain, so it stays continuous in time
    let sum = 0, total = 0, best = Infinity;
    const costs = SWIVELS.map((s) => {
      armSolution(f, handQ, pos, s, sol);
      const c = (sol.wristBend / 40) ** 2 + (sol.twistOver / 25) ** 2 + (s / 40) ** 2;
      best = Math.min(best, c);
      return c;
    });
    SWIVELS.forEach((s, i) => {
      const w = Math.exp(-(costs[i] - best) * 3);
      sum += w * s;
      total += w;
    });
    armSolution(f, handQ, pos, sum / total, sol);
    if (weight > 0.99) {
      if (sol.res.shortfall > 0.015) f.warnings.push(`left hand cannot reach the racket by ${fmt(sol.res.shortfall * 100)} cm`);
      if (sol.res.excess > 0.02) f.warnings.push(`left hand target is ${fmt(sol.res.excess * 100)} cm too close to the shoulder`);
      if (sol.wristBend > 95) f.warnings.push(`left wrist bent ${fmt(sol.wristBend)} deg to hold the racket`);
      if (sol.twistOver > 30) f.warnings.push(`left forearm ${fmt(sol.twistOver)} deg past its twist range to hold the racket`);
    }
    const target = [sol.scapQ, sol.upperQ, sol.foreQ, sol.radiusQ, sol.handQ];
    LEFT_CHAIN.forEach((n, i) => f.quats[J(n)].slerp(target[i], weight));
  }

  // ---- ball
  const balls = def.ball && !errors.some((e) => e.startsWith('ball')) ? def.ball : null;
  const flight = { incoming: null, outgoing: null, release: 0, start: 0, end: 0, contact: V() };

  function ballAt(t, f, out) {
    if (!balls) return false;
    if (t > contactTime + 1e-9) {
      const [a, b] = flight.outgoing;
      segPos(t <= a.t1 ? a : b, t, out);
      return t <= b.t1;
    }
    if (balls.kind === 'toss') {
      if (t < flight.release) {
        out.copy(palmBall).applyQuaternion(f.joints.rot[armL.hand]).add(f.joints.pos[armL.hand]);
        return true;
      }
      segPos(flight.incoming[0], t, out);
      return true;
    }
    const segs = flight.incoming;
    const s = segs.length > 1 && t > segs[0].t1 ? segs[1] : segs[0];
    segPos(s, Math.max(t, segs[0].t0), out);
    return t >= segs[0].t0 - 1e-9;
  }

  // ---- neck
  function lookAtBall(f, weight, ballPos) {
    const head = J('head');
    const thorax = f.joints.rot[armL.spine];
    const eye = V(0, 0.05, 0.08).applyQuaternion(f.joints.rot[head]).add(f.joints.pos[head]);
    const d = ballPos.clone().sub(eye).applyQuaternion(tq.copy(thorax).invert()).normalize();
    let yaw = Math.atan2(d.x, d.z) / DEG;
    const pitch = Math.atan2(-d.y, Math.hypot(d.x, d.z)) / DEG; // + looks down, like neck flexion
    // fade out for a ball well behind, so the head does not flip from one side to the other
    yaw = clamp(yaw, -60, 60) * clamp((180 - Math.abs(yaw)) / 50, 0, 1);
    let ky = 0, kf = 0;
    for (const n of DISTRIBUTED.neck) {
      ky += angleStore[n]?.rotation ?? 0;
      kf += angleStore[n]?.flexion ?? 0;
    }
    const ty = ky + (yaw - ky) * weight;
    const tf = kf + (clamp(pitch, -55, 45) - kf) * weight;
    for (const n of DISTRIBUTED.neck) {
      const i = J(n);
      const a = angleStore[n] ?? {};
      rig.compose(i, {
        flexion: clamp(tf / 3, ...rig.limit(i, 'flexion')),
        rotation: clamp(ty / 3, ...rig.limit(i, 'rotation')),
        side_bend: clamp(a.side_bend ?? 0, ...rig.limit(i, 'side_bend')),
      }, f.quats[i]);
    }
  }

  /** mode: 'full' | 'racket' (skips legs, left arm, ball and head) | 'body' (skips ball and head). */
  function pose(t, f, mode = 'full') {
    const tReal = clamp(t, 0, duration);
    t = warp(tReal);
    f.t = tReal;
    f.phase = phaseAt(tReal);
    f.warnings.length = 0;

    for (const k in angleStore) for (const d in angleStore[k]) angleStore[k][d] = 0;
    fingerAngles(angleStore, 'r', clamp(channel('gripR', t), 0, 1));
    fingerAngles(angleStore, 'l', clamp(channel('gripL', t), 0, 1));
    slot('scapula_r'); slot('scapula_l');
    for (const a of authored) {
      const v = adjusted(a.name, t, a.track);
      const chain = DISTRIBUTED[a.joint];
      if (chain) for (const n of chain) slot(n)[a.dof] = (slot(n)[a.dof] ?? 0) + v / chain.length;
      else slot(a.joint)[a.dof] = v;
    }
    const { clamped } = rig.solve(angleStore, f.quats);
    for (const c of clamped) f.warnings.push(`limit ${c.joint}.${c.dof} ${fmt(c.value)} clamped to ${c.limit}`);
    const used = (j, d) => clamp(angleStore[j]?.[d] ?? 0, ...rig.limit(J(j), d));
    f.info.wristFlexion = used('hand_r', 'flexion');
    f.info.wristDeviation = used('hand_r', 'deviation');
    f.info.supination = used('radius_r', 'supination');
    f.info.elbow = used('forearm_r', 'flexion');
    f.info.rotation = used('upper_arm_r', 'rotation');

    // pelvis: the root joint carries yaw, pitch, roll and is placed so that the pelvis joint lands on pelvis.pos
    const yaw = channel('pelvis.yaw', t);
    const rootQ = Q().setFromAxisAngle(Y, yaw * DEG)
      .multiply(tq.setFromAxisAngle(X, channel('pelvis.pitch', t) * DEG))
      .multiply(tq.setFromAxisAngle(Zneg, channel('pelvis.roll', t) * DEG));
    const pelvisPos = V(channel('pelvis.pos.x', t), channel('pelvis.pos.y', t) + jumpBoost(t), channel('pelvis.pos.z', t));
    f.quats[J('root')].copy(rootQ);
    f.quats[J('pelvis')].identity();
    f.rootPos.copy(jp('pelvis')).applyQuaternion(rootQ).negate().add(pelvisPos);

    if (mode !== 'racket') solveLegs(f, rootQ, pelvisPos, yaw, t);
    rig.applyDrivers(f.quats);
    rig.fk(f.quats, f.rootPos, f.joints);
    updateRacket(f);
    if (mode === 'racket') return f;

    const onRacket = clamp(channel('leftOnRacket', t), 0, 1);
    if (onRacket > 0.001) {
      solveLeftArm(f, onRacket);
      rig.applyDrivers(f.quats);
      rig.fk(f.quats, f.rootPos, f.joints);
    }
    if (mode === 'body') return f;

    f.ball.visible = ballAt(tReal, f, f.ball.pos);
    const look = clamp(channel('lookAtBall', t), 0, 1);
    if (look > 0.001 && balls) {
      // before the ball appears, look to where it will come from; after it is gone, to where it went
      const at = V().copy(f.ball.pos);
      if (!f.ball.visible) segPos(tReal < contactTime ? flight.incoming[0] : flight.outgoing[1],
        tReal < contactTime ? flight.incoming[0].t0 : flight.outgoing[1].t1, at);
      lookAtBall(f, look, at);
      rig.applyDrivers(f.quats);
      rig.fk(f.quats, f.rootPos, f.joints);
    }
    return f;
  }

  // ---- precompute the ball from the posed racket and hand
  let hitSign = 1;
  if (balls) {
    const c = pose(contactTime, newFrame(), 'body');
    flight.contact.copy(c.racket.head);
    const out = balls.outgoing;
    const land = V(out.target[0], BALL_RADIUS, out.target[1]);
    const a = segment(contactTime, contactTime + out.flight, flight.contact, land, spinAccel(out.spin));
    const v1 = segVel(a, a.t1);
    // bounce: topspin keeps its pace and jumps, backspin checks and stays low; kick adds a sideways hop
    const top = out.spin?.top ?? 0;
    const keep = clamp(0.72 + 0.02 * top, 0.5, 0.88), up = clamp(0.74 + 0.012 * top, 0.6, 0.9);
    const b = { t0: a.t1, t1: a.t1 + 0.4, p0: land.clone(), a: GRAVITY,
      v0: V(v1.x * keep + (out.spin?.kick ?? 0), -v1.y * up, v1.z * keep) };
    flight.outgoing = [a, b];
    flight.end = b.t1;
    if (balls.kind === 'toss') {
      flight.release = balls.release ?? balls.incoming.release;
      const at = pose(flight.release, newFrame(), 'body');
      const p = V().copy(palmBall).applyQuaternion(at.joints.rot[armL.hand]).add(at.joints.pos[armL.hand]);
      flight.incoming = [segment(flight.release, contactTime, p, flight.contact)];
      const handAt = (t) => {
        const h = pose(t, newFrame(), 'body');
        return V().copy(palmBall).applyQuaternion(h.joints.rot[armL.hand]).add(h.joints.pos[armL.hand]);
      };
      flight.handVelocity = handAt(flight.release + 0.004).sub(handAt(flight.release - 0.004)).divideScalar(0.008);
      const s = flight.incoming[0];
      const tApex = clamp(s.v0.y / G, 0, contactTime - flight.release);
      flight.apex = segPos(s, flight.release + tApex, V()).y;
      flight.apexTime = flight.release + tApex;
    } else {
      const inc = balls.incoming;
      const from = V(...inc.from);
      if (balls.kind === 'rally') {
        const tb = contactTime - inc.afterBounce;
        const bounce = V(inc.bounce[0], BALL_RADIUS, inc.bounce[1]);
        flight.incoming = [segment(tb - inc.flight, tb, from, bounce), segment(tb, contactTime, bounce, flight.contact)];
      } else {
        flight.incoming = [segment(contactTime - inc.flight, contactTime, from, flight.contact)];
      }
    }
    flight.start = balls.kind === 'toss' ? 0 : flight.incoming[0].t0;
  }
  {
    const c = pose(contactTime, newFrame(), 'body');
    const dir = flight.outgoing ? flight.outgoing[0].v0.clone().setY(0).normalize() : V(0, 0, 1);
    let d = c.racket.normal.dot(dir);
    if (Math.abs(d) < 0.15) {
      const a = pose(contactTime - 0.004, newFrame(), 'racket').racket.head;
      const b = pose(contactTime + 0.004, newFrame(), 'racket').racket.head;
      d = c.racket.normal.dot(b.clone().sub(a));
    }
    hitSign = d < 0 ? -1 : 1;
  }

  // ---- public
  const fa = newFrame(), fb = newFrame(), fc = newFrame();
  const HALF = 0.004;

  function headVelocity(t, out) {
    const t0 = clamp(t - HALF, 0, duration), t1 = clamp(t + HALF, 0, duration);
    out.copy(pose(t1, fb, 'racket').racket.head);
    return out.sub(pose(t0, fa, 'racket').racket.head).divideScalar(Math.max(1e-6, t1 - t0));
  }

  function telemetry(t) {
    t = clamp(t, 0, duration);
    const headVel = headVelocity(t, V());
    const f = pose(t, fc, 'body');
    const r = f.racket;
    const P = f.joints.pos, R = f.joints.rot;
    const n = r.normal.clone().multiplyScalar(hitSign);
    const heading = (a, b) => Math.atan2(-(b.z - a.z), b.x - a.x) / DEG; // of the right->left line
    const hipR = P[J('thigh_r')], hipL = P[J('thigh_l')];
    const shR = P[J('upper_arm_r')], shL = P[J('upper_arm_l')];
    const hipYaw = heading(hipR, hipL), shoulderYaw = heading(shR, shL);
    const humerus = P[J('forearm_r')].clone().sub(shR).normalize();
    const down = V(0, -1, 0).applyQuaternion(R[J('spine_05')]);
    return {
      t, phase: f.phase, timeToContact: contactTime - t,
      headSpeed: headVel.length(), headVel,
      pathRise: Math.atan2(headVel.y, Math.hypot(headVel.x, headVel.z)) / DEG,
      faceTilt: -Math.asin(clamp(n.y, -1, 1)) / DEG,
      faceHeading: Math.atan2(n.x, n.z) / DEG,
      wristExtension: -f.info.wristFlexion,
      wristDeviation: f.info.wristDeviation,
      forearmPronation: -f.info.supination - 90,
      elbowFlexion: f.info.elbow,
      shoulderRotation: -f.info.rotation,
      shoulderAbduction: humerus.angleTo(down) / DEG,
      hipYaw, shoulderYaw, separation: wrapDeg(shoulderYaw - hipYaw),
      kneeFlexR: f.info.kneeR, kneeFlexL: f.info.kneeL,
      contactHeight: r.head.y,
      contactFront: r.head.z - Math.max(hipR.z, hipL.z),
      headHeight: r.head.y,
      headPos: r.head.clone(),
    };
  }

  // ---- swing re-timing: keeps every authored pose and the racket path, but spreads time inside the swing
  // window so the racket head accelerates smoothly into contact and decelerates smoothly after it.
  // def.retime: false | { from, to, peak } (seconds / m/s). Default: automatic for full swings.
  function buildRetime() {
    const cfg = def.retime;
    if (cfg === false || !(contactTime > 0)) return;
    const EPS = 1.0, DT = 0.002;
    const head = (t) => pose(t, fa, 'racket').racket.head;
    const speedAt = (t) => { const a = head(t - 0.003).clone(); return head(t + 0.003).distanceTo(a) / 0.006; };
    let peak = 0;
    for (let t = contactTime - 0.04; t <= contactTime + 0.04; t += 0.004) peak = Math.max(peak, speedAt(t));
    if (!cfg && peak < 12) return;
    let autoFrom = contactTime - 0.30;
    if (cfg?.from == null) { // start at the slowest moment of the racket head before the forward swing
      let best = Infinity;
      for (let t = contactTime - 0.32; t <= contactTime - 0.10; t += 0.005) { const v = speedAt(t); if (v < best) { best = v; autoFrom = t; } }
    }
    const from = clamp(cfg?.from ?? autoFrom, 0.01, contactTime - 0.05);
    let to = clamp(cfg?.to ?? contactTime + 0.45, contactTime + 0.05, duration - 0.01);
    let n = Math.round((to - from) / DT);
    const tau = new Float64Array(n + 1), m = new Float64Array(n + 1);
    let prev = head(from).clone();
    for (let i = 0; i <= n; i++) {
      tau[i] = from + ((to - from) * i) / n;
      if (i) { const h = head(tau[i]); m[i] = m[i - 1] + h.distanceTo(prev) + EPS * (tau[i] - tau[i - 1]); prev.copy(h); }
    }
    const mAt = (t) => { const x = ((t - from) / (to - from)) * n, i = clamp(Math.floor(x), 0, n - 1); return m[i] + (m[i + 1] - m[i]) * (x - i); };
    const tauOf = (mm) => { let lo = 0, hi = n; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (m[mid] <= mm) lo = mid; else hi = mid; } const d = m[hi] - m[lo]; return tau[lo] + (d > 1e-12 ? ((mm - m[lo]) / d) * (tau[hi] - tau[lo]) : 0); };
    const mc = mAt(contactTime), L1 = mc, T1 = contactTime - from;
    if (cfg?.to == null) { // choose the end of the window so the racket slows down gently (q near 3)
      const wcGuess = (cfg?.peak ?? peak) + EPS;
      let bestI = n, bestErr = Infinity;
      for (let i = n; tau[i] >= contactTime + 0.16; i -= 5) {
        const T = tau[i] - contactTime, L = m[i] - mc, qq = wcGuess * T / L - 1, err = Math.abs(qq - 3);
        if (err < bestErr) { bestErr = err; bestI = i; }
      }
      n = bestI; to = tau[n];
    }
    const L2 = m[n] - mc, T2 = to - contactTime;
    const w0 = Math.min(speedAt(from) + EPS, 0.6 * L1 / T1), w1 = Math.min(speedAt(to) + EPS, 0.6 * L2 / T2);
    let wc = (cfg?.peak ?? peak) + EPS;
    const fit = (L, T, wEdge) => { let p = (wc - wEdge) / (L / T - wEdge) - 1; return clamp(p, 1.2, 5); };
    let p = fit(L1, T1, w0);
    wc = w0 + (L1 / T1 - w0) * (p + 1); // exact for the approach side
    let q = (wc - w1) / (L2 / T2 - w1) - 1;
    let T2e = T2;
    if (q < 1.2) q = 1.2; // cannot match: slight speed step at the far edge is acceptable
    if (q > 6) q = 6;
    const wcOut = w1 + (L2 / T2 - w1) * (q + 1); // peak the far side implies; blend handled by using its own value
    const S = (t) => {
      if (t <= contactTime) { const u = (t - from) / T1; return w0 * (t - from) + (wc - w0) * T1 * Math.pow(u, p + 1) / (p + 1); }
      const u = (t - contactTime) / T2e; return mc + w1 * (t - contactTime) + (wcOut - w1) * T2e * (1 - Math.pow(1 - u, q + 1)) / (q + 1);
    };
    const K = Math.round((to - from) / 0.001), table = new Float64Array(K + 1);
    for (let i = 0; i <= K; i++) table[i] = tauOf(S(from + ((to - from) * i) / K));
    table[0] = from; table[K] = to;
    warp = (t) => {
      if (t <= from || t >= to) return t;
      const x = ((t - from) / (to - from)) * K, i = Math.min(K - 1, Math.floor(x));
      return table[i] + (table[i + 1] - table[i]) * (x - i);
    };
    const unwarp = (tt) => { if (tt <= from || tt >= to) return tt; let lo = from, hi = to; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (warp(mid) < tt) lo = mid; else hi = mid; } return (lo + hi) / 2; };
    for (const ph of phases) ph.t = Math.round(unwarp(ph.t) * 1000) / 1000;
    retimeInfo = { from, to, peakIn: wc - EPS, peakOut: wcOut - EPS, p, q };
  }
  buildRetime();

  const compiled = {
    def, duration, contactTime, phases, errors, rig, retime: retimeInfo, warp: (t) => warp(t),
    sample(t, out) { return pose(t, out ?? newFrame(), 'full'); },
    telemetry,
    path(n = 200) {
      return Array.from({ length: n }, (_, i) => pose((duration * i) / Math.max(1, n - 1), fa, 'racket').racket.head.clone());
    },
    ballPath(n = 60) {
      if (!balls) return { incoming: [], outgoing: [] };
      const line = (t0, t1, get) => Array.from({ length: n }, (_, i) => get(t0 + ((t1 - t0) * i) / (n - 1)));
      const inStart = balls.kind === 'toss' ? flight.release : flight.incoming[0].t0;
      return {
        incoming: line(inStart, contactTime, (t) => {
          const out = V();
          const s = flight.incoming.length > 1 && t > flight.incoming[0].t1 ? flight.incoming[1] : flight.incoming[0];
          return segPos(s, t, out);
        }),
        outgoing: line(contactTime, flight.end, (t) => segPos(t <= flight.outgoing[0].t1 ? flight.outgoing[0] : flight.outgoing[1], t, V())),
      };
    },
    /** Numbers about the ball, for tools: speeds, launch angle, net clearance, toss. */
    ballInfo() {
      if (!balls) return null;
      const s = flight.outgoing[0];
      const v = s.v0;
      const netZ = def.home?.z ?? 11.885;
      let net = null;
      const u = (netZ - s.p0.z) / v.z;
      if (u > 0 && u < s.t1 - s.t0) {
        const p = segPos(s, s.t0 + u, V());
        net = { height: p.y, clearance: p.y - NET_HEIGHT, courtX: (def.home?.x ?? 0) - p.x };
      }
      const info = {
        contact: flight.contact.clone(), speedOut: v.length(),
        launchAngle: Math.atan2(v.y, Math.hypot(v.x, v.z)) / DEG,
        net, landing: { x: flight.outgoing[1].p0.x, z: flight.outgoing[1].p0.z }, spin: balls.outgoing.spin ?? null,
        start: flight.start, end: flight.end,
      };
      info.landingCourt = { x: (def.home?.x ?? 0) - info.landing.x, z: netZ - info.landing.z };
      if (balls.kind === 'toss') {
        const inc = flight.incoming[0];
        info.toss = {
          release: flight.release, releasePos: inc.p0.clone(), apex: flight.apex, apexTime: flight.apexTime,
          requiredVelocity: inc.v0.clone(), handVelocity: flight.handVelocity.clone(),
          mismatch: inc.v0.distanceTo(flight.handVelocity),
        };
      } else {
        const last = flight.incoming[flight.incoming.length - 1];
        info.speedIn = segVel(last, contactTime).length();
        info.incomingStart = flight.incoming[0].t0;
      }
      return info;
    },
  };
  return compiled;
}
