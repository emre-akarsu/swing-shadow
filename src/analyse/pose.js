// Model loading and frame-by-frame extraction. Everything runs in the browser; nothing is uploaded.
import { FilesetResolver, PoseLandmarker } from '../../vendor/mediapipe/vision_bundle.mjs';

const vendor = (path) => new URL(`../../vendor/mediapipe/${path}`, import.meta.url).href;

export const FPS = 30;
export const MAX_SECONDS = 60;

export class CancelledError extends Error {
  constructor() { super('cancelled'); this.name = 'CancelledError'; }
}

async function createLandmarker(model, delegate) {
  // Some hosts refuse .task files; a byte-identical copy named .task.wasm is the fallback there.
  const modelUrl = vendor(`models/pose_landmarker_${model}.task`);
  let modelRes = await fetch(modelUrl).catch(() => null);
  if (!modelRes || !modelRes.ok) modelRes = await fetch(modelUrl + '.wasm');
  if (!modelRes.ok) throw new Error('Pose model could not be loaded (' + modelRes.status + ')');
  const modelBytes = new Uint8Array(await modelRes.arrayBuffer());
  const files = await FilesetResolver.forVisionTasks(vendor('wasm'));
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: modelBytes, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
}

/** True when WebGL is emulated in software, where the GPU delegate is slower than plain WebAssembly. */
function softwareGraphics() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|software/i.test(name);
}

export async function loadModel(model, preferred = softwareGraphics() ? 'CPU' : 'GPU') {
  let first;
  for (const delegate of preferred === 'CPU' ? ['CPU'] : ['GPU', 'CPU']) {
    try {
      return { landmarker: await createLandmarker(model, delegate), delegate };
    } catch (error) {
      first ??= error;
    }
  }
  throw new Error(`The pose model could not be loaded (${first?.message || first}). Check that this browser supports WebAssembly and that the app files are complete.`);
}

const once = (target, ok, ms, signal) => new Promise((resolve, reject) => {
  const done = (fn, arg) => { clearTimeout(timer); target.removeEventListener(ok, yes); target.removeEventListener('error', no); signal?.removeEventListener('abort', stop); fn(arg); };
  const yes = () => done(resolve);
  const no = () => done(reject, new Error('The video could not be decoded.'));
  const stop = () => done(reject, new CancelledError());
  const timer = setTimeout(() => done(reject, new Error('Timed out while reading the video.')), ms);
  target.addEventListener(ok, yes);
  target.addEventListener('error', no);
  signal?.addEventListener('abort', stop);
});

/** Wait until the metadata and first frame are usable; returns { duration, width, height }. */
export async function openVideo(video, url, signal) {
  const unsupported = 'This browser cannot play that video (unsupported format or codec). Try MP4 (H.264) or WebM; on iPhone set Camera > Formats > Most Compatible, or re-export the clip.';
  const ready = once(video, 'loadeddata', 20000, signal);
  video.src = url;
  video.load();
  try { await ready; } catch (e) { throw e.name === 'CancelledError' ? e : new Error(unsupported); }
  if (!video.videoWidth) throw new Error(unsupported);
  if (!Number.isFinite(video.duration)) { // some recorded WebM files have no duration until seeked to the end
    const seeked = once(video, 'seeked', 20000, signal);
    video.currentTime = 1e7;
    await seeked;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('The length of this video could not be read. Re-export it and try again.');
  return { duration: video.duration, width: video.videoWidth, height: video.videoHeight };
}

export async function seek(video, time, signal) {
  if (Math.abs(video.currentTime - time) < 1e-4 && video.readyState >= 2 && !video.seeking) return;
  const seeked = once(video, 'seeked', 15000, signal);
  video.currentTime = time;
  await seeked;
}

const compact = (list) => list.map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 }));

/** Step through [start, end) of the video at FPS and return the pose frames. */
export async function extractPoses(video, { model = 'full', delegate, start = 0, maxSeconds = MAX_SECONDS, signal, onStatus, onProgress } = {}) {
  onStatus?.(`Loading the ${model} pose model…`);
  let { landmarker, delegate: used } = await loadModel(model, delegate);
  try {
    const end = Math.min(video.duration, start + maxSeconds);
    const count = Math.max(1, Math.floor((end - start) * FPS));
    const canvas = document.createElement('canvas');
    const shrink = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * shrink);
    canvas.height = Math.round(video.videoHeight * shrink);
    const g = canvas.getContext('2d');
    const frames = [];
    const began = performance.now();
    let stamp = 0;
    onStatus?.(`Finding the player (${used})…`);
    for (let i = 0; i < count; i++) {
      if (signal?.aborted) throw new CancelledError();
      const t = start + (i + 0.5) / FPS;
      await seek(video, t, signal);
      g.drawImage(video, 0, 0, canvas.width, canvas.height);
      stamp += Math.round(1000 / FPS);
      let result;
      try {
        result = landmarker.detectForVideo(canvas, stamp);
      } catch (error) {
        if (used === 'CPU' || i > 0) throw new Error(`Pose detection failed: ${error.message || error}`);
        landmarker.close();
        ({ landmarker, delegate: used } = await loadModel(model, 'CPU'));
        result = landmarker.detectForVideo(canvas, stamp);
      }
      const lm = result.landmarks?.[0], wl = result.worldLandmarks?.[0];
      frames.push({ t, lm: lm ? compact(lm) : null, wl: wl ? compact(wl) : null });
      const elapsed = (performance.now() - began) / 1000;
      onProgress?.({ done: i + 1, total: count, elapsed, canvas, landmarks: lm ?? null, delegate: used });
      if (i % 3 === 0) await new Promise((r) => setTimeout(r, 0)); // keep the page responsive
    }
    return { frames, delegate: used, seconds: (performance.now() - began) / 1000 };
  } finally {
    landmarker?.close();
  }
}
