// Pure analysis of pose frames: smoothing, swing detection, classification and measurements. No DOM.
// A frame is { t, lm, wl }: lm = 33 image landmarks (normalised x,y), wl = 33 world landmarks (metres, hip
// centred, x right in the picture, y down, z away from the camera), or both null when nobody was found.

export const L = { nose: 0, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28 };

const DEG = 180 / Math.PI;
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z ?? 0) - (b.z ?? 0) });
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2, v: Math.min(a.v ?? 1, b.v ?? 1) });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a) => Math.hypot(a.x, a.y, a.z ?? 0);
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const wrap = (d) => ((d + 540) % 360) - 180;
export const quantile = (values, q) => {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const p = (v.length - 1) * q, i = Math.floor(p);
  return v[i] + ((v[Math.min(i + 1, v.length - 1)] - v[i]) * (p - i));
};
export const median = (v) => quantile(v, 0.5);
const mean = (v) => { const f = v.filter(Number.isFinite); return f.length ? f.reduce((a, b) => a + b, 0) / f.length : NaN; };

/** Interior angle at b (degrees). */
export function angleAt(a, b, c) {
  const u = sub(a, b), v = sub(c, b);
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / (len(u) * len(v) || 1)))) * DEG;
}

// ---------------------------------------------------------------- cleaning
const SKELETON_MID = (lm) => [mid(lm[L.lShoulder], lm[L.rShoulder]), mid(lm[L.lHip], lm[L.rHip])];

function sizePx(lm) {
  const [s, h] = SKELETON_MID(lm);
  const thigh = (dist2(lm[L.lHip], lm[L.lKnee]) + dist2(lm[L.rHip], lm[L.rKnee])) / 2;
  const shank = (dist2(lm[L.lKnee], lm[L.lAnkle]) + dist2(lm[L.rKnee], lm[L.rAnkle])) / 2;
  return (dist2(s, h) + thigh + shank) / 0.78; // trunk + thigh + shank are about 0.78 of standing height
}

/** Convert to pixels, drop implausible detections (tracker jumped to another person), fill short gaps, smooth. */
export function cleanFrames(frames, width, height) {
  const out = frames.map((f) => ({
    t: f.t,
    lm: f.lm ? f.lm.map((p) => ({ x: p.x * width, y: p.y * height, z: (p.z ?? 0) * width, v: p.v ?? 1 })) : null,
    wl: f.wl ? f.wl.map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.v ?? 1 })) : null,
  }));
  const sizes = out.map((f) => (f.lm ? sizePx(f.lm) : NaN));
  const typical = median(sizes);
  let last = null, rejected = 0;
  out.forEach((f, i) => {
    if (!f.lm) return;
    const c = mid(f.lm[L.lHip], f.lm[L.rHip]);
    const tooSmall = sizes[i] < 0.5 * typical;
    const jumped = last && f.t - last.t < 0.25 && dist2(c, last.c) > 0.8 * typical;
    if (tooSmall || jumped) { f.lm = null; f.wl = null; rejected++; return; }
    last = { t: f.t, c };
  });
  // linear interpolation over gaps up to 0.3 s
  for (let i = 0; i < out.length; i++) {
    if (out[i].lm) continue;
    let j = i;
    while (j < out.length && !out[j].lm) j++;
    const a = out[i - 1], b = out[j];
    if (a?.lm && b && b.t - a.t <= 0.34) {
      for (let k = i; k < j; k++) {
        const u = (out[k].t - a.t) / (b.t - a.t);
        const lerp = (pa, pb) => pa.map((p, n) => ({ x: p.x + (pb[n].x - p.x) * u, y: p.y + (pb[n].y - p.y) * u, z: p.z + (pb[n].z - p.z) * u, v: Math.min(p.v, pb[n].v) * 0.8 }));
        out[k] = { t: out[k].t, lm: lerp(a.lm, b.lm), wl: lerp(a.wl, b.wl), filled: true };
      }
    }
    i = j;
  }
  // zero-lag weighted moving average (offline, so no one-euro lag is needed)
  const W = [1, 2, 3, 2, 1];
  const smooth = (key) => out.map((f, i) => {
    if (!f[key]) return null;
    return f[key].map((p, n) => {
      let x = 0, y = 0, z = 0, w = 0;
      for (let k = -2; k <= 2; k++) {
        const q = out[i + k]?.[key]?.[n];
        if (!q) continue;
        const ww = W[k + 2];
        x += q.x * ww; y += q.y * ww; z += q.z * ww; w += ww;
      }
      return { x: x / w, y: y / w, z: z / w, v: p.v };
    });
  });
  const lm = smooth('lm'), wl = smooth('wl');
  return { frames: out.map((f, i) => ({ t: f.t, lm: lm[i], wl: wl[i], filled: f.filled })), rejected };
}

