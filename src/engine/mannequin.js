// The "Mannequin" look: a smooth white faceless figure in tennis clothes.
//
// The skin is the model's closed single-surface mesh (the lite variant), welded and smoothed until the muscle
// lines are gone. (The model's "shell" layer covers the head only, so it cannot serve as a skin.)
// Each garment is that same surface pushed out along its normals by a few millimetres, on the same skeleton
// with the same weights, with everything outside its region thrown away per pixel. So the clothes move exactly
// as the body does: there is nothing to fit, and the skin is always underneath the cloth.
import * as THREE from 'three';
import { OUTFITS } from '../data/outfits.js';

const SKIN = '#d6d2cb';
const MM = 0.001;
export const GARMENTS = ['shirt', 'shorts', 'socks', 'shoes', 'band'];
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// ------------------------------------------------------------------ geometry

/** Rest-pose mesh in metres, one vertex per position, with its skin data and neighbour lists. */
function weld(mesh) {
  const g = mesh.geometry, P = g.attributes.position;
  const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const map = new Map(), id = new Int32Array(P.count), first = [];
  for (let i = 0; i < P.count; i++) {
    const key = `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`;
    let v = map.get(key);
    if (v === undefined) {
      map.set(key, (v = first.length));
      first.push(i);
    }
    id[i] = v;
  }
  const n = first.length;
  const pos = new Float32Array(n * 3), skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  const p = new THREE.Vector3();
  for (let v = 0; v < n; v++) {
    const i = first[v];
    p.fromBufferAttribute(P, i);
    mesh.applyBoneTransform(i, p);
    p.applyMatrix4(mesh.matrixWorld);
    p.toArray(pos, v * 3);
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += SW.getComponent(i, k);
    for (let k = 0; k < 4; k++) {
      skinIndex[v * 4 + k] = SI.getComponent(i, k);
      skinWeight[v * 4 + k] = SW.getComponent(i, k) / (sum || 1);
    }
  }
  const index = [];
  const src = g.index.array;
  for (let t = 0; t < src.length; t += 3) {
    const a = id[src[t]], b = id[src[t + 1]], c = id[src[t + 2]];
    if (a !== b && b !== c && a !== c) index.push(a, b, c);
  }
  const near = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      near[index[t + k]].add(index[t + ((k + 1) % 3)]);
      near[index[t + k]].add(index[t + ((k + 2) % 3)]);
    }
  }
  return { n, pos, skinIndex, skinWeight, index, near: near.map((s) => [...s]) };
}

/** One relaxation step: move every vertex towards the middle of its neighbours by factor × weight. */
function relax(m, factor, weight) {
  const { pos, near } = m, out = pos.slice();
  for (let v = 0; v < m.n; v++) {
    const list = near[v], f = factor * (weight ? weight[v] : 1);
    if (!f || !list.length) continue;
    for (let k = 0; k < 3; k++) {
      let s = 0;
      for (const u of list) s += pos[u * 3 + k];
      out[v * 3 + k] += f * (s / list.length - pos[v * 3 + k]);
    }
  }
  m.pos = out;
}

/** Summed skin weight of each vertex per body region. */
function regions(m, names) {
  const kind = names.map((n) => (/^(upper_arm|forearm|radius|hand|thumb|index|middle|ring|little)/.test(n) ? 'arm'
    : /^(thigh|shin|foot|toes)/.test(n) ? 'leg' : n === 'head' ? 'head' : 'trunk'));
  const out = { arm: new Float32Array(m.n), leg: new Float32Array(m.n), head: new Float32Array(m.n), trunk: new Float32Array(m.n) };
  for (let v = 0; v < m.n; v++) for (let k = 0; k < 4; k++) out[kind[m.skinIndex[v * 4 + k]]][v] += m.skinWeight[v * 4 + k];
  return out;
}

