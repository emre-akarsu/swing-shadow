// The court, net and ground in the COURT FRAME: origin at the net centre on the ground, +Y up,
// the player's half is +Z. All geometry and textures are generated here.
import * as THREE from 'three';

export const COURT = {
  length: 23.77, width: 10.97, singles: 8.23, service: 6.40,
  line: 0.05, baseline: 0.10, centreMark: 0.10,
  netCentre: 0.914, netPost: 1.07, postX: 10.97 / 2 + 0.914,
};

export const THEMES = {
  light: {
    background: 0xe7e6dc, ground: 0x47604f, run: 0xa9704f, court: 0xc4835a, line: 0xfbfaf6,
    sky: 0xffffff, bounce: 0x8a8578, hemi: 1.75, sun: 1.7, netCord: 'rgba(28,36,42,0.9)', tape: 0xf6f7f3, post: 0x33424a,
  },
  dark: {
    background: 0x10181d, ground: 0x17251f, run: 0x5c382a, court: 0x7c4a34, line: 0xe2e0d8,
    sky: 0xbfd4e6, bounce: 0x2a3038, hemi: 1.9, sun: 1.7, netCord: 'rgba(196,212,214,0.8)', tape: 0xdfe6e2, post: 0x7d909a,
  },
};

const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

// fine grain so the hard court is not a flat fill
function grainTexture() {
  const t = canvasTexture(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 232 + Math.floor(rnd() * 23);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Height of the top of the net at court x (a sag from the posts to the centre strap). */
export function netHeight(x) {
  const u = Math.min(1, Math.abs(x) / COURT.postX);
  return COURT.netCentre + (COURT.netPost - COURT.netCentre) * Math.pow(u, 1.6);
}

// A vertical ribbon along x between two height functions, with uvs in metres.
function ribbon(x0, x1, segments, bottom, top, z = 0) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const x = x0 + ((x1 - x0) * i) / segments;
    pos.push(x, bottom(x), z, x, top(x), z);
    uv.push(x, bottom(x), x, top(x));
    if (i) {
      const a = (i - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildCourt() {
  const group = new THREE.Group();
  group.name = 'court';
  const grain = grainTexture();

  const flat = (w, d, x, z, y, material, order) => {
    const g = new THREE.PlaneGeometry(w, d);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 1.6, (uv.getY(i) * d) / 1.6);
    const m = new THREE.Mesh(g, material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.renderOrder = order;
    group.add(m);
    return m;
  };
  const surface = (offset) => new THREE.MeshLambertMaterial({
    map: grain, polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset * 2,
  });

  // ground disc that dissolves into the background
  const fade = canvasTexture(256, 256, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, w * 0.24, w / 2, w / 2, w / 2);
    r.addColorStop(0, '#fff');
    r.addColorStop(1, '#000');
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  });
  fade.colorSpace = THREE.NoColorSpace;
  const groundMat = new THREE.MeshLambertMaterial({ alphaMap: fade, transparent: true, depthWrite: false });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(42, 64), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.012;
  ground.renderOrder = -2;
  ground.receiveShadow = true;
  group.add(ground);

  const runMat = surface(0), courtMat = surface(1);
  flat(COURT.width + 7.3, COURT.length + 11, 0, 0, -0.004, runMat, 0);
  flat(COURT.width, COURT.length, 0, 0, 0, courtMat, 1);

  const lineMat = surface(3);
  const { width: W, length: L, singles: S, service: SV, line: l, baseline: b } = COURT;
  const line = (w, d, x, z) => flat(w, d, x, z, 0.003, lineMat, 2);
  // lines lie inside the court dimensions
  for (const s of [-1, 1]) {
    line(W, b, 0, s * (L / 2 - b / 2));
    line(l, L - 2 * b, s * (W / 2 - l / 2), 0);
    line(l, L - 2 * b, s * (S / 2 - l / 2), 0);
    line(S - 2 * l, l, 0, s * (SV - l / 2));
    line(l, COURT.centreMark, 0, s * (L / 2 - b - COURT.centreMark / 2));
  }
  line(l, SV * 2 - 2 * l, 0, 0);

  // ---- net
  const netGroup = new THREE.Group();
  group.add(netGroup);
  const netMap = { light: null, dark: null };
  const cords = (color) => {
    const t = canvasTexture(64, 64, (g, w) => {
      g.clearRect(0, 0, w, w);
      g.strokeStyle = color;
      g.lineWidth = 7;
      g.strokeRect(0, 0, w, w);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / 0.07, 1 / 0.07); // one mesh square per 7 cm
    t.anisotropy = 8;
    return t;
  };
  const meshMat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const net = new THREE.Mesh(ribbon(-COURT.postX, COURT.postX, 64, () => 0.035, (x) => netHeight(x) - 0.03), meshMat);
  net.renderOrder = 3;
  netGroup.add(net);

  const tapeMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const tape = new THREE.Mesh(ribbon(-COURT.postX, COURT.postX, 64, (x) => netHeight(x) - 0.063, netHeight, 0.006), tapeMat);
  const tapeBack = new THREE.Mesh(ribbon(-COURT.postX, COURT.postX, 64, (x) => netHeight(x) - 0.063, netHeight, -0.006), tapeMat);
  const hem = new THREE.Mesh(ribbon(-COURT.postX, COURT.postX, 2, () => 0.02, () => 0.05), tapeMat);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, COURT.netCentre, 0.02), tapeMat);
  strap.position.y = COURT.netCentre / 2;
  netGroup.add(tape, tapeBack, hem, strap);

  const postMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.4 });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, COURT.netPost + 0.02, 16), postMat);
    post.position.set(s * COURT.postX, (COURT.netPost + 0.02) / 2, 0);
    post.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 8), postMat);
    cap.position.set(s * COURT.postX, COURT.netPost + 0.02, 0);
    netGroup.add(post, cap);
  }

  function setTheme(name) {
    const th = THEMES[name] ?? THEMES.light;
    groundMat.color.set(th.ground);
    runMat.color.set(th.run);
    courtMat.color.set(th.court);
    lineMat.color.set(th.line);
    tapeMat.color.set(th.tape);
    postMat.color.set(th.post);
    netMap[name] ??= cords(th.netCord);
    meshMat.map = netMap[name];
    meshMat.needsUpdate = true;
  }
  setTheme('light');
  return { group, net: netGroup, setTheme };
}
