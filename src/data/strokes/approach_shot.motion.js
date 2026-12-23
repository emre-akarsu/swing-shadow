// Forehand approach shot (STROKES.md 13): a flatter drive off a short ball, hit on the move.
// The player travels about 2.2 m toward the net, so the stroke does not loop.
import { READY, key, merge } from './_common.js';

// right arm: upper [flexion, abduction, rotation, horizontal], elbow, supination, wrist [flexion, deviation]
const R = ([flexion, abduction, rotation, horizontal], elbow, sup, [wf, wd]) => ({
  upper_arm_r: { flexion, abduction, rotation, horizontal },
  forearm_r: { flexion: elbow },
  radius_r: { supination: sup },
  hand_r: { flexion: wf, deviation: wd },
});
// left arm
const L = ([flexion, abduction, rotation, horizontal], elbow) => ({
  upper_arm_l: { flexion, abduction, rotation, horizontal },
  forearm_l: { flexion: elbow },
});
const body = (t, z, x, y, yaw, spine, flex = 10) => ({
  t, pelvis: { pos: [x, y, z], yaw }, angles: { spine: { rotation: spine, flexion: flex } },
});
const arm = (t, right, extra = {}) => ({ t, angles: right, ...extra });
const footR = (t, x, z, yaw, heel = 0, lift = 0) => ({ t, footR: { pos: [x, z], yaw, heel, lift } });
const footL = (t, x, z, yaw, heel = 0, lift = 0) => ({ t, footL: { pos: [x, z], yaw, heel, lift } });

const Z0 = -0.65; // start
const Z1 = 1.52;  // final split-step position

const ready = { pelvis: { pos: [0, 0.85, Z0] }, footR: { pos: [-0.23, Z0] }, footL: { pos: [0.23, Z0] } };
const end = { pelvis: { pos: [0, 0.85, Z1] }, footR: { pos: [-0.3, Z1] }, footL: { pos: [0.3, Z1] } };

// ---- body travel: continuous forward motion, about 1.3 m/s into contact ----
const bodyKeys = [
  body(0.25, Z0, 0, 0.84, 0, 0),
  body(0.40, -0.63, 0, 0.875, 0, 0),
  body(0.54, -0.56, 0, 0.815, -6, -5),
  body(0.75, -0.40, -0.09, 0.835, -28, -22),
  body(1.05, -0.08, -0.10, 0.825, -40, -38, 9),
  body(1.30, 0.17, -0.13, 0.825, -42, -42, 8),
  body(1.45, 0.30, -0.13, 0.81, -38, -40),
  body(1.60, 0.48, -0.11, 0.815, -27, -27),
  body(1.67, 0.55, -0.09, 0.83, -17, -12),
  body(1.75, 0.64, -0.08, 0.845, -8, 8),
  body(1.83, 0.72, -0.07, 0.855, -1, 19, 8),
  body(2.05, 0.93, -0.08, 0.855, 12, 30, 8),
  body(2.35, 1.22, -0.05, 0.845, 6, 14),
  body(2.62, 1.42, -0.01, 0.85, 0, 2),
  body(2.74, 1.48, 0, 0.875, 0, 0),
  body(2.90, Z1, 0, 0.80, 0, 0),
  body(3.20, Z1, 0, 0.85, 0, 0),
];

// ---- footwork: a planted foot repeats exactly the same pos/yaw at both ends of its stance ----
const feet = [
  // split step
  footR(0.27, -0.23, Z0, -12, 8), footL(0.27, 0.23, Z0, 12, 8),
  footR(0.40, -0.27, -0.63, -14, 14, 0.045), footL(0.40, 0.27, -0.63, 14, 14, 0.045),
  footR(0.52, -0.30, -0.60, -16, 6), footL(0.52, 0.30, -0.60, 10, 6),
  // 1: right foot forward and out, turning side-on
  footR(0.58, -0.30, -0.60, -16, 10), footR(0.72, -0.40, -0.36, -34, 12, 0.08), footR(0.87, -0.44, -0.12, -44, 4),
  // 2: left foot steps through
  footL(0.84, 0.30, -0.60, 10, 30), footL(0.98, 0.18, -0.14, -8, 14, 0.09), footL(1.12, 0.08, 0.30, -18, 4),
  // 3: right foot sets behind the ball (loading leg)
  footR(1.18, -0.44, -0.12, -44, 28), footR(1.29, -0.45, 0.12, -44, 12, 0.07), footR(1.40, -0.43, 0.34, -44, 0),
  // 4: front foot steps into the shot and stays planted through contact
  footL(1.40, 0.08, 0.30, -18, 18), footL(1.50, 0.04, 0.66, -14, 8, 0.07), footL(1.60, 0.0, 0.97, -10, 0),
  // the back foot rolls up on its toe as the weight drives forward
  footR(1.62, -0.43, 0.34, -44, 10), footR(1.75, -0.43, 0.34, -44, 38), footR(1.83, -0.43, 0.34, -44, 57),
  footL(2.02, 0.0, 0.97, -10, 0),
  // 5: back leg comes through after contact
  footR(1.99, -0.40, 0.78, -30, 30, 0.10), footR(2.18, -0.30, 1.30, -12, 4),
  // 6: left foot, one more step toward the net
  footL(2.22, 0.0, 0.97, -10, 34), footL(2.38, 0.16, 1.30, 0, 16, 0.08), footL(2.52, 0.26, 1.58, 8, 6),
  footR(2.62, -0.30, 1.30, -12, 14),
  // split step at the service line
  footR(2.74, -0.31, 1.40, -13, 14, 0.045), footL(2.60, 0.26, 1.58, 8, 10), footL(2.74, 0.29, 1.55, 12, 14, 0.045),
  footR(2.88, -0.30, Z1, -12, 6), footL(2.88, 0.30, Z1, 12, 6),
  footR(3.05, -0.30, Z1, -12, 8), footL(3.05, 0.30, Z1, 12, 8),
];

