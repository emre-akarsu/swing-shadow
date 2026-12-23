// Common fault: LATE CONTACT on the topspin forehand. The body starts the forward swing late, so the ball is
// met beside the hip with a jammed, bent elbow and the strings tipped open; it flies high and long.
// Built from the good forehand: same timing and phase ids, only the forward swing and the ball differ.
import base from './forehand_topspin.motion.js';

const def = structuredClone(base);
const ARM = ['upper_arm_r', 'forearm_r', 'radius_r', 'hand_r'];
// [t, upper arm flex, abd, ext. rotation, horizontal, elbow, supination, wrist flex, deviation]
const SWING = [
  [1.84, 46, 5, 24, -11, 37, -1, -65, 13], // racket still well behind
  [1.90, -1, -7, 25, -15, 90, -4, -28, 15], // contact: beside the hip, elbow folded, face open
  [1.95, -9, -7, 27, -17, 107, -18, -21, 1], // the arm has to flick up past the ribs
  [2.04, 30, -14, 10, 0, 100, -90, -14, 6],
];

for (const k of def.keys) {
  if (k.t > 1.82 && k.t < 2.08 && k.angles) for (const j of ARM) delete k.angles[j];
  // trunk trails the good swing by about 12 degrees around contact
  if (k.t >= 1.84 && k.t <= 2.05) {
    if (k.angles?.spine) k.angles.spine.rotation -= 12;
    if (k.pelvis) k.pelvis.yaw -= 5;
  }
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

def.id = 'fault_late_contact_forehand';
def.retime = { peak: 21 };
def.ball = { ...def.ball, outgoing: { target: [-0.9, 27.0], flight: 1.3 } };

export default def;