// ---------------------------------------------------------------- scale, camera
function scales(frames) {
  const raw = frames.map((f) => (f.lm ? sizePx(f.lm) : NaN));
  const px = raw.map((_, i) => {
    const t = frames[i].t, near = [];
    for (let j = i; j >= 0 && t - frames[j].t <= 1.5; j--) near.push(raw[j]);
    for (let j = i + 1; j < frames.length && frames[j].t - t <= 1.5; j++) near.push(raw[j]);
    return quantile(near, 0.9);
  });
  const world = quantile(frames.map((f) => {
    if (!f.wl) return NaN;
    const w = f.wl, [s, h] = SKELETON_MID(w);
    const seg = (a, b) => len(sub(w[a], w[b]));
    return (len(sub(s, h)) + (seg(L.lHip, L.lKnee) + seg(L.rHip, L.rKnee) + seg(L.lKnee, L.lAnkle) + seg(L.rKnee, L.rAnkle)) / 2) / 0.78;
  }), 0.6);
  return { px, world: world || 1.7 };
}

/** Horizontal facing direction of a body line (left point, right point), as an angle: 0 = toward camera, 180 = away. */
function facingDeg(wl, a, b) {
  const left = sub(wl[a], wl[b]); // from the player's right to the player's left
  // forward = left x up with up = (0,-1,0)
  const fx = left.z, fz = -left.x;
  return Math.atan2(fx, -fz) * DEG;
}
const meanAngle = (list) => Math.atan2(mean(list.map((a) => Math.sin(a / DEG))), mean(list.map((a) => Math.cos(a / DEG)))) * DEG;

export function cameraView(netDeg) {
  if (!Number.isFinite(netDeg)) return 'unknown';
  const a = Math.abs(netDeg);
  if (a >= 145) return 'behind';
  if (a <= 35) return 'front';
  if (a >= 65 && a <= 115) return 'side';
  return 'oblique';
}

// ---------------------------------------------------------------- swing detection
function wristSpeed(frames, scale, wrist, factor, half) {
  const n = frames.length, out = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const a = frames[Math.max(0, i - half)], b = frames[Math.min(n - 1, i + half)];
    if (!a.lm || !b.lm || !frames[i].lm) continue;
    const dt = (b.t - a.t) / factor;
    if (dt <= 0) continue;
    // relative to the hips, so running about does not count as a swing
    const ra = sub(a.lm[wrist], mid(a.lm[L.lHip], a.lm[L.rHip])), rb = sub(b.lm[wrist], mid(b.lm[L.lHip], b.lm[L.rHip]));
    const v2 = Math.hypot(rb.x - ra.x, rb.y - ra.y) / scale.px[i] / dt;
    const v3 = len(sub(b.wl[wrist], a.wl[wrist])) / scale.world / dt;
    const vis = Math.min(a.lm[wrist].v, b.lm[wrist].v);
    out[i] = Math.max(v2, 0.7 * v3) * (vis < 0.2 ? 0.5 : 1);
  }
  return out.map((v, i) => (v * 2 + (out[i - 1] ?? v) + (out[i + 1] ?? v)) / 4);
}

export function findPeaks(times, speed, { factor = 1, minGap = 0.8 } = {}) {
  const active = speed.filter((v) => v > 0);
  if (!active.length) return { peaks: [], threshold: 0 };
  const med = median(active), mad = median(active.map((v) => Math.abs(v - med))), top = quantile(active, 0.98);
  const threshold = Math.max(1.2, med + 3 * mad, 0.36 * top);
  const candidates = [];
  for (let i = 1; i < speed.length - 1; i++) if (speed[i] >= threshold && speed[i] >= speed[i - 1] && speed[i] > speed[i + 1]) candidates.push(i);
  const peaks = [];
  for (const i of candidates.sort((a, b) => speed[b] - speed[a])) {
    if (peaks.every((j) => Math.abs(times[i] - times[j]) / factor >= minGap)) peaks.push(i);
  }
  return { peaks: peaks.sort((a, b) => a - b), threshold };
}

