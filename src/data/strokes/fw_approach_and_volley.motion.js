// Footwork: approach from inside the baseline, split step near the service line, left foot forward-across into a
// forehand volley, recover to ready further forward.
import { READY, merge } from './_common.js';

// Small timeline builder: every entry is merged into one key per time. A foot that is not stepping gets the
// same pos / yaw at both ends of its rest, so it stays fixed on the floor.
const r3 = (n) => Math.round(n * 1000) / 1000;
function timeline(start) {
  const keys = new Map();
  const at = (t, o) => { t = r3(t); keys.set(t, merge(keys.get(t) ?? { t }, o)); };
  const feet = { footR: { ...start.footR }, footL: { ...start.footL } };
  at(0, start);
  /** Lift the foot at t0, put it down on `pos` (toes `yaw`) at t1, `lift` metres high on the way. */
  const step = (foot, t0, t1, pos, yaw, lift = 0.06, heel = 22) => {
    const f = feet[foot];
    at(t0, { [foot]: { pos: f.pos, yaw: f.yaw, lift: 0 } });
    at((t0 + t1) / 2, { [foot]: { lift, heel } });
    at(t1, { [foot]: { pos, yaw, lift: 0 } });
    f.pos = pos; f.yaw = yaw;
  };
  const done = (end) => {
    for (const foot in feet) at(end, { [foot]: { pos: feet[foot].pos, yaw: feet[foot].yaw, lift: 0 } });
    return [...keys.values()].sort((a, b) => a.t - b.t);
  };
  return { at, step, done };
}

const tl = timeline(merge(READY, { lookAtBall: 0 }));
const { at, step } = tl;

// running: R, L, R, L, one foot after the other, a short flight between them
step('footR', 0.52, 0.86, [-0.17, 0.55], -4, 0.09, 30);
step('footL', 0.78, 1.16, [0.16, 1.15], 4, 0.1, 40);
step('footR', 1.08, 1.46, [-0.16, 1.85], -4, 0.1, 40);
step('footL', 1.38, 1.76, [0.17, 2.45], 4, 0.1, 40);
// split step: the right foot swings through, both land together, wide
step('footR', 1.68, 2.22, [-0.38, 3.0], -16, 0.1, 34);
step('footL', 1.98, 2.22, [0.38, 3.0], 16, 0.07, 14);
// turn to the forehand: small pivot of the right foot, then the left steps forward and across
step('footR', 2.46, 2.62, [-0.38, 3.0], -48, 0.04, 14);
step('footL', 2.6, 2.98, [-0.1, 3.72], -20, 0.08, 20);
// recover: right foot comes up, then the left
step('footR', 3.28, 3.68, [-0.4, 3.66], -14, 0.06);
step('footL', 3.74, 4.08, [0.08, 3.68], 12, 0.05);

const HEEL = [
  [0.5, 14, 14], [0.86, 0, 24], [1.07, 36, 6], [1.16, 40, 0], [1.37, 6, 40], [1.46, 0, 40], [1.67, 38, 6],
  [1.76, 40, 0], [1.97, 32, 30], [2.22, 14, 14], [2.34, 4, 4], [2.46, 10, 8], [2.62, 24, 8], [2.98, 40, 0],
  [3.2, 38, 4], [3.28, 34, 6], [3.74, 4, 16], [4.08, 8, 8], [4.5, 8, 8],
];
for (const [t, r, l] of HEEL) at(t, { footR: { heel: r }, footL: { heel: l } });

const P = (t, x, y, z, yaw, pitch) => at(t, { pelvis: { pos: [x, y, z], yaw, pitch, roll: 0 } });
P(0.4, 0.0, 0.84, 0.02, 0, 10);
P(0.55, 0.01, 0.83, 0.08, 0, 14);
P(0.86, -0.04, 0.855, 0.4, 6, 17);
P(1.0, 0.0, 0.885, 0.67, 0, 17);
P(1.16, 0.04, 0.855, 0.99, -6, 17);
P(1.3, 0.0, 0.885, 1.3, 0, 17);
P(1.46, -0.04, 0.855, 1.66, 6, 16);
P(1.6, 0.0, 0.885, 1.97, 0, 15);
P(1.76, 0.04, 0.855, 2.29, -5, 13);
P(1.98, 0.02, 0.87, 2.68, 0, 11);
P(2.1, 0.0, 0.875, 2.85, 0, 10);
P(2.34, 0.0, 0.765, 3.0, 0, 12);
P(2.46, -0.02, 0.79, 3.03, -4, 11);
P(2.62, -0.12, 0.81, 3.11, -22, 10);
P(2.98, -0.14, 0.775, 3.36, -28, 11);
P(3.2, -0.15, 0.785, 3.39, -26, 11);
P(3.42, -0.14, 0.81, 3.45, -18, 10);
P(3.74, -0.18, 0.835, 3.58, -4, 9);
P(4.08, -0.16, 0.85, 3.66, 0, 8);
P(4.5, -0.16, 0.85, 3.66, 0, 8);

