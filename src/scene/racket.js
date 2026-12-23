// Racket model in the racket local frame of engine/racketSpec.js: origin at the grip point,
// +Y butt to tip, +Z the forehand string face.
import * as THREE from 'three';
import { RACKET } from '../engine/racketSpec.js';

function tapeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e9e6dc';
  g.fillRect(0, 0, 64, 128);
  g.strokeStyle = '#9b978c';
  g.lineWidth = 3;
  for (let y = -64; y < 192; y += 18) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(64, y + 30);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);

export function buildRacket() {
  const R = RACKET;
  const group = new THREE.Group();
  group.name = 'racket';
  const std = (p) => new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.35, ...p });
  const frame = std({ color: 0x27325c });
  const accent = std({ color: 0xf06a4a });
  const tape = std({ map: tapeTexture(), roughness: 0.9, metalness: 0 });
  const cap = std({ color: 0x14171f, roughness: 0.6 });
  const add = (geometry, material, y = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.y = y;
    m.castShadow = true;
    group.add(m);
    return m;
  };
  // octagonal handle: butt cap, grip tape, collar, then the tapered shaft
  const r = R.handleRadius;
  add(new THREE.CylinderGeometry(r * 1.05, r * 1.4, 0.022, 8), cap, R.butt + 0.011);
  const tapeLen = R.handleTop - (R.butt + 0.022);
  add(new THREE.CylinderGeometry(r * 0.97, r * 1.03, tapeLen, 8), tape, R.butt + 0.022 + tapeLen / 2);
  add(new THREE.CylinderGeometry(r * 1.1, r * 1.1, 0.012, 8), accent, R.handleTop + 0.004);
  add(new THREE.CylinderGeometry(0.0115, r * 0.92, 0.085, 12), frame, R.handleTop + 0.05);

  const c = R.stringCentre, a = R.headHalfWidth - R.frameRadius, b = R.headHalfLength - R.frameRadius;
  const onHead = (ang) => V(a * Math.cos(ang), c + b * Math.sin(ang));
  const tube = (curve, seg, radius, material, closed = false) => {
    const m = add(new THREE.TubeGeometry(curve, seg, radius, 10, closed), material);
    m.scale.z = 1.35; // beam is thicker than it is wide
    return m;
  };
  // two throat arms that flare into the head
  for (const s of [-1, 1]) {
    const join = onHead(-Math.PI / 2 + s * 0.66);
    tube(new THREE.CatmullRomCurve3([V(0, R.handleTop + 0.07), V(s * 0.016, 0.228), V(s * 0.048, 0.268), join]),
      24, R.frameRadius * 0.78, frame);
  }
  const head = new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, i) => onHead((i / 48) * Math.PI * 2)), true);
  tube(head, 128, R.frameRadius, frame, true);
  // accent bumper over the top of the head and a mark at each side
  const arc = (from, to) => new THREE.CatmullRomCurve3(
    Array.from({ length: 16 }, (_, i) => onHead(from + ((to - from) * i) / 15)));
  tube(arc(Math.PI * 0.3, Math.PI * 0.7), 32, R.frameRadius * 1.08, accent);
  tube(arc(-0.16, 0.16), 8, R.frameRadius * 1.08, accent);
  tube(arc(Math.PI - 0.16, Math.PI + 0.16), 8, R.frameRadius * 1.08, accent);

  // strings: 16 mains x 19 crosses
  const pts = [];
  const ia = a - R.frameRadius * 0.6, ib = b - R.frameRadius * 0.6;
  for (let i = 0; i < 16; i++) {
    const x = ((i - 7.5) / 8.4) * ia;
    const h = ib * Math.sqrt(1 - (x / ia) ** 2);
    pts.push(V(x, c - h), V(x, c + h));
  }
  for (let j = 0; j < 19; j++) {
    const y = ((j - 9) / 10) * ib;
    const w = ia * Math.sqrt(1 - (y / ib) ** 2);
    pts.push(V(-w, c + y), V(w, c + y));
  }
  const strings = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0xe8ecd0, transparent: true, opacity: 0.95 }));
  group.add(strings);
  // a light tint tells the two faces apart: warm = forehand face, cool = backhand face
  const disc = new THREE.CircleGeometry(1, 48).scale(ia, ib, 1).translate(0, c, 0);
  for (const [color, side] of [[0xffc23c, THREE.FrontSide], [0x3c8cff, THREE.BackSide]]) {
    const m = new THREE.Mesh(disc, new THREE.MeshBasicMaterial(
      { color, side, transparent: true, opacity: 0.22, depthWrite: false }));
    group.add(m);
  }
  return group;
}

/** A translucent single-colour copy of a racket (shares geometry). */
export function ghostOf(racket, color = 0xffffff, opacity = 0.32) {
  const g = racket.clone(true);
  const mesh = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const line = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  g.traverse((o) => {
    if (o.isMesh) {
      o.material = mesh;
      o.castShadow = false;
    } else if (o.isLineSegments) o.material = line;
  });
  return g;
}