/** Take the muscle lines out: Taubin smoothing (no shrinking), more on the feet, neck and clothed parts. */
function smooth(m, weights, joint) {
  for (let i = 0; i < 14; i++) {
    relax(m, 0.6);
    relax(m, -0.62);
  }
  const footTop = joint('foot_r').y + 0.05;
  const low = joint('thigh_r').y - 0.2, neck = joint('neck_01').y, head = joint('head').y;
  const feet = new Float32Array(m.n), cloth = new Float32Array(m.n), throat = new Float32Array(m.n);
  for (let v = 0; v < m.n; v++) {
    const y = m.pos[v * 3 + 1];
    feet[v] = weights.leg[v] > 0.5 ? clamp01((footTop - y) / 0.02) : 0;
    // under shirt and shorts the surface is relaxed further, so that it reads as fabric and not as anatomy
    cloth[v] = (1 - weights.arm[v] * 0.6) * (1 - weights.head[v]) * clamp01((y - low) / 0.08) * clamp01((neck + 0.01 - y) / 0.06);
    // the neck becomes one plain column (no cords or throat)
    throat[v] = (1 - weights.arm[v]) * clamp01((y - neck + 0.04) / 0.03) * clamp01((head + 0.07 - y) / 0.03);
  }
  for (let i = 0; i < 18; i++) {
    relax(m, 0.6, feet);
    relax(m, -0.45, feet); // keeps some of the size: toes merge, the foot does not wither
  }
  for (let i = 0; i < 40; i++) {
    relax(m, 0.62, cloth);
    relax(m, -0.6, cloth);
  }
  // arms and legs: plain porcelain, no grooves along the muscles (hands and feet keep their shape)
  const wrist = joint('hand_r').y, limbs = new Float32Array(m.n);
  for (let v = 0; v < m.n; v++) {
    const y = m.pos[v * 3 + 1];
    limbs[v] = weights.arm[v] * clamp01((y - wrist - 0.02) / 0.04) + weights.leg[v] * clamp01((y - footTop) / 0.04);
  }
  for (let i = 0; i < 30; i++) {
    relax(m, 0.62, limbs);
    relax(m, -0.63, limbs);
  }
  column(m, weights, joint);
  for (let i = 0; i < 30; i++) {
    relax(m, 0.6, throat);
    relax(m, -0.5, throat);
  }
}

/** Make the neck a round column: every vertex between shoulders and jaw goes to the typical radius at its height. */
function column(m, weights, joint) {
  const a = joint('neck_01'), b = joint('head');
  const from = a.y + 0.005, to = b.y + 0.035, slices = 8, reach = 0.085;
  const centre = (y) => a.z + (b.z - a.z) * clamp01((y - a.y) / (b.y - a.y));
  const radii = Array.from({ length: slices }, () => []);
  const list = [];
  for (let v = 0; v < m.n; v++) {
    const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2];
    const r = Math.hypot(x, z - centre(y));
    if (y < from || y > to || r > reach || weights.arm[v] > 0.3) continue;
    const i = Math.min(slices - 1, Math.floor(((y - from) / (to - from)) * slices));
    radii[i].push(r);
    list.push([v, i, r]);
  }
  const typical = radii.map((r) => r.sort((p, q) => p - q)[Math.floor(r.length * 0.65)] ?? 0.045);
  for (const [v, i, r] of list) {
    const y = m.pos[v * 3 + 1];
    const share = clamp01((y - from) / 0.02) * clamp01((to - y) / 0.02);
    const want = Math.min(0.052, Math.max(0.034, typical[i]));
    const k = 1 + (want / Math.max(r, 1e-4) - 1) * share;
    m.pos[v * 3] *= k;
    m.pos[v * 3 + 2] = centre(y) + (m.pos[v * 3 + 2] - centre(y)) * k;
  }
}

/**
 * Spread the skin weights over neighbouring vertices (not on hands and feet), so that the surface folds softly
 * at the neck, shoulders and hips instead of creasing through itself and through the clothes.
 */
