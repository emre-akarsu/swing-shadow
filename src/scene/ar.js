// Helpers of the augmented reality mode: the config, the long-lens camera that pins the figure to a spot
// in the picture, and the translucent "shadow coach" silhouette.
import * as THREE from 'three';

export const AR_FOV = 14;
const RAD = Math.PI / 180;

export const arConfig = ({ ghost = true, opacity = 0.9, color = '#39d0ff', racket = true, ball = false, trail = false, parts = true } = {}) => ({
  parts: !!parts, ghost: !!ghost, opacity: Math.min(1, Math.max(0, +opacity || 0)), color, racket: !!racket, ball: !!ball, trail: !!trail,
});

export const defaultAnchor = () => ({ x: 0.5, y: 0.9, height: 0.7, facing: 180, elevation: 4, mirror: false });

/** Height from the sole to the top of the head of a figure in its rest pose (call before it is posed). */
export function measureStature(object3D) {
  object3D.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object3D, true);
  return box.max.y - box.min.y;
}

/**
 * Put the camera so that the world origin (the player's home on the ground) appears at anchor.x, anchor.y
 * (0..1 from the top left) and a height of `stature` metres over it spans anchor.height of the picture.
 * A picture flip is not done here (the viewer mirrors the figure instead). No allocations.
 */
export function placeARCamera(camera, anchor, stature) {
  const tan = Math.tan((AR_FOV * RAD) / 2);
  const el = anchor.elevation * RAD, az = -anchor.facing * RAD;
  const cos = Math.cos(el), sin = Math.sin(el);
  // distance from the point half way up the figure, solved so that the projected height is exact
  const a = (stature / 2) * sin, k = (stature * cos) / (2 * anchor.height * tan);
  const dist = (k + Math.sqrt(k * k + 4 * a * a)) / 2;
  camera.position.set(Math.sin(az) * cos * dist, stature / 2 + sin * dist, Math.cos(az) * cos * dist);
  camera.rotation.set(-el, az, 0, 'YXZ');
  camera.near = Math.max(0.1, dist - 15);
  camera.far = dist + 30;
  camera.updateProjectionMatrix();
  // shift the lens so that the home point lands where asked, for any aspect ratio
  const footY = (-(stature / 2) * cos) / ((dist + a) * tan);
  const e = camera.projectionMatrix.elements;
  e[8] = -(anchor.x * 2 - 1);
  e[9] = -(1 - anchor.y * 2 - footY);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
}

// A grey "material capture": darker facing the camera, light at the rim, so that an arm in front of the
// trunk can still be made out inside the one-colour silhouette.
function rimTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 54, 0, 64, 64, 64);
  // bright toward the camera, a dark edge: reads as a drawn outline around every limb
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.62, '#e6e6e6');
  grad.addColorStop(0.84, '#8a8a8a');
  grad.addColorStop(1, '#101010');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Body parts of the shadow coach, each in its own strong colour: 0 trunk, 1 head, 2 right arm, 3 left arm, 4 right leg, 5 left leg. */
export const PART_COLORS = ['#1e9bff', '#f2f6ff', '#ff7a1a', '#ffd21a', '#ff3d8b', '#a374ff'];
export const PART_NAMES = ['Trunk', 'Head', 'Racket arm', 'Other arm', 'Racket-side leg', 'Other leg'];
function partOfBone(name) {
  const n = name.toLowerCase();
  const right = /(_r|\.r|right)(\b|_|$)/.test(n), left = /(_l|\.l|left)(\b|_|$)/.test(n);
  if (/thigh|femur|shin|tibia|fibula|calf|foot|toe|knee|ankle|patella|leg/.test(n)) return right ? 4 : left ? 5 : 0;
  if (/arm|radius|ulna|hand|finger|thumb|index|middle|ring|pinky|little|wrist|elbow|carp|humer|palm/.test(n)) return right ? 2 : left ? 3 : 0;
  if (/head|skull|neck|jaw|cerv/.test(n)) return 1;
  return 0;
}

/**
 * The silhouette. Every ghosted mesh gets a depth-only twin that is drawn first, so that only the nearest
 * surface of the whole figure is then blended: overlapping limbs do not look darker.
 */
