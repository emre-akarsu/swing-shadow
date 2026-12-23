// StrokeViewer: the 3D scene of one stroke. API in docs/PLAN.md, plus the additions noted below.
//
// Additions: setTheme('light'|'dark'), showAnatomy(muscles|null), getPhases(), contactTime, view,
// speed, snapshot(), dispose(), getInfo(), setCompare(faultMotion|null), comparing, setInsets(top, bottom).
// Ideal swing demo (docs/DEMO.md): setCallouts(list|null), setFocusView(view|null, {animate}), focusView.
// Augmented reality: setAR(cfg|null), setARAnchor(anchor), getARInfo(), ar (see those methods).
// Looks: setBodyStyle('muscles' | 'mannequin'), setOutfit(colors), bodyStyle, outfit, setStyleDebug(on, offset, solid).
// Extra events: 'error' {message}, 'quality' {lite}.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadBody } from '../engine/body.js';
import { compileStroke } from '../engine/motion.js';
import { buildCourt, THEMES } from './court.js';
import { buildRacket, ghostOf } from './racket.js';
import { buildBall, buildBallPaths } from './ball.js';
import { buildTrail } from './trail.js';
import { buildHints } from './hints.js';
import { buildCallouts } from './callouts.js';
import { prepareMuscles, loadsAt } from './muscles.js';
import { analyseStroke, viewPose, compareLayout, fitDistance, FOV, VIEW_NAMES } from './cameras.js';
import { buildFaultActor, buildLabel, disposeSkeletons, COMPARE_COLORS } from './compare.js';
import { OUTFITS } from '../data/outfits.js';
import { AR_FOV, arConfig, defaultAnchor, measureStature, placeARCamera, buildShadowCoach } from './ar.js';

const STEP = 1 / 60;
const END_HOLD = 0.6;
const TWEEN = 0.55;
const FOCUS_TWEEN = 0.7;
const ANATOMY_SPOT = new THREE.Vector3(0, 0, 4.2);
const SLOW_FRAME = 1 / 24;

const vec = () => new THREE.Vector3();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (u) => u * u * (3 - 2 * u);
/** The second figure of a comparison in the mannequin look: cool colours, like its muscle tint. */
const FAULT_SKIN = '#aebfda';
const FAULT_OUTFIT = { shirt: '#5577ad', shorts: '#2d3f66', shoes: '#c4d3ec', socks: '#c4d3ec', band: '#5577ad' };

export class StrokeViewer extends EventTarget {
  constructor(container) {
    super();
    this.container = container;
    this._time = 0;
    this._speed = 1;
    this._playing = false;
    this._hold = 0;
    this._view = 'threequarter';
    this._hand = 'right';
    this._gender = 'male';
    this._lite = false;
    this._autoLite = true;
    this._theme = 'light';
    this._options = { trail: true, ball: true, muscles: false, skeletonHints: false, ghostContact: false };
    this._compiled = null;
    this._module = null;
    this._info = null;
    this._frame = null;
    this._body = null;
    this._bodyStyle = 'muscles';
    this._outfit = { ...OUTFITS[0].colors };
    this._muscles = [];
    this._loads = new Map();
    this._anatomy = null;
    this._seq = 0;
    this._cmp = null; // the fault figure, while comparing
    this._cmpDef = null;
    this._cmpSeq = 0;
    this._cmpInfo = null;
    this._cmpLayout = null;
    this._insets = { top: 0, bottom: 0 };
    this._calloutList = null;
    this._callouts = null;
    this._focus = null; // view of a key point, over the named view
    this._ar = null; // config while in augmented reality mode
    this._arAnchor = defaultAnchor();
    this._arCamera = null;
    this._arStale = false; // the normal camera has to be placed again on leaving AR
    this._coach = null;
    this._stature = null;
    this._raf = 0;
    this._last = 0;
    this._dirty = true;
    this._phase = null;
    this._perf = { n: 0, sum: 0, done: false };
    this._disposed = false;
    this._initPromise = null;
    this._still = matchMedia('(prefers-reduced-motion: reduce)');
  }

  // ------------------------------------------------------------- setup
  async init({ gender = 'male', lite, autoLite = true } = {}) {
    this._gender = gender === 'female' ? 'female' : 'male';
    this._lite = !!lite;
    this._autoLite = autoLite;
    try {
      this._buildScene();
    } catch (e) {
      this._fail(`3D view unavailable: ${e.message}`);
      return;
    }
    this._initPromise = this._reloadBody();
    await this._initPromise;
  }

  _buildScene() {
    if (this._renderer) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    const canvas = renderer.domElement;
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';
    this.container.appendChild(canvas);
    this._renderer = renderer;

    const scene = (this._scene = new THREE.Scene());
    scene.background = this._background = new THREE.Color();
    scene.fog = this._fog = new THREE.Fog(0xffffff, 34, 75);
    this._camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 160);
    this._camera.position.set(5, 4, 18);