function soften(m, weights, bones, passes) {
  const { n, near } = m;
  let w = new Float32Array(n * bones);
  for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) w[v * bones + m.skinIndex[v * 4 + k]] += m.skinWeight[v * 4 + k];
  const amount = new Float32Array(n);
  for (let v = 0; v < n; v++) amount[v] = weights.arm[v] > 0.9 || (weights.leg[v] > 0.9 && m.pos[v * 3 + 1] < 0.55) ? 0 : 0.6;
  for (let i = 0; i < passes; i++) {
    const out = w.slice();
    for (let v = 0; v < n; v++) {
      if (!amount[v] || !near[v].length) continue;
      for (let b = 0; b < bones; b++) {
        let s = 0;
        for (const u of near[v]) s += w[u * bones + b];
        out[v * bones + b] += amount[v] * (s / near[v].length - w[v * bones + b]);
      }
    }
    w = out;
  }
  const order = [...Array(bones).keys()];
  for (let v = 0; v < n; v++) {
    if (!amount[v]) continue;
    order.sort((a, b) => w[v * bones + b] - w[v * bones + a]);
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += w[v * bones + order[k]];
    for (let k = 0; k < 4; k++) {
      m.skinIndex[v * 4 + k] = order[k];
      m.skinWeight[v * 4 + k] = w[v * bones + order[k]] / sum;
    }
  }
}

/** Share of its full stand-off that cloth has at `inside` metres from an open end: little at the very hem. */
const snug = (inside) => 0.16 + 0.84 * clamp01(inside / 0.03);

/**
 * For every vertex and garment: the signed distance (metres) inside the garment's region, negative outside,
 * and how far the cloth stands off the skin there.
 */
function tailor(m, w, joint) {
  const sd = {}, off = {};
  for (const g of GARMENTS) {
    sd[g] = new Float32Array(m.n).fill(-0.1);
    off[g] = new Float32Array(m.n);
  }
  const neck = joint('neck_01'), head = joint('head'), foot = joint('foot_r'), shin = joint('shin_r'), thigh = joint('thigh_r');
  const hem = joint('spine_02').y - 0.035, chest = joint('spine_05').y;
  const waist = hem + 0.06, legEnd = thigh.y - 0.56 * (thigh.y - shin.y);
  const arms = {};
  for (const [side, s] of [['r', -1], ['l', 1]]) {
    const a = joint(`upper_arm_${side}`), b = joint(`forearm_${side}`);
    arms[s] = { a, dir: b.clone().sub(a).normalize(), length: a.distanceTo(b) };
  }
  let top = -Infinity;
  for (let v = 0; v < m.n; v++) top = Math.max(top, m.pos[v * 3 + 1]);

  const p = new THREE.Vector3();
  for (let v = 0; v < m.n; v++) {
    p.fromArray(m.pos, v * 3);
    const arm = w.arm[v] > 0.5, leg = w.leg[v] > 0.5;

    // shirt: trunk from the hem to a crew neck (lower in front), sleeves to mid upper arm
    if (arm) {
      const limb = arms[p.x < 0 ? -1 : 1];
      const t = p.clone().sub(limb.a).dot(limb.dir) / limb.length;
      sd.shirt[v] = (0.56 - t) * limb.length;
      off.shirt[v] = (12 + 3 * clamp01(t / 0.56)) * MM * snug(sd.shirt[v]);
    } else {
      const collar = neck.y + 0.012 - Math.min(0.04, Math.max(-0.022, (p.z - neck.z) * 0.6)); // higher at the nape
      sd.shirt[v] = Math.min(p.y - hem, collar - p.y);
      off.shirt[v] = (12 + 8 * clamp01((chest - p.y) / (chest - hem))) * MM * snug(collar - p.y); // looser towards the hem
    }

    // shorts: waist (under the shirt) to mid thigh; flatter where the shirt lies over them
    if (!arm) sd.shorts[v] = Math.min(waist - p.y, p.y - legEnd);
    const loose = 14 + 6 * clamp01((thigh.y - p.y) / (thigh.y - legEnd));
    off.shorts[v] = (loose - (loose - 9) * clamp01((p.y - (hem - 0.035)) / 0.035)) * MM * snug(p.y - legEnd);

    if (leg) {
      sd.socks[v] = Math.min(foot.y + 0.2 - p.y, p.y - (foot.y + 0.03));
      sd.shoes[v] = foot.y + 0.068 - p.y;
    }
    off.socks[v] = 5 * MM;
    off.shoes[v] = 10 * MM;

    // headband: 4.4 cm round the forehead, a little higher in front than at the back
    if (w.head[v] > 0.5) sd.band[v] = 0.022 - Math.abs(p.y - (top - 0.062 + (p.z - head.z) * 0.22));
    off.band[v] = 6 * MM * snug(sd.band[v] + 0.004);
  }
  return { sd, off, sole: foot.y - 0.04 };
}

