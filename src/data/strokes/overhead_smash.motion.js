// Overhead smash, right-hander, continental grip. Turn side-on and shuffle back under the lob, trophy,
// racket drop behind the back, leg drive, reach up to contact, pronate, finish across to the left.
import { READY, merge } from './_common.js';

// Each body part has its own short timeline; they are merged into keys below.
// A planted foot repeats exactly the same pos / yaw so that it cannot slide.
const R = (t, x, z, yaw, heel = 0, lift = 0) => [t, { footR: { pos: [x, z], yaw, heel, lift } }];
const L = (t, x, z, yaw, heel = 0, lift = 0) => [t, { footL: { pos: [x, z], yaw, heel, lift } }];
const footR = [
  R(0, -0.23, 0, -12, 8), R(0.22, -0.23, 0, -12, 16),
  R(0.35, -0.18, -0.24, -48, 10, 0.07), R(0.48, -0.12, -0.45, -70, 6), R(0.7, -0.12, -0.45, -70, 12),
  R(0.81, -0.11, -0.66, -73, 10, 0.06), R(0.93, -0.095, -0.8, -74, 4), R(1.08, -0.095, -0.8, -74, 8),
  R(1.18, -0.098, -0.825, -75, 10, 0.035), R(1.28, -0.1, -0.85, -75, 4), R(1.55, -0.1, -0.85, -75, 4),
  R(1.74, -0.1, -0.85, -75, 4), R(1.86, -0.1, -0.83, -70, 40, 0.025),
  R(1.95, -0.11, -0.74, -55, 45, 0.2), R(2.12, -0.22, -0.48, -38, 25, 0.2),
  R(2.4, -0.26, -0.08, -20, 4), R(3.02, -0.26, -0.08, -20, 4),
  R(3.14, -0.245, -0.04, -16, 8, 0.05), R(3.26, -0.23, 0, -12, 8), R(3.4, -0.23, 0, -12, 8),
];
const footL = [
  L(0, 0.23, 0, 12, 8), L(0.22, 0.23, 0, 12, 8), L(0.45, 0.23, 0, 12, 20),
  L(0.57, 0.15, -0.1, -22, 14, 0.07), L(0.7, 0.08, -0.18, -55, 8), L(0.96, 0.08, -0.18, -55, 14),
  L(1.07, 0.05, -0.27, -55, 12, 0.05), L(1.18, 0.02, -0.36, -55, 8), L(1.3, 0.02, -0.36, -55, 20), L(1.44, 0.02, -0.36, -55, 6), L(1.55, 0.02, -0.36, -55, 8),
  L(1.74, 0.02, -0.36, -55, 4), L(1.86, 0.02, -0.36, -50, 40, 0.01),
  L(1.95, 0.05, -0.34, -35, 40, 0.18), L(2.14, 0.1, -0.3, -22, 4, 0), L(2.86, 0.1, -0.3, -22, 4),
  L(2.98, 0.17, -0.16, -4, 8, 0.06), L(3.1, 0.23, 0, 12, 8), L(3.4, 0.23, 0, 12, 8),
];

const P = (t, x, y, z, yaw, pitch) => [t, { pelvis: { pos: [x, y, z], yaw, pitch } }];
const pelvis = [
  P(0, 0, 0.85, 0, 0, 8), P(0.2, 0, 0.83, 0, -6, 8), P(0.48, -0.05, 0.85, -0.2, -64, 3),
  P(0.7, -0.05, 0.85, -0.31, -70, 2), P(0.93, -0.04, 0.855, -0.57, -74, 0), P(1.1, -0.035, 0.832, -0.62, -74, 0), P(1.24, -0.04, 0.868, -0.66, -73, 0),
  P(1.4, -0.028, 0.838, -0.69, -75, 0),
  P(1.55, -0.03, 0.85, -0.68, -74, 0), P(1.72, -0.035, 0.825, -0.65, -60, 0), P(1.8, -0.035, 0.87, -0.6, -44, 1),
  P(1.875, -0.055, 0.98, -0.53, -27, 2), P(1.95, -0.085, 1.09, -0.46, -11, 3), P(2.03, -0.05, 1.04, -0.42, 2, 6),
  P(2.14, 0, 0.87, -0.36, 10, 9), P(2.3, -0.04, 0.84, -0.27, 17, 11), P(2.75, -0.05, 0.86, -0.19, 12, 9),
  P(3.1, -0.01, 0.855, -0.05, 2, 8), P(3.4, 0, 0.85, 0, 0, 8),
];

const T = (t, rotation, flexion, side_bend) => [t, { angles: { spine: { rotation, flexion, side_bend } } }];
const trunk = [
  T(0, 0, 10, 0), T(0.2, -2, 10, 0), T(0.5, -18, -3, -6), T(0.93, -25, -10, -10), T(1.18, -28, -9, -10), T(1.38, -25, -11, -11), T(1.55, -28, -11, -12),
  T(1.72, -34, -13, -10), T(1.8, -34, -14, -4), T(1.875, -20, -8, 9), T(1.95, 4, 2, 20), T(2.03, 17, 14, 22),
  T(2.15, 25, 23, 15), T(2.32, 30, 27, 8), T(2.75, 14, 17, 2), T(3.4, 0, 10, 0),
];

