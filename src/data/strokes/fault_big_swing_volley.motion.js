// Common fault: a BIG SWING on the forehand volley. The racket goes back behind the shoulder line, the wrist
// cocks hard and then flaps through the ball, and contact is late beside the body.
// Built from the good volley: same footwork, timing and phase ids.
import base from './forehand_volley.motion.js';

const def = structuredClone(base);
const ARM = ['upper_arm_r', 'forearm_r', 'radius_r', 'hand_r'];
// [t, upper arm flex, abd, ext. rotation, horizontal, elbow, supination, wrist flex, deviation, spine rotation]
const SWING = [
  [0.66, 56, 3, 33, -2, 42, -128, -48, 26, -30],
  [0.84, 56, 18, 34, -17, 32, -124, -50, 32, -42], // hand and racket behind the shoulder line
  [0.99, 62, 21, 26, -14, 16, -119, -50, 32, -38],
  [1.08, 51, 14, 30, -18, 36, -114, -50, 30, -25], // swinging from far back
  [1.15, 23, -20, 50, -15, 75, -112, -32, 24, -12], // contact: late, beside the body, wrist already unfolding
  [1.24, 40, -18, 44, 10, 62, -124, -10, 14, 4],
  [1.42, 56, 2, 26, 32, 74, -134, -6, 6, 14], // long wrap across the body
  [1.62, 57, -22, 65, 35, 46, -146, -49, 8, -16], // back to the good volley's recovery
];

for (const k of def.keys) if (k.t > 0.55 && k.t < 1.75 && k.angles) for (const j of ARM) delete k.angles[j];
for (const [t, flexion, abduction, rotation, horizontal, elbow, supination, wflex, deviation, turn] of SWING) {
  let k = def.keys.find((q) => Math.abs(q.t - t) < 0.006);
  if (!k) def.keys.push((k = { t }));
  k.angles = {
    ...k.angles,
    upper_arm_r: { flexion, abduction, rotation, horizontal },
    forearm_r: { flexion: elbow },
    radius_r: { supination },
    hand_r: { flexion: wflex, deviation },
    spine: { flexion: 10, side_bend: 0, ...k.angles?.spine, rotation: turn },
  };
}
def.keys.sort((a, b) => a.t - b.t);
// drop the base spine keys that would interrupt the bigger turn
for (const k of def.keys) {
  if (k.t > 0.55 && k.t < 1.5 && k.angles?.spine && !SWING.some(([t]) => Math.abs(k.t - t) < 0.006)) delete k.angles.spine;
}

def.id = 'fault_big_swing_volley';
def.retime = { from: 0.93, to: 1.42, peak: 13 };
def.ball = { ...def.ball, outgoing: { target: [2.6, 16.3], flight: 0.72 } };

export default def;
