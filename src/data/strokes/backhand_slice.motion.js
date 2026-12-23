// Backhand slice, right-handed, continental grip. Body stays side-on (hips turned to the player's left),
// racket set high behind the left shoulder, high-to-low through an open backhand face, long level extension.
import { READY, key } from './_common.js';

// right arm: upper_arm flexion/abduction/rotation/horizontal, elbow, supination, wrist flexion (- = laid back), deviation (- = radial)
const R = (flexion, abduction, rotation, horizontal, elbow, supination, wf, wd) => ({
  upper_arm_r: { flexion, abduction, rotation, horizontal },
  forearm_r: { flexion: elbow },
  radius_r: { supination },
  hand_r: { flexion: wf, deviation: wd },
});
// left arm (only visible once leftOnRacket fades to 0)
const L = (flexion, abduction, rotation, horizontal, elbow, supination = -90) => ({
  upper_arm_l: { flexion, abduction, rotation, horizontal },
  forearm_l: { flexion: elbow },
  radius_l: { supination },
  hand_l: { flexion: -8, deviation: 0 },
});

const body = (x, y, z, yaw, spine, flexion = 8, pitch = 6) => ({
  pelvis: { pos: [x, y, z], yaw, pitch },
  spine: { rotation: spine, flexion },
});
const k = (t, b, arms = {}, extra = {}) => ({
  t,
  ...(b ? { pelvis: b.pelvis } : {}),
  ...extra,
  angles: { ...(b ? { spine: b.spine } : {}), ...arms, ...(extra.angles || {}) },
});
const foot = (x, z, yaw, heel = 0, lift = 0) => ({ pos: [x, z], yaw, heel, lift });

const RD = READY.angles;

