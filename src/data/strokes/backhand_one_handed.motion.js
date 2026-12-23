// One-handed topspin backhand, strong club level, right-hander. Player frame: +Z net, +X player's left.
// Closed stance stepped in with the right foot; long straight arm from the shoulder through contact;
// forearm supinates from just before contact into a high finish while the left arm goes back.
import { READY, key, merge } from './_common.js';

// arm = [upper flexion, abduction, rotation, horizontal, elbow, supination, wrist flexion, wrist deviation]
const R = ([flexion, abduction, rotation, horizontal, elbow, supination, wf, wd]) => ({
  upper_arm_r: { flexion, abduction, rotation, horizontal },
  forearm_r: { flexion: elbow },
  radius_r: { supination },
  hand_r: { flexion: wf, deviation: wd },
});
// left arm = [upper flexion, abduction, rotation, horizontal, elbow, supination]
const L = ([flexion, abduction, rotation, horizontal, elbow, supination]) => ({
  upper_arm_l: { flexion, abduction, rotation, horizontal },
  forearm_l: { flexion: elbow },
  radius_l: { supination },
});
const body = (x, y, z, yaw, pitch = 6) => ({ pos: [x, y, z], yaw, pitch, roll: 0 });
const foot = (x, z, yaw, heel = 0, lift = 0) => ({ pos: [x, z], yaw, heel, lift });
const spine = (rotation, flexion = 10, side_bend = 0) => ({ spine: { rotation, flexion, side_bend } });

const LEFT_THROAT = L([30, 0, -25, 0, 80, -90]);
const RF_STEP = [0.14, 0.36];   // front (right) foot after the step: closed stance
const LF_BACK = [-0.08, -0.27];   // back (left) foot after it has pivoted

