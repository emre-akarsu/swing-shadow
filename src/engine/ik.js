// Analytic two-bone inverse kinematics on the rig's hinge joints (knee, elbow).
import * as THREE from 'three';

const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const _u = new THREE.Vector3(), _a = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _e = new THREE.Vector3();
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _h = new THREE.Quaternion();

/**
 * Solve a chain: ball joint -> bone u0 -> hinge (axis, range) -> bone f0 -> end.
 * u0, f0, axis are in the upper bone's rest frame; `target` is end - ball joint and `pole` the direction
 * the hinge (knee/elbow) should point, both in the frame the result is expressed in.
 * Writes the upper bone's orientation into outQ and returns { flexion (deg), shortfall (m), excess (m) }:
 * shortfall > 0 when the target is beyond reach, excess > 0 when it is closer than the fully bent limb.
 */
export function solveTwoBone(u0, f0, axis, range, target, pole, outQ) {
  const au = u0.dot(axis), af = f0.dot(axis);
  _u.copy(u0).addScaledVector(axis, -au);
  _f.copy(f0).addScaledVector(axis, -af);
  // u0 . R(theta) f0 = au*af + P cos(theta) + Q sin(theta)
  const P = _u.dot(_f);
  const Q = _u.dot(_a.crossVectors(axis, _f));
  const amp = Math.hypot(P, Q), phase = Math.atan2(Q, P);
  const base = u0.lengthSq() + f0.lengthSq() + 2 * au * af;
  const d = target.length();
  const lenAt = (th) => Math.sqrt(Math.max(0, base + 2 * amp * Math.cos(th - phase)));
  const thStraight = phase;                        // longest
  const thMin = Math.max(range[0] * DEG, thStraight);
  const thMax = range[1] * DEG;
  const c = clamp((d * d - base) / (2 * amp), -1, 1);
  const theta = clamp(phase + Math.acos(c), thMin, thMax);
  const maxLen = lenAt(thMin), minLen = lenAt(thMax);

  _h.setFromAxisAngle(axis, theta);
  _r.copy(f0).applyQuaternion(_h).add(u0);                 // end relative to ball joint, local
  // local frame: x along the chain, y towards the side the hinge sticks out to
  _x.copy(_r).normalize();
  _y.crossVectors(axis, u0).negate();
  _y.addScaledVector(_x, -_y.dot(_x)).normalize();
  _z.crossVectors(_x, _y);
  _m1.makeBasis(_x, _y, _z).transpose();
  _x.copy(target).normalize();
  _y.copy(pole).addScaledVector(_x, -pole.dot(_x));
  if (_y.lengthSq() < 1e-8) _y.set(0, 0, 1).addScaledVector(_x, -_x.z);
  _y.normalize();
  _z.crossVectors(_x, _y);
  _m2.makeBasis(_x, _y, _z).multiply(_m1);
  outQ.setFromRotationMatrix(_m2);
  return { flexion: theta / DEG, shortfall: Math.max(0, d - maxLen), excess: Math.max(0, minLen - d) };
}

/** Twist angle (rad, -PI..PI) of quaternion q about unit axis. */
export function twistAngle(q, axis) {
  let a = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
  if (a > Math.PI) a -= 2 * Math.PI;
  if (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/** Rotation whose basis (a, b) maps onto (c, d): a->c exactly, b->d as close as orthogonality allows. */
export function alignBasis(a, b, c, d, out) {
  _x.copy(a).normalize();
  _y.copy(b).addScaledVector(_x, -b.dot(_x)).normalize();
  _z.crossVectors(_x, _y);
  _m1.makeBasis(_x, _y, _z).transpose();
  _x.copy(c).normalize();
  _e.copy(d).addScaledVector(_x, -d.dot(_x)).normalize();
  _z.crossVectors(_x, _e);
  _m2.makeBasis(_x, _e, _z).multiply(_m1);
  return out.setFromRotationMatrix(_m2);
}