export function buildShadowCoach() {
  const matcap = rimTexture();
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false });
  const depthBoth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const skin = new THREE.MeshMatcapMaterial({ matcap, transparent: true, depthWrite: false });
  const skinBoth = skin.clone();
  skinBoth.side = THREE.DoubleSide;
  const line = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false });
  let undo = [], useParts = true;
  const partMats = new Map(); // skeleton -> [front, both]

  /** A matcap material that colours each body part by the bones that move it (blended at the joints). */
  function partsMaterial(skeleton, both) {
    let pair = partMats.get(skeleton);
    if (!pair) partMats.set(skeleton, (pair = [null, null]));
    if (pair[+both]) return pair[+both];
    const n = Math.min(256, skeleton.bones.length);
    const table = Array.from({ length: 64 }, () => new THREE.Vector4());
    for (let i = 0; i < n; i++) table[i >> 2].setComponent(i & 3, partOfBone(skeleton.bones[i].name));
    const colors = PART_COLORS.map((c) => new THREE.Color(c));
    const m = new THREE.MeshMatcapMaterial({ matcap, transparent: true, depthWrite: false, side: both ? THREE.DoubleSide : THREE.FrontSide });
    m.opacity = skin.opacity;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.partOf = { value: table };
      shader.uniforms.partColors = { value: colors };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec4 partOf[64];\nuniform vec3 partColors[6];\nvarying vec3 vPartColor;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vPartColor = partColors[0];
          #ifdef USE_SKINNING
            vec3 acc = vec3(0.0); float total = 0.0;
            for (int k = 0; k < 4; k++) {
              int bi = int(skinIndex[k] + 0.5);
              float w = skinWeight[k];
              if (bi < 256 && w > 0.0) { acc += w * partColors[int(partOf[bi / 4][bi - (bi / 4) * 4] + 0.5)]; total += w; }
            }
            if (total > 0.0) vPartColor = acc / total;
          #endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPartColor;')
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( vPartColor, opacity );');
    };
    return (pair[+both] = m);
  }

  function solid(mesh) {
    const material = mesh.material, both = material.side === THREE.DoubleSide;
    let twin;
    if (mesh.isSkinnedMesh) {
      twin = new THREE.SkinnedMesh(mesh.geometry, both ? depthBoth : depth);
      twin.bind(mesh.skeleton, mesh.bindMatrix);
    } else twin = new THREE.Mesh(mesh.geometry, both ? depthBoth : depth);
    twin.position.copy(mesh.position);
    twin.quaternion.copy(mesh.quaternion);
    twin.scale.copy(mesh.scale);
    twin.frustumCulled = mesh.frustumCulled;
    // after the other solid things (the ball), so that they still show through the figure
    twin.renderOrder = 2;
    mesh.parent.add(twin);
    const order = mesh.renderOrder;
    mesh.material = useParts && mesh.isSkinnedMesh ? partsMaterial(mesh.skeleton, both) : both ? skinBoth : skin;
    mesh.renderOrder = 3;
    undo.push(() => {
      twin.removeFromParent();
      mesh.material = material;
      mesh.renderOrder = order;
    });
  }

  return {
    /** Ghost these trees (the body, and the racket if wanted); replaces whatever was ghosted before. */
    apply(roots, parts = true) {
      this.restore();
      useParts = parts;
      const meshes = [], others = [];
      for (const root of roots) {
        root.traverse((o) => {
          if (o.userData.mannequin) return; // the mannequin look is see-through by itself
          if (o.isLineSegments) others.push(o);
          // the tinted string faces of the racket are left out, or the head would be a solid paddle
          else if (o.isMesh) (o.material.transparent && !o.isSkinnedMesh ? others : meshes).push(o);
        });
      }
      for (const m of meshes) solid(m);
      for (const o of others) {
        const material = o.material, visible = o.visible;
        if (o.isLineSegments) o.material = line;
        else o.visible = false;
        undo.push(() => {
          o.material = material;
          o.visible = visible;
        });
      }
    },
    style({ color, opacity, parts = true }) {
      for (const m of [skin, skinBoth, line]) {
        m.color.set(parts ? '#ffffff' : color); // with coloured body parts the racket is white
        m.opacity = opacity;
      }
      for (const pair of partMats.values()) for (const m of pair) if (m) m.opacity = opacity;
    },
    restore() {
      for (const fn of undo) fn();
      undo = [];
    },
    dispose() {
      this.restore();
      for (const m of [matcap, depth, depthBoth, skin, skinBoth, line]) m.dispose();
      for (const pair of partMats.values()) for (const m of pair) m?.dispose();
      partMats.clear();
    },
  };
}
