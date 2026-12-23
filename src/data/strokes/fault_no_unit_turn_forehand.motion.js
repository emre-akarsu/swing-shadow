// Common fault: NO UNIT TURN on the forehand. The hips stay facing the net and the shoulders barely turn, so
// the arm takes the racket back on its own; with nothing wound up the swing is slow and the ball lands short.
// Built from the good forehand: same timing and phase ids.
import base from './forehand_topspin.motion.js';

const def = structuredClone(base);
const contact = def.contactTime;

for (const k of def.keys) {
  // shoulders and hips: a fraction of the good turn (and of the good follow-through rotation)
  if (k.pelvis) {
    k.pelvis.yaw *= k.t < contact ? 0.12 : 0.35;
    k.pelvis.pos[0] *= 0.4;
    // stands taller: there is no coil to sit into
    if (k.t > 0.6 && k.t < 2.5) k.pelvis.pos[1] += (0.87 - k.pelvis.pos[1]) * 0.45;
  }
  if (k.angles?.spine) k.angles.spine.rotation *= k.t < contact ? 0.42 : 0.6;
  // feet stay nearly square: no step back with the right foot, no closing step with the left
  if (k.footR) k.footR.yaw = -12 + (k.footR.yaw + 12) * 0.25;
  if (k.footL) {
    k.footL.yaw = 12 + (k.footL.yaw - 12) * 0.25;
    k.footL.pos = [k.footL.pos[0], k.footL.pos[1] * 0.35];
  }
  // the free arm has nothing to do: it hangs bent in front instead of stretching across the court
  const left = k.angles?.upper_arm_l;
  if (left && k.t > 1.0 && k.t < 1.8) {
    left.flexion = 40;
    left.abduction = -4;
    if (k.angles.forearm_l) k.angles.forearm_l.flexion = 62;
    if (k.angles.radius_l) k.angles.radius_l.supination = -110;
  }
}

def.id = 'fault_no_unit_turn_forehand';
def.retime = { peak: 19 };
def.ball = { ...def.ball, outgoing: { target: [1.0, 17.6], flight: 0.9 } };

export default def;
