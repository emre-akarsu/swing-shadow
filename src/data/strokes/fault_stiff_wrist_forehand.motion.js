// Common fault: STIFF WRIST AND TIGHT GRIP on the forehand. The wrist holds one shallow angle from takeback
// to finish, so the racket and forearm move as one piece: no lag, no late whip, a slower racket head.
// Built from the good forehand: same body, timing and phase ids.
import base from './forehand_topspin.motion.js';

const def = structuredClone(base);

// the wrist never lays back and never releases; the forearm hardly rotates either
for (const k of def.keys) {
  const w = k.angles?.hand_r;
  if (w && k.t > 1.0 && k.t < 2.75) {
    w.flexion = -20;
    w.deviation = 10;
  }
  const r = k.angles?.radius_r;
  if (r && k.t > 1.2 && k.t < 1.83) r.supination = -82 + (r.supination + 82) * 0.4;
  if (k.gripR !== undefined) k.gripR = 1;
}

// the arm around contact, solved with the locked wrist
// [t, upper arm flex, abd, ext. rotation, horizontal, elbow, supination]
const SWING = [
  [1.84, 62, -22, 90, -18, 26, -59],
  [1.90, 67, -18, 71, -14, 34, -83],
  [1.95, 72, -22, 47, -1, 55, -107],
];
for (const k of def.keys) {
  if (k.t > 1.81 && k.t < 1.97 && k.angles) for (const j of ['upper_arm_r', 'forearm_r', 'radius_r', 'hand_r']) delete k.angles[j];
}
for (const [t, flexion, abduction, rotation, horizontal, elbow, supination] of SWING) {
  let k = def.keys.find((q) => Math.abs(q.t - t) < 0.006);
  if (!k) def.keys.push((k = { t }));
  k.angles = {
    ...k.angles,
    upper_arm_r: { flexion, abduction, rotation, horizontal },
    forearm_r: { flexion: elbow },
    radius_r: { supination },
    hand_r: { flexion: -20, deviation: 10 },
  };
}
def.keys.sort((a, b) => a.t - b.t);

def.id = 'fault_stiff_wrist_forehand';
def.retime = { peak: 21 };
def.ball = { ...def.ball, outgoing: { target: [1.4, 20.2], flight: 0.98 } };

export default def;