// racket stays in both hands in front while running; a little counter-turn of the chest with each step
for (const [t, rot, flex] of [[0.4, 0, 10], [0.86, -9, 12], [1.16, 9, 12], [1.46, -9, 12], [1.76, 8, 11], [2.1, 0, 9], [2.34, 0, 10]]) {
  at(t, { angles: { spine: { rotation: rot, flexion: flex } } });
}
const run = (a, b) => ({ angles: { upper_arm_r: { horizontal: 0, flexion: a, abduction: -12, rotation: -12 }, forearm_r: { flexion: b } } });
at(0.4, merge(run(10, 76), { angles: READY.angles.radius_r ? { radius_r: READY.angles.radius_r, hand_r: READY.angles.hand_r } : {} }));
at(0.86, run(17, 82));
at(1.16, run(8, 74));
at(1.46, run(17, 82));
at(1.76, run(9, 75));
at(2.34, merge(run(20, 80), { angles: { radius_r: { supination: -94 }, hand_r: { flexion: -16, deviation: 14 } }, leftOnRacket: 1 }));

// forehand volley: short turn, racket up to the right, punch forward and stop
at(2.66, { angles: {
  spine: { rotation: -10, flexion: 8 },
  upper_arm_r: { horizontal: -5, flexion: 33, abduction: -26, rotation: 25 }, forearm_r: { flexion: 62 },
  radius_r: { supination: -127 }, hand_r: { flexion: -58, deviation: 0 },
}, leftOnRacket: 0.6 });
at(2.8, { angles: { upper_arm_l: { flexion: 55, abduction: 15, rotation: -15 }, forearm_l: { flexion: 55 } }, leftOnRacket: 0 });
at(2.98, { angles: {
  spine: { rotation: -4, flexion: 10 },
  upper_arm_r: { horizontal: 22, flexion: 51, abduction: -40, rotation: 78 }, forearm_r: { flexion: 36 },
  radius_r: { supination: -140 }, hand_r: { flexion: -76, deviation: -24 },
} });
at(3.14, { angles: {
  spine: { rotation: -2 },
  upper_arm_r: { horizontal: 24, flexion: 55, abduction: -39, rotation: 74 }, forearm_r: { flexion: 28 },
  radius_r: { supination: -136 }, hand_r: { flexion: -70, deviation: -20 },
}, leftOnRacket: 0 });
at(3.45, { angles: { upper_arm_l: { flexion: 40, abduction: 5, rotation: -25 }, forearm_l: { flexion: 80 } } });
at(3.95, { angles: READY.angles, leftOnRacket: 1 });
at(4.5, { angles: READY.angles, leftOnRacket: 1 });

// eyes on the opponent, then on the volley out to the right
for (const [t, rot, flex] of [[0.4, 0, -10], [0.86, 0, -20], [2.34, 0, -18], [2.66, -4, -10], [2.98, -10, 2], [3.2, -10, 2], [3.7, 0, -12]]) {
  at(t, { angles: { neck: { rotation: rot, flexion: flex } } });
}

export default {
  id: 'fw_approach_and_volley', hand: 'right', grip: 'continental', twoHanded: false, home: { x: 0, z: 9.5 },
  duration: 4.5, contactTime: 2.98, loop: false,
  phases: [
    { id: 'ready', t: 0 }, { id: 'run', t: 0.5 }, { id: 'split', t: 1.98 }, { id: 'step', t: 2.46 },
    { id: 'set', t: 2.98 }, { id: 'recover', t: 3.4 },
  ],
  keys: tl.done(4.5),
};
