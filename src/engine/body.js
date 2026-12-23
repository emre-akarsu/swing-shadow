// Loads the anatomical figure (human-muscle-rig, model CC BY 4.0) and poses / colours it.
// Palette handling follows docs/INTEGRATION.md of human-muscle-rig (MIT code, (c) 2026 Robin Neubauer).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Rig } from './rig.js';
import { buildMannequin } from './mannequin.js';

const REST = { muscles: [172, 108, 96], bones: [228, 219, 196], connective: [208, 200, 190], shell: [192, 164, 148] };
const HOT = [236, 62, 20];
const DEFAULT_BASE = new URL('../../assets/body/', import.meta.url).href;

/** Structure ids of a muscle group for side 'right' | 'left' | 'both', including the fasciae they show through. */
export function groupStructures(meta, groupId, side = 'both') {
  const group = meta.groups.find((g) => g.id === groupId);
  if (!group) return [];
  const byId = new Map(meta.structures.map((s) => [s.id, s]));
  const wants = (id) => side === 'both' || id.endsWith(side === 'right' ? '_r' : '_l') || byId.get(id)?.side === 'midline';
  const out = new Set();
  for (const id of group.structures) {
    if (!wants(id)) continue;
    out.add(id);
    for (const s of byId.get(id)?.surface ?? []) out.add(s);
  }
  return [...out];
}

function paletteTexture(palette) {
  const data = new Uint8Array(palette.width * palette.height * 4);
  const t = new THREE.DataTexture(data, palette.width, palette.height, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

export async function loadBody({ gender = 'male', lite = false, baseUrl = DEFAULT_BASE } = {}) {
  if (!baseUrl.endsWith('/')) baseUrl += '/';
  const stem = gender === 'female' ? 'human-muscle-rig.female' : 'human-muscle-rig';
  const meta = await (await fetch(`${baseUrl}${stem}.json`)).json();
  const variant = lite ? meta.variants.lite : meta;
  // Some hosts refuse .glb files; a byte-identical copy named .glb.wasm is the fallback there.
  const glbUrl = baseUrl + variant.files.glbMeshopt;
  const newLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await newLoader().loadAsync(glbUrl).catch(() => newLoader().loadAsync(glbUrl + '.wasm'));

  const palette = paletteTexture(meta.palette);
  const meshes = [];
  const bones = {};
  gltf.scene.traverse((o) => {
    if (o.isSkinnedMesh) meshes.push(o);
    else if (o.isBone) bones[o.name] = o;
  });
  const material = new THREE.MeshStandardMaterial({
    map: palette, roughness: 0.6, metalness: 0, side: lite ? THREE.DoubleSide : THREE.FrontSide,
  });
  const xray = material.clone();
  xray.transparent = true;
  xray.opacity = 0.28;
  xray.depthWrite = false;
  for (const m of meshes) {
    m.material = material;
    m.frustumCulled = false;
    m.castShadow = true;
  }

  // ---- colours
  const { cells, cellPixels, rows, width, shadeMin } = meta.palette;
  const restColor = new Array(cells).fill(REST.muscles);
  for (const layer of meta.layers) {
    const c = REST[layer.id] ?? layer.defaultColor;
    for (let i = layer.cells[0]; i <= layer.cells[1]; i++) restColor[i] = c;
  }
  const byId = new Map(meta.structures.map((s) => [s.id, s]));
  const painted = new Float32Array(cells).fill(-1);

  function paint(loads) {
    let dirty = false;
    const data = palette.image.data;
    for (let c = 0; c < cells; c++) {
      const k = loads[c];
      if (Math.abs(k - painted[c]) < 0.004) continue;
      painted[c] = k;
      dirty = true;
      const base = restColor[c];
      for (let r = 0; r < rows; r++) {
        const f = shadeMin + (1 - shadeMin) * (r / (rows - 1));
        for (let p = 0; p < cellPixels; p++) {
          const i = (r * width + c * cellPixels + p) * 4;
          for (let n = 0; n < 3; n++) data[i + n] = Math.round((base[n] + (HOT[n] - base[n]) * k) * f);
          data[i + 3] = 255;
        }
      }
    }
    if (dirty) palette.needsUpdate = true;
  }

  const scratch = new Float32Array(cells);
  function setMuscleLoads(loads) {
    scratch.fill(0);
    for (const [id, v] of loads ?? []) {
      const s = byId.get(id);
      if (s) scratch[s.cell] = Math.max(scratch[s.cell], Math.min(1, Math.max(0, v)));
    }
    // patches show deep muscles on the structure that covers them
    for (const patch of meta.patches ?? []) {
      let v = 0;
      for (const id of [patch.covering, ...patch.deep]) v = Math.max(v, scratch[byId.get(id)?.cell] ?? 0);
      scratch[patch.cell] = v;
      const cover = byId.get(patch.covering)?.cell;
      if (cover !== undefined) restColor[patch.cell] = restColor[cover];
    }
    paint(scratch);
  }
  setMuscleLoads(new Map());

  const rig = new Rig(meta);
  const ordered = rig.joints.map((j) => {
    const b = bones[j.name];
    if (!b) throw new Error(`model has no bone ${j.name}`);
    return b;
  });
  const root = ordered[0];

  // ---- the mannequin look, built the first time it is asked for
  let style = 'muscles', mannequin = null, building = null, disposed = false;
  const outfit = {};
  const showStyle = () => {
    const on = style === 'mannequin' && !!mannequin;
    for (const m of meshes) m.visible = !on;
    if (mannequin) mannequin.group.visible = on;
  };
  async function buildLook() {
    const url = baseUrl + meta.variants.lite.files.glbMeshopt;
    const source = await newLoader().loadAsync(url).catch(() => newLoader().loadAsync(url + '.wasm'));
    const made = buildMannequin(source.scene, bones);
    source.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); o.skeleton?.dispose(); });
    if (disposed) return made.dispose();
    mannequin = made;
    mannequin.setOutfit(outfit);
    mannequin.group.visible = false;
    gltf.scene.add(mannequin.group);
  }

  return {
    object3D: gltf.scene,
    meta,
    rig,
    bones,
    setMuscleLoads,
    applyFrame(frame) {
      for (let i = 0; i < ordered.length; i++) ordered[i].quaternion.copy(frame.quats[i]);
      root.position.copy(frame.rootPos);
    },
    /** 'muscles' | 'mannequin'. Resolves when the look is on show. */
    async setStyle(next) {
      style = next === 'mannequin' ? 'mannequin' : 'muscles';
      if (style === 'mannequin' && !mannequin) {
        building ??= buildLook().catch((e) => { building = null; throw e; });
        await building;
      }
      showStyle();
    },
    setOutfit(colors) {
      Object.assign(outfit, colors);
      mannequin?.setOutfit(outfit);
    },
    /** The mannequin parts, once built (null before). */
    get mannequin() { return mannequin; },
    setXray(on) {
      for (const m of meshes) m.material = on ? xray : material;
    },
    dispose() {
      disposed = true;
      mannequin?.dispose();
      for (const m of meshes) m.geometry.dispose();
      material.dispose();
      xray.dispose();
      palette.dispose();
    },
  };
}
