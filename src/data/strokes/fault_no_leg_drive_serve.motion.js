// Common fault: NO LEG DRIVE on the serve. The knees barely bend, the hips do not push into the court, the
// shoulders stay nearly level and the feet never leave the ground, so the arm does the work from lower down.
// Built from the good flat serve: same arm, toss, timing and phase ids.
import base from './serve_flat.motion.js';

const def = structuredClone(base);
const stance = base.keys[0];

for (const k of def.keys) {
  const t = k.t;
  if (k.pelvis) {
    const p = k.pelvis;
    // stands tall all the way through; no push forward into the court
    p.pos[1] = t < 3.2 ? 0.902 : 0.884;
    p.pos[2] = stance.pelvis.pos[2] + (p.pos[2] - stance.pelvis.pos[2]) * 0.14;
    p.pos[0] = stance.pelvis.pos[0] + (p.pos[0] - stance.pelvis.pos[0]) * 0.5;
    p.yaw = Math.min(p.yaw, -32);
    p.pitch *= 0.5;
    p.roll *= 0.2;
  }
  // feet stay where they started; only the back heel turns up as the chest comes round
  if (k.footL) k.footL = structuredClone(stance.footL);
  if (k.footR) {
    k.footR = structuredClone(stance.footR);
    if (t > 2.4 && t < 3.3) Object.assign(k.footR, { yaw: -68, heel: 24 });
  }
  const s = k.angles?.spine;
  if (s && t > 1.8) {
    s.side_bend *= t < 2.4 ? 0.3 : 0.75; // little shoulder tilt
    // no back arch; bends from the waist at the ball instead of driving up to it
    s.flexion = t > 2.4 && t < 2.6 ? 10 : s.flexion < 0 ? s.flexion * 0.5 : s.flexion * 0.7;
  }
}

def.id = 'fault_no_leg_drive_serve';
def.retime = { peak: 31 };
def.ball = { ...def.ball, outgoing: { target: [0.75, 18.0], flight: 0.5 } };

export default def;
