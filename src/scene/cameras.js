// Camera views. Everything is in the court frame. A view is { position, target }; `target` moves with
// the player (or the hand, for 'wrist') and the camera keeps its offset from it.
import * as THREE from 'three';

export const VIEW_NAMES = ['threequarter', 'court', 'side', 'behind', 'front', 'top', 'contact', 'wrist'];
export const FOV = 30;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Distance that fits a fitW x fitH metre window at this aspect ratio. */
export function fitDistance(fitW, fitH, aspect) {
  const tan = Math.tan((FOV * Math.PI) / 360);
  return Math.max(fitH / 2 / tan, fitW / 2 / tan / Math.max(0.2, aspect));
}

/**
 * What a stroke needs for framing, sampled once: smoothed hand/racket and pelvis tracks (court frame)
 * and the overall extents. `toCourt` maps a player-frame point to the court frame.
 */
export function analyseStroke(compiled, rig, toCourt, n = 200) {
  const J = (name) => rig.index.get(name);
  const hand = J('hand_r'), pelvis = J('pelvis'), head = J('head'), chest = J('spine_05'), shoulder = J('upper_arm_r');
  const wrist = [], hips = [], az = [];
  const min = V(Infinity, Infinity, Infinity), max = V(-Infinity, -Infinity, -Infinity);
  let frame, contact, headTop = 0;
  for (let i = 0; i < n; i++) {
    frame = compiled.sample((compiled.duration * i) / (n - 1), frame);
    const w = toCourt(frame.joints.pos[hand].clone().lerp(frame.racket.head, 0.45));
    wrist.push(w);
    hips.push(toCourt(frame.joints.pos[pelvis].clone()));
    // direction from the chest to the hand: where the wrist camera has to stand (outside the hand)
    const d = toCourt(frame.joints.pos[hand].clone()).sub(toCourt(frame.joints.pos[chest].clone()));
    az.push(Math.hypot(d.x, d.z) > 0.18 ? Math.atan2(d.x, d.z) : null);
    headTop = Math.max(headTop, frame.joints.pos[head].y + 0.14);
    for (const p of [frame.racket.head, frame.racket.tip, frame.joints.pos[head], frame.joints.pos[pelvis]]) {
      const c = toCourt(p.clone());
      min.min(c);
      max.max(c);
    }
  }
  frame = compiled.sample(compiled.contactTime, frame);
  contact = {
    point: toCourt(frame.racket.head.clone()),
    hips: toCourt(frame.joints.pos[pelvis].clone()),
    shoulder: toCourt(frame.joints.pos[shoulder].clone()),
  };
  const gauss = (list, sigma, zero, add) => {
    const s = (sigma / compiled.duration) * (n - 1), r = Math.ceil(s * 2.5);
    return list.map((_, i) => {
      let sum = zero(), total = 0;
      for (let k = -r; k <= r; k++) {
        const w = Math.exp(-0.5 * (k / s) ** 2);
        sum = add(sum, list[Math.min(n - 1, Math.max(0, i + k))], w);
        total += w;
      }
      return [sum, total];
    });
  };
  const smooth = (list, sigma) => gauss(list, sigma, () => V(), (a, b, w) => a.addScaledVector(b, w)).map(([sum, total]) => sum.divideScalar(total));
  // unwrap the azimuth (hand above or close to the chest keeps the last direction), then smooth it
  let last = az.find((a) => a != null) ?? 0;
  const unwrapped = az.map((a) => {
    if (a != null) last += Math.atan2(Math.sin(a - last), Math.cos(a - last));
    return last;
  });
  const azS = gauss(unwrapped, 0.16, () => 0, (a, b, w) => a + b * w).map(([sum, total]) => sum / total);
  const where = (t) => {
    const u = Math.min(1, Math.max(0, t / compiled.duration)) * (n - 1);
    const i = Math.min(n - 2, Math.floor(u));
    return [i, u - i];
  };
  const at = (list, t, out) => {
    const [i, f] = where(t);
    return out.lerpVectors(list[i], list[i + 1], f);
  };
  const wristS = smooth(wrist, 0.022), hipsS = smooth(hips, 0.2);
  const travel = V(max.x - min.x, max.y - min.y, max.z - min.z);
  return {
    min, max, travel, contact, headTop,
    footwork: String(compiled.def.id).startsWith('fw_'),
    wristAt: (t, out = V()) => at(wristS, t, out),
    hipsAt: (t, out = V()) => at(hipsS, t, out),
    wristAzimuthAt: (t) => {
      const [i, f] = where(t);
      return azS[i] + (azS[i + 1] - azS[i]) * f;
    },
  };
}

