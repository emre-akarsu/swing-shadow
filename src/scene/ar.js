// Helpers of the augmented reality mode: the config, the long-lens camera that pins the figure to a spot
// in the picture, and the translucent "shadow coach" silhouette.
import * as THREE from 'three';

export const AR_FOV = 14;
const RAD = Math.PI / 180;

export const arConfig = ({ ghost = true, opacity = 0.55, color = '#39d0ff', racket = true, ball = false, trail = false } = {}) => ({
  ghost: !!ghost, opacity: Math.min(1, Math.max(0, +opacity || 0)), color, racket: !!racket, ball: !!ball, trail: !!trail,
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
  grad.addColorStop(0, '#c4c4c4');
  grad.addColorStop(0.55, '#b4b4b4');
  grad.addColorStop(1, '#ffffff');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
  let undo = [];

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
    mesh.material = both ? skinBoth : skin;
    mesh.renderOrder = 3;
    undo.push(() => {
      twin.removeFromParent();
      mesh.material = material;
      mesh.renderOrder = order;
    });
  }

  return {
    /** Ghost these trees (the body, and the racket if wanted); replaces whatever was ghosted before. */
    apply(roots) {
      this.restore();
      const meshes = [], others = [];
      for (const root of roots) {
        root.traverse((o) => {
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
    style({ color, opacity }) {
      for (const m of [skin, skinBoth, line]) {
        m.color.set(color);
        m.opacity = opacity;
      }
    },
    restore() {
      for (const fn of undo) fn();
      undo = [];
    },
    dispose() {
      this.restore();
      for (const m of [matcap, depth, depthBoth, skin, skinBoth, line]) m.dispose();
    },
  };
}