    this._hemi = new THREE.HemisphereLight(0xffffff, 0x777777, 1.7);
    this._sun = new THREE.DirectionalLight(0xfff4e6, 1.7);
    this._sun.castShadow = true;
    this._sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this._sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 16 });
    this._sun.shadow.bias = -0.0004;
    this._sun.shadow.radius = 4;
    const fill = new THREE.DirectionalLight(0xcfe0ff, 0.55);
    fill.position.set(5, 3, -6);
    scene.add(this._hemi, this._sun, this._sun.target, fill);

    this._court = buildCourt();
    scene.add(this._court.group);

    // court = home + Ry(180) * player; a left-hander mirrors everything in court x
    this._mirror = new THREE.Group();
    this._home = new THREE.Group();
    this._home.rotation.y = Math.PI;
    this._mirror.add(this._home);
    scene.add(this._mirror);

    this._racket = buildRacket();
    this._ghost = ghostOf(this._racket);
    this._ball = buildBall();
    this._paths = buildBallPaths();
    this._trail = buildTrail();
    this._hints = buildHints();
    this._callouts = buildCallouts(this.container);
    this._props = new THREE.Group();
    this._props.add(this._racket, this._ghost, this._ball, this._paths.group, this._trail.group, this._hints.group,
      this._callouts.group);
    this._props.visible = false;
    this._home.add(this._props);

    // soft contact shadow under the figure
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    this._blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    this._blob.position.y = 0.008;
    this._blob.renderOrder = 1;
    this._blob.visible = false;
    this._home.add(this._blob);

    this._labels = { right: buildLabel('Model swing', COMPARE_COLORS.right), fault: buildLabel('Common error', COMPARE_COLORS.fault) };
    scene.add(this._labels.right, this._labels.fault);

    const controls = (this._controls = new OrbitControls(this._camera, canvas));
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.minDistance = 0.5;
    controls.maxDistance = 45;
    controls.maxPolarAngle = Math.PI * 0.497;
    controls.screenSpacePanning = true;
    controls.addEventListener('change', () => this._invalidate());
    controls.addEventListener('start', () => { this._tween = null; });

    this._anchor = vec();
    this._azimuth = 0;
    this._pose = { position: vec(), target: vec() };
    this._tween = null;

    this._resizer = new ResizeObserver(() => this._resize());
    this._resizer.observe(this.container);
    this._onVisibility = () => {
      this._last = 0;
      if (document.hidden) {
        cancelAnimationFrame(this._raf);
        this._raf = 0;
      } else this._invalidate();
    };
    document.addEventListener('visibilitychange', this._onVisibility);
    this.setTheme(this._theme);
    this._resize();
    if (this._ar) this._enterAR();
  }

  _resize() {
    if (!this._renderer) return;
    const w = Math.max(2, this.container.clientWidth), h = Math.max(2, this.container.clientHeight);
    const changed = Math.abs((w / h) / this._camera.aspect - 1) > 0.02;
    this._renderer.setSize(w, h, false);
    this._camera.aspect = w / h;
    this._applyInsets();
    if (changed) this._placeCamera(false);
    if (this._ar) this._placeAR();
    this._invalidate();
  }

  /** Pixels at the top and bottom of the picture that are covered by captions; the framing avoids them. */
  setInsets(top = 0, bottom = 0) {
    top = Math.max(0, Math.round(top));
    bottom = Math.max(0, Math.round(bottom));
    if (top === this._insets.top && bottom === this._insets.bottom) return;
    this._insets = { top, bottom };
    if (!this._renderer) return;
    this._applyInsets();
    this._placeCamera(false);
    this._invalidate();
  }

  /** Share of the picture height that is left free, never less than 0.55. */
  get _usable() {
    const h = Math.max(2, this.container.clientHeight);
    return Math.max(0.55, 1 - (this._insets.top + this._insets.bottom) / h);
  }

  _applyInsets() {
    const w = Math.max(2, this.container.clientWidth), h = Math.max(2, this.container.clientHeight);
    const { top, bottom } = this._insets;
    if (top || bottom) this._camera.setViewOffset(w, h, 0, -(top - bottom) / 2, w, h);
    else this._camera.clearViewOffset();
    this._camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------- comparison
  get comparing() { return !!this._cmp; }

  /**
   * Stand a second figure playing `faultMotion` beside the stroke, in sync with it; null removes it.
   * The motion must have the duration, phases and contact time of the stroke on show.
   */
  async setCompare(faultMotion) {
    const def = faultMotion?.motion ?? faultMotion ?? null;
    this._cmpSeq++;
    this._cmpDef = def;
    if (!def) {
      if (!this._cmp) return;
      this._dropCompare();
      this._placeHome();
      this._placeCamera(false);
      this._invalidate();
      return;
    }
    await this._initPromise;
    await this._buildCompare();
  }

  async _buildCompare() {
    const seq = this._cmpSeq, def = this._cmpDef;
    if (!def || !this._renderer || this._disposed) return;
    let body = null, actor = null;
    try {
      body = await loadBody({ gender: this._gender, lite: true });
      if (seq !== this._cmpSeq || this._disposed) {
        body.dispose();
        return;
      }
      const compiled = compileStroke(def, body.rig);
      actor = buildFaultActor(body, compiled, this._blob);
      await this._dressFault(body);
      if (seq !== this._cmpSeq || this._disposed) {
        actor.dispose();
        return;
      }
    } catch (e) {
      body?.dispose();
      this._fail(`Comparison could not be shown: ${e.message}`);
      return;
    }
    this._dropCompare();
    this._cmp = actor;
    this._mirror.add(actor.group);
    this._placeHome();
    this._placeCamera(false);
    this._invalidate();
  }

  _dropCompare() {
    this._cmp?.dispose();
    this._cmp = null;
    this._cmpInfo = null;
    this._cmpLayout = null;
    this._paths?.clip(null);
    for (const l of Object.values(this._labels ?? {})) l.visible = false;
  }

  /** Move both figures apart for the current view. The midpoint stays on the stroke's home spot. */
  _layoutCompare() {
    const c = this._compiled;
    if (this._ar) return this._arHome();
    if (!c || this._anatomy) return;
    const home = c.def.home ?? { x: 0, z: 12.2 }, side = this._side;
    this._home.position.set(home.x, 0, home.z);
    if (!this._cmp || !this._info) return;
    const layout = (this._cmpLayout = compareLayout(this._view, this._info, side));
    const d = layout.right.clone().multiplyScalar(layout.sep / 2);
    this._home.position.set(home.x + d.x, 0, home.z + d.z);
    this._cmp.group.position.set(home.x - d.x, 0, home.z - d.z);
    // one behind the other: each flight line stops short of the other figure
    if (layout.axis === 'z') {
      const n = layout.right.clone(), mid = vec().set(side * home.x, 0, home.z);
      const keep = (normal) => [new THREE.Plane(normal, 0.25 - normal.dot(mid))];
      this._paths.clip(keep(n));
      this._cmp.paths.clip(keep(n.clone().negate()));
    } else {
      this._paths.clip(null);
      this._cmp.paths.clip(null);
    }
  }

  /** Is a ball (player frame of `group`) still on its own figure's half of the pair? */
  _inLane(group, p, sign) {
    const l = this._cmpLayout;
    if (l?.axis !== 'z') return true;
    const mid = this._compiled.def.home?.z ?? 12.2;
    return (group.position.z - p.z - mid) * l.right.z * sign > -0.25;
  }

  _drawCompare() {
    const cmp = this._cmp, opt = this._options, t = this._time;
    const f = (cmp.frame = cmp.compiled.sample(t, cmp.frame));
    cmp.body.applyFrame(f);
    cmp.racket.position.copy(f.racket.pos);
    cmp.racket.quaternion.copy(f.racket.quat);
    cmp.ball.position.copy(f.ball.pos);
    cmp.ball.visible = opt.ball && f.ball.visible && this._inLane(cmp.group, f.ball.pos, -1);
    cmp.ball.scale.copy(this._ball.scale);
    cmp.paths.group.visible = this._paths.group.visible;
    cmp.trail.group.visible = opt.trail;
    cmp.trail.update(t);
    const hips = f.joints.pos[cmp.body.rig.index.get('pelvis')];
    cmp.blob.position.set(hips.x, 0.008, hips.z);
  }

  /** Put each label under its figure's feet (over the hands in the wrist view), the same size on screen. */
  _placeLabels() {
    const height = Math.max(2, this.container.clientHeight), tan = Math.tan((FOV * Math.PI) / 360);
    const put = (label, group, blob) => {
      label.visible = !!this._cmp && !this._anatomy;
      if (!label.visible) return;
      const high = this._view === 'wrist';
      label.position.set(this._side * (group.position.x - blob.position.x), high ? (this._info?.headTop ?? 1.85) + 0.06 : 0,
        group.position.z - blob.position.z);
      label.center.set(0.5, high ? 0 : 1.25);
      const h = (2 * tan * this._camera.position.distanceTo(label.position) * 28) / height;
      label.scale.set(h * 4, h, 1);
    };
    put(this._labels.right, this._home, this._blob);
    if (this._cmp) put(this._labels.fault, this._cmp.group, this._cmp.blob);
  }

  async _reloadBody() {
    const seq = (this._bodySeq = (this._bodySeq ?? 0) + 1);
    let body;
    try {
      body = await loadBody({ gender: this._gender, lite: this._lite });
    } catch (e) {
      this._fail(`Could not load the figure: ${e.message}`);
      return;
    }
    if (seq !== this._bodySeq || this._disposed) {
      body.dispose();
      return;
    }
    // measured before the figure is posed
    this._stature = measureStature(body.object3D);
    await this._dress(body);
    if (seq !== this._bodySeq || this._disposed) {
      body.dispose();
      return;
    }
    this._coach?.restore();
    if (this._body) {
      this._home.remove(this._body.object3D);
      disposeSkeletons(this._body);
      this._body.dispose();
    }
    this._body = body;
    this._home.add(body.object3D);
    this._sun.castShadow = !this._lite && !this._ar;
    if (this._ar) {
      this._ghostFigure();
      this._placeAR();
    }
    if (this._cmpDef) {
      this._cmpSeq++;
      await this._buildCompare();
      if (seq !== this._bodySeq || this._disposed) return;
    }
    if (this._module) this._apply(this._module, true);
    else this._poseStanding();
    if (this._anatomy) this.showAnatomy(this._anatomy.muscles);
    this._invalidate();
    this._emit('loaded', { id: this._compiled?.def.id ?? null, gender: this._gender, lite: this._lite });
  }

  // ------------------------------------------------------------- looks
  get bodyStyle() { return this._bodyStyle; }
  get outfit() { return { ...this._outfit }; }

  /** 'muscles' (the anatomical figure) or 'mannequin' (white figure in tennis clothes). */
  async setBodyStyle(style) {
    const next = style === 'mannequin' ? 'mannequin' : 'muscles';
    if (next === this._bodyStyle) return;
    this._bodyStyle = next;
    await this._initPromise;
    await this._restyle();
  }

  /** Clothes of the mannequin: { shirt, shorts, shoes, socks, band } as hex colours; left out ones stay. */
  setOutfit(colors = {}) {
    for (const k of Object.keys(this._outfit)) if (colors[k]) this._outfit[k] = colors[k];
    this._body?.setOutfit(this._outfit);
    this._invalidate();
  }

  /** Flat test colours on the mannequin (see engine/mannequin.js). */
  setStyleDebug(on, offset, solid) {
    this._body?.mannequin?.setDebug(on, offset, solid);
    this._invalidate();
  }

  async _dress(body) {
    body.setOutfit(this._outfit);
    try {
      // the anatomy page is about muscles
      await body.setStyle(this._anatomy ? 'muscles' : this._bodyStyle);
    } catch (e) {
      this._fail(`The mannequin could not be shown: ${e.message}`);
    }
  }

  async _dressFault(body) {
    body.setOutfit(FAULT_OUTFIT);
    try {
      await body.setStyle(this._bodyStyle);
      body.mannequin?.setSkin(FAULT_SKIN);
    } catch (e) {
      this._fail(`The mannequin could not be shown: ${e.message}`);
    }
  }

  /** Put the look in force on the figures on show. */
  async _restyle() {
    const body = this._body;
    if (!body || this._disposed) return;
    if (this._cmp) await this._dressFault(this._cmp.body);
    await this._dress(body);
    if (body !== this._body || this._disposed) return;
    if (this._ar) this._ghostFigure();
    this._moved = 2;
    this._invalidate();
  }

  _emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  _fail(message) {
    console.warn(`[viewer] ${message}`);
    this._emit('error', { message });
  }

  // ------------------------------------------------------------- stroke
  async setStroke(strokeModule) {
    const seq = ++this._seq;
    await this._initPromise;
    if (seq !== this._seq || this._disposed) return;
    if (!this._body) {
      this._module = strokeModule; // applied when the figure arrives
      return;
    }
    if (this._apply(strokeModule, false)) this._emit('loaded', { id: this._compiled.def.id });
  }

  /** The compiled stroke on show, and the rig it was compiled with (read only). */
  get compiled() { return this._compiled; }
  get rig() { return this._body?.rig ?? null; }

  /** Swap in a reshaped version of the stroke on show: keeps time, play state, camera and body. */
  updateMotion(strokeModule, time) {
    if (!this._body || !this._compiled) return false;
    if (Number.isFinite(time)) this._time = time;
    return this._apply(strokeModule, true, true);
  }

  _apply(strokeModule, keepTime, keepCamera = false) {
    let compiled, frame;
    const motion = strokeModule?.motion ?? strokeModule?.default ?? strokeModule;
    const content = strokeModule?.content ?? null;
    const id = motion?.id ?? 'unknown';
    try {
      compiled = compileStroke(motion, this._body.rig);
      const fatal = compiled.errors.filter((e) => /no keys|duration|phases missing|contactTime/.test(e));
      if (fatal.length) throw new Error(fatal.join('; '));
      if (compiled.errors.length) console.warn(`[viewer] ${id}:`, compiled.errors);
      frame = compiled.sample(compiled.contactTime);
      const probe = [frame.rootPos, frame.racket.head, frame.ball.pos, ...compiled.path(12)];
      if (probe.some((p) => !Number.isFinite(p.x + p.y + p.z))) throw new Error('motion produces invalid positions');
    } catch (e) {
      this._fail(`Stroke ${id} could not be loaded: ${e.message}`);
      return false;
    }
    const leaving = !keepTime && !!this._anatomy;
    try {
      this._module = strokeModule;
      this._compiled = compiled;
      this._frame = frame;
      this._content = content;
      this._muscles = prepareMuscles(this._body.meta, content?.muscles);
      if (!keepTime) {
        this._time = 0;
        this._hold = 0;
        this._phase = null;
      } else this._time = clamp(this._time, 0, compiled.duration);
      this._paths.set(compiled);
      const contact = compiled.sample(compiled.contactTime);
      this._trail.set(compiled.path(320), compiled.duration, contact.racket);
      this._ghost.position.copy(contact.racket.pos);
      this._ghost.quaternion.copy(contact.racket.quat);
      if (leaving) {
        this._anatomy = null;
        this._home.rotation.y = Math.PI;
        this._body.setMuscleLoads(new Map());
        this._restyle();
      }
      this._placeHome();
      this._props.visible = true;
      this._blob.visible = true;
      if (!keepTime) this._calloutList = this._focus = null; // they belong to the stroke before
      this._callouts.set(this._calloutList, compiled, this._body.rig);
    } catch (e) {
      this._fail(`Stroke ${id} could not be shown: ${e.message}`);
      return false;
    }
    if (!keepCamera) this._placeCamera(!keepTime && !!this._hasView);
    this._hasView = true;
    this._invalidate();
    return true;
  }

  get _side() {
    return this._hand === 'left' ? -1 : 1;
  }

  _placeHome() {
    this._moved = 2;
    this._mirror.scale.x = this._side;
    if (this._anatomy) {
      this._home.position.copy(ANATOMY_SPOT);
      this._mirror.scale.x = 1;
      if (this._side < 0) this._mirror.scale.x = -1;
      return;
    }
    const home = this._compiled?.def.home ?? { x: 0, z: 12.2 };
    this._home.position.set(home.x, 0, home.z);
    this._home.rotation.y = Math.PI;
    if (!this._compiled) {
      if (this._ar) this._arHome();
      return;
    }
    const side = this._side, hx = home.x, hz = home.z;
    const toCourt = (p) => p.set(side * (hx - p.x), p.y, hz - p.z);
    this._info = analyseStroke(this._compiled, this._body.rig, toCourt);
    if (this._cmp) {
      // tall enough for whichever of the two reaches higher
      const other = analyseStroke(this._cmp.compiled, this._cmp.body.rig, toCourt);
      this._info.headTop = Math.max(this._info.headTop, other.headTop);
      this._info.max.y = Math.max(this._info.max.y, other.max.y);
    }
    this._layoutCompare();
  }

  _poseStanding() {
    const meta = this._body.meta, stand = meta.poses?.stand ?? {};
    const rig = this._body.rig;
    const frame = {
      quats: rig.joints.map((j) => {
        const q = new THREE.Quaternion();
        const r = stand.rotations?.[j.name];
        if (r) q.fromArray(r);
        return q;
      }),
      rootPos: vec().fromArray(stand.rootTranslation ?? [0, 0.074, 0]),
    };
    this._body.applyFrame(frame);
  }

  // ------------------------------------------------------------- playback
  get playing() { return this._playing; }
  get time() { return this._time; }
  get duration() { return this._compiled?.duration ?? 0; }
  get contactTime() { return this._compiled?.contactTime ?? 0; }
  get speed() { return this._speed; }
  get view() { return this._view; }

  getPhases() {
    return (this._compiled?.phases ?? []).map(({ id, t }) => ({ id, t }));
  }

  play() {
    if (this._playing || !this._compiled || this._anatomy) return;
    if (!this._compiled.def.loop && this._time >= this.duration - 1e-6) this._time = 0;
    this._playing = true;
    this._hold = 0;
    this._last = 0;
    this._invalidate();
  }

  pause() {
    this._resume = false;
    if (!this._playing) return;
    this._playing = false;
    this._invalidate();
  }

  toggle() {
    if (this._playing) this.pause();
    else this.play();
  }

  setTime(t) {
    if (!this._compiled || !Number.isFinite(t)) return;
    this._time = clamp(t, 0, this.duration);
    this._hold = 0;
    this._invalidate();
  }

  setSpeed(x) {
    if (x > 0) this._speed = Math.min(4, x);
  }

  stepFrame(dir) {
    this.pause();
    this.setTime(this._time + Math.sign(dir) * STEP);
  }

  getTelemetry() {
    try {
      if (!this._compiled) return null;
      const tm = this._compiled.telemetry(this._time);
      this._probe = this._compiled.sample(this._time, this._probe);
      tm.pelvisHeight = this._probe.joints.pos[this._body.rig.index.get('pelvis')].y;
      return tm;
    } catch (e) {
      console.warn('[viewer] telemetry failed', e);
      return null;
    }
  }

  /** Small facts for a legend: peak string-centre speed of the trail colours (m/s). */
  getInfo() {
    return { maxHeadSpeed: this._trail?.maxSpeed ?? 0, lite: this._lite, gender: this._gender, hand: this._hand,
      comparing: this._cmp?.compiled.def.id ?? null,
      compareModel: this._cmp?.body.meta === undefined ? null : this._cmp.body.meta.variants.lite.files.glbMeshopt, model: this._body?.meta.files.glbMeshopt, memory: this._renderer ? { ...this._renderer.info.memory } : null };
  }

  // ------------------------------------------------------------- settings
  setView(name) {
    if (!VIEW_NAMES.includes(name)) return;
    this._focus = null;
    this._view = name;
    if (this._ar) this._arStale = true; // applied on leaving AR
    if (this._anatomy || this._ar) return;
    const axis = this._cmpLayout?.axis;
    this._layoutCompare();
    if (name === 'contact' && this._compiled) {
      this.pause();
      this.setTime(this.contactTime);
    }
    // the figures jump to their new places, so the camera cuts with them
    this._placeCamera(!this._cmp || axis === this._cmpLayout?.axis);
    this._invalidate();
  }

  /** Callouts of a key point (docs/DEMO.md) drawn over the figure and kept up with it; null clears. */
  setCallouts(list) {
    this._calloutList = list?.length ? [...list] : null;
    if (!this._renderer) return;
    this._callouts.set(this._calloutList, this._compiled, this._body?.rig);
    this._invalidate();
  }

  /** The focus view in force, or null. */
  get focusView() { return this._focus; }

  /**
   * Glide to a key point's view { azimuth, elevation, distance, focus } (player frame, docs/DEMO.md);
   * the user can then orbit and zoom. null goes back to the named view. Ignored in AR.
   */
  setFocusView(view, { animate = true } = {}) {
    if (this._ar || (!view && !this._focus)) return;
    this._focus = view ? { ...view } : null;
    if (!this._renderer) return;
    this._placeCamera(animate, true);
    this._invalidate();
  }

  resetView() {
    this._placeCamera(true);
    this._invalidate();
  }

  setHand(hand) {
    const next = hand === 'left' ? 'left' : 'right';
    if (next === this._hand) return;
    this._hand = next;
    if (!this._renderer) return;
    this._placeHome();
    this._placeCamera(true);
    this._invalidate();
  }

  async setGender(gender) {
    const next = gender === 'female' ? 'female' : 'male';
    if (next === this._gender) return;
    this._gender = next;
    if (!this._renderer) return;
    await this._initPromise;
    await (this._initPromise = this._reloadBody());
  }

  setOption(name, on) {
    if (!(name in this._options)) return;
    this._options[name] = !!on;
    if (name === 'muscles' && !on && !this._anatomy) this._body?.setMuscleLoads(new Map());
    this._invalidate();
  }

  setTheme(name) {
    this._theme = name === 'dark' ? 'dark' : 'light';
    if (!this._scene) return;
    const th = THEMES[this._theme];
    this._background.set(th.background);
    this._fog.color.set(th.background);
    this._hemi.color.set(th.sky);
    this._hemi.groundColor.set(th.bounce);
    this._hemi.intensity = th.hemi;
    this._sun.intensity = th.sun;
    this._court.setTheme(this._theme);
    this._paths.setTheme(this._theme);
    this._invalidate();
  }

  /** Standing figure on the court with the given muscle groups lit; null returns to the stroke. */
  showAnatomy(muscles) {
    if (!this._renderer || (muscles && this._ar)) return; // no anatomy figure over a camera picture
    if (!muscles) {
      if (!this._anatomy) return;
      const resume = this._resume;
      this._anatomy = null;
      this._restyle();
      this._home.rotation.y = Math.PI;
      this._placeHome();
      this._props.visible = !!this._compiled;
      this._blob.visible = !!this._compiled;
      if (!this._options.muscles) this._body?.setMuscleLoads(new Map());
      if (!this._compiled && this._body) this._poseStanding();
      this._placeCamera(false);
      if (resume) this.play();
      this._invalidate();
      return;
    }
    if (!this._anatomy) {
      const wasPlaying = this._playing;
      this.pause();
      this._resume = wasPlaying;
      this._sway = 0.66;
      this._home.rotation.y = 0.75 * Math.sin(this._sway);
    }
    this._anatomy = { muscles };
    this._body?.setStyle('muscles');
    this._placeHome();
    this._props.visible = false;
    this._blob.visible = true;
    this._blob.position.set(0, 0.008, 0);
    if (this._body) {
      this._poseStanding();
      const prepared = prepareMuscles(this._body.meta, muscles);
      const loads = new Map();
      for (const m of prepared) for (const id of m.ids) loads.set(id, 1);
      this._body.setMuscleLoads(loads);
    }
    this._sun.position.copy(ANATOMY_SPOT).add({ x: -2.5, y: 6, z: 3 });
    this._sun.target.position.copy(ANATOMY_SPOT);
    this._placeCamera(false);
    this._invalidate();
  }

  snapshot() {
    if (!this._renderer) return '';
    if (this._dirty) this._draw();
    this._renderer.render(this._scene, this._activeCamera);
    return this._renderer.domElement.toDataURL('image/png');
  }

  dispose() {
    this._disposed = true;
    this._playing = false;
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    if (!this._renderer) return;
    this._cmpSeq++;
    this._cmpDef = null;
    this._dropCompare();
    this._callouts.dispose();
    if (this._ar) this.container.style.background = this._containerBackground;
    this._ar = null;
    this._coach?.dispose();
    this._coach = null;
    this._resizer.disconnect();
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._controls.dispose();
    this._body?.dispose();
    this._paths.dispose();
    this._trail.dispose();
    this._hints.dispose();
    this._scene.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) {
        m?.map?.dispose();
        m?.dispose();
      }
    });
    this._renderer.dispose();
    this._renderer.domElement.remove();
    this._renderer = null;
  }

  // ------------------------------------------------------------- augmented reality
  /** The AR config in force, or null. */
  get ar() { return this._ar ? { ...this._ar } : null; }

  /**
   * Draw only the player (and racket) on a transparent canvas, to be laid over a camera picture.
   * cfg: { ghost = true, opacity = 0.55, color = '#39d0ff', racket = true, ball = false, trail = false };
   * null or false returns to the normal scene. A new cfg while on replaces the old one and keeps the anchor.
   */
  setAR(cfg) {
    const next = cfg ? arConfig(cfg) : null, was = this._ar;
    if (!next && !was) return;
    if (next && this._focus) {
      this._focus = this._tween = null;
      this._arStale = true;
    }
    if (next && !was) this._arAnchor = defaultAnchor();
    if (!this._renderer) {
      this._ar = next;
      return;
    }
    if (!next) this._leaveAR();
    else {
      if (!was && this._anatomy) this.showAnatomy(null);
      this._ar = next;
      if (!was) this._enterAR();
      else {
        this._ghostFigure();
        this._racket.visible = next.racket;
      }
    }
    this._invalidate();
  }

  /**
   * Where the figure stands in the picture; AR mode only, cheap enough for every frame.
   * x, y: home point on the ground, 0..1 from the top left. height: standing figure as a share of the
   * picture height. facing: the way the player faces as seen in the picture, degrees (0 to the camera,
   * 180 away, 90 to the right edge). elevation: camera angle above level. mirror: flip for a selfie
   * camera (x and facing are those of the flipped picture). Left out values keep their last setting.
   */
  setARAnchor({ x, y, height, facing, elevation, mirror } = {}) {
    if (!this._ar) return;
    const a = this._arAnchor;
    if (Number.isFinite(x)) a.x = x;
    if (Number.isFinite(y)) a.y = y;
    if (height > 0) a.height = height;
    if (Number.isFinite(facing)) a.facing = facing;
    if (Number.isFinite(elevation)) a.elevation = clamp(elevation, -60, 85);
    if (mirror !== undefined) a.mirror = !!mirror;
    if (!this._renderer) return;
    this._arHome();
    this._placeAR();
    this._invalidate();
  }

  /** stature: standing height in metres (null until the figure has loaded); fov and the anchor in use. */
  getARInfo() {
    return { stature: this._stature, fov: AR_FOV, anchor: this._ar ? { ...this._arAnchor } : null };
  }

  get _activeCamera() {
    return this._ar ? this._arCamera : this._camera;
  }

  _enterAR() {
    this._arCamera ??= new THREE.PerspectiveCamera(AR_FOV, 1, 0.1, 160);
    this._coach ??= buildShadowCoach();
    this._containerBackground = this.container.style.background;
    this.container.style.background = 'transparent';
    this._scene.background = null;
    this._scene.fog = null;
    this._renderer.setClearColor(0x000000, 0);
    this._court.group.visible = false;
    this._controls.enabled = false;
    this._sun.castShadow = false;
    this._blob.visible = false;
    this._racket.visible = this._ar.racket;
    this._arHome();
    this._ghostFigure();
    this._placeAR();
  }

  _leaveAR() {
    this._ar = null;
    this._coach.restore();
    this._body?.mannequin?.setOpacity(1);
    this.container.style.background = this._containerBackground;
    this._scene.background = this._background;
    this._scene.fog = this._fog;
    this._renderer.setClearAlpha(1);
    this._court.group.visible = true;
    this._controls.enabled = true;
    this._sun.castShadow = !this._lite;
    this._blob.visible = !!this._compiled;
    this._racket.visible = true;
    this._placeHome();
    // otherwise the camera is still where it was left, user orbit and all
    if (this._arStale) this._placeCamera(false);
    this._arStale = false;
    this._last = 0;
  }

  _ghostFigure() {
    const ar = this._ar;
    const mannequin = this._bodyStyle === 'mannequin' ? this._body?.mannequin : null;
    this._body?.mannequin?.setOpacity(mannequin && ar.ghost ? ar.opacity : 1);
    // the mannequin keeps its own colours (and so does the racket); only the strength applies
    if (!ar.ghost || mannequin) return this._coach.restore();
    this._coach.style(ar);
    const roots = this._body ? [this._body.object3D] : [];
    if (ar.racket) roots.push(this._racket);
    this._coach.apply(roots, ar.parts);
  }

  /** The player frame is the world in AR; a left-hander and a selfie picture each mirror it. */
  _arHome() {
    this._moved = 2;
    this._mirror.scale.x = this._side * (this._arAnchor.mirror ? -1 : 1);
    this._home.position.set(0, 0, 0);
    this._home.rotation.y = 0;
    this._blob.visible = false;
  }

  _placeAR() {
    const cam = this._arCamera, a = this._arAnchor;
    cam.aspect = this._camera.aspect;
    placeARCamera(cam, a, this._stature ?? 1.75);
    // the key light follows the camera round, a little to its left
    const az = -a.facing * (Math.PI / 180) - 0.6;
    this._sun.position.set(3 * Math.sin(az), 6, 3 * Math.cos(az));
    this._sun.target.position.set(0, 0, 0);
  }

  /** What differs from the normal picture, applied on every draw. */
  _drawAR(f) {
    const ar = this._ar, opt = this._options;
    this._ball.visible = ar.ball && f.ball.visible;
    this._ball.scale.setScalar(1);
    this._paths.group.visible = false;
    this._trail.group.visible = ar.trail;
    this._ghost.visible = false;
    this._blob.visible = false;
    this._hints.group.visible = !ar.ghost && opt.skeletonHints;
  }

  // ------------------------------------------------------------- camera
  _desired() {
    const aspect = this._camera.aspect;
    if (this._anatomy || !this._info) {
      const target = this._pose.target.copy(ANATOMY_SPOT).setY(0.92);
      if (!this._anatomy) target.set(0, 0.9, 12);
      this._pose.position.set(0, 0.08, 1).normalize().multiplyScalar(fitDistance(1.3, 2.15, aspect)).add(target);
      return this._pose;
    }
    const pose = this._focus ? this._focusPose()
      : viewPose(this._view, this._info, this._time, aspect, this._side, this._pose, this._cmp ? this._cmpLayout?.sep : 0);
    if (this._usable < 1) pose.position.sub(pose.target).divideScalar(this._usable).add(pose.target);
    return pose;
  }

  /** Camera pose of the focus view at the time on show. The player frame is turned (and mirrored) into the court. */
  _focusPose() {
    const { azimuth = 0, elevation = 10, distance = 3, focus = 'body' } = this._focus;
    const { position, target } = this._pose;
    const side = this._side, home = this._home.position;
    if (Array.isArray(focus)) target.fromArray(focus);
    else {
      const f = (this._focusFrame = this._compiled.sample(this._time, this._focusFrame));
      const joint = (name) => f.joints.pos[this._body.rig.index.get(name)];
      if (focus === 'racket.head' || focus === 'racket.tip') target.copy(f.racket[focus.slice(7)]);
      else if (focus !== 'body' && joint(focus)) target.copy(joint(focus));
      else {
        target.copy(joint('pelvis'));
        target.y += 0.2;
      }
    }
    target.set(side * (home.x - target.x), target.y, home.z - target.z);
    const az = (azimuth * Math.PI) / 180, el = (elevation * Math.PI) / 180;
    // a tall, narrow picture steps back so that the figure still fits across it
    const back = clamp(0.8 / Math.max(0.2, this._camera.aspect), 1, 1.6);
    position.set(-side * Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
      .multiplyScalar(distance * back).add(target);
    return this._pose;
  }

  _placeCamera(animate, orbit = false) {
    if (!this._controls) return;
    if (this._ar) {
      this._arStale = true;
      return;
    }
    const d = this._desired();
    this._anchor.copy(d.target);
    this._azimuth = Math.atan2(d.position.x - d.target.x, d.position.z - d.target.z);
    // flush any orbit momentum left over from the user
    this._controls.enableDamping = false;
    this._controls.update();
    this._controls.enableDamping = true;
    if (animate) {
      this._tween = {
        start: performance.now(),
        orbit, // swing round the target rather than cut through the figure
        position: this._camera.position.clone(),
        target: this._controls.target.clone(),
      };
    } else {
      this._tween = null;
      this._camera.position.copy(d.position);
      this._controls.target.copy(d.target);
      this._camera.lookAt(d.target);
    }
    this._last = 0;
  }

  _updateCamera() {
    const d = this._desired();
    if (this._tween) {
      const tw = this._tween;
      // wall clock, so that a transition takes the same time on a slow device
      const done = clamp((performance.now() - tw.start) / ((tw.orbit ? FOCUS_TWEEN : TWEEN) * 1000), 0, 1);
      const u = ease(done);
      this._controls.target.lerpVectors(tw.target, d.target, u);
      if (tw.orbit) {
        const a = new THREE.Spherical().setFromVector3(tw.position.clone().sub(tw.target));
        const b = new THREE.Spherical().setFromVector3(d.position.clone().sub(d.target));
        const turn = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta));
        a.set(a.radius + (b.radius - a.radius) * u, a.phi + (b.phi - a.phi) * u, a.theta + turn * u);
        this._camera.position.setFromSpherical(a).add(this._controls.target);
      } else this._camera.position.lerpVectors(tw.position, d.position, u);
      this._camera.lookAt(this._controls.target);
      this._anchor.copy(d.target);
      this._azimuth = Math.atan2(d.position.x - d.target.x, d.position.z - d.target.z);
      if (done >= 1) this._tween = null;
      return true;
    }
    // follow: shift camera and orbit centre together, keeping whatever the user has orbited to
    const delta = d.target.clone().sub(this._anchor);
    this._anchor.copy(d.target);
    this._camera.position.add(delta);
    this._controls.target.add(delta);
    // the wrist camera also swings round the hand; turn by the change only, so a user orbit survives
    const az = Math.atan2(d.position.x - d.target.x, d.position.z - d.target.z);
    const turn = Math.atan2(Math.sin(az - this._azimuth), Math.cos(az - this._azimuth));
    this._azimuth = az;
    if (this._view === 'wrist' && !this._anatomy && !this._focus && Math.abs(turn) > 1e-6) {
      this._camera.position.sub(this._controls.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn).add(this._controls.target);
    }
    return this._controls.update();
  }

  // ------------------------------------------------------------- loop
  _invalidate() {
    this._dirty = true;
    if (!this._raf && !this._disposed && this._renderer && !document.hidden) {
      this._raf = requestAnimationFrame((now) => this._tick(now));
    }
  }

  _advance(dt) {
    const c = this._compiled;
    if (this._hold > 0) {
      this._hold -= dt;
      if (this._hold <= 0) this._time = 0;
      return;
    }
    const t = this._time + dt * this._speed;
    if (t < c.duration) this._time = t;
    else if (c.def.loop) this._time = t % c.duration;
    else {
      this._time = c.duration;
      this._hold = END_HOLD;
    }
  }

  _tick(now) {
    this._raf = 0;
    if (this._disposed) return;
    const raw = this._last ? (now - this._last) / 1000 : 0;
    this._last = now;
    const dt = Math.min(0.25, raw); // real time even at a few frames per second
    try {
      if (this._playing && this._compiled && !this._anatomy) {
        this._advance(dt);
        this._dirty = true;
        this._watchPerformance(raw);
      }
      const sway = this._anatomy && !this._still.matches;
      if (sway) {
        this._sway += dt * 0.35;
        this._home.rotation.y = 0.75 * Math.sin(this._sway);
        this._dirty = true;
      }
      const moved = !this._ar && this._updateCamera();
      if (this._dirty || moved) {
        this._dirty = false;
        this._draw();
      }
      if (this._playing || sway || this._tween || moved) {
        if (!this._raf && !document.hidden) this._raf = requestAnimationFrame((n) => this._tick(n));
      } else if (!this._raf) this._last = 0;
    } catch (e) {
      this._playing = false;
      this._fail(`Rendering stopped: ${e.message}`);
    }
  }

  _draw() {
    const c = this._compiled, body = this._body;
    let phase = this._phase;
    if (c && body && !this._anatomy) {
      const f = c.sample(this._time, this._frame);
      const opt = this._options;
      body.applyFrame(f);
      this._racket.position.copy(f.racket.pos);
      this._racket.quaternion.copy(f.racket.quat);
      this._ball.position.copy(f.ball.pos);
      this._ball.visible = opt.ball && f.ball.visible;
      // keep the ball readable from far away
      const far = this._camera.position.distanceTo(this._controls.target);
      this._ball.scale.setScalar(clamp(far / 8, 1, 1.9));
      this._ball.rotation.x = this._time * (this._time > c.contactTime ? 22 : -14);
      this._paths.group.visible = opt.ball && this._view !== 'wrist';
      this._trail.group.visible = opt.trail;
      this._trail.update(this._time);
      this._ghost.visible = opt.ghostContact;
      this._hints.group.visible = opt.skeletonHints;
      if (opt.skeletonHints) this._hints.update(f, body.rig);
      if (opt.muscles && !this._ar?.ghost) {
        body.setMuscleLoads(loadsAt(this._muscles, c.phases, c.duration, c.def.loop, this._time, this._loads));
      }
      const hips = f.joints.pos[body.rig.index.get('pelvis')];
      this._blob.position.set(hips.x, 0.008, hips.z);
      this._callouts.group.visible = !this._ar;
      if (!this._ar) this._callouts.update(f, this._camera, this.container.clientHeight);
      if (this._ar) this._drawAR(f);
      else if (this._cmp) {
        this._ball.visible &&= this._inLane(this._home, f.ball.pos, 1);
        this._drawCompare();
      }
      // the shadow map covers a small area that travels with the player
      const at = this._cmp ? c.def.home ?? this._home.position : this._home.position;
      const x = this._side * (at.x - hips.x), z = at.z - hips.z;
      if (!this._ar) {
        this._sun.position.set(x - 2.5, 6, z + 2.5);
        this._sun.target.position.set(x, 0, z);
      }
      phase = f.phase;
    }
    if (this._cmp) this._cmp.group.visible = !this._anatomy && !this._ar;
    if (this._ar) {
      this._labels.right.visible = this._labels.fault.visible = false;
    } else {
      this._placeLabels();
      const net = this._court.net;
      if (net) net.visible = this._anatomy || this._view === 'court' || this._camera.position.z * this._controls.target.z > 0;
    }
    // The figure's home has just moved (into or out of AR, mirror, hand). The body's bones lag one draw behind
    // the racket then, which showed the racket away from the hand while paused, so draw once more.
    if (this._moved) this._scene.updateMatrixWorld(true);
    this._renderer.render(this._scene, this._activeCamera);
    if (this._moved && --this._moved > 0) this._invalidate();
    if (c && body && !this._anatomy && !this._ar) {
      const { clientWidth: w, clientHeight: h } = this.container;
      this._callouts.place(this._camera, w, h, this._insets);
    } else this._callouts.hide();
    if (c && !this._anatomy) {
      if (phase !== this._phase) {
        this._phase = phase;
        this._emit('phase', { t: this._time, phase });
      }
      this._emit('time', { t: this._time, phase });
    }
  }

  // Swap to the light model once if playback is slow on this device.
  _watchPerformance(dt) {
    const p = this._perf;
    if (p.done || !this._autoLite || this._lite || !(dt > 0) || dt > 0.5) return;
    if (++p.n <= 10) return;
    p.sum += dt;
    if (p.n >= 70 || p.sum > 4) {
      p.done = true;
      if (p.sum / (p.n - 10) > SLOW_FRAME) {
        this._lite = true;
        this._initPromise = this._reloadBody();
        this._emit('quality', { lite: true });
      }
    }
  }
}