// ---------------------------------------------------------------- per stroke
const idx = (frames, from, to) => {
  const out = [];
  for (let i = 0; i < frames.length; i++) if (frames[i].lm && frames[i].t >= from && frames[i].t <= to) out.push(i);
  return out;
};

function phases(frames, speed, c, factor) {
  const t = frames[c].t, peak = speed[c], at = (i) => frames[i].t;
  const real = (i) => (at(i) - t) / factor;
  let fwd = c;
  while (fwd > 0 && speed[fwd] > 0.25 * peak && real(fwd) > -0.6) fwd--;
  let prep = fwd;
  while (prep > 0 && frames[prep - 1].lm && real(prep) > -1.5 && (speed[prep] > 0.1 * peak || real(prep) > real(fwd) - 0.6)) prep--;
  let end = c;
  while (end < frames.length - 1 && (real(end) < 0.25 || (speed[end] > 0.3 * peak && real(end) < 0.9))) end++;
  return { prepStart: at(prep), forwardStart: at(fwd), contact: t, finishEnd: at(end) };
}

function classify(frames, c, scale, hand, factor) {
  const dom = hand === 'left' ? { s: L.lShoulder, w: L.lWrist, o: L.rShoulder, ow: L.rWrist } : { s: L.rShoulder, w: L.rWrist, o: L.lShoulder, ow: L.lWrist };
  const t = frames[c].t, win = (a, b) => idx(frames, t + a * factor, t + b * factor);
  // overhead: hitting wrist clearly above the head at the peak
  const above = quantile(win(-0.2, 0.05).map((i) => (frames[i].lm[L.nose].y - frames[i].lm[dom.w].y) / scale.px[i]), 0.9);
  if (above > 0.13) {
    const tossArm = win(-1.6, -0.2).some((i) => frames[i].lm[L.nose].y - frames[i].lm[dom.ow].y > 0.05 * scale.px[i]);
    // a serve starts with the tossing hand going down to the legs; a smash starts from the ready position
    const tossFromLow = win(-3, -0.6).some((i) => frames[i].lm[dom.ow].y > mid(frames[i].lm[L.lHip], frames[i].lm[L.rHip]).y - 0.03 * scale.px[i]);
    const serve = tossArm && tossFromLow;
    return { type: serve ? 'serve' : 'overhead', certain: serve, score: above };
  }
  // lateral position of the hitting wrist in the trunk frame: + = hitting side, - = across the body
  const lat = (i) => {
    const w = frames[i].wl, axis = sub(w[dom.s], w[dom.o]);
    axis.y = 0;
    return dot(sub(w[dom.w], mid(w[L.lShoulder], w[L.rShoulder])), axis) / (len(axis) || 1) / scale.world;
  };
  const pre = mean(win(-0.45, -0.1).map(lat)), post = mean(win(0.1, 0.45).map(lat)), at = mean(win(-0.06, 0.02).map(lat));
  const score = (Number.isFinite(pre - post) ? pre - post : 0) + (Number.isFinite(at) ? at : 0);
  const twoHands = mean(win(-0.25, 0.08).map((i) => (len(sub(frames[i].wl[dom.w], frames[i].wl[dom.ow])) / scale.world < 0.13
    && dist2(frames[i].lm[dom.w], frames[i].lm[dom.ow]) / scale.px[i] < 0.11 ? 1 : 0)));
  let type = score > 0.1 ? 'forehand' : score < -0.1 ? 'backhand' : 'groundstroke';
  if (type !== 'forehand' && twoHands > 0.7) type = 'backhand';
  return { type, certain: Math.abs(score) > 0.2, twoHanded: type === 'backhand' && twoHands > 0.7, score };
}

