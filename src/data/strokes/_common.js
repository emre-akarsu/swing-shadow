// Shared starting material for the stroke files: the athletic ready position and key helpers.
// Numbers are verified by render (tools/render-server.mjs) and tools/metrics.mjs.

/** A complete ready key (no `t`): facing the net, feet 0.46 m apart, knees bent, racket in front,
 *  left hand on the throat (the left-arm angles are only used as leftOnRacket fades to 0). */
export const READY = Object.freeze({
  pelvis: { pos: [0, 0.85, 0], yaw: 0, pitch: 8, roll: 0 },
  footR: { pos: [-0.23, 0], yaw: -12, heel: 8, lift: 0 },
  footL: { pos: [0.23, 0], yaw: 12, heel: 8, lift: 0 },
  angles: {
    spine: { rotation: 0, flexion: 10, side_bend: 0 },
    neck: { rotation: 0, flexion: -10, side_bend: 0 },
    scapula_r: { protraction: 4, elevation: 0, upward: 0 },
    scapula_l: { protraction: 4, elevation: 0, upward: 0 },
    upper_arm_r: { horizontal: 0, flexion: 10, abduction: -12, rotation: -12 },
    forearm_r: { flexion: 76 },
    radius_r: { supination: -94 },
    hand_r: { flexion: -16, deviation: 14 },
    upper_arm_l: { horizontal: 0, flexion: 30, abduction: 0, rotation: -25 },
    forearm_l: { flexion: 80 },
    radius_l: { supination: -90 },
    hand_l: { flexion: -10, deviation: 0 },
  },
  gripR: 0.95,
  gripL: 0.45,
  leftOnRacket: 1,
  lookAtBall: 1,
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Deep merge: nested objects are merged, numbers and arrays are replaced. Inputs are not modified. */
export function merge(base, over) {
  const out = {};
  for (const k in base) out[k] = isObject(base[k]) ? merge(base[k], {}) : Array.isArray(base[k]) ? [...base[k]] : base[k];
  for (const k in over) {
    const v = over[k];
    out[k] = isObject(v) ? merge(isObject(out[k]) ? out[k] : {}, v) : Array.isArray(v) ? [...v] : v;
  }
  return out;
}

/** A key at time t: `base` (for example READY) with `overrides` merged in. */
export const key = (t, base, overrides = {}) => ({ t, ...merge(base, overrides) });

/** The ready position for a grip. A grip only turns the racket about its handle, so the arms are the same
 *  for every grip: the racket points the same way and only the string face differs. */
export const readyKey = (grip = 'eastern', t = 0, overrides = {}) => key(t, READY, overrides);
