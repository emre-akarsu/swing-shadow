// Ball, ball flight lines and bounce marks, all in the player frame.
import * as THREE from 'three';
import { BALL_RADIUS } from '../engine/racketSpec.js';

function feltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d4ee3a';
  g.fillRect(0, 0, 256, 128);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,190,0.5)' : 'rgba(140,165,20,0.35)';
    g.fillRect(rnd() * 256, rnd() * 128, 2, 2);
  }
  g.strokeStyle = '#f7f8ee';
  g.lineWidth = 6;
  g.beginPath();
  for (let x = 0; x <= 256; x += 4) {
    const y = 64 + 34 * Math.sin((x / 256) * Math.PI * 4);
    x ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildBall() {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 16),
    new THREE.MeshStandardMaterial({ map: feltTexture(), roughness: 0.9, emissive: 0x2c3300 }));
  ball.name = 'ball';
  ball.castShadow = true;
  return ball;
}

export function buildBallPaths(colors = {}) {
  const group = new THREE.Group();
  group.name = 'ball-paths';
  const incoming = new THREE.LineDashedMaterial({ color: colors.incoming ?? 0xffa23a, dashSize: 0.22, gapSize: 0.14, transparent: true, opacity: 0.9 });
  const outgoing = new THREE.LineBasicMaterial({ color: colors.outgoing ?? 0xf1ff6a, transparent: true, opacity: 0.85 });
  const mark = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  const inMark = mark(colors.incoming ?? 0xffa23a), outMark = mark(colors.outgoing ?? 0xf1ff6a);
  const ring = new THREE.RingGeometry(0.09, 0.13, 32).rotateX(-Math.PI / 2);
  const dot = new THREE.CircleGeometry(0.04, 20).rotateX(-Math.PI / 2);

  function clear() {
    for (const o of [...group.children]) {
      if (o.isLine) o.geometry.dispose();
      group.remove(o);
    }
  }
  function line(points, material) {
    if (points.length < 2) return;
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material);
    if (material.isLineDashedMaterial) l.computeLineDistances();
    l.frustumCulled = false;
    group.add(l);
  }
  function bounce(point, material) {
    for (const g of [ring, dot]) {
      const m = new THREE.Mesh(g, material);
      m.position.set(point.x, 0.012, point.z);
      m.renderOrder = 4;
      group.add(m);
    }
  }
  return {
    group,
    /** Cut the lines and bounce marks at these world-space planes (null for none). */
    clip(planes) {
      for (const m of [incoming, outgoing, inMark, outMark]) m.clippingPlanes = planes;
    },
    set(compiled) {
      clear();
      const p = compiled.ballPath(120);
      line(p.incoming, incoming);
      line(p.outgoing, outgoing);
      const b = compiled.def.ball;
      if (!b) return;
      const inc = b.incoming?.bounce;
      if (b.kind === 'rally' && inc) bounce({ x: inc[0], z: inc[1] }, inMark);
      const t = b.outgoing?.target;
      if (t) bounce({ x: t[0], z: t[1] }, outMark);
    },
    setTheme(name) {
      outgoing.color.set(name === 'dark' ? 0xf1ff6a : 0xfff23a);
      outMark.color.copy(outgoing.color);
    },
    dispose() {
      clear();
      for (const m of [incoming, outgoing, inMark, outMark, ring, dot]) m.dispose();
    },
  };
}