// ------------------------------------------------------------------ materials

/** A standard material whose vertices are pushed out (aOff) and whose pixels outside aSd >= 0 are dropped. */
function clothMaterial(uniforms, sole) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSd;\nattribute float aOff;\nuniform float uOffset;\nvarying float vSd;\nvarying float vRestY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed += normalize( normal ) * aOff * uOffset;
        vSd = aSd;
        vRestY = position.y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDebug;\nuniform float uSole;\nvarying float vSd;\nvarying float vRestY;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `if ( vSd < 0.0 ) discard;
        vec4 diffuseColor = vec4( diffuse, opacity );
        ${sole ? 'if ( vRestY < uSole ) diffuseColor.rgb = vec3( 0.36, 0.37, 0.39 );' : ''}
        diffuseColor.rgb *= mix( 0.62, 1.0, smoothstep( 0.007, 0.010, vSd ) );`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if ( uDebug > 0.5 ) gl_FragColor = vec4( 0.0, 1.0, 0.0, 1.0 );`);
  };
  m.customProgramCacheKey = () => `mannequin-cloth-${sole}`;
  return m;
}

/**
 * Porcelain skin. Skin well under a garment (2 cm or more past its hem) is not drawn at all, so that no pose
 * can fold it through the cloth; nearer the hem it is drawn in by a few millimetres, so that sleeves and legs
 * still look filled where one can peek into them.
 */
function skinMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.34, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCover;\nuniform float uSolid;\nvarying float vCover;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed -= normalize( normal ) * 0.004 * smoothstep( 0.006, 0.018, aCover ) * ( 1.0 - uSolid );
        vCover = aCover;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDebug;\nuniform float uSolid;\nvarying float vCover;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'if ( vCover > 0.02 && uSolid < 0.5 ) discard;\nvec4 diffuseColor = vec4( diffuse, opacity );')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if ( uDebug > 0.5 ) gl_FragColor = vCover > 0.004 ? vec4( 1.0, 0.0, 1.0, 1.0 ) : vec4( 0.0, 0.0, 1.0, 1.0 );`);
  };
  m.customProgramCacheKey = () => 'mannequin-skin';
  return m;
}

// ------------------------------------------------------------------ assembly

/**
 * Build the mannequin from a freshly loaded (unposed) copy of the single-surface model, bound to the bones of
 * the figure on show. Add `group` under the figure's object3D.
 */
