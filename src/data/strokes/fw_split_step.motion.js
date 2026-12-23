// Footwork: ready, a small hop timed to the opponent's hit, a wide soft landing on the balls of the feet,
// push off the left foot into a first step to the right (-X), compact forehand set, shuffle back.
// The incoming ball appears at t = 0.5 and the landing (0.75) is 0.25 s into its flight.
import { READY, key } from './_common.js';

const f = (x, yaw, heel, lift = 0, z = 0) => ({ pos: [x, z], yaw, heel, lift });
const pose = (t, [px, py, pyaw, pitch], footR, footL, srot = 0, sflex = 10, extra = {}) => key(t, READY, {
  pelvis: { pos: [px, py, 0], yaw: pyaw, pitch }, footR, footL,
  ...extra,
  angles: { ...extra.angles, spine: { rotation: srot, flexion: sflex } },
});

/** Compact forehand set (from tools/solve-arm.mjs): racket out to the right, face to the net. */
const SET = {
  angles: {
    upper_arm_r: { horizontal: 8, flexion: -2, abduction: -34, rotation: -12 },
    forearm_r: { flexion: 72 }, radius_r: { supination: -84 }, hand_r: { flexion: -36, deviation: -10 },
    scapula_l: { protraction: 10 },
  },
};
/** The same, pushed a touch forward to block through the ball. */
const BLOCK = {
  angles: {
    upper_arm_r: { horizontal: 12, flexion: 6, abduction: -36, rotation: -15 },
    forearm_r: { flexion: 58 }, radius_r: { supination: -84 }, hand_r: { flexion: -44, deviation: -14 },
    scapula_l: { protraction: 12 },
  },
};

const ready = [[0, 0.85, 0, 8], f(-0.23, -12, 8), f(0.23, 12, 8)];

export default {
  id: 'fw_split_step', hand: 'right', grip: 'eastern', twoHanded: false, home: { x: -0.4, z: 12.4 },
  duration: 2.6, contactTime: 1.6, loop: true,
  phases: [
    { id: 'ready', t: 0 }, { id: 'hop', t: 0.45 }, { id: 'land', t: 0.75 },
    { id: 'push', t: 0.98 }, { id: 'recover', t: 1.78 },
  ],
  keys: [
    pose(0, ...ready),
    pose(0.3, ...ready),
    pose(0.42, [0, 0.835, 0, 9], f(-0.23, -12, 14), f(0.23, 12, 14), 0, 11),
    // take off: both feet together
    pose(0.51, [0, 0.878, 0, 8], f(-0.23, -12, 38), f(0.23, 12, 38)),
    pose(0.63, [0, 0.915, 0, 8], f(-0.28, -13, 30, 0.055), f(0.28, 13, 30, 0.055)),
    // land wider on the balls of both feet, knees absorb
    pose(0.75, [0, 0.845, 0, 10], f(-0.33, -14, 24), f(0.33, 14, 24), 0, 13),
    pose(0.91, [0, 0.785, 0, 13], f(-0.33, -14, 14), f(0.33, 14, 14), 0, 15),
    // push off the left foot; the right foot turns out and reaches to the right
    pose(1.05, [-0.12, 0.81, -12, 12], f(-0.46, -45, 8, 0.055), f(0.33, 14, 36), -10, 14),
    pose(1.22, [-0.28, 0.775, -26, 12], f(-0.72, -62, 10), f(0.33, 14, 50), -22, 13),
    // the left foot follows so the base is balanced for the set
    pose(1.36, [-0.37, 0.825, -30, 11], f(-0.72, -62, 6), f(0.14, -22, 30, 0.04), -28, 12, SET),
    pose(1.5, [-0.4, 0.81, -30, 11], f(-0.72, -62, 4), f(-0.04, -22, 14), -30, 12, SET),
    pose(1.6, [-0.4, 0.81, -28, 11], f(-0.72, -62, 4), f(-0.04, -22, 16), -27, 12, BLOCK),
    pose(1.76, [-0.39, 0.815, -26, 11], f(-0.72, -62, 6), f(-0.04, -22, 18), -24, 12, SET),
    // shuffle back: left foot, then right foot
    pose(1.92, [-0.3, 0.835, -14, 10], f(-0.72, -62, 24), f(0.1, -4, 14, 0.045), -10, 11),
    pose(2.07, [-0.2, 0.83, -8, 10], f(-0.72, -62, 30), f(0.23, 12, 8), -5, 10),
    pose(2.24, [-0.05, 0.855, -2, 9], f(-0.45, -20, 16, 0.05), f(0.23, 12, 10), 0, 10),
    pose(2.4, [0, 0.845, 0, 8], f(-0.23, -12, 8), f(0.23, 12, 8)),
    pose(2.6, ...ready),
  ],
  ball: {
    kind: 'rally',
    incoming: { from: [0.3, 1.25, 13.5], flight: 0.7, bounce: [-0.6, 3.0], afterBounce: 0.4 },
    outgoing: { target: [0.6, 19.5], flight: 1.3 },
  },
};
