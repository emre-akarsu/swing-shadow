// Stand-in for StrokeViewer: a flat sketch with synthetic telemetry, so the interface works without the 3D scene.
const PHASES = 'ready split turn load drop swing contact extend finish recover'.split(' ');
export class StrokeViewer extends EventTarget {
  constructor(container) {
    super();
    this.isStub = true;
    this.el = container;
    this.canvas = document.createElement('canvas');
    this.canvas.dataset.stub = '1';
    this.canvas.style.cssText = 'width:100%;height:100%;display:block';
    this._t = 0; this._speed = 1; this._playing = false; this._phases = []; this._dur = 3; this._ct = 1.8;
    this.view = 'court'; this.theme = 'light'; this.lit = null;
  }
  async init() {
    this.el.appendChild(this.canvas);
    new ResizeObserver(() => this._draw()).observe(this.el);
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (this._playing) { this._t = (this._t + dt * this._speed) % this._dur; this._emit(); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  async setStroke({ motion }) {
    this._dur = motion?.duration ?? 3.2;
    this._ct = motion?.contactTime ?? this._dur * 0.57;
    const list = motion?.phases;
    this._phases = list?.length ? list.map((p) => ({ id: p.id, t: p.t })) : PHASES.map((id, i) => ({ id, t: (this._dur * i) / PHASES.length }));
    this._t = 0; this._emit(); this.dispatchEvent(new Event('loaded'));
  }
  get duration() { return this._dur; }
  get time() { return this._t; }
  get playing() { return this._playing; }
  get contactTime() { return this._ct; }
  getPhases() { return this._phases; }
  play() { this._playing = true; }
  pause() { this._playing = false; }
  toggle() { this._playing = !this._playing; }
  setTime(t) { this._t = Math.max(0, Math.min(this._dur, t)); this._emit(); }
  setSpeed(x) { this._speed = x; }
  stepFrame(d) { this.pause(); this.setTime(this._t + d / 60); }
  setView(v) { this.view = v; this._draw(); }
  resetView() { this.setView('court'); }
  setHand(h) { this.hand = h; this._draw(); }
  setGender() {}
  setOption() {}
  setTheme(t) { this.theme = t; this._draw(); }
  showAnatomy(m) { this.lit = m; this._draw(); }
  _phase() { let p = this._phases[0]?.id; for (const x of this._phases) if (this._t >= x.t - 1e-6) p = x.id; return p; }
  getTelemetry() {
    const t = this._t, u = (t - this._ct) / 0.28, g = Math.exp(-u * u), s = Math.sin((t / this._dur) * Math.PI * 2);
    return {
      t, phase: this._phase(), timeToContact: this._ct - t, headSpeed: 2 + 27 * g, pathRise: 30 * g - 6 * s,
      faceTilt: 25 * s * (1 - g) + 6 * g, wristExtension: 70 * Math.exp(-(((t - this._ct + 0.25) / 0.35) ** 2)) + 8,
      forearmPronation: 75 * Math.tanh((t - this._ct) * 5) * Math.exp(-(((t - this._ct) / 0.9) ** 2)),
      elbowFlexion: 70 - 40 * g + 15 * s, shoulderRotation: -40 * s - 10, separation: 35 * Math.exp(-(((t - this._ct + 0.3) / 0.3) ** 2)),
    };
  }
  _emit() { this._draw(); this.dispatchEvent(new CustomEvent('time', { detail: { t: this._t, phase: this._phase() } })); }
  _draw() {
    const c = this.canvas, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d'), dark = this.theme === 'dark';
    g.fillStyle = dark ? '#10231d' : '#e9e1d0'; g.fillRect(0, 0, w, h);
    g.fillStyle = dark ? '#3d2a22' : '#c9805f';
    g.beginPath(); g.moveTo(w * 0.3, h * 0.45); g.lineTo(w * 0.7, h * 0.45); g.lineTo(w * 0.96, h); g.lineTo(w * 0.04, h); g.fill();
    g.strokeStyle = '#fff9'; g.lineWidth = 2; g.stroke();
    const cx = w / 2, cy = h * 0.55, r = h * 0.22, a = -2.6 + (this._t / this._dur) * 5;
    g.strokeStyle = dark ? '#e8efe6' : '#14342b'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx, cy + r * 0.2); g.lineTo(cx - r * 0.4, cy + r * 1.1); g.moveTo(cx, cy + r * 0.2); g.lineTo(cx + r * 0.4, cy + r * 1.1);
    g.moveTo(cx, cy - r * 0.6); g.lineTo(cx + Math.cos(a) * r, cy - r * 0.3 + Math.sin(a) * r * 0.6); g.stroke();
    g.beginPath(); g.arc(cx, cy - r * 1.25, r * 0.18, 0, 7); g.stroke();
    g.fillStyle = dark ? '#9db3a9' : '#4d665d'; g.font = '12px system-ui'; g.fillText(`Sketch view (3D scene not loaded) · ${this.view}`, 12, h - 12);
  }
}
