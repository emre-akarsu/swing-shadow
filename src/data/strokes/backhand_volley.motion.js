// Backhand volley (right-hander, continental grip). A short unit turn with the left hand on the throat,
// a step across with the right foot, a compact high-to-low punch with a fixed wrist, a short stop.
import { READY, key, merge } from './_common.js';

// Right arm: [horizontal, flexion, abduction, rotation, elbow, supination]; the wrist is a separate, fixed pair.
const WRIST = { flexion: -18, deviation: -18 };
const right = ([horizontal, flexion, abduction, rotation, elbow, supination], wrist = WRIST) => ({
  upper_arm_r: { horizontal, flexion, abduction, rotation },
  forearm_r: { flexion: elbow },
  radius_r: { supination },
  hand_r: { ...wrist },
});
// Free left arm: [flexion, abduction, rotation, elbow, shoulder-blade protraction].
const left = ([flexion, abduction, rotation, elbow, protraction], horizontal = 0) => ({
  upper_arm_l: { horizontal, flexion, abduction, rotation },
  forearm_l: { flexion: elbow },
  radius_l: { supination: -90 },
  hand_l: { flexion: -10, deviation: 0 },
  scapula_l: { protraction, elevation: 0, upward: 0 },
});
const body = (x, y, z, yaw, pitch = 6) => ({ pos: [x, y, z], yaw, pitch, roll: 0 });
const trunk = (rotation, flexion = 10) => ({ spine: { rotation, flexion, side_bend: 0 } });
const foot = (x, z, yaw, heel = 0, lift = 0) => ({ pos: [x, z], yaw, heel, lift });

const READY_ARM = [0, 10, -12, -12, 76, -94];
const SET = [-12, 51, 16, -58, 82, -67];

