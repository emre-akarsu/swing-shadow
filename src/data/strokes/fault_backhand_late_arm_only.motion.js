// Common fault: ARM-ONLY, LATE two-handed backhand. The hips and shoulders barely turn and the feet do not step
// across, so both arms are dragged across a square body and the ball is met late, close to the front hip.
// Built from the good two-handed backhand: same timing and phase ids.
import base from './backhand_two_handed.motion.js';

const def = structuredClone(base);
const ARM = ['upper_arm_r', 'forearm_r', 'radius_r', 'hand_r'];
const contact = def.contactTime;
// [t, upper arm flex, abd, ext. rotation, horizontal, elbow, supination, wrist flex, deviation]
const SWING = [
  [1.84, 10, -26, -26, 36, 40, -164, -6, 30], // the hands stay tucked in by the back hip
  [1.90, -6, -11, -19, 43, 62, -148, -23, 15], // contact: late, elbows bent, ball by the body
  [1.96, 8, -4, -6, 36, 76, -112, -6, 4], // the arms have to lift past the chest
];

for (const k of def.keys) if (k.t > 1.82 && k.t < 1.99 && k.angles) for (const j of ARM) delete k.angles[j];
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

for (const k of def.keys) {
  const t = k.t;
  // hips and chest stay close to square
  if (k.pelvis) {
    k.pelvis.yaw *= t <= contact ? 0.2 : 0.5;
    k.pelvis.pos[0] *= 0.35;
    k.pelvis.pos[2] *= 0.6; // no weight transfer into the ball
  }
  if (k.angles?.spine) k.angles.spine.rotation *= t < contact ? 0.3 : t < 2.0 ? 0.6 : 0.8;
  // no step across: the feet only settle where the split left them
  const settled = t > 0.55 && t < 3.0;
  if (k.footR && settled) Object.assign(k.footR, { pos: [-0.29, 0.02], yaw: -6, heel: 8, lift: 0 });
  if (k.footL && settled) Object.assign(k.footL, { pos: [0.29, -0.04], yaw: 28, heel: 8, lift: 0 });
}

def.id = 'fault_backhand_late_arm_only';
def.retime = { peak: 18 };
def.ball = { ...def.ball, outgoing: { target: [-1.8, 19.0], flight: 1.0 } };

export default def;
