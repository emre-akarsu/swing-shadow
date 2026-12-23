// Callouts over the figure: angle arcs, shoulder and hip lines, path and spin arrows, height lines, and
// their HTML labels (class `sv-callout`). Shapes are in docs/DEMO.md section 1. The group belongs beside
// the hints in the mirrored player group, so everything here is in the player frame and needs no hand
// logic. Geometry is rebuilt from the frame on show; only the `path` points are sampled ahead, once.
import * as THREE from 'three';

const AMBER = 0xffb020, WHITE = 0xffffff, CYAN = 0x3fe0ff, DARK = 0x0b1016;
const ORDER = { fill: 20, halo: 21, line: 22, main: 23 };
const ARC_N = 33, PATH_N = 48;
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const DEG = 180 / Math.PI;

// ------------------------------------------------------------- measuring
function pointOf(name, frame, rig) {
  if (name === 'racket.head') return frame.racket?.head ?? null;
  if (name === 'racket.tip') return frame.racket?.tip ?? null;
  const i = rig.index.get(name);
  return i === undefined ? null : frame.joints.pos[i] ?? null;
}

/** The player's right-to-left line of the hips or shoulders, seen from above. */
function lineOf(of, frame, rig) {
  const [l, r] = of === 'hips' ? ['thigh_l', 'thigh_r'] : ['upper_arm_l', 'upper_arm_r'];
  const a = pointOf(r, frame, rig), b = pointOf(l, frame, rig);
  if (!a || !b) return null;
  const dir = V(b.x - a.x, 0, b.z - a.z);
  const half = dir.length() / 2;
  if (half < 1e-3) return null;
  return { dir: dir.normalize(), half, mid: a.clone().add(b).multiplyScalar(0.5), a, b };
}

/** Degrees or cm of a callout in this frame; null when it has no number (path, spin). */
export function measureCallout(c, frame, rig) {
  if (c.type === 'angle') {
    const [a, b, d] = c.joints.map((n) => pointOf(n, frame, rig));
    if (!a || !b || !d) return null;
    const u = a.clone().sub(b), v = d.clone().sub(b);
    if (u.lengthSq() < 1e-8 || v.lengthSq() < 1e-8) return null;
    const inner = u.angleTo(v) * DEG;
    return c.show === 'bend' ? 180 - inner : inner;
  }
  if (c.type === 'twist') {
    const h = lineOf('hips', frame, rig), s = lineOf('shoulders', frame, rig);
    return h && s ? h.dir.angleTo(s.dir) * DEG : null;
  }
  if (c.type === 'turn') {
    const l = lineOf(c.of, frame, rig);
    return l ? l.dir.angleTo(X) * DEG : null;
  }
  if (c.type === 'height') {
    const p = pointOf(c.of, frame, rig);
    return p ? p.y * 100 : null;
  }
  return null;
}

// ------------------------------------------------------------- shapes
function material(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false,
    side: THREE.DoubleSide, fog: false, toneMapped: false });
}

function mesh(group, geo, mat, order) {
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = order;
  m.frustumCulled = false;
  group.add(m);
  return m;
}

function dynamic(vertices, index) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(index);
  return geo;
}

/** A thick line through exactly n points, updated in place. */
function tube(group, n, color, order, opacity = 1) {
  const M = 8, index = [];
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < M; k++) {
      const a = i * M + k, b = i * M + ((k + 1) % M);
      index.push(a, b, a + M, b, b + M, a + M);
    }
  }
  const geo = dynamic(n * M, index);
  const m = mesh(group, geo, material(color, opacity), order);
  const t = V(), u = V(), v = V();
  return {
    mesh: m,
    set(points, radius) {
      const attr = geo.attributes.position;
      u.set(0, 0, 0);
      for (let i = 0; i < n; i++) {
        t.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
        // carry the normal along the line so the tube does not twist
        u.addScaledVector(t, -u.dot(t));
        if (u.lengthSq() < 1e-6) u.set(t.y, t.z, t.x).addScaledVector(t, -t.dot(u));
        u.normalize();
        v.crossVectors(t, u);
        const p = points[i];
        for (let k = 0; k < M; k++) {
          const a = (k / M) * Math.PI * 2, c = Math.cos(a) * radius, s = Math.sin(a) * radius;
          attr.setXYZ(i * M + k, p.x + u.x * c + v.x * s, p.y + u.y * c + v.y * s, p.z + u.z * c + v.z * s);
        }
      }
      attr.needsUpdate = true;
    },
  };
}

