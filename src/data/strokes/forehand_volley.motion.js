// Forehand volley (continental). The point of this stroke is what does NOT move: the wrist is laid back
// during the split and then stays locked until the hold; the racket is set in front of the right shoulder
// and punched with the step, a short high-to-low path with a slightly open face.
import { READY, key } from './_common.js';

// right arm: upper arm [flexion, abduction, rotation, horizontal], elbow, supination
const arm = ([flexion, abduction, rotation, horizontal], elbow, supination) => ({
  upper_arm_r: { flexion, abduction, rotation, horizontal },
  forearm_r: { flexion: elbow },
  radius_r: { supination },
});
const WRIST = { hand_r: { flexion: -51, deviation: -16 } }; // the locked wrist
const shoulder = (protraction) => ({ scapula_r: { protraction, elevation: 0, upward: 0 } });
const trunk = (rotation, flexion = 10) => ({ spine: { rotation, flexion, side_bend: 0 } });
const balanceArm = (flexion, abduction, elbow) => ({
  upper_arm_l: { horizontal: 0, flexion, abduction, rotation: -20 },
  forearm_l: { flexion: elbow },
  radius_l: { supination: -120 },
  hand_l: { flexion: -10, deviation: 0 },
});
const R = (x, z, yaw, heel = 8, lift = 0) => ({ footR: { pos: [x, z], yaw, heel, lift } });
const L = (x, z, yaw, heel = 8, lift = 0) => ({ footL: { pos: [x, z], yaw, heel, lift } });

// neck angles that hold the eyes on the contact point once the ball has gone
const NECK_HIT = { neck: { rotation: -43, flexion: 4, side_bend: 0 } };

const pose = (t, { pelvis, footR, footL, angles, ...rest }) => ({
  t, ...(pelvis && { pelvis }), ...(footR && { footR }), ...(footL && { footL }), ...(angles && { angles }), ...rest,
});

