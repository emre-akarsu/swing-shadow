// Two-handed backhand (right-hander): the right hand holds a continental grip at the bottom, the left hand an
// eastern forehand grip above it, on the handle for the whole stroke (leftOnRacket 1). Unit turn, right foot
// steps across, racket head drops under the hands, left arm drives through contact out in front, and the hands
// finish by the right shoulder. Right-arm angles were fitted numerically (string-centre path and speed, face,
// both hands reachable); the eyes are held on the contact point for about 0.15 s after contact.
import { READY, key } from './_common.js';

/** One key: pelvis [x, y, z, yaw, pitch], spine [rotation, flexion, side_bend], feet and the right arm. */
// arm = null: this key only moves the body (the right arm has its own, denser keys through the swing).
const k = (t, [x, y, z, yaw, pitch], [rotation, flexion, side_bend], footR, footL, arm = {}) => {
  const out = key(t, READY, {
    pelvis: { pos: [x, y, z], yaw, pitch },
    footR,
    footL,
    angles: { ...arm, spine: { rotation, flexion, side_bend }, scapula_r: { protraction: 8 }, scapula_l: { protraction: 8 } },
  });
  if (arm === null) for (const j of ['upper_arm_r', 'forearm_r', 'radius_r', 'hand_r']) delete out.angles[j];
  return out;
};

/** Eyes stay on the contact point (neck keyed, ball tracking off) until the hands have gone past it. */
const look = (body, rotation, flexion, lookAtBall) => {
  body.angles.neck = { rotation, flexion, side_bend: 0 };
  body.lookAtBall = lookAtBall;
  return body;
};

// Right arm through the swing, one row per key time: upper_arm flexion, abduction, rotation, horizontal;
// elbow flexion; radius supination; wrist flexion, deviation. Fitted to the racket path with the bottom wrist
// held near neutral and both arms' angles changing smoothly (the left arm follows the handle by IK).
const SWING_ARM = [
  [1.500, 28.6, -24.2, -8.5, 32, 35.5, -112.3, -9.6, 13.3],
  [1.600, 24.9, -3.5, -7.9, 47.2, 17.1, -117.5, -19, 15.1],
  [1.680, 28.8, 12.6, -16.1, 66.2, 9, -120.2, -7.7, 19.8],
  [1.760, 28.3, 14.2, -13, 76.5, 8.5, -124.2, -8.1, 19.9],
  [1.830, 28.8, 12.7, -6.4, 85, 8.5, -130.5, -12, 19.1],
  [1.865, 24.7, 9.7, 21, 83.1, 10, -133.9, -23.3, 14.2],
  [1.900, 20.6, 7.9, 46.1, 78, 23.2, -138.5, -24.3, 2.8],
  [1.935, 20, 18.4, 52.9, 80.8, 35.8, -137.9, -27.3, 4.7],
  [1.975, 32.3, 13.6, 68.8, 76.7, 61.9, -130.2, -18, 6.2],
  [2.030, 52.9, 9.7, 77.6, 77.8, 93.9, -121.3, -11.6, 10.1],
  [2.100, 71.9, 13, 72.2, 79.7, 113.1, -109.9, -10.5, 10.9],
  [2.180, 80.7, 14.4, 58.9, 81.9, 123.4, -94.7, -10, 11.6],
  [2.380, 85.4, 15.8, 51.4, 80, 129.7, -85.9, -10.8, 9.2],
  [2.580, 85.4, 15.8, 51.4, 80, 129.7, -85.9, -10.8, 9.2],
  [2.700, 53.3, -1, 47.8, 72, 127.1, -83.8, -19.5, 4.4],
  [2.840, 21.3, -24.3, 40.9, 52.5, 104.8, -94.4, -18.6, 2.7],
  [3.050, 8.5, -18.7, 12.3, 29.6, 85.8, -95.4, -16, 10.2],
];

/** Write the swing rows into the body keys at the same time, adding arm-only keys where there is none. */
const withSwingArm = (keys) => {
  for (const [t, flexion, abduction, rotation, horizontal, elbow, supination, wristFlex, deviation] of SWING_ARM) {
    let at = keys.find((key) => Math.abs(key.t - t) < 1e-6);
    if (!at) keys.push((at = { t, angles: {} }));
    Object.assign(at.angles, {
      upper_arm_r: { flexion, abduction, rotation, horizontal },
      forearm_r: { flexion: elbow },
      radius_r: { supination },
      hand_r: { flexion: wristFlex, deviation },
    });
  }
  return keys.sort((a, b) => a.t - b.t);
};