/** A coloured line with a dark rim, so it reads on any background. */
function stroke(group, n, color, order = ORDER.line) {
  const halo = tube(group, n, DARK, ORDER.halo, 0.6), core = tube(group, n, color, order);
  return {
    set(points, radius) {
      halo.set(points, radius * 1.75);
      core.set(points, radius);
    },
  };
}

/** An arrowhead whose base sits at `from`, pointing along `dir`. */
function arrowHead(group, color, order = ORDER.line) {
  const geo = new THREE.ConeGeometry(1, 1, 16).translate(0, 0.5, 0);
  const halo = mesh(group, geo, material(DARK, 0.6), ORDER.halo);
  const core = mesh(group, geo, material(color), order);
  return {
    set(from, dir, length) {
      for (const m of [halo, core]) {
        m.position.copy(from);
        m.quaternion.setFromUnitVectors(UP, dir);
        m.scale.set(length * 0.45, length, length * 0.45);
      }
      halo.scale.multiplyScalar(1.28);
      halo.position.addScaledVector(dir, -length * 0.12);
    },
  };
}

/** A filled sector: centre plus the arc points. */
function sector(group, color) {
  const index = [];
  for (let i = 1; i < ARC_N; i++) index.push(0, i, i + 1);
  const geo = dynamic(ARC_N + 1, index);
  mesh(group, geo, material(color, 0.42), ORDER.fill);
  return {
    set(centre, arc) {
      const attr = geo.attributes.position;
      attr.setXYZ(0, centre.x, centre.y, centre.z);
      arc.forEach((p, i) => attr.setXYZ(i + 1, p.x, p.y, p.z));
      attr.needsUpdate = true;
    },
  };
}

const points = (n) => Array.from({ length: n }, () => V());
const segment = (pts, a, b) => {
  pts[0].copy(a);
  pts[1].copy(b);
  return pts;
};
/** Fill `arc` by turning `from` about `axis` through `angle`, at radius r round `centre`. */
function sweep(arc, centre, from, axis, angle, r) {
  arc.forEach((p, i) => p.copy(from).applyAxisAngle(axis, (angle * i) / (arc.length - 1)).multiplyScalar(r).add(centre));
  return arc;
}

