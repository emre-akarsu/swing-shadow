// Common fault: the WAITER'S TRAY serve. A forehand grip, the strings turned up to the sky behind the head
// with the elbow low, no loop down the back, and a straight push at the ball with no forearm turn.
// Built from the good flat serve: same toss, timing and phase ids.
import base from './serve_flat.motion.js';

const def = structuredClone(base);
const ARM = ['upper_arm_r', 'forearm_r', 'radius_r', 'hand_r'];
// [t, upper arm flex, abd, ext. rotation, horizontal, elbow, supination, wrist flex, deviation]
const SWING = [
  [1.98, 24, 30, 10, 30, 98, -70, -45, 12], // "trophy" with the elbow down
  [2.12, 41, 0, -4, 45, 100, -67, -60, 30], // elbow low by the ribs, the tray comes up
  [2.33, 51, 0, 16, 39, 100, -76, -62, 28], // tray: strings to the sky, nothing drops down the back
  [2.43, 74, 12, 20, 25, 88, -90, -48, 21],
  [2.49, 106, 26, 8, 8, 60, -108, -12, 34],
  [2.55, 122, 30, -8, -2, 32, -115, -1, 17], // contact: elbow still bent, strings simply facing the target
  [2.61, 100, 24, 4, 0, 30, -108, 6, 12], // push: the face keeps pointing where it was pointing
  [2.68, 76, 14, 10, 6, 28, -100, 10, 10],
  [2.82, 46, 4, 4, 10, 34, -95, 6, 10],
  [3.0, 24, -2, -14, 14, 52, -102, 0, 12],
];

for (const k of def.keys) {
  if (k.t > 1.9 && k.t < 3.15 && k.angles) for (const j of ARM) delete k.angles[j];
  // the chest stays more open-to-closed neutral: less side bend and less rotation through the hit
  if (k.t > 2.0 && k.angles?.spine) {
    k.angles.spine.side_bend *= 0.6;
    k.angles.spine.rotation *= 0.6;
  }
  if (k.t > 2.3 && k.t < 2.75 && k.pelvis) k.pelvis.pos[1] -= 0.06;
}
for (const [t, flexion, abduction, rotation, horizontal, elbow, supination, wflex, deviation] of SWING) {
  let k = def.keys.find((q) => Math.abs(q.t - t) < 0.006);
  if (!k) def.keys.push((k = { t }));
  k.angles = {
    ...k.angles,
    upper_arm_r: { flexion, abduction, rotation, horizontal },
    forearm_r: { flexion: elbow },
    radius_r: { supination },
    hand_r: { flexion: wflex, deviation },
  };
}
def.keys.sort((a, b) => a.t - b.t);

def.id = 'fault_waiter_tray_serve';
def.grip = 'eastern';
def.retime = { peak: 27 };
def.ball = { ...def.ball, outgoing: { target: [0.9, 17.9], flight: 0.6 } };

export default def;
