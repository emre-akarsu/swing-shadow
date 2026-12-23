// Forehand return of serve: low wide ready, big split, compact unit turn, short drop, block-drive.
import { READY, key, merge } from './_common.js';

const R = 'upper_arm_r';
/** Right arm: shoulder [flex, abd, rot, horiz], elbow, forearm supination, wrist [flex, dev]. */
const arm = (f, a, r, h, e, s, wf, wd) => ({
  [R]: { flexion: f, abduction: a, rotation: r, horizontal: h },
  forearm_r: { flexion: e }, radius_r: { supination: s }, hand_r: { flexion: wf, deviation: wd },
});

const LOW = merge(READY, {
  pelvis: { pos: [0, 0.81, 0], pitch: 12 },
  footR: { pos: [-0.3, 0], yaw: -12, heel: 14 },
  footL: { pos: [0.3, 0], yaw: 12, heel: 14 },
  angles: { spine: { flexion: 14 }, neck: { flexion: -14 } },
});

export default {
  id: 'return_of_serve',
  hand: 'right',
  grip: 'semiwestern',
  twoHanded: false,
  home: { x: -1.0, z: 12.3 },
  duration: 2.6,
  contactTime: 1.25,
  retime: { peak: 20.5 },
  loop: true,
  phases: [
    { id: 'ready', t: 0 }, { id: 'split', t: 0.22 }, { id: 'turn', t: 0.55 }, { id: 'swing', t: 1.02 },
    { id: 'contact', t: 1.25 }, { id: 'extend', t: 1.29 }, { id: 'finish', t: 1.45 }, { id: 'recover', t: 1.8 },
  ],
  keys: [
    key(0, LOW),
    // load for the split (server is tossing), then airborne
    { t: 0.22, pelvis: { pos: [0, 0.78, 0] }, footR: { pos: [-0.3, 0], yaw: -12, heel: 14, lift: 0 },
      footL: { pos: [0.3, 0], yaw: 12, heel: 14, lift: 0 } },
    { t: 0.37, pelvis: { pos: [0, 0.875, 0.01], yaw: 0, pitch: 11 },
      footR: { pos: [-0.37, -0.01], yaw: -24, heel: 25, lift: 0.07 }, footL: { pos: [0.36, 0.01], yaw: 8, heel: 25, lift: 0.07 } },
    // outside (right) foot lands first, already opening; left follows as the turn starts
    { t: 0.48, pelvis: { pos: [-0.03, 0.835, 0.01], yaw: -6 },
      footR: { pos: [-0.42, -0.03], yaw: -35, heel: 12, lift: 0 }, footL: { lift: 0.03 } },
    { t: 0.55, pelvis: { pos: [-0.05, 0.8, 0.02], yaw: -12, pitch: 12 },
      footL: { pos: [0.37, 0.02], yaw: -5, heel: 14, lift: 0 },
      angles: { spine: { rotation: -6, flexion: 14 } },
      leftOnRacket: 1, gripL: 0.45 },
    { t: 0.6, angles: arm(14, -13, -4, 14, 74, -82, -22, 14) },
    // compact unit turn: shoulders about 70 degrees, racket head beside the right shoulder at hand height
    { t: 0.72, footL: { pos: [0.37, 0.02], yaw: -5, lift: 0 }, leftOnRacket: 0.9,
      pelvis: { yaw: -27 }, angles: { spine: { rotation: -26 }, ...arm(20, -13, 4, 10, 68, -70, -27, 13) } },
    { t: 0.9, pelvis: { pos: [-0.08, 0.81, 0.05], yaw: -36 }, footL: { pos: [0.3, 0.27], yaw: -12, heel: 8, lift: 0.07 },
      leftOnRacket: 0.2, gripL: 0.3,
      angles: {
        spine: { rotation: -34 },
        ...arm(26, -13, 8, 2, 49, -68, -32, 15),
        upper_arm_l: { flexion: 70, abduction: 0, horizontal: 20, rotation: -30 }, forearm_l: { flexion: 45 },
        radius_l: { supination: -140 }, hand_l: { flexion: 0 },
      } },
    // step in with the left foot; pelvis leads, chest still coiled, racket falls a little
    { t: 1.05, pelvis: { pos: [-0.06, 0.815, 0.13], yaw: -28 }, footL: { pos: [0.22, 0.48], yaw: -15, heel: 0, lift: 0 },
      leftOnRacket: 0,
      angles: { neck: { side_bend: 0 },
        spine: { rotation: -34 },
        ...arm(23, -4, 9, -5, 40, -58, -45, 14),
        upper_arm_l: { flexion: 78, abduction: 2, horizontal: 25, rotation: -30 }, forearm_l: { flexion: 35 },
      } },
    { t: 1.13, pelvis: { yaw: -22 }, angles: { spine: { rotation: -28 }, ...arm(34, -14, 34, -6, 30, -51, -61, 6) } },
    { t: 1.19, pelvis: { yaw: -16 }, angles: { spine: { rotation: -9 }, ...arm(53, -24, 53, -24, 39, -52, -54, 6) } },
    { t: 1.22, angles: { spine: { rotation: 0 }, ...arm(62, -26, 50, -20, 43, -66, -53, 11) } },
    { t: 1.25, lookAtBall: 1, pelvis: { pos: [-0.04, 0.868, 0.235], yaw: -8, pitch: 10 },
      footR: { pos: [-0.42, -0.03], yaw: -35, heel: 36, lift: 0 }, footL: { pos: [0.22, 0.48], yaw: -15, heel: 0, lift: 0 },
      angles: { neck: { rotation: -77, flexion: 15, side_bend: -7 },
        spine: { rotation: 10, flexion: 11 },
        ...arm(73, -31, 43, -14, 50, -70, -49, 15),
        upper_arm_l: { flexion: 45, abduction: 0, horizontal: 15, rotation: -25 }, forearm_l: { flexion: 100 },
        radius_l: { supination: -110 },
      } },
    { t: 1.28, angles: { spine: { rotation: 20 }, ...arm(85, -36, 37, -6, 30, -82, -44, 13) } },
    { t: 1.31, lookAtBall: 0, angles: { neck: { rotation: -77, flexion: 15, side_bend: -7 }, spine: { rotation: 29 }, ...arm(80, -40, 28, 2, 29, -89, -38, 12) } },
    { t: 1.38, lookAtBall: 0, pelvis: { yaw: 2 }, footR: { pos: [-0.42, -0.03], yaw: -35, heel: 50, lift: 0 },
      angles: { neck: { rotation: -77, flexion: 15, side_bend: -10 }, spine: { rotation: 26 }, ...arm(53, -36, 9, 20, 42, -106, -23, 13) } },
    // abbreviated finish across at shoulder height, then the right foot comes through
    { t: 1.52, pelvis: { pos: [-0.01, 0.86, 0.3], yaw: 6 },
      footR: { pos: [-0.37, 0.12], yaw: -20, heel: 30, lift: 0.07 },
      angles: {
        spine: { rotation: 28 },
        ...arm(42, -11, -4, 13, 44, -132, -14, -14),
        upper_arm_l: { flexion: 25, abduction: 10, horizontal: 0 }, forearm_l: { flexion: 100 },
      } },
    { t: 1.68, lookAtBall: 1, footR: { pos: [-0.33, 0.24], yaw: -12, heel: 8, lift: 0 }, footL: { pos: [0.22, 0.48], yaw: -15, heel: 8, lift: 0 },
      pelvis: { pos: [-0.01, 0.84, 0.31] }, angles: { neck: { rotation: 0, flexion: -10, side_bend: 0 }, spine: { rotation: 24 }, ...arm(28, -13, -3, 12, 68, -135, -11, -8) },
      leftOnRacket: 0 },
    // quick recovery hop back into the ready position
    { t: 1.84, pelvis: { pos: [0, 0.81, 0.27], yaw: 2 } },
    { t: 1.98, pelvis: { pos: [0, 0.875, 0.16], yaw: 0, pitch: 11 },
      footR: { pos: [-0.33, 0.1], yaw: -12, heel: 22, lift: 0.07 }, footL: { pos: [0.27, 0.27], yaw: 2, heel: 22, lift: 0.07 },
      leftOnRacket: 0.6, angles: { spine: { rotation: 6 }, ...arm(30, -10, -14, 4, 85, -105, -16, 12) } },
    { t: 2.14, pelvis: { pos: [0, 0.79, 0.02], pitch: 12 }, footR: { pos: [-0.3, 0], yaw: -12, heel: 14, lift: 0 },
      footL: { pos: [0.3, 0], yaw: 12, heel: 14, lift: 0 } },
    key(2.35, LOW),
    key(2.6, LOW),
  ],
  ball: {
    kind: 'rally',
    incoming: { from: [-1.6, 2.7, 24.2], flight: 0.55, bounce: [-0.95, 6.1], afterBounce: 0.33 },
    outgoing: { target: [-2.0, 22.2], flight: 0.79, spin: { top: 4 } },
  },
};
