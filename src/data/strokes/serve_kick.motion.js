// Kick (topspin) second serve from the ad side, right-hander, platform stance.
// Home is left of the centre mark as seen by the server (court x < 0), so the diagonal box is the ad box.

// right arm: shoulder flexion, abduction, rotation (+ external), horizontal, elbow, supination, wrist flexion, deviation
const R = (f, a, r, h, e, s, wf, wd) => ({
  upper_arm_r: { flexion: f, abduction: a, rotation: r, horizontal: h },
  forearm_r: { flexion: e }, radius_r: { supination: s }, hand_r: { flexion: wf, deviation: wd },
});
// left (tossing) arm: flexion, abduction, rotation, elbow, supination, wrist flexion
const L = (f, a, r, e, s, wf) => ({
  upper_arm_l: { horizontal: 0, flexion: f, abduction: a, rotation: r },
  forearm_l: { flexion: e }, radius_l: { supination: s }, hand_l: { flexion: wf, deviation: 0 },
});
// trunk: pelvis x, y, z, yaw, pitch, then spine rotation, flexion, side bend (+ = lean left)
const B = (x, y, z, yaw, pitch, rot, flex, side) => ({
  pelvis: { pos: [x, y, z], yaw, pitch, roll: 0 },
  spine: { rotation: rot, flexion: flex, side_bend: side },
});
const foot = (x, z, yaw, heel = 0, lift = 0) => ({ pos: [x, z], yaw, heel, lift });
const body = (t, b, extra = {}) => ({ t, pelvis: b.pelvis, angles: { spine: b.spine }, ...extra });
const arm = (t, angles) => ({ t, angles });

// Each block below lists its own keys in time order; this merges them into one ascending list.
const timeline = (list) => {
  const byTime = new Map();
  for (const k of list) {
    const prev = byTime.get(k.t) ?? { t: k.t };
    byTime.set(k.t, { ...prev, ...k, ...((prev.angles || k.angles) && { angles: { ...prev.angles, ...k.angles } }) });
  }
  return [...byTime.values()].sort((a, b) => a.t - b.t);
};

const STANCE_BODY = B(-0.02, 0.91, -0.16, -70, 3, -5, 8, 0);
const STANCE_R = R(14, 1, -29, 22, 69, -116, 4, 17);
const STANCE_L = L(30, 0, 0, 65, -20, 0);
const SHOULDERS = { scapula_r: { protraction: 0, elevation: 0, upward: 0 }, scapula_l: { protraction: 0, elevation: 0, upward: 0 } };

const stance = (t) => ({
  t,
  pelvis: STANCE_BODY.pelvis,
  footR: foot(-0.08, -0.34, -85),
  footL: foot(0.04, 0.08, -45),
  angles: {
    spine: STANCE_BODY.spine,
    neck: { rotation: 0, flexion: 0, side_bend: 0 },
    ...SHOULDERS, ...STANCE_R, ...STANCE_L,
  },
  gripR: 0.8, gripL: 0.45, leftOnRacket: 0, lookAtBall: 1,
});

