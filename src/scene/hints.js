// Alignment hints drawn over the figure: shoulder line, hip line, hitting-arm chain and joint dots.
import * as THREE from 'three';

const CHAINS = [
  { color: 0xffd23c, joints: ['upper_arm_l', 'upper_arm_r'] },   // shoulder line
  { color: 0x3fe0ff, joints: ['thigh_l', 'thigh_r'] },           // hip line
  { color: 0xffffff, joints: ['upper_arm_r', 'forearm_r', 'hand_r'] },
  { color: 0xffffff, joints: ['thigh_r', 'shin_r', 'foot_r'] },
  { color: 0xffffff, joints: ['thigh_l', 'shin_l', 'foot_l'] },
];

export function buildHints() {
  const group = new THREE.Group();
  group.name = 'hints';
  const dotGeo = new THREE.SphereGeometry(0.022, 10, 8);
  const items = CHAINS.map((c) => {
    const mat = new THREE.MeshBasicMaterial({ color: c.color, depthTest: false, transparent: true, opacity: 0.9 });
    const lineMat = new THREE.LineBasicMaterial({ color: c.color, depthTest: false, transparent: true, opacity: 0.9 });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.joints.length * 3), 3));
    const line = new THREE.Line(geo, lineMat);
    line.frustumCulled = false;
    line.renderOrder = 7;
    const dots = c.joints.map(() => {
      const d = new THREE.Mesh(dotGeo, mat);
      d.renderOrder = 7;
      group.add(d);
      return d;
    });
    group.add(line);
    return { ...c, geo, dots, mat, lineMat };
  });
  return {
    group,
    update(frame, rig) {
      for (const it of items) {
        const attr = it.geo.attributes.position;
        it.joints.forEach((name, i) => {
          const p = frame.joints.pos[rig.index.get(name)];
          if (!p) return;
          it.dots[i].position.copy(p);
          attr.setXYZ(i, p.x, p.y, p.z);
        });
        attr.needsUpdate = true;
      }
    },
    dispose() {
      dotGeo.dispose();
      for (const it of items) { it.geo.dispose(); it.mat.dispose(); it.lineMat.dispose(); }
    },
  };
}
