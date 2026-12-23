// Monotone cubic (PCHIP, Fritsch-Carlson) interpolation of one scalar track with non-uniform key times.
// Before the first and after the last key the value holds; end slopes are zero, so entering and leaving a
// hold is smooth. Equal neighbouring values stay exactly flat and nothing overshoots.
export class Track {
  constructor(times, values) {
    const n = times.length;
    this.t = times;
    this.v = values;
    const m = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const h0 = times[i] - times[i - 1], h1 = times[i + 1] - times[i];
      const d0 = (values[i] - values[i - 1]) / h0, d1 = (values[i + 1] - values[i]) / h1;
      if (d0 * d1 <= 0) continue;
      const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
      m[i] = (w0 + w1) / (w0 / d0 + w1 / d1);
    }
    this.m = m;
  }

  sample(x) {
    const { t, v, m } = this;
    const n = t.length;
    if (x <= t[0]) return v[0];
    if (x >= t[n - 1]) return v[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (t[mid] <= x) lo = mid; else hi = mid;
    }
    const h = t[hi] - t[lo];
    const s = (x - t[lo]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v[lo] + (s3 - 2 * s2 + s) * h * m[lo]
      + (-2 * s3 + 3 * s2) * v[hi] + (s3 - s2) * h * m[hi];
  }
}