// ---- arms and racket ----
const readyArm = READY.angles;
const readyRight = {
  upper_arm_r: readyArm.upper_arm_r, forearm_r: readyArm.forearm_r, radius_r: readyArm.radius_r, hand_r: readyArm.hand_r,
};
const armKeys = [
  arm(0.45, readyRight, { leftOnRacket: 1, gripL: 0.45 }),
  // turn: both hands take the racket round with the shoulders, then the left arm reaches across
  arm(0.85, R([20, -11, -2, -2], 80, -86, [-20, 8]), { leftOnRacket: 0.75 }),
  arm(1.00, { ...R([30, -3, 10, 0], 68, -82, [-20, -3]), ...L([55, 5, -20, 0], 55) }, { leftOnRacket: 0.3, gripL: 0.3 }),
  arm(1.22, { ...R([38, 0, 9, 5], 53, -88, [-24, -5]), ...L([76, 16, -20, 6], 24) }, { leftOnRacket: 0, gripL: 0.15 }),
  // compact loop: the racket stays on the hitting side (never far behind the back), then falls
  arm(1.43, { ...R([31, 2, 10, 2], 51, -84, [-32, 0]), ...L([76, 14, -20, 8], 22) }),
  arm(1.57, { ...R([15, -25, 27, 3], 43, -84, [-57, 10]), ...L([68, 16, -18, 6], 35) }),
  // lag: butt cap leads, wrist fully laid back, forearm supinated
  arm(1.67, { ...R([48, -34, 73, -8], 50, -65, [-66, 6]), ...L([52, 14, -18, 2], 62) }),
  arm(1.715, R([56, -27, 63, -32], 49, -76, [-66, 21])),
  // contact: pulled through, wrist still back, internal rotation and pronation under way
  arm(1.75, { ...R([70, -25, 45, -20], 42, -76, [-45, 27]), ...L([38, 10, -20, 0], 85) }, { gripR: 1 }),
  // long extension through the ball toward the target, at chest height
  arm(1.79, R([77, -21, 39, -15], 14, -92, [-36, 17])),
  arm(1.9, { ...R([66, -26, 30, -5], 27, -102, [-30, 2]), ...L([30, 6, -20, 0], 95) }),
  // then across the left shoulder, staying below head height
  arm(2.0, R([50, -14, 0, 0], 76, -138, [-16, 2])),
  arm(2.10, { ...R([60, 8, -22, 8], 126, -166, [-6, 3]), ...L([30, 8, -22, 0], 90) }, { leftOnRacket: 0 }),
  arm(2.24, R([58, 11, -22, 7], 130, -163, [-6, 3])),
  // bring the racket back up in front for the volley
  arm(2.50, { ...R([30, -8, -14, 2], 90, -112, [-14, 10]), ...L([35, 4, -24, 0], 80) }, { leftOnRacket: 0.3, gripL: 0.3 }),
  arm(2.75, readyRight, { leftOnRacket: 1, gripL: 0.45, gripR: 0.95 }),
];

// keys that share a time are merged into one
const byTime = new Map();
for (const k of [key(0, READY, ready), ...bodyKeys, ...feet, ...armKeys, key(3.5, READY, end)]) {
  byTime.set(k.t, merge(byTime.get(k.t) ?? {}, k));
}
const keys = [...byTime.values()].sort((a, b) => a.t - b.t);

export default {
  id: 'approach_shot',
  hand: 'right',
  grip: 'semiwestern',
  twoHanded: false,
  home: { x: -0.8, z: 8.6 },
  duration: 3.5,
  contactTime: 1.75,
  loop: false,
  phases: [
    { id: 'ready', t: 0 }, { id: 'move', t: 0.27 }, { id: 'turn', t: 0.75 }, { id: 'drop', t: 1.43 },
    { id: 'swing', t: 1.58 }, { id: 'contact', t: 1.75 }, { id: 'extend', t: 1.79 }, { id: 'carry', t: 2.02 },
    { id: 'split', t: 2.6 },
  ],
  keys,
  ball: {
    kind: 'rally',
    incoming: { from: [-0.5, 1.3, 13], flight: 0.85, bounce: [-0.85, 2.0], afterBounce: 0.5 },
    outgoing: { target: [-1.9, 19.2], flight: 0.696, spin: { top: 5 } },
  },
};