/** Measurements around one contact. Values are NaN when they cannot be computed. */
export function measure(frames, speed, c, type, ctx) {
  const { scale, hand, factor, netDeg } = ctx;
  const lefty = hand === 'left';
  const dom = lefty ? { s: L.lShoulder, e: L.lElbow, w: L.lWrist, oe: L.rElbow, os: L.rShoulder, ow: L.rWrist, k: [L.lHip, L.lKnee, L.lAnkle], ok: [L.rHip, L.rKnee, L.rAnkle] }
    : { s: L.rShoulder, e: L.rElbow, w: L.rWrist, oe: L.lElbow, os: L.lShoulder, ow: L.lWrist, k: [L.rHip, L.rKnee, L.rAnkle], ok: [L.lHip, L.lKnee, L.lAnkle] };
  const t = frames[c].t, win = (a, b) => idx(frames, t + a * factor, t + b * factor);
  const contactSet = win(-0.04, 0.04), before = win(-1.0, -0.05);
  const flex = (i, j) => 180 - angleAt(frames[i].wl[j[0]], frames[i].wl[j[1]], frames[i].wl[j[2]]);
  const separation = (i) => wrap(facingDeg(frames[i].wl, L.lShoulder, L.rShoulder) - facingDeg(frames[i].wl, L.lHip, L.rHip));
  const out = {};
  const overhead = type === 'serve' || type === 'overhead';

  out.separation = quantile(before.map((i) => Math.abs(separation(i))), 0.9);
  const sepAt = before.reduce((best, i) => (best < 0 || Math.abs(separation(i)) > Math.abs(separation(best)) ? i : best), -1);
  const kneeOf = (i) => (type === 'forehand' ? flex(i, dom.k) : Math.max(flex(i, dom.k), flex(i, dom.ok)));
  out.kneeLoad = quantile(before.map(kneeOf), 0.92);
  out.elbow = median(contactSet.map((i) => flex(i, [dom.s, dom.e, dom.w])));
  out.otherElbow = median(contactSet.map((i) => flex(i, [dom.os, dom.oe, dom.ow])));
  out.contactRel = median(contactSet.map((i) => {
    const m = frames[i].lm, hip = mid(m[L.lHip], m[L.rHip]), sh = mid(m[L.lShoulder], m[L.rShoulder]);
    return (hip.y - m[dom.w].y) / Math.max(1, hip.y - sh.y);
  }));
  out.contactHeight = median(contactSet.map((i) => {
    const m = frames[i].lm;
    const floor = Math.max(...win(-0.5, 0).map((j) => Math.max(frames[j].lm[L.lAnkle].y, frames[j].lm[L.rAnkle].y)));
    return (floor - m[dom.w].y) / scale.px[i] + 0.045; // ankle joint sits about 4.5 % of height above the floor
  }));
  // distance of the hand ahead of the hips, along the direction the player faces when ready (toward the net)
  out.front = median(contactSet.map((i) => {
    const w = frames[i].wl, rel = sub(w[dom.w], mid(w[L.lHip], w[L.rHip]));
    const net = { x: Math.sin(netDeg / DEG), y: 0, z: -Math.cos(netDeg / DEG) };
    return (dot(rel, net) / scale.world) * 1.8;
  }));
  out.lean = median(contactSet.map((i) => {
    const [s, h] = SKELETON_MID(frames[i].wl), d = sub(s, h);
    return Math.atan2(Math.hypot(d.x, d.z), -d.y) * DEG;
  }));
  const headSet = win(-0.1, 0.15);
  if (headSet.length > 2) {
    const pts = headSet.map((i) => frames[i].lm[L.nose]);
    const cx = mean(pts.map((p) => p.x)), cy = mean(pts.map((p) => p.y));
    out.head = Math.sqrt(mean(pts.map((p) => (p.x - cx) ** 2 + (p.y - cy) ** 2))) / scale.px[c];
  } else out.head = NaN;

  let trophyIndex = -1;
  if (overhead) {
    const set = win(-1.3, -0.15);
    const knee = (i) => (flex(i, dom.k) + flex(i, dom.ok)) / 2;
    // trophy: hitting elbow near or above shoulder line, deepest knees
    const high = set.filter((i) => frames[i].lm[dom.e].y - frames[i].lm[dom.s].y < 0.09 * scale.px[i]);
    for (const i of (high.length ? high : set)) if (trophyIndex < 0 || knee(i) > knee(trophyIndex)) trophyIndex = i;
    if (trophyIndex >= 0) {
      out.trophyKnee = Math.max(flex(trophyIndex, dom.k), flex(trophyIndex, dom.ok));
      out.trophyElbow = (frames[trophyIndex].lm[dom.s].y - frames[trophyIndex].lm[dom.e].y) / scale.px[trophyIndex];
    }
    out.kneeLoad = NaN;
  }
  const vis = median(contactSet.map((i) => Math.min(frames[i].lm[dom.w].v, frames[i].lm[dom.e].v)));
  return { values: out, visibility: vis, sepIndex: sepAt, trophyIndex };
}