// Each builder returns update(frame, rig, k, eye) -> the label anchor { at, from } (player frame) or null.
// k scales sizes with the camera distance, eye is the camera position in the player frame.
const BUILD = {
  angle(g, c, color, order) {
    const fill = sector(g, color), arcLine = stroke(g, ARC_N, color, order);
    const rayA = stroke(g, 2, color, order), rayB = stroke(g, 2, color, order);
    const arc = points(ARC_N), seg = points(2);
    return (frame, rig, k, eye) => {
      const [a, b, d] = c.joints.map((n) => pointOf(n, frame, rig));
      if (!a || !b || !d) return null;
      const u = a.clone().sub(b), v = d.clone().sub(b);
      const lu = u.length(), lv = v.length();
      if (lu < 1e-4 || lv < 1e-4) return null;
      u.divideScalar(lu);
      v.divideScalar(lv);
      // 'bend' is the angle off straight: from the continuation of the first limb to the second
      const bend = c.show === 'bend';
      if (bend) u.negate();
      const axis = u.clone().cross(v);
      if (axis.lengthSq() < 1e-6) axis.copy(eye).sub(b).addScaledVector(u, -eye.clone().sub(b).dot(u));
      axis.normalize();
      const angle = u.angleTo(v);
      const r = Math.min(0.16 * k, 0.85 * Math.min(lu, lv));
      sweep(arc, b, u, axis, angle, r);
      fill.set(b, arc);
      arcLine.set(arc, 0.009 * k);
      rayA.set(segment(seg, b, b.clone().addScaledVector(u, r * (bend ? 1.6 : 1.3))), 0.007 * k);
      rayB.set(segment(seg, b, b.clone().addScaledVector(v, r * 1.3)), 0.007 * k);
      const mid = u.clone().applyAxisAngle(axis, angle / 2);
      return { at: b.clone().addScaledVector(mid, r * 1.25), from: b.clone(), keep: true };
    };
  },

  twist(g, c, color, order) {
    return lines(g, c, color, order, (frame, rig) => {
      const h = lineOf('hips', frame, rig), s = lineOf('shoulders', frame, rig);
      return h && s ? { line: s, ref: h.dir, other: h } : null;
    });
  },

  turn(g, c, color, order) {
    return lines(g, c, color, order, (frame, rig) => {
      const l = lineOf(c.of, frame, rig);
      return l ? { line: l, ref: X, other: null } : null;
    });
  },

  path(g, c, color, order, { compiled, rig }) {
    const samples = [];
    if (compiled && Number.isFinite(c.from) && Number.isFinite(c.to)) {
      let frame;
      for (let i = 0; i < PATH_N; i++) {
        frame = compiled.sample(clamp(c.from + ((c.to - c.from) * i) / (PATH_N - 1), 0, compiled.duration), frame);
        const p = pointOf(c.of, frame, rig);
        if (p) samples.push(p.clone());
      }
    }
    const length = samples.reduce((s, p, i) => s + (i ? p.distanceTo(samples[i - 1]) : 0), 0);
    if (samples.length !== PATH_N || length < 0.02) return () => null;
    const line = stroke(g, PATH_N, color, order), head = arrowHead(g, color, order);
    const shaft = points(PATH_N);
    return (frame, r, k) => {
      const size = Math.min(0.09 * k, length * 0.5);
      // the shaft stops where the arrowhead starts, so the tip is exactly at `to`
      const stop = length - size * 0.9;
      let seg = 1, done = 0;
      for (let i = 0; i < PATH_N; i++) {
        const s = (stop * i) / (PATH_N - 1);
        while (seg < PATH_N - 1 && done + samples[seg].distanceTo(samples[seg - 1]) < s) {
          done += samples[seg].distanceTo(samples[seg - 1]);
          seg++;
        }
        const d = samples[seg].distanceTo(samples[seg - 1]);
        shaft[i].lerpVectors(samples[seg - 1], samples[seg], d > 1e-6 ? clamp((s - done) / d, 0, 1) : 0);
      }
      line.set(shaft, 0.011 * k);
      const tip = samples[PATH_N - 1], base = shaft[PATH_N - 1];
      head.set(base, tip.clone().sub(base).normalize(), tip.distanceTo(base));
      return { at: shaft[Math.floor(PATH_N * 0.4)].clone(), from: null };
    };
  },

  spin(g, c, color, order) {
    const line = stroke(g, ARC_N, color, order), head = arrowHead(g, color, order);
    const arc = points(ARC_N);
    const arm = String(c.around).startsWith('forearm');
    const span = (240 / DEG), dir = c.dir < 0 ? -1 : 1;
    return (frame, rig, k, eye) => {
      let centre = pointOf(c.around, frame, rig);
      if (!centre) return null;
      const axis = V(0, 1, 0);
      let radius = (c.around === 'pelvis' ? 0.3 : 0.33) * Math.sqrt(k);
      if (arm) {
        const hand = pointOf(c.around.replace('forearm', 'hand'), frame, rig);
        if (!hand) return null;
        axis.subVectors(hand, centre).normalize();
        centre = centre.clone().lerp(hand, 0.6);
        radius = 0.1 * k;
      }
      // counter-clockwise from above is positive about +Y; seen from the elbow toward the hand it is negative
      const turn = arm ? -dir : dir;
      // the middle of the ring faces the camera, the gap is at the back
      const to = eye.clone().sub(centre);
      to.addScaledVector(axis, -to.dot(axis));
      if (to.lengthSq() < 1e-6) to.set(axis.y, axis.z, axis.x).addScaledVector(axis, -to.dot(axis));
      to.normalize().applyAxisAngle(axis, (-turn * span) / 2);
      sweep(arc, centre, to, axis, turn * span, radius);
      line.set(arc, 0.01 * k);
      const end = arc[ARC_N - 1];
      const tangent = axis.clone().cross(end.clone().sub(centre)).multiplyScalar(turn).normalize();
      head.set(end, tangent, Math.min(0.085 * k, radius * 0.8));
      return { at: arc[Math.floor(ARC_N * 0.3)].clone(), from: centre.clone() };
    };
  },

  height(g, c, color, order) {
    const line = stroke(g, 2, color, order), foot = stroke(g, 2, color, order), top = stroke(g, 2, color, order);
    const down = arrowHead(g, color, order), up = arrowHead(g, color, order);
    const seg = points(2);
    return (frame, rig, k, eye) => {
      const p = pointOf(c.of, frame, rig);
      if (!p) return null;
      // ticks lie across the line of sight
      const side = V(eye.z - p.z, 0, p.x - eye.x).normalize().multiplyScalar(0.09 * k);
      const floor = V(p.x, 0.012, p.z);
      const size = Math.min(0.075 * k, p.y * 0.3);
      line.set(segment(seg, V(p.x, floor.y + size * 0.9, p.z), V(p.x, p.y - size * 0.9, p.z)), 0.007 * k);
      down.set(V(p.x, floor.y + size, p.z), V(0, -1, 0), size);
      up.set(V(p.x, p.y - size, p.z), V(0, 1, 0), size);
      foot.set(segment(seg, floor.clone().sub(side), floor.clone().add(side)), 0.007 * k);
      top.set(segment(seg, p.clone().sub(side), p.clone().add(side)), 0.007 * k);
      return { at: V(p.x, p.y * 0.55, p.z), from: null };
    };
  },
};