export default {
  id: 'backhand_volley',
  hand: 'right',
  grip: 'continental',
  twoHanded: false,
  home: { x: 0.4, z: 3.2 },
  duration: 2.6,
  contactTime: 1.15,
  retime: { from: 1.0, to: 1.28, peak: 8 }, // a short, sharp punch into contact and a crisp stop
  loop: true,
  phases: [
    { id: 'ready', t: 0 }, { id: 'split', t: 0.2 }, { id: 'turn', t: 0.46 }, { id: 'step', t: 0.82 },
    { id: 'contact', t: 1.12 }, { id: 'hold', t: 1.22 }, { id: 'recover', t: 1.56 },
  ],
  keys: [
    key(0, READY),
    key(0.2, READY),
    // split step: both feet leave the ground and land wider with soft knees
    { t: 0.32, pelvis: body(0, 0.86, 0, 0, 8), footR: foot(-0.26, 0, -12, 8, 0.045), footL: foot(0.26, 0, 12, 8, 0.045) },
    { t: 0.45, pelvis: body(0, 0.815, 0, 2, 8), footR: foot(-0.28, 0, -12, 6), footL: foot(0.28, 0, 12, 6),
      angles: merge(right(READY_ARM, { flexion: -16, deviation: 14 }), trunk(0)), leftOnRacket: 1, gripL: 0.45, gripR: 0.95 },
    // unit turn: left foot pivots out, shoulders about 42 deg, racket head above the wrist, face a little open
    { t: 0.62, footL: foot(0.27, -0.01, 30, 4, 0.03), footR: foot(-0.28, 0, -12) },
    { t: 0.80, pelvis: body(0.02, 0.82, 0.10, 23), footR: foot(-0.28, 0, -12, 14), footL: foot(0.26, -0.02, 45),
      angles: merge(right(SET), merge(trunk(19), left([50, 5, -20, 75, 4]))), leftOnRacket: 1, gripL: 0.45 },
    // right foot steps forward and across toward the ball
    { t: 0.93, pelvis: body(0.03, 0.825, 0.17, 25), footR: foot(-0.08, 0.30, 12, 0, 0.08), footL: foot(0.26, -0.02, 45),
      angles: merge(right([-13, 50, 15, -57, 84, -70]), left([48, 8, -20, 75, 3])), leftOnRacket: 1 },
    { t: 1.03, pelvis: body(0.04, 0.815, 0.25, 26), footL: foot(0.26, -0.02, 45, 12),
      angles: merge(right([-12, 50, 14, -55, 82, -70]), merge(trunk(18), left([44, 14, -20, 72, 1]))),
      leftOnRacket: 1, gripL: 0.4, gripR: 0.95 },
    // the punch: the elbow extends from the shoulder while the left hand lets go and travels back
    { t: 1.09, pelvis: body(0.045, 0.812, 0.29, 26), footR: foot(0.12, 0.58, 30, 0, 0.025),
      angles: merge(right([-12, 48, 11, -52, 68, -74]), merge(trunk(14), left([30, 28, -15, 66, -4]))), leftOnRacket: 0.5 },
    { t: 1.125, footR: foot(0.15, 0.62, 32), angles: merge(right([-11, 49, 9, -50, 53, -76]), left([10, 42, -10, 52, -8])),
      leftOnRacket: 0.05, gripR: 1 },
    { t: 1.15, pelvis: body(0.05, 0.81, 0.37, 25), footR: foot(0.15, 0.62, 32), footL: foot(0.26, -0.02, 45, 28),
      angles: merge(right([-10, 52, 7, -48, 38, -76]), merge(trunk(11), merge(left([-6, 50, -5, 42, -10]), { neck: { rotation: 2, flexion: 4, side_bend: 0 } }))),
      leftOnRacket: 0, gripL: 0.3, gripR: 1, lookAtBall: 1 },
    // the eyes stay on the contact point for a moment after the hit, then look up
    { t: 1.17, lookAtBall: 0, angles: { neck: { rotation: 2, flexion: 4, side_bend: 0 } } },
    { t: 1.175, pelvis: body(0.052, 0.81, 0.40, 25), angles: merge(right([-5, 66, 11, -52, 24, -74]), left([-16, 58, 0, 30, -12])), gripR: 1 },
    // hold: arm nearly straight, the racket stops quickly, head still above the wrist
    { t: 1.25, pelvis: body(0.055, 0.812, 0.43, 25), footR: foot(0.15, 0.62, 32), footL: foot(0.26, -0.02, 45, 34),
      angles: merge(right([-1, 76, 15, -54, 12, -73]), merge(trunk(10), left([-24, 60, 5, 24, -12]))), gripR: 1 },
    { t: 1.32, lookAtBall: 0, angles: { neck: { rotation: 2, flexion: 4, side_bend: 0 } } },
    { t: 1.52, pelvis: body(0.05, 0.815, 0.43, 25), footR: foot(0.15, 0.62, 32), footL: foot(0.26, -0.02, 45, 30),
      angles: merge(right([-3, 73, 14, -53, 18, -73]), merge(trunk(10), left([-22, 56, 5, 28, -11]))), gripR: 0.95, leftOnRacket: 0 },
    // recover: push back off the front foot into the ready position
    { t: 1.66, lookAtBall: 1 },
    { t: 1.74, pelvis: body(0.03, 0.83, 0.26, 16, 7), footR: foot(-0.06, 0.32, 8, 4, 0.07), footL: foot(0.26, -0.02, 45, 6),
      angles: merge(right([-10, 34, 4, -34, 66, -80], { flexion: -18, deviation: -8 }), merge(trunk(8), left([20, 14, -18, 70, 0]))),
      leftOnRacket: 0.3 },
    { t: 1.98, pelvis: body(0.01, 0.835, 0.06, 5, 8), footR: foot(-0.23, 0, -12, 6), footL: foot(0.26, -0.02, 45, 4),
      leftOnRacket: 1, gripL: 0.45 },
    { t: 2.14, footL: foot(0.245, -0.01, 28, 4, 0.04), footR: foot(-0.23, 0, -12, 8) },
    key(2.32, READY),
    key(2.6, READY),
  ],
  ball: {
    kind: 'volley',
    incoming: { from: [1.3, 1.55, 14.2], flight: 0.9 },
    outgoing: { target: [-1.1, 12.0], flight: 0.615, spin: { top: -1.5 } },
  },
};
