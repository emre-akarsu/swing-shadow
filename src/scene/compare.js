// The second figure of the "fault next to the stroke done right" comparison: a cool grey-blue body with its
// own racket, ball, ball flight and racket path, plus the floor labels. Everything here is freed by dispose().
import * as THREE from 'three';
import { buildRacket } from './racket.js';
import { buildBall, buildBallPaths } from './ball.js';
import { buildTrail } from './trail.js';

/** Colour keys, shared with the caption card (css/app.css --cmp-fault / --cmp-right). */
export const COMPARE_COLORS = { fault: '#46689a', right: '#a94724' };

/** Desaturate the figure's palette and tint it cool. Returns the material to dispose. */
export function tintBody(body) {
  let tinted = null;
  body.object3D.traverse((o) => {
    if (!o.isMesh || o.userData.mannequin) return;
    if (!tinted) {
      tinted = o.material.clone();
      tinted.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          float grey = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(vec3(grey), diffuseColor.rgb, 0.06) * vec3(0.8, 1.08, 1.65);`);
      };
      tinted.customProgramCacheKey = () => 'compare-tint';
    }
    o.material = tinted;
  });
  return tinted;
}

function tintRacket(racket) {
  racket.traverse((o) => {
    const m = o.material;
    if (!m) return;
    if (o.isLineSegments) m.color.set(0xbcd4ff);
    else if (m.isMeshBasicMaterial) m.color.set(0x5b86d6);
    else if (m.map) m.color.set(0x9db4da);
    else m.color.set(0x5577ad);
  });
}

function disposeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) {
      m?.map?.dispose();
      m?.dispose();
    }
  });
}

/** Body.dispose() leaves the bone textures behind. */
export function disposeSkeletons(body) {
  body.object3D.traverse((o) => o.skeleton?.dispose());
}

/** A screen-sized pill that hangs under a point on the floor. */
export function buildLabel(text, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.font = '700 34px system-ui, sans-serif';
  const w = Math.min(252, g.measureText(text).width + 44);
  g.fillStyle = color;
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect((256 - w) / 2, 4, w, 56, 28);
  g.fill();
  g.stroke();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 34);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true, fog: false }));
  sprite.renderOrder = 20;
  sprite.visible = false;
  return sprite;
}

/** Scene objects of the fault figure, in its own player-frame group. */
export function buildFaultActor(body, compiled, blobTemplate) {
  const group = new THREE.Group();
  group.name = 'fault-actor';
  group.rotation.y = Math.PI;
  const material = tintBody(body);
  const racket = buildRacket();
  tintRacket(racket);
  const ball = buildBall();
  ball.material.map.dispose();
  ball.material.map = null;
  ball.material.color.set(0x7fb2ff);
  ball.material.emissive.set(0x0a1c3c);
  const paths = buildBallPaths({ incoming: 0x7d8fe8, outgoing: 0x6fa8ff });
  const trail = buildTrail({ color: 0x3d6fe0 });
  const blob = new THREE.Mesh(blobTemplate.geometry, blobTemplate.material); // shared with the main figure
  blob.position.y = 0.008;
  blob.renderOrder = 1;
  group.add(body.object3D, racket, ball, paths.group, trail.group, blob);
  const contact = compiled.sample(compiled.contactTime);
  paths.set(compiled);
  trail.set(compiled.path(320), compiled.duration, contact.racket);

  return {
    group, body, compiled, racket, ball, paths, trail, blob, frame: null,
    dispose() {
      group.removeFromParent();
      disposeSkeletons(body);
      body.dispose();
      material?.dispose();
      paths.dispose();
      trail.dispose();
      disposeTree(racket);
      disposeTree(ball);
    },
  };
}