export default {
  id: 'backhand_two_handed',
  hand: 'right',
  grip: 'continental',
  twoHanded: true,
  home: { x: 1.2, z: 12.6 },
  duration: 3.4,
  contactTime: 1.9,
  loop: true,
  // the auto re-timing keeps the path; the peak is set here because these keys are spaced for shape, not speed
  retime: { from: 1.74, peak: 24 },
  phases: [
    { id: 'ready', t: 0 }, { id: 'split', t: 0.3 }, { id: 'turn', t: 0.55 }, { id: 'load', t: 1.1 },
    { id: 'drop', t: 1.48 }, { id: 'swing', t: 1.7 }, { id: 'contact', t: 1.88 }, { id: 'extend', t: 1.94 },
    { id: 'finish', t: 2.12 }, { id: 'recover', t: 2.65 },
  ],
  keys: withSwingArm([
    // ready
    k(0.000, [0, 0.85, 0, 0, 8], [0, 10, 0], { pos: [-0.23, 0], yaw: -12, heel: 8, lift: 0 }, { pos: [0.23, 0], yaw: 12, heel: 8, lift: 0 }),
    // ready: knees load for the split
    k(0.280, [0, 0.83, 0, 0, 9], [0, 11, 0], { pos: [-0.23, 0], yaw: -12, heel: 8, lift: 0 }, { pos: [0.23, 0], yaw: 12, heel: 8, lift: 0 }),
    // split step: both feet off the ground
    k(0.400, [0, 0.865, 0, 2, 9], [1, 11, 0], { pos: [-0.27, 0], yaw: -11, heel: 14, lift: 0.045 }, { pos: [0.27, -0.01], yaw: 17, heel: 14, lift: 0.045 }),
    // split: land wide and soft
    k(0.520, [0.0, 0.8, 0, 8, 10], [5, 12, 0], { pos: [-0.3, 0], yaw: -10, heel: 10, lift: 0 }, { pos: [0.3, -0.02], yaw: 20, heel: 10, lift: 0 }),
    // first move: left foot turns out and steps back under the ball
    k(0.660, [0.04, 0.82, -0.02, 24, 9], [18, 11, 0], { pos: [-0.3, 0], yaw: 4, heel: 20, lift: 0 }, { pos: [0.26, -0.09], yaw: 48, heel: 8, lift: 0.06 }),
    // unit turn: shoulders lead the hands, weight on the left leg
    k(0.980, [0.08, 0.83, -0.05, 45, 8], [36, 11, 0], { pos: [-0.3, 0], yaw: 28, heel: 26, lift: 0 }, { pos: [0.23, -0.15], yaw: 70, heel: 4, lift: 0 }, { upper_arm_r: { horizontal: 47.5, flexion: 1.2, abduction: 0.6, rotation: -8.5 }, forearm_r: { flexion: 82.1 }, radius_r: { supination: -115.6 }, hand_r: { flexion: -30.5, deviation: -3.5 } }),
    // right foot steps across toward the ball
    k(1.180, [0.1, 0.83, -0.03, 50, 8], [41, 12, 0], { pos: [-0.02, 0.28], yaw: 36, heel: 20, lift: 0.08 }, { pos: [0.23, -0.15], yaw: 70, heel: 4, lift: 0 }, { upper_arm_r: { horizontal: 40.7, flexion: 6.6, abduction: -7.2, rotation: -17 }, forearm_r: { flexion: 85.4 }, radius_r: { supination: -110 }, hand_r: { flexion: -17.7, deviation: 16.5 } }),
    // load: hands by the left hip, racket head above the hands
    k(1.380, [0.11, 0.8, 0.0, 52, 8], [43, 12, 2], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 70, heel: 4, lift: 0 }, { upper_arm_r: { horizontal: 40, flexion: 12.7, abduction: -7.7, rotation: -17.6 }, forearm_r: { flexion: 79.4 }, radius_r: { supination: -108.3 }, hand_r: { flexion: -10.8, deviation: 19.6 } }),
    // racket starts to fall as the hips begin to open
    k(1.560, [0.11, 0.79, 0.04, 47, 8], [43, 13, 3], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 69, heel: 8, lift: 0 }, null),
    // drop: head below the hands, arms long, wrists loose
    k(1.660, [0.11, 0.78, 0.07, 37, 9], [33, 14, 4], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 66, heel: 12, lift: 0 }, null),
    // hips lead, the racket stays back
    k(1.720, [0.112, 0.795, 0.085, 32, 9], [24, 14, 4], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 64, heel: 16, lift: 0 }, null),
    // forward swing: left hand drives, head lags behind the hands
    k(1.780, [0.115, 0.81, 0.1, 26, 8], [13, 14, 4], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 62, heel: 20, lift: 0 }, null),
    // lag, racket still below the hands
    k(1.820, [0.118, 0.827, 0.113, 21, 7], [4, 13, 3], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 60, heel: 23, lift: 0 }, null),
    // racket starts up and out
    k(1.850, [0.12, 0.84, 0.125, 17, 7], [0, 13, -2], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 58, heel: 27, lift: 0 }, null),
    { t: 1.860, lookAtBall: 1, angles: { neck: { rotation: 39, flexion: 30, side_bend: 0 } } },
    // just before contact
    look(k(1.875, [0.12, 0.85, 0.134, 14.5, 7], [2, 13, -6], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 57, heel: 29, lift: 0 }, null), 41, 31, 1),
    // contact: out in front, arms long, chest to the net
    look(k(1.900, [0.12, 0.86, 0.14, 12, 7], [2, 13, -6], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 56, heel: 31, lift: 0 }, null), 44, 32, 0),
    { t: 1.910, lookAtBall: 0, angles: { neck: { rotation: 50, flexion: 33, side_bend: 0 } } },
    // through the ball toward the target
    look(k(1.925, [0.12, 0.866, 0.15, 10, 6], [-12, 12, -4], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 55, heel: 33, lift: 0 }, null), 60, 35, 0),
    { t: 1.945, lookAtBall: 0, angles: { neck: { rotation: 60, flexion: 37, side_bend: 0 } } },
    // extension
    look(k(1.950, [0.124, 0.87, 0.165, 7, 6], [-21, 11, 1], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 54, heel: 36, lift: 0 }, null), 60, 38, 0),
    { t: 1.965, lookAtBall: 0, angles: { neck: { rotation: 60, flexion: 39, side_bend: 0 } } },
    { t: 1.990, lookAtBall: 0, angles: { neck: { rotation: 60, flexion: 40, side_bend: 0 } } },
    // hands rise toward the target
    look(k(2.000, [0.128, 0.875, 0.185, 3, 5], [-20, 9, 0], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 51, heel: 41, lift: 0 }, null), 60, 41, 0),
    { t: 2.020, lookAtBall: 0, angles: { neck: { rotation: 60, flexion: 41, side_bend: 0 } } },
    // over toward the right shoulder
    k(2.080, [0.132, 0.877, 0.205, -1, 5], [-21, 8, 0], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 48, heel: 47, lift: 0 }, null),
    // wrap over the right shoulder
    k(2.200, [0.14, 0.879, 0.23, -5, 4], [-22, 6, 0], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 45, heel: 53, lift: 0 }, null),
    // finish: hands by the right shoulder, back heel up
    k(2.380, [0.14, 0.88, 0.235, -7, 4], [-20, 5, 0], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 43, heel: 56, lift: 0 }, null),
    // hold the balance
    k(2.580, [0.135, 0.877, 0.225, -6, 5], [-18, 6, 0], { pos: [0.28, 0.4], yaw: 42, heel: 0, lift: 0 }, { pos: [0.23, -0.15], yaw: 43, heel: 54, lift: 0 }, null),
    // recover: hands come forward and down, right foot pushes back
    k(2.840, [0.09, 0.855, 0.12, 0, 8], [-5, 10, 0], { pos: [0.0, 0.24], yaw: 14, heel: 8, lift: 0.07 }, { pos: [0.23, -0.13], yaw: 38, heel: 20, lift: 0.03 }, null),
    // right foot down, left foot gathers
    k(3.050, [0.02, 0.84, 0.03, 0, 9], [-1, 10, 0], { pos: [-0.23, 0], yaw: -12, heel: 8, lift: 0 }, { pos: [0.24, -0.07], yaw: 24, heel: 10, lift: 0.05 }, null),
    // back toward ready
    k(3.220, [0, 0.845, 0, 0, 8], [0, 10, 0], { pos: [-0.23, 0], yaw: -12, heel: 8, lift: 0 }, { pos: [0.23, 0], yaw: 12, heel: 8, lift: 0 }),
    // ready
    k(3.400, [0, 0.85, 0, 0, 8], [0, 10, 0], { pos: [-0.23, 0], yaw: -12, heel: 8, lift: 0 }, { pos: [0.23, 0], yaw: 12, heel: 8, lift: 0 }),
  ]),
  ball: {
    kind: 'rally',
    incoming: { from: [-0.8, 1.2, 21], flight: 0.85, bounce: [0.75, 3.8], afterBounce: 0.45 },
    outgoing: { target: [-1.6, 23.2], flight: 0.798, spin: { top: 6 } },
  },
};