export default {
  id: 'forehand_volley',
  hand: 'right',
  grip: 'continental',
  twoHanded: false,
  home: { x: -0.4, z: 3.2 },
  duration: 2.6,
  contactTime: 1.15,
  retime: { from: 1.07, to: 1.23, peak: 9 }, // the punch: still set, then quick into contact and a crisp stop
  loop: true,
  phases: [
    { id: 'ready', t: 0 }, { id: 'split', t: 0.18 }, { id: 'turn', t: 0.48 }, { id: 'step', t: 0.84 },
    { id: 'contact', t: 1.13 }, { id: 'hold', t: 1.22 }, { id: 'recover', t: 1.55 },
  ],
  keys: [
    key(0, READY),
    key(0.18, READY),

    // split step
    pose(0.30, { pelvis: { pos: [0, 0.875, 0], pitch: 8 }, ...R(-0.27, 0, -13, 10, 0.045), ...L(0.27, 0, 13, 10, 0.045) }),
    pose(0.43, { pelvis: { pos: [0, 0.825, 0], yaw: 0 }, ...R(-0.31, 0, -15, 10), ...L(0.31, 0, 13, 10),
      angles: { ...trunk(0, 11) } }),
    pose(0.48, { pelvis: { yaw: -2 }, ...R(-0.31, 0, -15, 10), ...L(0.31, 0, 13, 10),
      angles: { ...arm([30, -28, 34, 14], 79, -112), hand_r: { flexion: -47, deviation: -16 }, ...shoulder(4) },
      leftOnRacket: 1 }),

    // unit turn: shoulders only, racket set in front of the right shoulder, wrist locks
    pose(0.60, { ...R(-0.325, -0.01, -28, 8, 0.035),
      angles: { ...arm([40, -33, 57, 26], 81, -117), ...WRIST }, leftOnRacket: 0.8 }),
    pose(0.74, { pelvis: { pos: [-0.02, 0.83, 0.02], yaw: -15, pitch: 8 }, ...R(-0.34, -0.02, -40, 8), ...L(0.31, 0, 13, 10),
      angles: { ...trunk(-23), ...arm([49, -37, 78, 42], 84, -120), ...WRIST, ...shoulder(16), ...balanceArm(58, 6, 55) },
      leftOnRacket: 0.3 }),
    pose(0.84, { ...L(0.31, 0, 13, 14), angles: { ...balanceArm(64, 8, 48) }, leftOnRacket: 0 }),
    pose(0.94, { pelvis: { pos: [-0.035, 0.825, 0.06], yaw: -15 }, ...L(0.17, 0.25, -5, 6, 0.075),
      angles: { ...trunk(-22), ...arm([49, -37, 78, 42], 84, -120), ...WRIST, ...shoulder(16) } }),

    // step and punch: the set racket waits, then body and arm drive together; the elbow opens about 30 deg
    pose(1.02, { pelvis: { pos: [-0.02, 0.815, 0.11], yaw: -14 }, ...L(0.03, 0.50, -8, 2, 0.045),
      angles: { ...trunk(-22, 11), ...arm([49, -37, 78, 42], 84, -120), ...WRIST, ...shoulder(16) } }),
    pose(1.07, { pelvis: { pos: [0.0, 0.812, 0.145], yaw: -13 },
      angles: { ...trunk(-20, 12), ...arm([50, -37, 78, 37], 82, -120), ...WRIST, ...shoulder(16), ...balanceArm(54, 11, 58) } }),
    pose(1.12, { ...R(-0.34, -0.02, -40, 22), ...L(0.0, 0.56, -10, 0), gripR: 0.95, lookAtBall: 1 }),
    pose(1.15, { pelvis: { pos: [0.04, 0.808, 0.25], yaw: -10.5 }, ...R(-0.34, -0.02, -40, 27),
      angles: { ...trunk(-14, 15), ...arm([60, -34, 75, 16], 66, -120), ...WRIST, ...shoulder(17), ...balanceArm(48, 14, 68), ...NECK_HIT }, gripR: 1, lookAtBall: 1 }),
    pose(1.17, { angles: { ...NECK_HIT }, lookAtBall: 0 }),
    pose(1.20, { pelvis: { pos: [0.048, 0.804, 0.31], yaw: -9 },
      angles: { ...trunk(-13, 16), ...arm([70, -35, 75, 6], 52, -120), ...WRIST, ...shoulder(19) } }),

    // hold: the racket stops, face still on the target line
    pose(1.28, { pelvis: { pos: [0.05, 0.80, 0.33], yaw: -9 }, ...R(-0.34, -0.02, -40, 33),
      angles: { ...trunk(-13.5, 16), ...arm([73, -35, 75, 5], 49, -120), ...WRIST, ...shoulder(19) }, gripR: 1 }),
    pose(1.34, { angles: { ...NECK_HIT }, lookAtBall: 0 }),
    pose(1.55, { pelvis: { pos: [0.05, 0.80, 0.32], yaw: -10 }, ...R(-0.34, -0.02, -40, 30), ...L(0.0, 0.56, -10, 0),
      angles: { ...trunk(-15, 14), ...arm([64, -32, 70, 16], 60, -118), ...WRIST, ...shoulder(15), ...balanceArm(45, 12, 70) },
      gripR: 0.95, leftOnRacket: 0, lookAtBall: 0.6 }),

    // recover: push back off the front foot, bring the feet under, split again
    pose(1.68, { ...L(0.14, 0.34, 0, 8, 0.07), lookAtBall: 1 }),
    pose(1.83, { pelvis: { pos: [-0.03, 0.835, 0.08], yaw: -5 }, ...R(-0.34, -0.02, -40, 8), ...L(0.29, 0.02, 12, 10),
      angles: { ...trunk(-7), ...arm([36, -23, 35, 15], 74, -111), hand_r: { flexion: -32, deviation: -3 },
        ...balanceArm(40, 6, 76), neck: { rotation: 0, flexion: -10, side_bend: 0 } },
      leftOnRacket: 0.35 }),
    pose(1.92, { ...R(-0.31, 0, -20, 8, 0.035), ...L(0.29, 0.02, 12, 10) }),
    pose(2.00, { pelvis: { pos: [0, 0.855, 0.01], yaw: 0 }, ...R(-0.30, 0, -14, 10), ...L(0.29, 0.02, 12, 10),
      angles: { ...trunk(0) }, leftOnRacket: 1 }),
    pose(2.09, { pelvis: { pos: [0, 0.875, 0] }, ...R(-0.30, 0, -13, 10, 0.04), ...L(0.30, 0, 13, 10, 0.04) }),
    pose(2.20, { pelvis: { pos: [0, 0.83, 0] }, ...R(-0.31, 0, -13, 10), ...L(0.31, 0, 13, 10) }),
    pose(2.31, { ...R(-0.27, 0, -12, 8, 0.03), ...L(0.31, 0, 13, 10) }),
    pose(2.40, { ...R(-0.23, 0, -12, 8), ...L(0.31, 0, 13, 10) }),
    pose(2.50, { ...L(0.27, 0, 12, 8, 0.03) }),
    key(2.6, READY),
  ],
  ball: {
    kind: 'volley',
    incoming: { from: [-0.3, 1.15, 14.8], flight: 0.9 },
    outgoing: { target: [0.8, 10.6], flight: 0.583, spin: { top: -1.5 } },
  },
};
