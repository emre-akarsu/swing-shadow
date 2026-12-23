// Footwork: chasing a lob from the net. Drop step with the right foot, hips side-on, crossover steps back
// (never backpedalling), then loaded on the back leg under the ball, ready for the overhead.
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

// drop step: right foot back, the left pivots so the hips are side-on
step('footR', 0.55, 0.95, [-0.28, -0.55], -82, 0.07, 26);
step('footL', 0.78, 1.0, [0.12, -0.02], -66, 0.04, 22);
// crossovers: the left passes in front of (chest side), the right goes behind
step('footL', 1.04, 1.44, [-0.62, -1.12], -68, 0.09, 30);
step('footR', 1.42, 1.84, [-0.24, -1.72], -84, 0.08, 30);
step('footL', 1.86, 2.26, [-0.6, -2.2], -68, 0.09, 30);
step('footR', 2.28, 2.68, [-0.28, -2.78], -86, 0.08, 28);
// gather: the left comes to its set position
step('footL', 2.76, 3.04, [-0.5, -2.24], -58, 0.045, 18);

const HEEL = [
  [0.5, 14, 14], [0.95, 14, 22], [1.04, 16, 24], [1.44, 30, 8], [1.84, 8, 30], [2.26, 30, 8], [2.68, 8, 30],
  [2.76, 6, 28], [3.04, 4, 20], [3.4, 2, 24], [4.5, 2, 24],
];
for (const [t, r, l] of HEEL) at(t, { footR: { heel: r }, footL: { heel: l } });

const P = (t, x, y, z, yaw, pitch = 4) => at(t, { pelvis: { pos: [x, y, z], yaw, pitch, roll: 0 } });
P(0.4, 0.0, 0.83, 0.0, 0, 9);
P(0.55, 0.0, 0.83, -0.02, -10, 8);
P(0.95, -0.18, 0.84, -0.34, -72);
P(1.04, -0.24, 0.82, -0.4, -76);
P(1.24, -0.33, 0.835, -0.62, -78);
P(1.44, -0.42, 0.84, -0.86, -80);
P(1.84, -0.43, 0.85, -1.4, -82);
P(2.26, -0.43, 0.855, -1.95, -80);
P(2.68, -0.41, 0.83, -2.46, -80);
P(3.04, -0.37, 0.79, -2.6, -76, 3);
P(3.4, -0.35, 0.775, -2.62, -74, 3);
P(4.5, -0.35, 0.775, -2.62, -74, 3);

// arms: hands leave the ready position into the trophy shape; the left arm points up at the ball
const trophy = {
  upper_arm_r: { horizontal: 3, flexion: 72, abduction: 10, rotation: -7 }, forearm_r: { flexion: 56 },
  radius_r: { supination: -66 }, hand_r: { flexion: -14, deviation: 15 },
};
const point = {
  upper_arm_l: { horizontal: 0, flexion: 55, abduction: 128, rotation: 0 }, forearm_l: { flexion: 8 },
  radius_l: { supination: -90 }, hand_l: { flexion: 0, deviation: 0 },
};
at(0.55, { angles: READY.angles, leftOnRacket: 1 });
at(0.9, { angles: {
  upper_arm_r: { horizontal: 0, flexion: 42, abduction: 0, rotation: -14 }, forearm_r: { flexion: 82 },
  radius_r: { supination: -80 },
  upper_arm_l: { flexion: 65, abduction: 50, rotation: -10 }, forearm_l: { flexion: 45 },
}, leftOnRacket: 0 });
at(1.4, { angles: merge(trophy, point), leftOnRacket: 0 });
at(3.0, { angles: merge(trophy, point) });
at(3.4, { angles: merge(trophy, { upper_arm_l: { flexion: 62, abduction: 132 } }) });
at(4.5, { angles: merge(trophy, merge(point, { upper_arm_l: { flexion: 62, abduction: 132 } })), leftOnRacket: 0 });

for (const [t, rot, flex, bend] of [[0.5, 0, 4, 0], [0.95, -14, -6, 6], [1.4, -15, -8, 9], [3.0, -16, -9, 10], [3.4, -22, -11, 12], [4.5, -22, -11, 12]]) {
  at(t, { angles: { spine: { rotation: rot, flexion: flex, side_bend: bend } } });
}
// head turned over the left shoulder toward the net, looking up at the lob all the way back
for (const [t, rot, flex] of [[0.3, 0, -20], [0.5, 0, -30], [0.95, 68, -40], [1.4, 74, -42], [3.0, 70, -46], [4.5, 70, -48]]) {
  at(t, { angles: { neck: { rotation: rot, flexion: flex } } });
}

export default {
  id: 'fw_chasing_a_lob', hand: 'right', grip: 'continental', twoHanded: false, home: { x: 0, z: 3.5 },
  duration: 4.5, contactTime: 3.4, loop: false,
  phases: [
    { id: 'ready', t: 0 }, { id: 'drop_step', t: 0.55 }, { id: 'crossover', t: 1.04 }, { id: 'crossover2', t: 1.86 },
    { id: 'set', t: 2.76 },
  ],
  keys: tl.done(4.5),
};