/** twist and turn: a body line, the line it is measured against, and the sector between them. */
function lines(g, c, color, order, read) {
  const fill = sector(g, color), arcLine = stroke(g, ARC_N, color, order);
  const main = stroke(g, 2, color, order), ref = stroke(g, 2, WHITE), hips = stroke(g, 2, color === CYAN ? WHITE : CYAN);
  const hipsGroup = g.children.slice(-2);
  const arc = points(ARC_N), seg = points(2);
  return (frame, rig, k, eye) => {
    const got = read(frame, rig);
    for (const m of hipsGroup) m.visible = !!got?.other;
    if (!got) return null;
    const { line, ref: dir, other } = got;
    const centre = line.mid;
    const r = 0.34 * Math.sqrt(k), reach = Math.max(r, line.half) * 1.15;
    // draw the angle at the end of the line that is nearer to the camera
    const s = line.dir.dot(eye.clone().sub(centre)) >= 0 ? 1 : -1;
    const from = dir.clone().multiplyScalar(s), to = line.dir.clone().multiplyScalar(s);
    const angle = Math.atan2(from.z * to.x - from.x * to.z, from.dot(to));
    sweep(arc, centre, from, UP, angle, r);
    fill.set(centre, arc);
    arcLine.set(arc, 0.008 * k);
    main.set(segment(seg, centre.clone().addScaledVector(line.dir, -reach), centre.clone().addScaledVector(line.dir, reach)), 0.01 * k);
    ref.set(segment(seg, centre.clone().addScaledVector(dir, -reach), centre.clone().addScaledVector(dir, reach)), 0.006 * k);
    if (other) {
      const m = other.mid, h = other.half * 1.5;
      hips.set(segment(seg, m.clone().addScaledVector(other.dir, -h), m.clone().addScaledVector(other.dir, h)), 0.01 * k);
    }
    const middle = from.applyAxisAngle(UP, angle / 2);
    return { at: centre.clone().addScaledVector(middle, r * 1.15), from: centre.clone() };
  };
}

