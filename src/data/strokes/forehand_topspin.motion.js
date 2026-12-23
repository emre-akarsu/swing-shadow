// Topspin forehand (semiwestern, semi-open stance): unit turn, racket drop with wrist lag, drive up and
// through contact, windshield-wiper finish. Right-handed, player frame (see docs/PLAN.md).
import { READY, key } from './_common.js';

// right arm: [flexion, abduction, rotation(+ external), horizontal, elbow, supination, wrist flexion(- laid back), deviation]
const R = ([flexion, abduction, rotation, horizontal, elbow, supination, wflex, dev]) => ({
  upper_arm_r: { flexion, abduction, rotation, horizontal },
  forearm_r: { flexion: elbow },
  radius_r: { supination },
  hand_r: { flexion: wflex, deviation: dev },
});
// left arm: [flexion, abduction, rotation, horizontal, elbow, supination, wrist flexion]
const L = ([flexion, abduction, rotation, horizontal, elbow, supination, wflex]) => ({
  upper_arm_l: { flexion, abduction, rotation, horizontal },
  forearm_l: { flexion: elbow },
  radius_l: { supination },
  hand_l: { flexion: wflex, deviation: 0 },
});
const pelvis = (x, y, z, yaw, pitch = 6) => ({ pos: [x, y, z], yaw, pitch, roll: 0 });
const spine = (rotation, side_bend = 0, flexion = 8) => ({ rotation, side_bend, flexion });
const foot = (x, z, yaw, heel = 0, lift = 0) => ({ pos: [x, z], yaw, heel, lift });