/**
 * Whole analysis. opts: { width, height, hand: 'right'|'left', slowmo: 1|2|4, overrides: {peakIndex: type} }.
 * slowmo = how many times slower than life the footage is.
 */
export function analyse(rawFrames, { width, height, hand = 'right', slowmo = 1, overrides = {}, contacts = {} } = {}) {
  const factor = slowmo || 1;
  const found = rawFrames.filter((f) => f.lm).length;
  const { frames, rejected } = cleanFrames(rawFrames, width, height);
  const stats = { frames: rawFrames.length, detected: found, rejected, duration: rawFrames.length ? rawFrames.at(-1).t - rawFrames[0].t : 0 };
  if (found < Math.max(8, rawFrames.length * 0.05)) return { error: 'no-person', stats, frames, strokes: [] };
  const scale = scales(frames);
  const dom = hand === 'left' ? L.lWrist : L.rWrist;
  const speed = wristSpeed(frames, scale, dom, factor, 2);
  const times = frames.map((f) => f.t);
  const { peaks, threshold } = findPeaks(times, speed, { factor });

  // direction of the net = the way the player faces while not swinging
  const quiet = frames.filter((f) => f.wl && peaks.every((p) => Math.abs(f.t - times[p]) / factor > 0.8));
  const facing = (quiet.length >= 10 ? quiet : frames.filter((f) => f.wl)).map((f) => facingDeg(f.wl, L.lShoulder, L.rShoulder));
  const netDeg = meanAngle(facing);
  const view = cameraView(netDeg);
  const ctx = { scale, hand, factor, netDeg };

  // a fast move shortly before a serve or smash is its own wind-up, not a separate stroke
  const kinds = peaks.map((p) => overrides[p] ?? classify(frames, p, scale, hand, factor).type);
  const real = peaks.filter((p, n) => kinds[n] === 'serve' || kinds[n] === 'overhead' || !peaks.some((q, m) => (kinds[m] === 'serve' || kinds[m] === 'overhead')
    && q > p && (times[q] - times[p]) / factor < 1.8 && speed[p] < 0.75 * speed[q]));

  const strokes = real.map((peak) => {
    const auto = classify(frames, peak, scale, hand, factor);
    const type = overrides[peak] ?? auto.type;
    // overhead shots: the wrist is fastest just after the hit, so take contact where the hand is highest
    let c = peak;
    if (type === 'serve' || type === 'overhead') {
      for (const i of idx(frames, times[peak] - 0.2 * factor, times[peak] + 0.05 * factor)) if (frames[i].lm[dom].y < frames[c].lm[dom].y) c = i;
    }
    // the person can pin contact to the exact frame
    const pinned = contacts[peak];
    if (pinned != null && frames[pinned]?.lm) c = pinned;
    const m = measure(frames, speed, c, type, ctx);
    const ph = phases(frames, speed, c, factor);
    const q = (from, to) => (to - from) / factor;
    return {
      peakIndex: peak, time: times[c], type, autoType: auto.type, certain: overrides[peak] ? true : auto.certain, contactPinned: pinned != null,
      twoHanded: type === 'backhand' && (auto.twoHanded ?? false), peakSpeed: speed[peak], phases: ph,
      timing: { preparation: q(ph.prepStart, ph.forwardStart), forwardSwing: q(ph.forwardStart, ph.contact), finish: q(ph.contact, ph.finishEnd) },
      values: m.values, visibility: m.visibility, sepIndex: m.sepIndex, trophyIndex: m.trophyIndex,
    };
  });
  // a body lying nearly flat, or a hand far below the knees at "contact", is a broken pose, not a swing
  const plausible = strokes.filter((x) => !(x.values.lean > 65 || x.values.contactRel < -1.5));
  // footage that looks slowed down: there is movement, but no wrist ever gets near a normal swing speed
  const topSpeed = speed.reduce((a, b) => Math.max(a, b), 0);
  const maybeSlowMotion = factor === 1 && topSpeed > 0.7 && topSpeed < 1.9;
  return { stats, frames, strokes: plausible, speed, threshold, topSpeed, maybeSlowMotion, view, netDeg, slowmo: factor, hand };
}