/** The side the contact is on (+1 / -1 in court x), so that the torso does not hide a backhand. */
export function openSide(info, side) {
  const dx = info.contact.point.x - info.contact.hips.x;
  return Math.abs(dx) > 0.3 ? Math.sign(dx) : side;
}

/**
 * Where two figures stand in a comparison: `right` is the screen-right direction of the view in the court
 * frame and `sep` the gap between them. Seen from the side they stand along the court, otherwise across it.
 */
export function compareLayout(name, info, side) {
  if (name === 'side' || name === 'contact') return { axis: 'z', right: V(0, 0, -openSide(info, side)), sep: 2.3 };
  return { axis: 'x', right: V(name === 'front' || name === 'threequarter' ? -1 : 1, 0, 0), sep: 1.8 };
}

/**
 * Desired { position, target } of a view at time t. side = +1 for a right-hander, -1 for a left-hander.
 * `sep` > 0 frames two figures that stand that far apart around the usual spot.
 */
export function viewPose(name, info, t, aspect, side, out = { position: V(), target: V() }, sep = 0) {
  const { target, position } = out;
  const c = info.contact;
  const hips = info.hipsAt(t);
  const drift = hips.clone().sub(c.hips).setY(0);
  // full height of the player with racket (feet on the ground); footwork frames the body, not the racket
  const reach = info.footwork ? info.headTop : Math.max(info.headTop, info.max.y + 0.04);
  const tall = Math.max(1.75, reach);
  const windowH = tall / 0.73;
  const open = openSide(info, side);
  const orbit = (x, y, z, fitW, fitH) => {
    position.copy(target).addScaledVector(V(x, y, z).normalize(), fitDistance(fitW, fitH, aspect));
  };
  const body = () => target.set(hips.x, tall * 0.5, hips.z);
  const wide = sep ? sep + 1.9 : 2.3;
  if (sep && name === 'court') {
    body();
    orbit(side * 0.22, 0.34, 1, sep + 2.1, windowH);
    return out;
  }
  if (sep && name === 'wrist') {
    info.wristAt(t, target);
    orbit(0, 0.3, 1, sep + 1.2, 1.4);
    return out;
  }
  switch (name) {
    case 'threequarter':
      // from the net side of the player and round to the side the ball is met on
      body();
      orbit(open * (sep ? 0.3 : 0.72), 0.2, -1, sep ? sep + 2.1 : 2.7, windowH);
      break;
    case 'side':
      body();
      orbit(open, 0.09, 0, wide, windowH);
      break;
    case 'behind':
      body();
      orbit(0, 0.12, 1, wide, windowH);
      break;
    case 'front':
      body();
      orbit(0, 0.09, -1, wide, windowH);
      break;
    case 'top':
      target.set(hips.x, 1.0, hips.z);
      orbit(0, 1, 0.012, sep ? sep + 2.2 : 2.4, 2.7);
      break;
    case 'contact': {
      target.copy(c.point).lerp(c.shoulder, 0.5);
      const span = Math.max(1.6, Math.abs(c.point.y - c.shoulder.y) + 0.65);
      orbit(open, 0.08, sep ? 0 : -0.12, sep ? sep + 1.6 : 1.5, span);
      break;
    }
    case 'wrist': {
      info.wristAt(t, target);
      const a = info.wristAzimuthAt(t), up = (20 * Math.PI) / 180;
      orbit(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up), 0.95, 0.98);
      break;
    }
    default: {
      // court: from behind and to the hitting side. The player stands low in the frame at a bit under
      // 40 % of its height, with the net and the start of the ball flight above.
      const base = c.hips.clone().setY(0).addScaledVector(drift, info.footwork ? 1 : 0.55);
      const near = info.footwork ? 0.6 : 0.86;
      position.set(base.x + side * 3.3 * near, info.footwork ? 2.5 : 3.5, base.z + 7.7 * near);
      const yaw = side * 0.33, pitch = info.footwork ? -0.215 : -0.165;
      const ahead = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      target.copy(position).addScaledVector(ahead, 8.6 * near);
      // narrow (portrait) screens: step back a little and centre more on the player
      const back = Math.max(1, Math.min(1.4, 1.05 / Math.max(0.2, aspect)));
      if (back > 1) {
        const shift = (base.x - target.x) * (back - 1);
        position.x += shift;
        target.x += shift;
        position.sub(target).multiplyScalar(back).add(target);
      }
    }
  }
  return out;
}
