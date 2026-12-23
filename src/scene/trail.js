// The string-centre path as a tube coloured by head speed, brighter where the swing has already been,
// plus the contact marker. Player frame.
import * as THREE from 'three';

const STOPS = [[0, 0x2f7dff], [0.3, 0x22c3c9], [0.55, 0x8fdc4a], [0.75, 0xffc21f], [1, 0xff3b25]].map(
  ([u, c]) => [u, new THREE.Color(c)]);

export function speedColor(u, out = new THREE.Color()) {
  u = Math.min(1, Math.max(0, u));
  let i = 1;
  while (i < STOPS.length - 1 && u > STOPS[i][0]) i++;
  const [u0, a] = STOPS[i - 1], [u1, b] = STOPS[i];
  return out.copy(a).lerp(b, (u - u0) / (u1 - u0));
}

const SIDES = 6;

function tubeGeometry(points, speeds, maxSpeed, flat) {
  const n = points.length;
  const pos = new Float32Array(n * SIDES * 3), col = new Float32Array(n * SIDES * 3), idx = [];
  const T = new THREE.Vector3(1, 0, 0), N = new THREE.Vector3(0, 1, 0), B = new THREE.Vector3(), d = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < n; i++) {
    d.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]);
    if (d.lengthSq() > 1e-8) T.copy(d).normalize();
    N.addScaledVector(T, -N.dot(T));
    if (N.lengthSq() < 1e-6) N.set(T.y, T.z, T.x).addScaledVector(T, -N.dot(T));
    N.normalize();
    B.crossVectors(T, N);
    const u = speeds[i] / maxSpeed;
    if (flat) color.copy(flat);
    else speedColor(u, color);
    const radius = 0.0045 + 0.006 * u;
    for (let s = 0; s < SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2, k = (i * SIDES + s) * 3;
      pos[k] = points[i].x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * radius;
      pos[k + 1] = points[i].y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * radius;
      pos[k + 2] = points[i].z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * radius;
      color.toArray(col, k);
      if (i < n - 1) {
        const p = i * SIDES + s, q = i * SIDES + ((s + 1) % SIDES);
        idx.push(p, q, p + SIDES, q, q + SIDES, p + SIDES);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** With `color` the path is drawn in that one colour instead of by head speed. */
export function buildTrail({ color } = {}) {
  const flat = color == null ? null : new THREE.Color(color);
  const group = new THREE.Group();
  group.name = 'trail';
  const ahead = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.28, depthWrite: false });
  const done = new THREE.MeshBasicMaterial({ vertexColors: true });
  const marker = new THREE.Group();
  const markMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.0045, 8, 40), markMat);
  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), markMat);
  ring.renderOrder = spot.renderOrder = 6;
  marker.add(ring, spot);
  group.add(marker);
  let meshes = [], geometry = null, count = 0, duration = 1, maxSpeed = 0;

  function clear() {
    for (const m of meshes) {
      group.remove(m);
      m.geometry.dispose(); // two copies with their own draw ranges
    }
    meshes = [];
    geometry = null;
  }
  return {
    group,
    get maxSpeed() { return maxSpeed; },
    /** points = string-centre positions evenly spaced in time over the stroke. */
    set(points, dur, contact) {
      clear();
      count = points.length;
      duration = dur;
      const dt = dur / (count - 1);
      const speeds = points.map((_, i) => {
        const a = Math.max(0, i - 1), b = Math.min(count - 1, i + 1);
        return points[a].distanceTo(points[b]) / ((b - a) * dt);
      });
      maxSpeed = Math.max(12, ...speeds);
      geometry = tubeGeometry(points, speeds, maxSpeed, flat);
      const bright = geometry.clone(); // same data, its own draw range
      const a = new THREE.Mesh(geometry, ahead), b = new THREE.Mesh(bright, done);
      a.frustumCulled = b.frustumCulled = false;
      meshes = [a, b];
      group.add(a, b);
      marker.position.copy(contact.head);
      marker.quaternion.copy(contact.quat);
    },
    update(t) {
      if (!meshes.length) return;
      const i = Math.floor((t / duration) * (count - 1));
      meshes[1].geometry.setDrawRange(0, Math.max(0, Math.min(count - 1, i)) * SIDES * 6);
    },
    dispose() {
      clear();
      for (const m of [ahead, done, markMat, ring.geometry, spot.geometry]) m.dispose();
    },
  };
}

