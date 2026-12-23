// Minimal demo used to exercise the tools: ready, a simple forehand-like swing, ready.
import { READY, key } from './_common.js';

export default {
  id: '_demo', hand: 'right', grip: 'eastern', twoHanded: false, home: { x: 0.5, z: 12.2 },
  duration: 2.6, contactTime: 1.3, loop: true,
  phases: [{ id: 'ready', t: 0 }, { id: 'turn', t: 0.25 }, { id: 'swing', t: 1.0 }, { id: 'finish', t: 1.5 }, { id: 'recover', t: 1.9 }],
  keys: [
    key(0, READY),
    key(0.25, READY),
    key(0.85, READY, {
      pelvis: { yaw: -45, pos: [-0.05, 0.84, 0] },
      footR: { yaw: -35 }, footL: { yaw: -15, heel: 25 },
      angles: {
        spine: { rotation: -30 },
        upper_arm_r: { horizontal: -20, flexion: 5, abduction: 55, rotation: 10 },
        forearm_r: { flexion: 60 }, radius_r: { supination: -90 }, hand_r: { flexion: -35, deviation: 5 },
        upper_arm_l: { flexion: 75, abduction: 10, rotation: -20 }, forearm_l: { flexion: 30 },
      },
      leftOnRacket: 0,
    }),
    // forehand contact (the eastern recipe of docs/RIG_CHEATSHEET.md), then out and up to the finish
    { t: 1.3, pelvis: { yaw: -10 }, footR: { heel: 40 }, footL: { heel: 8 },
      angles: {
        spine: { rotation: 0 },
        upper_arm_r: { horizontal: 0, flexion: 48, abduction: -28, rotation: 31 },
        forearm_r: { flexion: 22 }, radius_r: { supination: -78 }, hand_r: { flexion: -61, deviation: 11 },
      } },
    { t: 1.75, pelvis: { yaw: 20 },
      angles: {
        spine: { rotation: 20 },
        upper_arm_r: { horizontal: 7, flexion: 62, abduction: 15, rotation: -24 },
        forearm_r: { flexion: 140 }, radius_r: { supination: -165 }, hand_r: { flexion: -3, deviation: 2 },
      }, leftOnRacket: 0 },
    key(2.6, READY),
  ],
  ball: {
    kind: 'rally',
    incoming: { from: [-0.4, 1.3, 9], flight: 0.75, bounce: [-0.7, 2.2], afterBounce: 0.42 },
    outgoing: { target: [0.5, 19], flight: 1.3 },
  },
};