export default {
  id: 'forehand_topspin',
  hand: 'right',
  grip: 'semiwestern',
  twoHanded: false,
  home: { x: -1.2, z: 12.6 },
  duration: 3.4,
  contactTime: 1.9,
  loop: true,
  // keep the authored path, peak racket head speed 27 m/s at contact
  retime: { peak: 27 },
  phases: [
    { id: 'ready', t: 0 },
    { id: 'split', t: 0.25 },
    { id: 'turn', t: 0.5 },
    { id: 'load', t: 0.95 },
    { id: 'drop', t: 1.45 },
    { id: 'swing', t: 1.70 },
    { id: 'contact', t: 1.88 },
    { id: 'extend', t: 1.94 },
    { id: 'finish', t: 2.04 },
    { id: 'recover', t: 2.45 },
  ],
  keys: [
    key(0, READY),
    // split step: hop, land wider with soft knees
    key(0.25, READY),
    { t: 0.37, pelvis: pelvis(0, 0.875, 0, 0, 8),
      footR: foot(-0.27, 0, -13, 14, 0.045), footL: foot(0.27, 0, 13, 14, 0.045) },
    { t: 0.50, pelvis: pelvis(-0.02, 0.815, 0, -5, 8), angles: { spine: spine(-3, 0, 10) },
      footR: foot(-0.31, -0.02, -18, 4), footL: foot(0.30, 0.02, 12, 8), leftOnRacket: 1 },
    // unit turn: right foot steps out and back, both hands stay on the racket
    { t: 0.62, angles: { scapula_l: { protraction: 20 } }, footR: foot(-0.38, -0.05, -42, 6, 0.07), footL: foot(0.30, 0.02, 12, 10) },
    { t: 0.73, pelvis: pelvis(-0.13, 0.82, -0.03, -30), angles: { scapula_l: { protraction: 23, elevation: 4 }, spine: spine(-22, -2), ...R([35, -11, 16, -3, 82, -100, 0, 6]) },
      footR: foot(-0.42, -0.06, -62, 0, 0.02) },
    { t: 0.82, angles: { scapula_l: { protraction: 23, elevation: 4 } }, footR: foot(-0.42, -0.06, -62), footL: foot(0.30, 0.02, 12, 14), leftOnRacket: 1 },
    { t: 0.95, pelvis: pelvis(-0.20, 0.80, -0.05, -48), angles: {
      spine: spine(-35, -4), ...R([45, -3, 22, -12, 91, -100, 0, 10]), ...L([75, -4, -15, 5, 35, -140, -8]) },
      footL: foot(0.27, 0.14, -8, 14, 0.05), leftOnRacket: 0.6, gripL: 0.3 },
    { t: 1.08, footL: foot(0.24, 0.26, -30, 10), leftOnRacket: 0,
      angles: L([88, -8, 0, 4, 12, -165, -5]) },
    // load: racket head above the hand, elbow away from the body, left arm across the court
    { t: 1.20, pelvis: pelvis(-0.22, 0.79, -0.05, -52), angles: {
      scapula_l: { protraction: 4, elevation: 0 }, spine: spine(-37, -4), ...R([51, 1, 24, -16, 93, -101, 1, 13]), ...L([90, -10, 0, 4, 10, -168, -5]) },
      footL: foot(0.24, 0.26, -30, 6), gripL: 0.15 },
    { t: 1.45, pelvis: pelvis(-0.23, 0.77, -0.04, -50), angles: {
      spine: spine(-39, -4), ...L([90, -8, 0, 4, 12, -168, -5]) },
      footR: foot(-0.42, -0.06, -62), footL: foot(0.24, 0.26, -30, 4) },
    { t: 1.51, pelvis: pelvis(-0.215, 0.765, -0.03, -45), angles: { spine: spine(-39, -4), ...R([48, -8, 33, -14, 71, -97, -1, 13]) } },
    // drop: hips open first, the racket falls face down ("pat the dog"), elbow extends
    { t: 1.63, pelvis: pelvis(-0.18, 0.755, -0.01, -37), angles: {
      spine: spine(-40, -5), ...R([7, 4, 13, -9, 30, -94, -35, 13]), ...L([84, -2, -6, 5, 22, -158, -6]) } },
    // bottom of the drop: forearm supinates, wrist lays back, racket head well below the hand
    { t: 1.74, pelvis: pelvis(-0.12, 0.765, 0.02, -28), angles: {
      spine: spine(-34, -6), ...R([47, -13, 51, -9, 15, -45, -64, 13]), ...L([68, 6, -16, 7, 48, -135, -9]) },
      footR: foot(-0.42, -0.06, -62, 10) },
    // swing: the trunk pulls the hand, the racket head trails below it, the wrist is at full lag
    { t: 1.80, pelvis: pelvis(-0.075, 0.785, 0.04, -23), angles: {
      spine: spine(-26, -7), ...R([52, -5, 60, -7, 15, -45, -71, 13]) },
      footR: foot(-0.42, -0.06, -62, 24) },
    // forward swing: elbow leads; internal rotation and pronation start about 40 ms before contact
    { t: 1.86, pelvis: pelvis(-0.01, 0.82, 0.08, -17), angles: {
      spine: spine(-13, -6), ...R([46, 1, 50, -5, 22, -42, -60, 13]), ...L([36, 8, -35, 10, 96, -100, -10]),
      neck: { rotation: -60, flexion: 30 } }, lookAtBall: 1 },
    { t: 1.90, pelvis: pelvis(0.03, 0.855, 0.10, -9), angles: {
      spine: spine(6, -6), ...R([74, -16, 55, -11, 30, -78, -43, 13]), scapula_r: { protraction: 0, elevation: 0 }, ...L([28, 8, -40, 12, 108, -92, -10]),
      neck: { rotation: -72, flexion: 30 } },
      footR: foot(-0.42, -0.06, -62, 44, 0), lookAtBall: 1 },
    // extend: out towards the target while rising, head stays on the contact point
    { t: 1.94, pelvis: pelvis(0.055, 0.865, 0.11, -2), angles: {
      spine: spine(12, -6), ...R([69, -24, 45, -19, 25, -105, -32, 13]), neck: { rotation: -80, flexion: 28 } },
      footR: foot(-0.40, -0.05, -54, 50, 0.02), lookAtBall: 0 },
    { t: 1.99, pelvis: pelvis(0.09, 0.875, 0.12, 3), angles: {
      spine: spine(16, -4), ...R([63, -40, 30, -30, 41, -125, -35, 13]), neck: { rotation: -84, flexion: 28 } },
      footR: foot(-0.37, -0.03, -44, 52, 0.035) },
    { t: 2.05, pelvis: pelvis(0.11, 0.89, 0.14, 8), angles: {
      spine: spine(17, -2), ...R([41, -40, 10, -26, 80, -140, -24, 10]), ...L([26, 9, -40, 12, 112, -92, -10]),
      neck: { rotation: -84, flexion: 28 } },
      footR: foot(-0.34, -0.01, -36, 52, 0.035) },
    // finish: windshield wiper, the racket wraps across to the left
    { t: 2.13, pelvis: pelvis(0.11, 0.90, 0.145, 12), angles: {
      spine: spine(21, -1), ...R([50, -28, -35, -3, 79, -156, -13, 13]), neck: { rotation: -82, flexion: 26 } },
      footR: foot(-0.32, 0.01, -18, 50, 0.015) },
    { t: 2.25, pelvis: pelvis(0.11, 0.90, 0.145, 27), angles: {
      spine: spine(36, 0), ...R([57, -22, -55, 5, 100, -170, 15, 13]), scapula_r: { protraction: 20, elevation: 6 }, neck: { rotation: -35, flexion: 6 } },
      footR: foot(-0.31, 0.02, -12, 48), lookAtBall: 0 },
    { t: 2.42, pelvis: pelvis(0.11, 0.89, 0.14, 28), angles: {
      spine: spine(36, 0), ...R([56, -20, -62, 8, 100, -170, 15, 13]), scapula_r: { protraction: 20, elevation: 6 }, ...L([26, 9, -35, 10, 105, -92, -10]),
      neck: { rotation: -22, flexion: 0 } },
      footR: foot(-0.31, 0.02, -12, 45), footL: foot(0.24, 0.26, -30), lookAtBall: 0.3 },
    // recover: racket back in front, step back and square up
    { t: 2.70, pelvis: pelvis(0.08, 0.86, 0.09, 8, 7), angles: {
      spine: spine(10, 0, 10), scapula_r: { protraction: 0, elevation: 0 }, ...R([42, -6, -22, -2, 100, -130, -14, 12]), ...L([35, 4, -28, 4, 85, -92, -10]),
      neck: { rotation: 0, flexion: -8 } },
      footR: foot(-0.27, -0.01, -12, 14, 0.05), footL: foot(0.24, 0.26, -30), lookAtBall: 1, leftOnRacket: 0 },
    { t: 2.85, footR: foot(-0.23, 0, -12, 8), footL: foot(0.24, 0.26, -30, 8) },
    { t: 3.00, pelvis: pelvis(0.02, 0.85, 0.03, 0, 8), footL: foot(0.235, 0.12, -8, 14, 0.06), leftOnRacket: 0.9 },
    { t: 3.12, footL: foot(0.23, 0, 12, 8), leftOnRacket: 1 },
    key(3.4, READY),
  ],
  ball: {
    kind: 'rally',
    incoming: { from: [1.4, 1.1, 21.5], flight: 0.95, bounce: [-0.6, 3.6], afterBounce: 0.45 },
    outgoing: { target: [1.8, 22.6], flight: 0.774, spin: { top: 8 } },
  },
};
