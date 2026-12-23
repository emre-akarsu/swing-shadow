// Racket dimensions, grips, finger presets and a simple racket mesh.
//
// Racket local frame: origin = grip point (centre of the holding hand, 0.10 m above the butt cap),
// +Y along the shaft to the tip, +Z = normal of the FOREHAND hitting face (backhand face is -Z),
// +X = Y x Z.
import * as THREE from 'three';

export const RACKET = {
  length: 0.685,
  butt: -0.10,        // y of the butt cap
  tip: 0.585,         // y of the tip
  stringCentre: 0.43, // y of the string centre (0.53 m from the butt)
  headHalfLength: 0.152,
  headHalfWidth: 0.125,
  handleRadius: 0.016,
  handleTop: 0.11,    // end of the grip tape
  throat: 0.255,      // where the off hand holds a one-handed stroke's racket
  topHand: 0.085,     // grip origin of the top hand above the bottom hand (two-handed)
  frameRadius: 0.011,
};
export const BALL_RADIUS = 0.033;

/** Roll about the handle per grip, degrees. Positive turns the forehand face DOWN (closes it). */
export const GRIPS = { continental: -45, eastern: 0, semiwestern: 45, western: 90, eastern_backhand: -90 };

/** Angle at the wrist between the forearm (towards the elbow) and the shaft with a neutral wrist. */
export const SHAFT_ANGLE = 130;

const sub = (a, b) => new THREE.Vector3(...a).sub(new THREE.Vector3(...b));

/**
 * The racket frame expressed in a hand bone's local frame: { pos, quat } (quat maps racket -> hand).
 * side 'r' or 'l'. For the left hand +Z of the result is the LEFT hand's forehand face.
 */
export function gripTransform(meta, side, grip = 'eastern') {
  const joint = (n) => meta.joints.find((j) => j.name === `${n}_${side}`).position;
  const anchor = meta.anchors[`palm_${side}`];
  const fore = sub(joint('hand'), joint('forearm')).normalize();          // elbow -> wrist
  const palm = new THREE.Vector3(...anchor.back).negate().normalize();    // out of the palm
  palm.addScaledVector(fore, -palm.dot(fore)).normalize();
  const radial = sub(joint('index_01'), joint('little_01'));             // towards the thumb side
  radial.addScaledVector(fore, -radial.dot(fore)).addScaledVector(palm, -radial.dot(palm)).normalize();
  const a = (180 - SHAFT_ANGLE) * Math.PI / 180;
  const y = fore.clone().multiplyScalar(Math.cos(a)).addScaledVector(radial, Math.sin(a));
  const z = palm.clone().addScaledVector(y, -palm.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  const roll = (GRIPS[grip] ?? 0) * Math.PI / 180;
  quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -roll));
  return { pos: new THREE.Vector3(...anchor.offset), quat };
}

// Finger angles [open, closed] in degrees. Thumb entries are {dof: [open, closed]}.
export const FINGERS = {
  index: [[8, 48], [14, 62], [8, 30]],
  middle: [[12, 62], [18, 80], [10, 30]],
  ring: [[14, 68], [20, 82], [12, 35]],
  little: [[16, 68], [22, 75], [12, 45]],
};
export const THUMB = [
  { flexion: [0, -6], abduction: [6, 22], rotation: [0, 18] },
  { flexion: [8, 22] },
  { flexion: [6, 40] },
];

/** Write the finger angles of one hand for curl g (0 open .. 1 closed) into an angles object. */
export function fingerAngles(angles, side, g) {
  const mix = ([a, b]) => a + (b - a) * g;
  for (const name in FINGERS) {
    FINGERS[name].forEach((range, i) => {
      (angles[`${name}_0${i + 1}_${side}`] ??= {}).flexion = mix(range);
    });
  }
  THUMB.forEach((dofs, i) => {
    const o = (angles[`thumb_0${i + 1}_${side}`] ??= {});
    for (const d in dofs) o[d] = mix(dofs[d]);
  });
}

/** A simple racket in its local frame. Forehand face (+Z) strings are yellow-green, backhand face blue. */
export function buildRacketMesh() {
  const g = new THREE.Group();
  g.name = 'racket';
  const R = RACKET;
  const std = (color, roughness = 0.45) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.15 });
  const frame = std(0x1f2a44);
  const tape = std(0x23252a, 0.85);
  const cyl = (from, to, r, mat) => {
    const d = new THREE.Vector3().subVectors(to, from);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 12), mat);
    m.position.copy(from).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(m);
    return m;
  };
  const v = (x, y, z = 0) => new THREE.Vector3(x, y, z);
  cyl(v(0, R.butt), v(0, R.handleTop), R.handleRadius, tape);
  cyl(v(0, R.butt), v(0, R.butt + 0.012), R.handleRadius * 1.3, frame);
  cyl(v(0, R.handleTop), v(0, 0.19), 0.012, frame);
  const c = R.stringCentre, a = R.headHalfWidth, b = R.headHalfLength - R.frameRadius;
  const onHead = (ang) => v(a * Math.cos(ang), c + b * Math.sin(ang));
  cyl(v(0, 0.18), onHead(-Math.PI / 2 - 0.62), R.frameRadius * 0.9, frame);
  cyl(v(0, 0.18), onHead(-Math.PI / 2 + 0.62), R.frameRadius * 0.9, frame);
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => onHead((i / 40) * Math.PI * 2)), true);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 96, R.frameRadius, 8, true), frame));
  // strings
  const pts = [];
  const ia = a - R.frameRadius, ib = b - R.frameRadius;
  for (let x = -ia + 0.012; x < ia; x += 0.018) {
    const h = ib * Math.sqrt(Math.max(0, 1 - (x / ia) ** 2));
    pts.push(v(x, c - h), v(x, c + h));
  }
  for (let y = -ib + 0.014; y < ib; y += 0.02) {
    const w = ia * Math.sqrt(Math.max(0, 1 - (y / ib) ** 2));
    pts.push(v(-w, c + y), v(w, c + y));
  }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x777c80 })));
  const disc = new THREE.CircleGeometry(1, 40).scale(ia, ib, 1).translate(0, c, 0);
  const face = (color, side) => new THREE.Mesh(disc, new THREE.MeshBasicMaterial(
    { color, side, transparent: true, opacity: 0.38, depthWrite: false }));
  g.add(face(0xc7e000, THREE.FrontSide), face(0x1e6fff, THREE.BackSide));
  return g;
}
