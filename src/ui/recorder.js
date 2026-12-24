// Records the live camera picture of a drill with MediaRecorder. Video only: no audio track is ever requested
// or recorded. No DOM and no storage here; the caller gets the chunks and keeps them (profile/clips.js).

export const MIME_TYPES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
export const LIMITS = { seconds: 600, bytes: 250e6 };
const BITRATE = 2_500_000;
const CHUNK_MS = 2000;

/** The first type this browser can record, or null when it cannot record at all. */
export function recordingType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaStream === 'undefined') return null;
  try { return MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null; } catch { return null; }
}

/**
 * Start recording the video of `stream`. Throws when the browser refuses.
 * onChunk(blob, n) for every piece; onStop(info) once, with info = { reason, seconds, bytes }.
 * Reasons: 'stopped' (or what stop() was given), 'time', 'size', 'ended', 'error'.
 */
export function startRecording(stream, { limits = LIMITS, onChunk, onStop } = {}) {
  const type = recordingType();
  const picture = new MediaStream(stream.getVideoTracks());
  // a key frame with every piece, or an MP4 recorder may hold data back for many seconds
  const media = new MediaRecorder(picture, { mimeType: type, videoBitsPerSecond: BITRATE, videoKeyFrameIntervalDuration: CHUNK_MS });
  const began = performance.now();
  const pauses = []; // [from, to] in performance.now() time; `to` is null while paused
  let bytes = 0, chunks = 0, why = null, endedAt = null, timer = 0, fallback = 0, settle;
  const done = new Promise((resolve) => { settle = resolve; });

  const pausedBefore = (ms) => pauses.reduce((n, [a, b]) => n + Math.max(0, Math.min(ms, b ?? ms) - a), 0);
  /** Seconds into the clip of a performance.now() time (negative before the clip began). */
  const timeAt = (ms) => (ms - began - pausedBefore(ms)) / 1000;
  const seconds = () => Math.max(0, timeAt(endedAt ?? performance.now()));

  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    clearTimeout(fallback);
    endedAt ??= performance.now();
    const info = { reason: why ?? 'ended', seconds: seconds(), bytes };
    onStop?.(info);
    settle(info);
  }
  function stop(reason = 'stopped') {
    if (why === null) {
      why = reason;
      endedAt = performance.now();
      clearInterval(timer);
      try { if (media.state !== 'inactive') media.stop(); } catch { /* already stopped */ }
      // some browsers say nothing when the camera has gone
      fallback = setTimeout(finish, 3000);
    }
    return done;
  }

  media.ondataavailable = (e) => {
    const size = e.data?.size ?? 0;
    if (!size || finished) return;
    bytes += size;
    onChunk?.(e.data, chunks++);
    // stop before the next piece would pass the limit
    if (why === null && bytes + size > limits.bytes) stop('size');
  };
  media.onstop = () => { endedAt ??= performance.now(); finish(); };
  media.onerror = () => stop('error');
  media.start(CHUNK_MS);
  timer = setInterval(() => { if (seconds() >= limits.seconds) stop('time'); }, 250);

  return {
    mime: media.mimeType || type,
    timeAt,
    get seconds() { return seconds(); },
    get bytes() { return bytes; },
    get paused() { return pauses.at(-1)?.[1] === null; },
    pause() {
      if (why !== null || media.state !== 'recording') return;
      try { media.pause(); pauses.push([performance.now(), null]); } catch { /* keeps recording */ }
    },
    resume() {
      if (why !== null || media.state !== 'paused') return;
      try { media.resume(); pauses.at(-1)[1] = performance.now(); } catch { /* stays paused */ }
    },
    stop,
  };
}