// right arm: [t, shoulder flex, abd, rot (+ external), horizontal, elbow, supination, wrist flex (- laid back), deviation]
const armR = (t, f, a, r, h, elbow, sup, wf, wd, se = 0, su = 0) => [t, { angles: {
  upper_arm_r: { flexion: f, abduction: a, rotation: r, horizontal: h },
  forearm_r: { flexion: elbow }, radius_r: { supination: sup }, hand_r: { flexion: wf, deviation: wd },
  scapula_r: { protraction: 4, elevation: se, upward: su },
} }];
const ready = (t) => [t, { angles: READY.angles, gripR: 0.95 }];
const rightArm = [
  ready(0), ready(0.18),
  armR(0.5, 30, 40, 20, 0, 108, -82, -16, 16),
  armR(0.93, 11, 86, 63, 4, 90, -70, -15, 24, 3, 4),
  armR(1.12, 14, 83, 61, 2, 96, -71, -13, 22, 3, 4),
  armR(1.3, 8, 90, 66, 5, 89, -69, -17, 24, 4, 5),
  armR(1.45, 9, 89, 68, 3, 93, -70, -16, 24, 4, 5),
  armR(1.66, 19, 115, 81, 36, 104, -62, -31, 13, 7, 9),
  armR(1.74, 25, 136, 88, 58, 117, -56, -40, 27, 8, 11),
  armR(1.805, 20, 150, 90, 69, 113, -31, -50, 11, 10, 14),
  armR(1.868, 10, 149, 87, 73, 97, -57, -55, 27, 13, 17),
  armR(1.921, 18, 140, 76, 31, 48, -40, -51, 24, 18, 17),
  armR(1.95, 18, 129, 39, 0, 4, -81, -10, 25, 24, 13),
  armR(1.977, 28, 119, -8, 11, 6, -144, 16, 25, 21, 17),
  armR(2.02, 39, 106, -28, 16, 16, -163, 26, 21, 18, 16),
  armR(2.14, 52, 72, -48, 27, 30, -169, 25, 10, 10, 11),
  armR(2.34, 46, 14, -38, 36, 42, -150, 8, 10, 3, 3),
  armR(2.75, 34, 0, -28, 18, 62, -115, -10, 12),
  ready(3.4),
];

// left arm: points up at the lob, then folds into the body as the trunk turns through
const armL = (t, f, a, r, h, elbow, sup) => [t, { angles: {
  upper_arm_l: { flexion: f, abduction: a, rotation: r, horizontal: h },
  forearm_l: { flexion: elbow }, radius_l: { supination: sup }, hand_l: { flexion: -6, deviation: 0 },
  scapula_l: { protraction: 6, elevation: 6, upward: 6 },
} }];
const leftArm = [
  ready(0), ready(0.18),
  armL(0.5, 100, 40, -10, 0, 40, -90),
  armL(0.93, 160, 34, 0, -12, 6, -95),
  armL(1.13, 154, 37, 0, -9, 13, -95),
  armL(1.34, 162, 32, 0, -14, 5, -95),
  armL(1.55, 163, 32, 0, -12, 4, -95),
  armL(1.76, 145, 36, 0, -5, 20, -92),
  armL(1.875, 85, 30, -15, 10, 85, -85),
  armL(1.95, 42, 20, -30, 20, 112, -80),
  armL(2.15, 25, 14, -35, 15, 105, -80),
  armL(2.75, 30, 6, -28, 0, 85, -90),
  ready(3.4),
];

const G = (t, over) => [t, over];
const hands = [
  G(0, { leftOnRacket: 1, gripL: 0.45 }), G(0.18, { leftOnRacket: 1, gripL: 0.45 }),
  G(0.48, { leftOnRacket: 0, gripL: 0.3 }), G(2.75, { leftOnRacket: 0, gripL: 0.3 }),
  G(3.25, { leftOnRacket: 1, gripL: 0.45 }), G(3.4, { leftOnRacket: 1, gripL: 0.45 }),
];

// eyes: on the ball, head held up at the contact point for a moment, then down the court
const E = (t, look, flexion, side_bend = 0) => [t, { lookAtBall: look, angles: { neck: { rotation: 0, flexion, side_bend } } }];
const eyes = [
  E(0, 1, -10), E(1.55, 1, -18), E(1.74, 0.65, -8, 22), E(1.87, 0.65, -10, 22), E(1.95, 1, -30), E(2.0, 0.25, -30), E(2.11, 0.2, -28),
  E(2.35, 0.9, -12), E(3.4, 1, -10),
];

const byTime = new Map();
for (const [t, part] of [footR, footL, pelvis, trunk, rightArm, leftArm, hands, eyes].flat()) {
  byTime.set(t, merge(byTime.get(t) ?? {}, part));
}
const keys = [...byTime.keys()].sort((a, b) => a - b).map((t) => ({ t, ...byTime.get(t) }));

export default {
  id: 'overhead_smash',
  hand: 'right',
  grip: 'continental',
  twoHanded: false,
  home: { x: 0, z: 4.5 },
  duration: 3.4,
  contactTime: 1.95,
  loop: true,
  phases: [
    { id: 'ready', t: 0 }, { id: 'turn', t: 0.22 }, { id: 'set', t: 0.93 }, { id: 'drop', t: 1.58 },
    { id: 'swing', t: 1.82 }, { id: 'contact', t: 1.95 }, { id: 'snap', t: 1.99 }, { id: 'finish', t: 2.18 },
    { id: 'recover', t: 2.6 },
  ],
  keys,
  ball: {
    kind: 'volley',
    incoming: { from: [0.3, 8.0, 12.5], flight: 1.9 },
    outgoing: { target: [0.7, 11.8], flight: 0.34 },
  },
};