// ------------------------------------------------------------- layer
/** container: the element that holds the canvas; the labels are laid over it. */
export function buildCallouts(container) {
  const group = new THREE.Group();
  group.name = 'callouts';
  const layer = document.createElement('div');
  layer.className = 'sv-callouts';
  layer.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none';
  const moved = getComputedStyle(container).position === 'static';
  if (moved) container.style.position = 'relative';
  container.appendChild(layer);
  let items = [], rigNow = null;
  const eye = V(), world = V(), ndc = V();

  const clear = () => {
    for (const it of items) it.el.remove();
    group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    group.clear();
    items = [];
  };

  return {
    group,
    set(list, compiled, rig) {
      clear();
      rigNow = rig ?? null;
      if (!list || !compiled || !rig) return;
      list.forEach((c, i) => {
        if (!BUILD[c?.type]) return;
        const part = new THREE.Group();
        const color = i === 0 ? AMBER : i === 1 ? CYAN : WHITE;
        const update = BUILD[c.type](part, c, color, i === 0 ? ORDER.main : ORDER.line, { compiled, rig });
        group.add(part);
        const el = document.createElement('div');
        el.className = 'sv-callout';
        el.style.cssText = `position:absolute;left:0;top:0;white-space:nowrap;visibility:hidden;border-color:#${color.toString(16).padStart(6, '0')}`;
        layer.appendChild(el);
        items.push({ c, part, update, el, anchor: null, text: '', w: 0, h: 0 });
      });
    },

    /** Rebuild the shapes and label texts for this frame. */
    update(frame, camera, height) {
      if (!items.length) return;
      group.updateWorldMatrix(true, false);
      group.worldToLocal(eye.copy(camera.position));
      for (const it of items) {
        // about the same thickness in screen pixels at any distance and picture height (1 = 3.2 m at 450 px)
        const k = clamp((eye.distanceTo(pointOf('pelvis', frame, rigNow)) / 3.2) * (450 / Math.max(2, height)), 0.8, 2.4);
        it.anchor = it.update(frame, rigNow, k, eye);
        it.part.visible = !!it.anchor;
        const n = measureCallout(it.c, frame, rigNow);
        const unit = it.c.type === 'height' ? ' cm' : '°';
        const text = n == null ? it.c.label ?? '' : `${it.c.label ?? ''} ${Math.round(n)}${unit}`.trim();
        if (text !== it.text) {
          it.el.textContent = it.text = text;
          it.w = 0;
        }
      }
    },

    /** Put the labels next to their shapes, apart from each other and inside the picture. */
    place(camera, width, height, { top = 0, bottom = 0 } = {}) {
      if (!items.length) return;
      camera.updateMatrixWorld();
      const M = 4, placed = [];
      const screen = (p) => {
        ndc.copy(group.localToWorld(world.copy(p))).project(camera);
        return ndc.z > 1 ? null : { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height };
      };
      // no label over the joint of any angle
      for (const it of items) {
        const p = it.anchor?.keep ? screen(it.anchor.from) : null;
        if (p) placed.push({ x: p.x - 16, y: p.y - 16, w: 32, h: 32 });
      }
      for (const it of items) {
        const a = it.anchor && it.text ? screen(it.anchor.at) : null;
        it.el.style.visibility = a ? '' : 'hidden';
        if (!a) continue;
        if (!it.w) {
          it.w = it.el.offsetWidth;
          it.h = it.el.offsetHeight;
        }
        const { w, h } = it;
        // beside the shape, away from the joint it belongs to
        const from = it.anchor.from ? screen(it.anchor.from) : null;
        let dx = from ? a.x - from.x : 1, dy = from ? a.y - from.y : 0;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        const x0 = a.x + dx * (w / 2 + 10) - w / 2, y0 = a.y + dy * (h / 2 + 10) - h / 2;
        const fit = (x, y) => ({
          x: clamp(x, M, Math.max(M, width - w - M)),
          y: clamp(y, top + M, Math.max(top + M, height - bottom - h - M)),
          w, h,
        });
        const free = (r) => placed.every((q) => r.x >= q.x + q.w + M || q.x >= r.x + r.w + M || r.y >= q.y + q.h + M || q.y >= r.y + r.h + M);
        let box = fit(x0, y0);
        for (let step = 1; step <= 8 && !free(box); step++) {
          const tries = [[0, step], [0, -step], [step, 0], [-step, 0]].map(([i, j]) => fit(x0 + (i * w) / 2, y0 + j * (h + M)));
          box = tries.find(free) ?? box;
        }
        placed.push(box);
        it.el.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`;
      }
    },

    hide() {
      for (const it of items) it.el.style.visibility = 'hidden';
    },

    dispose() {
      clear();
      layer.remove();
      if (moved) container.style.position = '';
    },
  };
}
