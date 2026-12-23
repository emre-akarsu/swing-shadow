// Footwork: ready, split, forehand unit turn (outside foot pivots out, hips and shoulders turn together,
// both hands carry the racket to the right), hold, back to centre, then the mirror on the backhand side.
import { READY, key } from './_common.js';

const f = (x, yaw, heel, lift = 0) => ({ pos: [x, 0], yaw, heel, lift });
const pose = (t, [px, py, pyaw, pitch], footR, footL, srot, arms = {}, neck = 0) => key(t, READY, {
  pelvis: { pos: [px, py, 0], yaw: pyaw, pitch }, footR, footL, lookAtBall: 0,
  angles: { ...arms, spine: { rotation: srot, flexion: 10 }, neck: { rotation: neck, flexion: -10 } },
});

// arm shapes from tools/solve-arm.mjs: racket head up at about shoulder height on the turning side
const FH = {
  upper_arm_r: { horizontal: 0, flexion: -14, abduction: -25, rotation: -10 },
  forearm_r: { flexion: 89 }, radius_r: { supination: -77 }, hand_r: { flexion: -23, deviation: -22 },
  scapula_l: { protraction: 14 }, scapula_r: { protraction: 0 },
};
const BH = {
  upper_arm_r: { horizontal: 8, flexion: -15, abduction: -9, rotation: -12 },
  forearm_r: { flexion: 91 }, radius_r: { supination: -86 }, hand_r: { flexion: -21, deviation: -22 },
  scapula_r: { protraction: 14 }, scapula_l: { protraction: 0 },
};

const ready = [[0, 0.85, 0, 8], f(-0.23, -12, 8), f(0.23, 12, 8), 0];

export default {
  id: 'fw_unit_turn', hand: 'right', grip: 'eastern', twoHanded: false, home: { x: 0, z: 12.4 },
  duration: 3.4, contactTime: 0.95, loop: true,
  phases: [
    { id: 'ready', t: 0 }, { id: 'split', t: 0.15 }, { id: 'turn_fh', t: 0.55 }, { id: 'hold_fh', t: 0.98 },
    { id: 'centre', t: 1.35 }, { id: 'turn_bh', t: 1.75 }, { id: 'hold_bh', t: 2.18 }, { id: 'recover', t: 2.5 },
  ],
  keys: [
    pose(0, ...ready),
    pose(0.14, ...ready),
    // split step
    pose(0.23, [0, 0.872, 0, 8], f(-0.23, -12, 34), f(0.23, 12, 34), 0),
    pose(0.33, [0, 0.905, 0, 8], f(-0.26, -12, 28, 0.04), f(0.26, 12, 28, 0.04), 0),
    pose(0.43, [0, 0.845, 0, 9], f(-0.29, -12, 20), f(0.29, 12, 20), 0),
    pose(0.55, [0, 0.815, 0, 10], f(-0.29, -12, 12), f(0.29, 12, 12), 0),
    // forehand: pivot on the right foot, the left heel comes up
    pose(0.75, [-0.09, 0.835, -26, 9], f(-0.31, -48, 8, 0.03), f(0.29, -16, 26, 0.02), -22, FH, 36),
    pose(0.98, [-0.13, 0.82, -45, 9], f(-0.32, -70, 4), f(0.29, -30, 32), -40, FH, 70),
    pose(1.16, [-0.14, 0.81, -45, 9], f(-0.32, -70, 3), f(0.29, -30, 32), -40, FH, 70),
    pose(1.35, [-0.13, 0.82, -44, 9], f(-0.32, -70, 4), f(0.29, -30, 32), -39, FH, 69),
    // back to centre
    pose(1.55, [-0.05, 0.845, -18, 9], f(-0.3, -36, 10, 0.03), f(0.29, -18, 20, 0.02), -16, {}, 26),
    pose(1.75, [0, 0.83, 0, 9], f(-0.29, -12, 12), f(0.29, 12, 12), 0),
    // backhand: pivot on the left foot, the right heel comes up
    pose(1.95, [0.09, 0.835, 26, 9], f(-0.29, 16, 26, 0.02), f(0.31, 48, 8, 0.03), 22, BH, -36),
    pose(2.18, [0.13, 0.82, 45, 9], f(-0.29, 30, 32), f(0.32, 70, 4), 40, BH, -70),
    pose(2.34, [0.14, 0.81, 45, 9], f(-0.29, 30, 32), f(0.32, 70, 3), 40, BH, -70),
    pose(2.5, [0.13, 0.82, 44, 9], f(-0.29, 30, 32), f(0.32, 70, 4), 39, BH, -69),
    // recover, then bring the feet in one at a time
    pose(2.72, [0.04, 0.845, 16, 9], f(-0.29, 8, 18, 0.025), f(0.3, 34, 12, 0.03), 14, {}, -22),
    pose(2.9, [-0.02, 0.835, 0, 9], f(-0.29, -12, 12), f(0.29, 12, 12), 0),
    pose(3.07, [0.035, 0.855, 0, 8], f(-0.26, -12, 10, 0.04), f(0.29, 12, 10), 0),
    pose(3.22, [-0.03, 0.855, 0, 8], f(-0.23, -12, 8), f(0.26, 12, 10, 0.04), 0),
    pose(3.4, ...ready),
  ],
};