export default {
  id: 'serve_kick',
  hand: 'right',
  grip: 'continental',
  twoHanded: false,
  home: { x: -0.6, z: 12.05 },
  duration: 4.4,
  contactTime: 2.6,
  // extra rise of the whole body while airborne, so contact is near full stretch
  jumpBoost: { from: 2.40, to: 2.80, height: 0.13 },
  loop: true,
  retime: { from: 2.43, to: 2.85, peak: 45 },
  phases: [
    { id: 'stance', t: 0 }, { id: 'toss', t: 0.6 }, { id: 'trophy', t: 1.85 }, { id: 'drop', t: 2.16 },
    { id: 'drive', t: 2.44 }, { id: 'contact', t: 2.6 }, { id: 'pronate', t: 2.63 }, { id: 'land', t: 2.84 },
    { id: 'recover', t: 3.35 },
  ],
  keys: timeline([
    stance(0),
    // ---- trunk: coil, load deep, then drive up and cartwheel (right shoulder over left)
    body(0.6, B(-0.02, 0.91, -0.18, -72, 3, -8, 8, 0)),
    body(1.2, B(-0.03, 0.89, -0.17, -76, 0, -18, 2, -4)),
    body(1.75, B(0.0, 0.83, -0.08, -74, -3, -30, -10, -14)),
    body(1.95, B(0.01, 0.78, -0.04, -74, -4, -32, -16, -17)),
    body(2.16, B(0.02, 0.73, -0.01, -72, -3, -32, -18, -15)),
    body(2.3, B(0.02, 0.81, 0.01, -64, -1, -31, -18, -10)),
    body(2.42, B(0.01, 0.94, 0.02, -52, 0, -28, -15, -1)),
    body(2.5, B(0.0, 1.03, 0.07, -45, 2, -22, -7, 9)),
    body(2.6, B(0.0, 1.15, 0.21, -35, 6, -13, -7.3, 28.8)),
    body(2.7, B(0.01, 1.11, 0.23, -29, 7, 2, 9, 24)),
    body(2.86, B(0.05, 0.91, 0.31, -24, 11, 7, 16, 10)),
    body(3.05, B(0.06, 0.86, 0.32, -22, 13, 10, 18, 2)),
    body(3.4, B(0.03, 0.87, 0.22, -36, 9, 5, 12, 0)),
    body(3.95, B(-0.02, 0.87, -0.1, -62, 5, -3, 10, 0)),

    // ---- feet: both planted through the load, leg drive, land on the left foot, right leg kicks back
    { t: 2.24, footR: foot(-0.08, -0.34, -85, 0, 0), footL: foot(0.04, 0.08, -45, 0, 0) },
    { t: 2.42, footR: foot(-0.08, -0.32, -82, 46, 0.01), footL: foot(0.04, 0.08, -45, 30, 0) },
    { t: 2.52, footR: foot(-0.08, -0.24, -75, 45, 0.16), footL: foot(0.04, 0.12, -43, 45, 0.09) },
    { t: 2.62, footR: foot(-0.1, -0.2, -65, 45, 0.28), footL: foot(0.05, 0.24, -38, 40, 0.2) },
    { t: 2.74, footR: foot(-0.14, -0.24, -58, 40, 0.34), footL: foot(0.07, 0.34, -30, 20, 0.11) },
    { t: 2.86, footR: foot(-0.18, -0.3, -52, 38, 0.44), footL: foot(0.08, 0.39, -28, 0, 0) },
    { t: 3.08, footR: foot(-0.2, -0.25, -48, 30, 0.34) },
    { t: 3.42, footR: foot(-0.25, 0.08, -50, 6, 0) },
    { t: 3.62, footR: foot(-0.25, 0.08, -50, 0, 0), footL: foot(0.08, 0.39, -28, 0, 0) },
    { t: 3.8, footL: foot(0.06, 0.24, -36, 0, 0.06) },
    { t: 3.98, footL: foot(0.04, 0.08, -45, 0, 0), footR: foot(-0.25, 0.08, -50, 0, 0) },
    { t: 4.14, footR: foot(-0.17, -0.13, -68, 0, 0.06) },
    { t: 4.3, footR: foot(-0.08, -0.34, -85, 0, 0) },

    // ---- tossing arm: down with the racket, up straight, stays up, then pulls into the stomach
    arm(0.6, STANCE_L),
    arm(1.2, L(8, 0, -10, 8, -40, 0)),
    arm(1.5, { ...L(39, -25, -27, 17, -20, 0), upper_arm_l: { flexion: 39, abduction: -25, rotation: -27, horizontal: 36 } }),
    arm(1.65, { ...L(86, -30, -20, 25, -15, 10), upper_arm_l: { flexion: 86, abduction: -30, rotation: -20, horizontal: 48 } }),
    arm(1.75, { ...L(144, -9, -12, 0, -12, -15), upper_arm_l: { flexion: 144, abduction: -9, rotation: -12, horizontal: 43 } }),
    arm(1.86, { ...L(145, 2, -16, 14, -12, -9), upper_arm_l: { flexion: 145, abduction: 2, rotation: -16, horizontal: 18 } }),
    arm(2.02, { ...L(154, 8, -13, 1, -15, -8), upper_arm_l: { flexion: 154, abduction: 8, rotation: -13, horizontal: -3 } }),
    arm(2.22, L(165, 10, -10, 6, -25, 0)),
    arm(2.42, L(86, 20, -20, 40, -60, 0)),
    arm(2.5, L(58, 10, -28, 85, -70, 0)),
    arm(2.6, L(38, -6, -35, 108, -80, 0)),
    arm(2.9, L(28, 20, -30, 85, -80, 0)),
    arm(3.4, L(22, 24, -20, 60, -60, 0)),
    { t: 1.59, gripL: 0.45 }, { t: 1.71, gripL: 0.05 }, { t: 2.4, gripL: 0.2 }, { t: 3.4, gripL: 0.35 },

    // ---- hitting arm: relaxed pendulum, trophy, drop behind the back, up and out, across and down
    arm(0.6, STANCE_R),
    arm(1.15, R(-2, -8, -18, 4, 22, -100, -4, 8)),
    arm(1.5, R(-22, 36, 5, -2, 22, -110, -6, 8)),
    arm(1.8, R(-2, 76, 45, -4, 70, -100, -12, 10)),
    arm(2.0, R(-8.6, 82.6, 60.9, -11.7, 85.8, -88.8, -11.9, 16.4)),
    arm(2.14, R(18.7, 62.6, 75.7, -15.9, 85.5, -87, -3.8, 16.8)),
    arm(2.29, R(92.6, 22.5, 67, 32, 101.1, -59.7, -12.8, -6.2)),
    arm(2.43, R(131.9, 42.8, 81.1, -2.4, 112.9, -29.6, -27.5, 7)),
    arm(2.5, R(47.5, 54.5, 79.4, 51.9, 66.9, -63.9, -42.9, -2.8)),
    arm(2.555, R(84.9, 37.1, 45.3, 6.4, 63.1, -72.3, -48.9, -10.3)),
    arm(2.6, R(68.4, 138.9, 9.7, 57.5, 12.4, -88.7, -21.5, 14.4)),
    arm(2.645, R(38.4, 154, -4.6, 37.9, 4, -119.1, 0.7, 30)),
    arm(2.72, R(-60, 56.3, -78.1, 45.3, 4, -161.9, 22.5, -3)),
    arm(2.86, R(-59.9, 138.1, -64.6, 33.3, 63.8, -153.7, -28, -2.9)),
    arm(3.08, R(-60, 125.7, -29.5, 64.1, 56.1, -34.6, 30.8, -3)),
    arm(3.4, R(33.6, 6.3, -53.4, 48.4, 54.8, -164.6, 15.3, 25.7)),
    arm(3.95, R(12, 1, -30, 22, 70, -116, 4, 17)),

    { t: 2.3, angles: { scapula_r: { elevation: 4, upward: 4 } } },
    { t: 2.6, angles: { scapula_r: { elevation: 23, upward: 26, protraction: 6 }, neck: { side_bend: -5.9 } } },
    { t: 3.05, angles: { scapula_r: { elevation: 2, upward: 0, protraction: 8 }, neck: { side_bend: 0 } } },
    { t: 1.9, angles: { scapula_l: { elevation: 14, upward: 10 } } },
    { t: 2.55, angles: { scapula_l: { elevation: 0, upward: 0 } } },
    { t: 2.2, gripR: 0.75 }, { t: 2.58, gripR: 1 }, { t: 3.2, gripR: 0.95 },
    { t: 2.76, lookAtBall: 1 }, { t: 3.1, lookAtBall: 0.4 }, { t: 3.6, lookAtBall: 0.6 },

    stance(4.4),
  ]),
  ball: {
    kind: 'toss',
    incoming: { release: 1.697 },
    // deep into the ad box, toward the receiver's backhand (court x ~ +2.6, z ~ -6.2); heavy topspin
    // brings it down into the box, and it hops to the server's right after the bounce
    outgoing: { target: [-3.2, 18.25], flight: 0.563, spin: { top: 9, side: -2, kick: -1.2 } },
  },
};
