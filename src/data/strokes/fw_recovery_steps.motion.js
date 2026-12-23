// Footwork: recovery after a wide forehand. Crossover (the outside, right leg crosses in front), the left foot
// uncrosses, side shuffles with the hips square to the net (feet never cross), split step at home.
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

// pose after the wide forehand: racket wrapped over the left shoulder, weight on the right foot
const FINISH = merge(READY, {
  pelvis: { pos: [-2.42, 0.84, 0.03], yaw: 14, pitch: 10, roll: 0 },
  footR: { pos: [-2.62, -0.02], yaw: -30, heel: 4 },
  footL: { pos: [-1.98, 0.06], yaw: 4, heel: 18 },
  angles: {
    spine: { rotation: 30, flexion: 10 },
    upper_arm_r: { horizontal: 7, flexion: 62, abduction: 15, rotation: -24 },
    forearm_r: { flexion: 128 }, radius_r: { supination: -165 }, hand_r: { flexion: -3, deviation: 2 },
  },
  leftOnRacket: 0,
  lookAtBall: 0,
});

const tl = timeline(FINISH);
const { at, step } = tl;

// arms: hold the finish a moment, then bring the racket up in front and keep it there
const carry = {
  angles: {
    upper_arm_r: { horizontal: 0, flexion: 18, abduction: -12, rotation: -10 },
    forearm_r: { flexion: 80 }, radius_r: { supination: -94 }, hand_r: { flexion: -18, deviation: 14 },
    scapula_r: READY.angles.scapula_r,
  },
};
at(0.25, { angles: FINISH.angles, leftOnRacket: 0 });
at(0.62, { angles: { spine: { rotation: 6 }, upper_arm_r: { horizontal: 2, flexion: 40, abduction: -4, rotation: -18 }, forearm_r: { flexion: 100 }, radius_r: { supination: -125 } } });
at(0.95, merge(carry, { angles: { spine: { rotation: -10 } }, leftOnRacket: 1 }));
at(1.34, { angles: { spine: { rotation: -4 } } });
at(3.0, carry);
at(3.6, { angles: READY.angles, leftOnRacket: 1 });
at(4.0, { angles: READY.angles, leftOnRacket: 1 });

// head stays on the opponent
at(0.5, { angles: { neck: { rotation: -16 } } });
at(1.0, { angles: { neck: { rotation: -4 } } });
at(3.0, { angles: { neck: { rotation: 0 } } });

// feet. Crossover: push off the right, it passes IN FRONT of the left
step('footR', 0.5, 0.95, [-1.56, 0.33], 18, 0.1, 35);
// the left foot comes out from behind: square again
step('footL', 0.98, 1.34, [-0.94, 0.02], 8, 0.07);
// shuffle 1: the right closes, the left reaches out
step('footR', 1.36, 1.66, [-1.36, 0.0], -8, 0.045);
step('footL', 1.68, 1.98, [-0.6, 0.0], 10, 0.05);
// shuffle 2
step('footR', 2.0, 2.3, [-0.94, 0.0], -10, 0.045);
step('footL', 2.32, 2.62, [-0.24, 0.0], 10, 0.05);
step('footR', 2.64, 2.9, [-0.6, 0.0], -10, 0.045);
// split step: both feet leave the floor and land wide
step('footR', 3.0, 3.3, [-0.35, 0.0], -14, 0.055, 14);
step('footL', 3.0, 3.3, [0.35, 0.0], 14, 0.055, 14);
at(0.25, { footL: { heel: 18 }, footR: { heel: 4 } });
at(0.5, { footR: { heel: 20 }, footL: { heel: 8 } });
for (const [t, r, l] of [[0.95, 12, 10], [1.34, 14, 8], [1.66, 8, 14], [1.98, 16, 8], [2.3, 8, 14], [2.62, 16, 8], [2.9, 8, 10], [3.3, 12, 12], [3.45, 4, 4], [4.0, 8, 8]]) {
  at(t, { footR: { heel: r }, footL: { heel: l } });
}

// pelvis: low, travelling smoothly back to the centre; hips square after the crossover
const P = (t, x, y, z, yaw, pitch = 11) => at(t, { pelvis: { pos: [x, y, z], yaw, pitch, roll: 0 } });
P(0.3, -2.44, 0.83, 0.03, 14);
P(0.62, -2.26, 0.85, 0.08, 20);
P(0.95, -1.76, 0.835, 0.17, 16);
P(1.34, -1.31, 0.815, 0.09, 4);
P(1.66, -1.15, 0.8, 0.02, 0);
P(1.98, -0.98, 0.8, 0.01, 0);
P(2.3, -0.73, 0.805, 0.0, 0);
P(2.62, -0.56, 0.8, 0.0, 0);
P(2.9, -0.36, 0.81, 0.0, 0);
P(3.0, -0.29, 0.79, 0.0, 0);
P(3.16, -0.12, 0.875, 0.0, 0);
P(3.45, 0.0, 0.78, 0.0, 0, 13);
P(4.0, 0.0, 0.83, 0.0, 0, 9);

export default {
  id: 'fw_recovery_steps', hand: 'right', grip: 'semiwestern', twoHanded: false, home: { x: 0, z: 12.4 },
  duration: 4.0, contactTime: 3.45, loop: false,
  phases: [
    { id: 'finish', t: 0 }, { id: 'crossover', t: 0.5 }, { id: 'shuffle', t: 1.34 }, { id: 'shuffle2', t: 2.0 },
    { id: 'split', t: 2.95 }, { id: 'ready', t: 3.5 },
  ],
  keys: tl.done(4.0),
};
