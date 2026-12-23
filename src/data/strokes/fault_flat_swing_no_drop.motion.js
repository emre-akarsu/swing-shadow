// Common fault: NO RACKET DROP on the forehand. The racket head stays level with the ball and swings straight
// through it with a slightly closed face, so there is no spin and no lift: the ball runs into the net.
// Built from the good forehand: same body, timing and phase ids; only the hitting arm and the ball differ.
import base from './forehand_topspin.motion.js';

const def = structuredClone(base);
const ARM = ['upper_arm_r', 'forearm_r', 'radius_r', 'hand_r'];
// [t, upper arm flex, abd, ext. rotation, horizontal, elbow, supination, wrist flex, deviation]
const SWING = [
  [1.20, 56, -40, 52, 18, 90, -118, -24, 19], // hand and racket head at chest height
  [1.50, 62, -37, 58, 10, 72, -105, -18, 36], // ...and they stay up
  [1.75, 62, -27, 66, -2, 63, -96, -20, 38],
  [1.84, 60, -21, 66, -7, 53, -93, -18, 38], // level behind the ball: no loop underneath it
  [1.90, 59, -19, 68, -10, 53, -91, -18, 30], // contact: face slightly shut, path level
  [1.95, 55, -20, 68, -8, 60, -91, -15, 25],
  [2.02, 46, -36, 70, 8, 80, -88, -8, 14],
];

for (const k of def.keys) if (k.t > 1.1 && k.t < 2.11 && k.angles) for (const j of ARM) delete k.angles[j];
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

def.id = 'fault_flat_swing_no_drop';
def.retime = { peak: 23 };
def.ball = { ...def.ball, outgoing: { target: [0.9, 16.0], flight: 0.62 } };

export default def;