export default {
  id: 'backhand_slice',
  hand: 'right',
  grip: 'continental',
  twoHanded: false,
  home: { x: 1.0, z: 12.4 },
  duration: 3.4,
  contactTime: 1.85,
  retime: { peak: 15 },
  loop: true,
  phases: [
    { id: 'ready', t: 0 }, { id: 'split', t: 0.35 }, { id: 'turn', t: 0.62 }, { id: 'load', t: 1.15 },
    { id: 'swing', t: 1.6 }, { id: 'contact', t: 1.85 }, { id: 'extend', t: 1.9 }, { id: 'finish', t: 2.2 },
    { id: 'recover', t: 2.6 },
  ],
  keys: [
    key(0, READY, { angles: { upper_arm_l: { abduction: 0 } } }),
    key(0.32, READY),

    // split step: both feet leave the floor, land wider
    { t: 0.45, pelvis: { pos: [0, 0.855, 0] }, footR: foot(-0.27, 0, -12, 14, 0.04), footL: foot(0.27, 0, 12, 14, 0.04) },
    { t: 0.6, pelvis: { pos: [0, 0.81, 0], yaw: 4, pitch: 8 }, footR: foot(-0.3, 0, -10, 6), footL: foot(0.3, 0, 20, 6),
      angles: { spine: { rotation: 0, flexion: 12 }, ...R(10, -12, -12, 0, 76, -94, -16, 0) } },

    // unit turn: left foot pivots and drops back, the left hand takes the racket up and back
    { t: 0.74, footL: foot(0.19, -0.1, 55, 8, 0.05) },
    { t: 0.76, footR: foot(-0.29, 0.01, 14, 8, 0.03) },
    k(0.9, body(-0.01, 0.84, -0.03, 55, 20), R(-10, -24, -27, 20, 87, -139, -26, -12), {
      footL: foot(0.07, -0.2, 74), footR: foot(-0.28, 0.02, 36, 10),
    }),
    // load: racket high behind the left shoulder, face open, elbow about 95, wrist cocked
    k(1.2, body(-0.03, 0.85, -0.05, 72, 18), R(32, -26, -24, -2, 84, -135, -20, -16), {
      footR: foot(-0.28, 0.02, 36, 22), footL: foot(0.07, -0.2, 74),
    }),
    // step in with the right foot
    { t: 1.24, footR: foot(-0.28, 0.02, 36, 22) },
    { t: 1.4, footR: foot(-0.14, 0.32, 46, 4, 0.07) },
    k(1.56, body(-0.08, 0.83, 0.1, 72, 18, 9), R(34, -26, -24, -2, 83, -135, -20, -15), {
      footR: foot(-0.01, 0.57, 52), footL: foot(0.07, -0.2, 74, 6),
    }),

    // swing: elbow extends from the shoulder, high to low, the body stays side-on
    k(1.69, body(-0.09, 0.83, 0.13, 71, 19, 9), R(37, -27, -24, -3, 80, -135, -20, -14)),
    k(1.743, body(-0.12, 0.83, 0.16, 70, 20, 10), R(46, -23, -19, -12, 66, -132, -21, -14)),
    k(1.783, body(-0.14, 0.828, 0.18, 69, 20, 11), R(40, -17, -14, -19, 54, -130, -21, -14)),
    k(1.817, body(-0.158, 0.825, 0.2, 65, 18, 13), R(34, -13, -7, -26, 41, -128, -20, -14)),
    k(1.85, body(-0.17, 0.822, 0.23, 62, 13, 14), { ...R(30, -5, -3, -33, 29, -125, -19, -15), ...L(0, 52, 0, -12, 40) }, {
      lookAtBall: 1,
      footR: foot(-0.01, 0.57, 52), footL: foot(0.07, -0.2, 74, 14),
    }),
    k(1.882, body(-0.175, 0.815, 0.26, 61, 10, 14), R(47, 10, -6, -37, 14, -125, -18, -15)),
    // extension: the racket is carried long and level toward the target, face open, then rises in front-right
    k(1.93, body(-0.178, 0.81, 0.28, 59, 8, 13), R(51, 21, -9, -42, 9, -124, -18, -15)),
    k(2.05, body(-0.175, 0.806, 0.3, 58, 5, 12), R(58, 37, -12, -45, 11, -120, -17, -16)),
    k(2.2, body(-0.165, 0.805, 0.32, 56, 1, 10), R(51, 63, -9, -45, 20, -112, -17, -17), {
      footR: foot(-0.01, 0.57, 52), footL: foot(0.07, -0.2, 74, 22),
    }),
    // no pause on the finish: the arm relaxes down and in as the hips start to open
    k(2.45, body(-0.13, 0.813, 0.3, 48, 0, 10), R(34, 45, -8, -34, 40, -106, -16, -12), {
      footL: foot(0.07, -0.2, 74, 20),
    }),

    // recover to ready
    { t: 2.78, footL: foot(0.18, -0.08, 40, 10, 0.06) },
    { t: 2.95, pelvis: { pos: [-0.05, 0.82, 0.13], yaw: 15 }, footL: foot(0.23, 0, 12, 8), footR: foot(-0.01, 0.57, 52, 8),
      angles: { spine: { rotation: 0, flexion: 10 }, ...R(15, 10, -10, -5, 70, -95, -16, 6) } },
    { t: 3.1, footR: foot(-0.14, 0.3, 5, 10, 0.07) },
    { t: 3.25, footR: foot(-0.23, 0, -12, 8) },
    key(3.4, READY, { angles: { upper_arm_l: { abduction: 0 } } }),

    // left arm, hand-on-racket weight and head
    { t: 1.885, lookAtBall: 0, angles: { neck: { rotation: -20, flexion: 30 } } },
    { t: 2.06, lookAtBall: 0, angles: { neck: { rotation: -20, flexion: 30 } } },
    { t: 2.4, lookAtBall: 1, angles: { neck: { rotation: 0, flexion: -10 } } },
    { t: 1.6, leftOnRacket: 1, gripL: 0.45, angles: L(45, 10, -20, 10, 80) },
    { t: 1.7, angles: L(30, 30, -10, 0, 60) },
    { t: 1.76, leftOnRacket: 0, gripL: 0.3 },
    { t: 2.02, angles: L(-22, 68, 5, -20, 18) },
    { t: 2.35, leftOnRacket: 0, angles: L(-18, 62, 0, -18, 22) },
    { t: 2.94, angles: L(20, 15, -20, 0, 70) },
    { t: 3.15, leftOnRacket: 0 },
    { t: 3.3, leftOnRacket: 1, gripL: 0.45 },
  ].sort((a, b) => a.t - b.t),
  ball: {
    kind: 'rally',
    incoming: { from: [0.3, 1.3, 20], flight: 0.95, bounce: [0.57, 4.2], afterBounce: 0.45 },
    outgoing: { target: [-1.4, 21.0], flight: 1.072, spin: { top: -3 } },
  },
};