export function buildMannequin(source, bones) {
  source.updateMatrixWorld(true);
  let mesh = null;
  source.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  const names = mesh.skeleton.bones.map((b) => b.name);
  const rest = new Map(mesh.skeleton.bones.map((b) => [b.name, b.matrixWorld.clone()]));
  const joint = (name) => new THREE.Vector3().setFromMatrixPosition(rest.get(name));
  for (const name of names) if (!bones[name]) throw new Error(`figure has no bone ${name}`);
  const skeleton = new THREE.Skeleton(names.map((n) => bones[n]), names.map((n) => rest.get(n).clone().invert()));

  const m = weld(mesh);
  const weights = regions(m, names);
  smooth(m, weights, joint);
  soften(m, weights, names.length, 6);
  const cut = tailor(m, weights, joint);

  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  base.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(m.skinIndex, 4));
  base.setAttribute('skinWeight', new THREE.BufferAttribute(m.skinWeight, 4));
  base.setIndex(m.index);
  base.computeVertexNormals();
  const geometries = [];
  const view = (index) => {
    const g = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(a, base.attributes[a]);
    g.setIndex(index);
    geometries.push(g);
    return g;
  };

  const group = new THREE.Group();
  group.name = 'mannequin';
  const shared = { uDebug: { value: 0 }, uOffset: { value: 1 }, uSole: { value: cut.sole }, uSolid: { value: 0 } };
  const materials = [], meshes = [], prepass = [];
  function add(name, geometry, material) {
    const o = new THREE.SkinnedMesh(geometry, material);
    o.name = `mannequin-${name}`;
    o.userData.mannequin = name;
    o.bind(skeleton, new THREE.Matrix4());
    o.frustumCulled = false;
    o.castShadow = name === 'skin';
    group.add(o);
    meshes.push(o);
    materials.push(material);
    return o;
  }

  const skin = skinMaterial(shared);
  const skinGeometry = view(m.index);
  const cover = new Float32Array(m.n);
  for (let v = 0; v < m.n; v++) cover[v] = Math.max(...GARMENTS.map((g) => cut.sd[g][v]));
  skinGeometry.setAttribute('aCover', new THREE.BufferAttribute(cover, 1));
  add('skin', skinGeometry, skin);

  const cloth = {};
  for (const name of GARMENTS) {
    const sd = cut.sd[name];
    const index = [];
    for (let t = 0; t < m.index.length; t += 3) {
      const a = m.index[t], b = m.index[t + 1], c = m.index[t + 2];
      if (sd[a] > 0 || sd[b] > 0 || sd[c] > 0) index.push(a, b, c);
    }
    const g = view(index);
    g.setAttribute('aSd', new THREE.BufferAttribute(sd, 1));
    g.setAttribute('aOff', new THREE.BufferAttribute(cut.off[name], 1));
    cloth[name] = clothMaterial(shared, name === 'shoes');
    add(name, g, cloth[name]);
  }

  // Depth-only twins: with a see-through figure (AR) only its nearest surface is then blended.
  function buildPrepass() {
    for (const o of meshes) {
      const material = o.userData.mannequin === 'skin' ? skinMaterial(shared)
        : clothMaterial(shared, o.userData.mannequin === 'shoes');
      material.colorWrite = false;
      material.transparent = true; // drawn with the see-through pass, after the racket and ball
      const twin = new THREE.SkinnedMesh(o.geometry, material);
      twin.userData.mannequin = 'depth';
      twin.bind(skeleton, new THREE.Matrix4());
      twin.frustumCulled = false;
      twin.renderOrder = 2;
      group.add(twin);
      prepass.push(twin);
    }
  }

  const outfit = { ...OUTFITS[0].colors };
  function setOutfit(colors) {
    for (const name of GARMENTS) {
      if (colors?.[name]) outfit[name] = colors[name];
      cloth[name].color.set(outfit[name]);
    }
  }
  setOutfit();

  return {
    group,
    get outfit() { return { ...outfit }; },
    setOutfit,
    setSkin(color = SKIN) { skin.color.set(color); },
    setOpacity(opacity = 1) {
      const clear = opacity < 0.999;
      if (clear && !prepass.length) buildPrepass();
      for (const o of prepass) o.visible = clear;
      for (const o of meshes) {
        o.renderOrder = clear ? 3 : 0;
        const mat = o.material;
        if (mat.transparent !== clear) mat.needsUpdate = true;
        mat.transparent = clear;
        mat.depthWrite = !clear;
        mat.opacity = clear ? opacity : 1;
      }
    },
    /**
     * For tests: flat colours (skin under cloth magenta, bare skin blue, cloth green). offset < 0 sinks the
     * cloth into the body; solid draws the whole skin, also where it is normally left out.
     */
    setDebug(on, offset = 1, solid = offset < 0) {
      shared.uDebug.value = on ? 1 : 0;
      shared.uOffset.value = offset;
      shared.uSolid.value = solid ? 1 : 0;
    },
    dispose() {
      group.removeFromParent();
      for (const g of [base, ...geometries]) g.dispose();
      for (const mat of materials) mat.dispose();
      for (const o of prepass) o.material.dispose();
      skeleton.dispose();
    },
  };
}
