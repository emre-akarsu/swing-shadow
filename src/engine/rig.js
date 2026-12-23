// Posing by named joint angles. Port of viewer/src/engine/rig.ts of human-muscle-rig
// (MIT, (c) 2026 Robin Neubauer): axis rotations multiplied in `dof` order, shoulder rhythm,
// collarbone follow and in-between ("ease") joints. Hard limits are additionally clamped here.
import * as THREE from 'three';

const DEG = Math.PI / 180;
const IDENTITY = new THREE.Quaternion();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

export class Rig {
  constructor(meta) {
    this.meta = meta;
    this.index = new Map(meta.joints.map((j, i) => [j.name, i]));
    this.joints = meta.joints.map((j, i) => {
      const parent = j.parent === null ? -1 : this.index.get(j.parent);
      if (parent >= i) throw new Error(`joint ${j.name} comes before its parent`);
      const position = new THREE.Vector3(...j.position);
      const offset = parent < 0 ? position.clone() : position.clone().sub(new THREE.Vector3(...meta.joints[parent].position));
      return {
        name: j.name, index: i, parent, position, offset,
        dof: Object.entries(j.dof).map(([name, axis]) => [name, new THREE.Vector3(...axis).normalize()]),
        limits: j.limits ?? {},
        ease: j.ease ? { of: this.index.get(j.ease.of), share: j.ease.share } : null,
      };
    });

    this._rhythm = null;
    this.arms = [];
    const rule = meta.drivers?.shoulder_rhythm;
    if (rule) {
      this._rhythm = rule;
      for (const side of ['_r', '_l']) {
        const arm = this.index.get(rule.arm + side);
        const child = this.joints.findIndex((j) => j.parent === arm && !j.ease);
        const bone = this.joints[child].position.clone().sub(this.joints[arm].position).normalize();
        const girdle = Object.entries(rule.split).map(([target, part]) => {
          const [joint, dof] = target.split('.');
          return { joint: this.index.get(joint + side), dof, part };
        }).sort((a, b) => a.joint - b.joint);
        this.arms.push({ arm, bone, girdle });
      }
    }
    this._follows = [];
    for (const f of meta.drivers?.follow ?? []) {
      for (const [side, flip] of [['_r', 1], ['_l', -1]]) {
        const joint = this.index.get(f.joint + side);
        const leader = this.index.get(f.of + side);
        const point = new THREE.Vector3(f.point[0] * flip, f.point[1], f.point[2]);
        const origin = this.joints[joint].position;
        this._follows.push({ joint, leader, point, restDir: point.clone().sub(origin).normalize() });
      }
    }
  }

  /** Hard range [min, max] of a rotation in degrees; unlimited when the metadata gives none. */
  limit(joint, dof) {
    return this.joints[joint].limits[dof]?.limit ?? [-360, 360];
  }

  /** Rotation of one joint from named angles (degrees): axis rotations multiplied, first dof outermost. */
  compose(joint, angles, out = new THREE.Quaternion()) {
    out.identity();
    if (!angles) return out;
    for (const [name, axis] of this.joints[joint].dof) {
      const a = angles[name];
      if (a) out.multiply(_q.setFromAxisAngle(axis, a * DEG));
    }
    return out;
  }

  /**
   * Local rotations of all joints for named angles { joint: { dof: degrees } }.
   * Returns { quats, clamped: [{ joint, dof, value, limit }] }. `out` (array of quaternions) is reused if given.
   */
  solve(angles, out) {
    const clamped = [];
    const used = {};
    for (const name in angles) {
      const i = this.index.get(name);
      if (i === undefined) continue;
      const src = angles[name];
      let copy = null;
      for (const dof in src) {
        const lim = this.joints[i].limits[dof]?.limit;
        if (!lim) continue;
        const v = src[dof];
        if (v < lim[0] - 1e-6 || v > lim[1] + 1e-6) {
          const c = v < lim[0] ? lim[0] : lim[1];
          (copy ??= { ...src })[dof] = c;
          clamped.push({ joint: name, dof, value: v, limit: c });
        }
      }
      used[name] = copy ?? src;
    }
    const q = out ?? this.joints.map(() => new THREE.Quaternion());
    for (let i = 0; i < this.joints.length; i++) this.compose(i, used[this.joints[i].name], q[i]);

    for (const arm of this.arms) {
      const turn = this.rhythmTurn(arm, q[arm.arm]);
      const carried = new THREE.Quaternion();
      for (const g of arm.girdle) {
        this.composeGirdle(g, used[this.joints[g.joint].name], turn, q[g.joint]);
        carried.multiply(q[g.joint]);
      }
      q[arm.arm].premultiply(carried.invert());
    }
    this.applyDrivers(q);
    return { quats: q, clamped };
  }

  /** Shoulder blade rotation: the given angles plus the rhythm's share of `turn` degrees. */
  composeGirdle(g, angles, turn, out) {
    const driven = { ...angles };
    driven[g.dof] = (driven[g.dof] ?? 0) + turn * g.part;
    return this.compose(g.joint, driven, out);
  }

  /** Degrees the shoulder blade turns up (down when negative) for an arm rotation relative to the trunk. */
  rhythmTurn(arm, armRotation) {
    if (!this._rhythm) return 0;
    const { from, share, limit } = this._rhythm;
    const rhythm = (d) => Math.min(Math.max((d - from) * share, 0), limit);
    const dir = _v.copy(arm.bone).applyQuaternion(armRotation);
    const lifted = Math.acos(Math.min(1, Math.max(-1, arm.bone.dot(dir)))) / DEG;
    const behind = Math.asin(Math.min(1, Math.max(0, -dir.z))) / DEG;
    return rhythm(lifted) - 2 * rhythm(behind);
  }

  /** Collarbones follow the shoulder blades; ease joints take their share. Call after editing quats. */
  applyDrivers(q) {
    for (const f of this._follows) {
      const pivot = this.joints[f.leader].position;
      const moved = f.point.clone().sub(pivot).applyQuaternion(q[f.leader]).add(pivot);
      q[f.joint].setFromUnitVectors(f.restDir, moved.sub(this.joints[f.joint].position).normalize());
    }
    for (const j of this.joints) {
      if (j.ease) q[j.index].slerpQuaternions(IDENTITY, q[j.ease.of], j.ease.share);
    }
    return q;
  }

  /** World position and rotation of every joint. rootPos = world position of the root joint. */
  fk(quats, rootPos = { x: 0, y: 0, z: 0 }, out) {
    const pos = out?.pos ?? this.joints.map(() => new THREE.Vector3());
    const rot = out?.rot ?? this.joints.map(() => new THREE.Quaternion());
    for (const j of this.joints) {
      const i = j.index;
      if (j.parent < 0) {
        rot[i].copy(quats[i]);
        pos[i].copy(j.offset).add(rootPos);
      } else {
        rot[i].multiplyQuaternions(rot[j.parent], quats[i]);
        pos[i].copy(j.offset).applyQuaternion(rot[j.parent]).add(pos[j.parent]);
      }
    }
    return { pos, rot };
  }
}