const keys = [
  key(0, READY),
  key(0.2, READY),
  // split step: hop, land wider with soft knees
  { t: 0.34, pelvis: body(0, 0.87, 0, 0, 8), footR: foot(-0.26, 0, -12, 14, 0.04), footL: foot(0.26, 0, 14, 14, 0.04) },
  { t: 0.48, pelvis: body(0, 0.82, 0, 8, 9), footR: foot(-0.29, 0, -10, 6, 0), footL: foot(0.29, 0, 25, 6, 0),
    angles: merge(R([10, -12, -14, 2, 76, -96, -18, 12]), { ...spine(4, 11) }) },
  // turn: left foot pivots and steps behind, unit turn with both hands on the racket
  { t: 0.62, footL: foot(0.1, -0.16, 48, 8, 0.05), footR: foot(-0.29, 0, 0, 8, 0) },
  { t: 0.76, pelvis: body(0.0, 0.855, -0.03, 36), footL: foot(...LF_BACK, 68, 0, 0), footR: foot(-0.29, 0, 12, 14, 0),
    angles: merge(R([22, -1, -26, 29, 63, -130, -39, 4]), { ...spine(28), ...LEFT_THROAT }),
    leftOnRacket: 1, gripL: 0.45, gripR: 0.95 },
  // step across into the closed stance
  { t: 0.98, footR: foot(-0.06, 0.2, 30, 10, 0.08) },
  { t: 1.15, pelvis: body(-0.04, 0.82, -0.11, 55), footL: foot(...LF_BACK, 68, 0, 0),
    angles: merge(R([59, 9, -44, 30, 53, -126, -30, -4]), { ...spine(45) }) },
  { t: 1.22, footR: foot(...RF_STEP, 38, 0, 0) },
  { t: 1.36, pelvis: body(-0.03, 0.825, -0.09, 57), angles: merge(R([58, 12, -54, 33, 46, -125, -22, 2]), { ...spine(46, 11) }) },
  // drop: arm straightens clear of the ribs, racket head falls below the hand behind the left hip,
  // forearm moderately pronated (face slightly closed), wrist quiet
  { t: 1.58, pelvis: body(0.0, 0.815, -0.05, 56), footL: foot(...LF_BACK, 68, 4, 0),
    angles: merge(R([42, 25, -61, 51, 26, -121, -17, 7]), { ...spine(41), ...LEFT_THROAT }),
    leftOnRacket: 1, gripL: 0.45 },
  { t: 1.62, leftOnRacket: 1 },
  { t: 1.72, pelvis: body(0.01, 0.815, 0.01, 54), leftOnRacket: 0.55,
    angles: merge(R([33, 27, -60, 59, 18, -122, -16, 12]), { ...spine(30), ...L([25, 10, -20, 0, 65, -90]) }) },
  // swing: pull from the shoulder, arm straight, hips barely open, legs drive
  { t: 1.805, pelvis: body(0.02, 0.825, 0.06, 51), leftOnRacket: 0.3, gripL: 0.3,
    angles: merge(R([27, 23, -60, 52, 12, -121, -18, 9]), { ...spine(14), ...L([0, 30, -8, -15, 40, -85]) }) },
  { t: 1.865, pelvis: body(0.03, 0.835, 0.10, 49), leftOnRacket: 0, footL: foot(...LF_BACK, 68, 18, 0),
    angles: merge(R([44, 37, -60, 40, 14, -118, -25, -2]), { ...spine(-2, 8), ...L([-25, 46, 3, -32, 24, -80]) }) },
  // contact
  { t: 1.92, pelvis: body(0.035, 0.845, 0.125, 47), footL: foot(...LF_BACK, 68, 28, 0), footR: foot(...RF_STEP, 38, 0, 0),
    angles: merge(R([61, 28, -52, 5, 8, -108, -24, -10]), { neck: { rotation: -3, flexion: 26 }, ...spine(-13, 8), ...L([-38, 56, 10, -42, 14, -80]) }) },
  // head stays down on the contact point while the racket leaves, then lifts to follow the ball
  { t: 1.935, lookAtBall: 0, angles: { neck: { rotation: -3, flexion: 26 } } },
  // extend: the hand travels out toward the target while rising, forearm supinating smoothly
  { t: 1.96, pelvis: body(0.038, 0.853, 0.18, 46), angles: merge(R([66, 59, -53, 23, 4, -90, -18, -1]), { ...spine(-13, 8) }) },
  { t: 2.02, pelvis: body(0.04, 0.855, 0.23, 46), footL: foot(...LF_BACK, 68, 42, 0),
    angles: merge(R([88, 71, -50, 12, 6, -75, -17, -1]), { ...spine(-11, 6), ...L([-42, 58, 14, -44, 12, -80]) }) },
  { t: 2.09, lookAtBall: 0, angles: { neck: { rotation: 0, flexion: 25 } } },
  { t: 2.13, angles: merge(R([98, 70, -45, -30, 8, -62, -18, 0]), { ...spine(-9, 4, 2) }) },
  // finish high on the right, tip up, chest still side-on
  { t: 2.32, pelvis: body(0.04, 0.865, 0.20, 50, 4), footL: foot(...LF_BACK, 68, 42, 0),
    angles: merge(R([134, 67, -31, -45, 15, -52, -17, 6]), { ...spine(-4, 2, 4), ...L([-40, 60, 14, -44, 14, -80]) }) },
  { t: 2.36, lookAtBall: 1, angles: { neck: { rotation: 0, flexion: -5 } } },
  { t: 2.5, pelvis: body(0.035, 0.865, 0.18, 49, 4), footL: foot(...LF_BACK, 68, 38, 0), footR: foot(...RF_STEP, 38, 0, 0),
    angles: merge(R([136, 68, -29, -45, 18, -52, -18, 6]), { ...spine(-4, 3, 4), ...L([-35, 56, 10, -40, 18, -80]) }) },
  // recover: racket comes down to the left hand, feet step back to ready
  { t: 2.64, footL: foot(...LF_BACK, 68, 20, 0), footR: foot(...RF_STEP, 38, 0, 0) },
  { t: 2.8, pelvis: body(0.02, 0.86, 0.08, 22, 7), footL: foot(0.08, -0.14, 40, 8, 0.05), footR: foot(...RF_STEP, 28, 8, 0),
    angles: merge(R([50, 25, -15, -5, 50, -80, -20, 12]), { ...spine(0, 8), ...L([15, 25, -20, -5, 60, -90]) }),
    leftOnRacket: 0 },
  { t: 2.96, footL: foot(0.23, 0, 12, 8, 0), footR: foot(...RF_STEP, 20, 8, 0) },
  { t: 3.12, pelvis: body(0, 0.855, 0.02, 4, 8), footR: foot(-0.06, 0.16, 0, 8, 0.06), leftOnRacket: 0.8 },
  key(3.3, READY),
  key(3.45, READY),
];

export default {
  id: 'backhand_one_handed',
  hand: 'right',
  grip: 'eastern_backhand',
  twoHanded: false,
  home: { x: 1.2, z: 12.6 },
  duration: 3.45,
  contactTime: 1.92,
  // contact head speed set here; the extension keys are longer than the auto window assumes
  retime: { from: 1.68, peak: 28 },
  loop: true,
  phases: [
    { id: 'ready', t: 0 }, { id: 'split', t: 0.22 }, { id: 'turn', t: 0.52 }, { id: 'load', t: 1.05 },
    { id: 'drop', t: 1.42 }, { id: 'swing', t: 1.72 }, { id: 'contact', t: 1.9 }, { id: 'extend', t: 1.96 },
    { id: 'finish', t: 2.18 }, { id: 'recover', t: 2.56 },
  ],
  keys,
  ball: {
    kind: 'rally',
    incoming: { from: [0.2, 1.4, 21], flight: 0.9, bounce: [0.55, 4.0], afterBounce: 0.45 },
    outgoing: { target: [-1.3, 22.4], flight: 0.808, spin: { top: 7 } },
  },
};
