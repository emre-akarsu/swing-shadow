// Footwork: from standing tall and relaxed into the athletic ready position, a small left-right
// weight bounce, and back to tall. Feet step out one at a time (a planted foot never moves).
import { READY, key } from './_common.js';

// pelvis [x, y], pelvis pitch, right foot and left foot [x, heel, lift], extra overrides
const feet = (rx, rh, rl, lx, lh, ll, ryaw, lyaw) => ({
  footR: { pos: [rx, 0], yaw: ryaw, heel: rh, lift: rl },
  footL: { pos: [lx, 0], yaw: lyaw, heel: lh, lift: ll },
});
const body = (x, y, pitch) => ({ pelvis: { pos: [x, y, 0], pitch } });

/** Arms hanging, racket down, left hand free. */
const RELAXED = {
  angles: {
    spine: { flexion: 2 }, neck: { flexion: 0 },
    scapula_r: { protraction: 0 }, scapula_l: { protraction: 0 },
    upper_arm_r: { horizontal: 0, flexion: 4, abduction: -8, rotation: 0 },
    forearm_r: { flexion: 12 }, radius_r: { supination: -75 }, hand_r: { flexion: 8, deviation: 32 },
    upper_arm_l: { horizontal: 0, flexion: 3, abduction: -9, rotation: 0 },
    forearm_l: { flexion: 10 }, radius_l: { supination: -75 }, hand_l: { flexion: 0, deviation: 0 },
  },
  gripR: 0.8, gripL: 0.2, leftOnRacket: 0, lookAtBall: 0,
};
/** Racket up in front, left hand on the throat (arm angles from READY). */
const SET = {
  angles: { spine: { flexion: 14 }, neck: { flexion: -18 } },
  gripR: 0.95, gripL: 0.45, leftOnRacket: 1, lookAtBall: 0,
};
/** Half way up to the set position: the racket comes forward first, then the left hand meets it. */
const COMING = {
  angles: {
    spine: { flexion: 8 }, neck: { flexion: -9 },
    upper_arm_r: { flexion: 9, abduction: -12, rotation: -8 }, forearm_r: { flexion: 55 },
    upper_arm_l: { flexion: 22, abduction: -4, rotation: -18 }, forearm_l: { flexion: 55 },
    radius_r: { supination: -88 }, hand_r: { flexion: -12, deviation: 10 },
  },
  gripR: 0.9, gripL: 0.3, leftOnRacket: 0.2, lookAtBall: 0,
};

const k = (t, arms, ...over) => key(t, READY, Object.assign({}, arms, ...over, {
  angles: arms.angles,
}));

const tall = [body(0, 0.918, 0), feet(-0.15, 0, 0, 0.15, 0, 0, -8, 8)];
const wide = (x, y, heel = 16) => [body(x, y, 10), feet(-0.29, heel, 0, 0.29, heel, 0, -12, 12)];

export default {
  id: 'fw_ready_position', hand: 'right', grip: 'eastern', twoHanded: false, home: { x: 0, z: 12.4 },
  duration: 3.2, contactTime: 1.2, loop: true,
  phases: [
    { id: 'tall', t: 0 }, { id: 'sink', t: 0.3 }, { id: 'set', t: 1.05 },
    { id: 'bounce', t: 1.3 }, { id: 'rise', t: 2.2 },
  ],
  keys: [
    k(0, RELAXED, ...tall),
    k(0.28, RELAXED, ...tall),
    // right foot steps out: weight goes to the left foot first
    k(0.46, RELAXED, body(0.045, 0.895, 3), feet(-0.22, 8, 0.05, 0.15, 0, 0, -10, 8)),
    k(0.64, COMING, body(-0.01, 0.875, 6), feet(-0.29, 12, 0, 0.15, 3, 0, -12, 8)),
    // then the left foot
    k(0.82, COMING, body(-0.045, 0.865, 8), feet(-0.29, 14, 0, 0.22, 10, 0.05, -12, 10)),
    k(1.02, SET, ...wide(0, 0.84)),
    k(1.2, SET, ...wide(0, 0.828)),
    // alive: a light bounce with the weight going right, left, centre
    k(1.42, SET, ...wide(-0.055, 0.845, 22)),
    k(1.62, SET, ...wide(0, 0.815, 14)),
    k(1.84, SET, ...wide(0.055, 0.845, 22)),
    k(2.06, SET, ...wide(0, 0.825)),
    k(2.2, SET, ...wide(-0.02, 0.83)),
    // stand up: left foot comes in, then the right
    k(2.38, COMING, body(-0.05, 0.868, 7), feet(-0.29, 12, 0, 0.22, 8, 0.05, -12, 10)),
    k(2.56, COMING, body(0, 0.88, 5), feet(-0.29, 8, 0, 0.15, 0, 0, -12, 8)),
    k(2.76, RELAXED, body(0.045, 0.9, 2), feet(-0.22, 6, 0.045, 0.15, 0, 0, -10, 8)),
    k(2.96, RELAXED, body(0, 0.915, 0), feet(-0.15, 0, 0, 0.15, 0, 0, -8, 8)),
    k(3.2, RELAXED, ...tall),
  ],
};
