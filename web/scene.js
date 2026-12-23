import * as THREE from "/static/vendor/three.module.min.js";

/**
 * Air de Noël — Dual 3D Particle Christmas Tree Engines (Couture Ribbon + Pearl + Stardust)
 *   - "ribbon"   (Default · Style A): Flowing helical champagne & moonlight-silver light-stream ribbons
 *   - "stardust" (Style B):           Shimmering pinpoint stardust & smoky gossamer mist cone
 *
 * Architecture:
 *   - _BackdropController   owns backdrop texture caching, cover math, and exposure independently of trees
 *   - _TreeOrbitController  owns pointer drag rotation, wheel/pinch zoom, and dblclick reset (trees only)
 *   - Both tree engines render strictly into a shared HalfFloat RGBA target (RGB = light, A = transmittance)
 *   - A single unified composite pass combines the shared backdrop with the active tree using identical
 *     UV cover math so background size and color match 100% across tree styles.
 *
 * All top-level helpers use a `_` prefix so standalone offline HTML IIFE concatenation never collides
 * with sibling ES modules.
 */

const _ADDITIVE_BLEND = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendEquationAlpha: THREE.AddEquation,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};

const _VELVET_BLEND = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquationAlpha: THREE.AddEquation,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

const _clampRange = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);

const _SCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

const _COMPOSITE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uTreeMap, uRoomMap;
uniform vec2 uCover;
uniform float uExposure, uScatter, uToneMode;
void main() {
  vec2 p = vUv - .5;
  vec3 c = texture2D(uRoomMap, .5 + p * uCover).rgb;
  // Set backdrop luminance to 0.25x for rich night contrast behind the luminous tree
  vec3 bgLinear = c * (0.25 * uExposure) * (1. - .55 * uScatter);

  vec4 treeSample = texture2D(uTreeMap, vUv);
  vec3 hdr = max(vec3(0.), treeSample.rgb);
  float transmittance = clamp(treeSample.a, 0., 1.);
  vec3 baseBg = bgLinear * transmittance;

  vec3 outLinear;
  if (uToneMode < .5) {
    vec3 x = max(vec3(0.), baseBg + hdr);
    vec3 shoulder = max(vec3(0.), x - .58);
    outLinear = min(x, vec3(.58)) + .42 * (1. - exp(-shoulder / .42));
  } else {
    outLinear = 1. - (1. - min(baseBg, vec3(1.))) * exp(-hdr);
  }
  gl_FragColor = vec4(outLinear, 1.);
  #include <colorspace_fragment>
}`;

class _BackdropController {
  constructor(initialUrl) {
    this.disposed = false;
    this.currentUrl = "";
    this.aspect = 1;
    this.cover = new THREE.Vector2(1, 1);
    this.exposure = 0;
    this.loading = new Set();
    this.loader = new THREE.TextureLoader();
    this.textureCache = new Map();
    const emptyData = new Uint8Array([0, 0, 0, 255]);
    this.fallbackTexture = new THREE.DataTexture(emptyData, 1, 1, THREE.RGBAFormat);
    this.fallbackTexture.colorSpace = THREE.SRGBColorSpace;
    this.fallbackTexture.needsUpdate = true;
    this.activeTexture = this.fallbackTexture;
    this.hasTexture = false;
    if (initialUrl) this.setBackdrop(initialUrl);
  }

  setAspect(aspect) {
    if (!Number.isFinite(aspect) || aspect <= 0) return;
    this.aspect = aspect;
    this.updateCover();
  }

  updateCover() {
    const image = this.hasTexture ? this.activeTexture?.image : null;
    if (!image || !image.width || !image.height) {
      this.cover.set(1, 1);
      return;
    }
    const ratio = (this.aspect * image.height) / Math.max(1, image.width);
    this.cover.set(Math.min(1, ratio), Math.min(1, 1 / Math.max(0.0001, ratio)));
  }

  setBackdrop(url) {
    if (this.disposed || !url || typeof url !== "string") return;
    this.currentUrl = url;
    const cached = this.textureCache.get(url);
    if (cached) {
      this.activate(cached);
      console.info("[AirDeNoel:Backdrop] Backdrop ready (cached):", url.slice(0, 100));
    } else {
      this.preload(url);
    }
  }

  activate(texture) {
    this.activeTexture = texture;
    this.hasTexture = true;
    this.updateCover();
  }

  preload(url) {
    if (this.disposed || this.textureCache.has(url) || this.loading.has(url)) return;
    this.loading.add(url);
    this.loader.load(
      url,
      (texture) => {
        this.loading.delete(url);
        if (this.disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        this.textureCache.set(url, texture);
        if (this.currentUrl !== url) return;
        this.activate(texture);
        console.info("[AirDeNoel:Backdrop] Backdrop ready:", url.slice(0, 100));
      },
      undefined,
      () => {
        this.loading.delete(url);
        console.warn("[AirDeNoel:Backdrop] 背景纹理加载失败:", url.slice(0, 100));
      }
    );
  }

  update(dt) {
    if (this.hasTexture && this.exposure < 1) {
      this.exposure += (1 - this.exposure) * (1 - Math.exp(-dt * 4.5));
      if (this.exposure > 0.998) this.exposure = 1;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.loading.clear();
    for (const tex of this.textureCache.values()) {
      tex.dispose();
    }
    this.textureCache.clear();
    this.fallbackTexture.dispose();
    this.activeTexture = null;
    this.hasTexture = false;
  }
}

class _TreeOrbitController {
  constructor(canvas) {
    this.canvas = canvas;
    this.disposed = false;
    this.pointers = new Map();
    this.prevPinchDist = 0;
    this.prevPinchMid = null;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.targetZoom = 1;
    this.yaw = 0;
    this.pitch = 0;
    this.zoom = 1;

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onWheel = this.onWheel.bind(this);
    this.onDblClick = this.onDblClick.bind(this);
    this.onWindowBlur = this.onWindowBlur.bind(this);

    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("dblclick", this.onDblClick);
    window.addEventListener("blur", this.onWindowBlur);
  }

  _spanPx() {
    return Math.max(320, Math.min(this.canvas.clientWidth || 800, this.canvas.clientHeight || 800));
  }

  _getPinchMetrics() {
    const it = this.pointers.values();
    const a = it.next().value;
    const b = it.next().value;
    if (!a || !b) return null;
    return {
      dist: Math.hypot(b.x - a.x, b.y - a.y),
      midX: (a.x + b.x) * 0.5,
      midY: (a.y + b.y) * 0.5,
    };
  }

  _applyDragDelta(dx, dy) {
    const spanPx = this._spanPx();
    this.targetYaw -= dx * ((2.2 * Math.PI) / spanPx);
    this.targetPitch = _clampRange(this.targetPitch + dy * ((1.45 * Math.PI) / spanPx), -0.62, 0.82);
  }

  _clearAllPointers() {
    this.pointers.clear();
    this.prevPinchDist = 0;
    this.prevPinchMid = null;
    this.canvas.classList.remove("is-dragging");
  }

  onPointerDown(e) {
    if (this.disposed) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events may not support pointer capture
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.canvas.classList.add("is-dragging");
    if (this.pointers.size === 2) {
      const m = this._getPinchMetrics();
      this.prevPinchDist = m ? m.dist : 0;
      this.prevPinchMid = m ? { x: m.midX, y: m.midY } : null;
    } else if (this.pointers.size > 2) {
      this.prevPinchDist = 0;
      this.prevPinchMid = null;
    }
  }

  onPointerMove(e) {
    if (this.disposed || !this.pointers.has(e.pointerId)) return;
    const prev = this.pointers.get(e.pointerId);
    const next = { x: e.clientX, y: e.clientY };
    this.pointers.set(e.pointerId, next);

    if (this.pointers.size >= 2) {
      const m = this._getPinchMetrics();
      if (m) {
        if (this.prevPinchDist > 4 && m.dist > 4) {
          const ratio = _clampRange(m.dist / this.prevPinchDist, 0.65, 1.5);
          this.targetZoom = _clampRange(this.targetZoom * ratio, 0.55, 2.35);
        }
        if (this.prevPinchMid) {
          this._applyDragDelta(m.midX - this.prevPinchMid.x, m.midY - this.prevPinchMid.y);
        }
        this.prevPinchDist = m.dist;
        this.prevPinchMid = { x: m.midX, y: m.midY };
      }
      return;
    }

    this._applyDragDelta(next.x - prev.x, next.y - prev.y);
  }

  onPointerUp(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors when capture was not active
    }
    if (this.pointers.size === 0) {
      this.prevPinchDist = 0;
      this.prevPinchMid = null;
      this.canvas.classList.remove("is-dragging");
    } else if (this.pointers.size === 1) {
      this.prevPinchDist = 0;
      this.prevPinchMid = null;
    } else {
      const m = this._getPinchMetrics();
      this.prevPinchDist = m ? m.dist : 0;
      this.prevPinchMid = m ? { x: m.midX, y: m.midY } : null;
    }
  }

  onWheel(e) {
    if (this.disposed) return;
    e.preventDefault();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= 100;
    const speed = e.ctrlKey ? 0.0085 : 0.0016;
    const step = _clampRange(dy * speed, -0.35, 0.35);
    this.targetZoom = _clampRange(this.targetZoom * Math.exp(-step), 0.55, 2.35);
  }

  onDblClick() {
    if (this.disposed) return;
    this.resetView();
  }

  onWindowBlur() {
    this._clearAllPointers();
  }

  resetView() {
    const tau = Math.PI * 2;
    this.targetYaw = Math.round(this.targetYaw / tau) * tau;
    this.targetPitch = 0;
    this.targetZoom = 1;
    console.info("[AirDeNoel:Orbit] View reset to default");
  }

  update(dt) {
    const alpha = 1 - Math.exp(-dt * 14);
    this.yaw += (this.targetYaw - this.yaw) * alpha;
    this.pitch += (this.targetPitch - this.pitch) * alpha;
    this.zoom += (this.targetZoom - this.zoom) * alpha;
    return this;
  }

  getState() {
    return {
      yaw: this.yaw,
      pitch: this.pitch,
      zoom: this.zoom,
      targetYaw: this.targetYaw,
      targetPitch: this.targetPitch,
      targetZoom: this.targetZoom,
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this._clearAllPointers();
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("dblclick", this.onDblClick);
    window.removeEventListener("blur", this.onWindowBlur);
  }
}

const _createRibbonTreeEngine = () => {
  const { sin, cos, sqrt, min, max, abs, PI } = Math;
  const TAU = 2 * PI, floorY = -2.81, tip = 2.89;
  const TARGET_Y = 0.09;
  const BASE_DIST = Math.hypot(1.66 - TARGET_Y, 14);
  const BASE_PITCH = Math.atan2(1.66 - TARGET_Y, 14);
  const clamp = (x, high = 1) => Number.isFinite(x) ? min(high, max(0, x)) : 0;
  const mix = (a, b, t) => a + (b - a) * t;
  const polar = (a, r, y) => [r * sin(a), y, r * cos(a)];
  const cone = (h, a, rho) => polar(a, 1.94 * (1 - h) * rho, mix(floorY, tip, h));
  const sag = t => (Math.cosh(1) - Math.cosh(2 * t - 1)) / (Math.cosh(1) - 1);
  const gold = 0xffdb91, ivory = 0xfff5d6, silver = 0xdceeff, ice = 0xdfeef5;
  const BASE = 8;
  const DUST = 0, MIST = 1, BOKEH = 2, PEARL = 3, GLINT = 4, CROWN = 5, FLAKE = 6, RISE = 7, ONYX = 8;

  function geometry(data, indices) {
    const g = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(data)) {
      g.setAttribute(name, new THREE.Float32BufferAttribute(values, name === 'ink' || name === 'params' ? 4 : 3));
    }
    if (indices) g.setIndex(indices);
    return g;
  }

  // A continuous spiral arm for each strip; individual grains spread across its depth.
  function arm(t, phase, spread = 0) {
    const r = 0.17 + 3.42 * t;
    const a = 1.257 * (phase % 5) + 5.6 * t + 0.13 * sin(phase) + spread;
    return polar(a, r, (0.12 * sin(phase * 7.3) + spread) * (1.3 - t));
  }

  function weave() {
    let seed = 17039, serial = 0;
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const noise = () => rand() + rand() + rand() - 1.5;
    const jitter = (p, d) => p.map(x => x + noise() * d);
    const batch = () => ({ position: [], destination: [], ink: [], params: [] });
    const strips = () => ({ ...batch(), adjacent: [], armNext: [] });
    const silk = strips(), velvet = strips(), dots = batch(), indices = [], shadows = [];
    const tint = new THREE.Color(), end = new THREE.Color();
    let style = BASE;

    function dot(p, color, size, flux, kind = DUST) {
      dots.position.push(...p);
      dots.destination.push(...arm(sqrt(rand()), Math.floor(rand() * 65), noise() * 0.38));
      tint.set(color);
      dots.ink.push(tint.r, tint.g, tint.b, flux);
      dots.params.push(style, size, kind, rand() * TAU);
    }

    // Width is the half-span of the Gaussian in a 900px-high composition.
    function ribbon(path, steps, width, flux, palette, shadow = false) {
      const data = shadow ? velvet : silk, faces = shadow ? shadows : indices;
      const id = serial++, phase = id * 2.39996;
      const start = 0.05 + rand() * 0.42, span = min(1 - start, 0.12 + steps / 600);
      const galaxy = t => arm(start + span * t, id);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, next = i === steps ? t - 1 / steps : (i + 1) / steps;
        const p = path(t), q = path(next), a = galaxy(t), b = galaxy(next);
        const s = t * (palette.length - 1), k = Math.floor(s);
        tint.setHex(palette[k]).lerp(end.setHex(palette[min(k + 1, palette.length - 1)]), s - k);
        const index = data.position.length / 3;
        const w = width * (0.84 + 0.16 * cos(13 * t + phase));
        for (const side of [-1, 1]) {
          data.position.push(...p);
          data.adjacent.push(...q);
          data.destination.push(...a);
          data.armNext.push(...b);
          data.ink.push(tint.r, tint.g, tint.b, flux);
          data.params.push(style, w * side, t, phase);
        }
        if (i < steps) faces.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
      }
    }

    // Arc-length sampling keeps the pearls separate even on steep folds.
    function beads(path, spacing, emit, closed = false) {
      const samples = [path(0)], lengths = [0];
      let total = 0;
      for (let i = 1; i <= 160; i++) {
        const p = path(i / 160), q = samples[i - 1];
        total += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        samples.push(p);
        lengths.push(total);
      }
      const count = max(1, Math.round(total / spacing));
      let j = 1;
      for (let i = 0; i <= count - Number(closed); i++) {
        const distance = total * (i / count);
        while (j < 160 && lengths[j] < distance) j++;
        emit(path((j - 1 + (distance - lengths[j - 1]) / max(1e-8, lengths[j] - lengths[j - 1])) / 160), i, count);
      }
    }

    function spray(path, n, color, spread, strength) {
      for (let i = 0; i < n; i++) {
        const soft = i % 13 === 0;
        dot(jitter(path(rand()), spread * (soft ? 2 : 1)), color, soft ? 8 + rand() * 15 : 2 + rand() * 3,
          strength * (soft ? 0.09 : 0.45 + rand()), soft ? BOKEH : DUST);
      }
    }

    // Two folds of champagne and one moonlit return stroke, with open space between turns.
    function helix(h, lane, family) {
      const a = TAU * (3.35 * h + 1.82 * h * h) - 1.3;
      const fan = lane * (0.63 + 0.37 * cos(1.5 * a));
      const fold = family * sin(0.73 * a + 0.8);
      const p = cone(h, a + 0.22 * sin(a * 1.31) + 0.22 * fan + 0.33 * fold,
        (1 - 0.14 * h) * (1 + 0.15 * fan + 0.065 * sin(1.62 * a) + 0.05 * fold));
      p[1] += (1 - h) * min(1, 18 * h) * (0.18 * sin(a * 1.38) + 0.15 * fan * cos(a) + 0.21 * fold);
      return p;
    }
    for (let i = 0; i < 28; i++) {
      const cold = i >= 18, family = cold ? 1 : i < 9 ? 0 : -0.45;
      const lane = cold ? (i - 22.5) / 4.5 : (i % 9 - 4) / 4;
      const accent = i === 4 || i === 13 || i === 22;
      const path = t => helix(t * (0.997 - abs(lane) * 0.045), lane, family);
      ribbon(path, 840, accent ? 3.5 : 1.65, accent ? 1.95 : 0.34,
        cold ? [0x85aff0, silver, 0xadcff9] : [0xf5b961, ivory, gold, 0xffedc4]);
      for (let j = 0; j < 125; j++) {
        const h = 0.97 * (1 - sqrt(rand()));
        dot(jitter(path(h), 0.055 + 0.13 * rand()), cold ? silver : gold, 2 + rand() * 3.4, 0.5 + 3 * rand());
      }
    }
    for (let i = 0; i < 3300; i++) {
      const h = 0.97 * (1 - sqrt(rand())), cloud = i % 14 === 0;
      const p = jitter(cone(h, TAU * rand(), sqrt(rand()) * 1.15), 0.19);
      if (cloud) dot(p, i % 3 ? 0x5388d6 : 0xa5cafa, 80 + rand() * 160, 0.012, MIST);
      else dot(p, rand() < 0.58 ? silver : ivory, 1.7 + 4 * rand(), 0.32 + 2.9 * rand());
    }
    for (let i = 0; i < 5; i++) {
      const ring = t => polar(t * TAU + 1.7 * i, 0.58 + 0.49 * i + 0.16 * t, floorY - 0.045);
      ribbon(ring, 240, 1.8, 0.37, [gold, ivory, gold]);
      for (let j = 0; j < 455; j++) {
        const p = jitter(ring(rand()), 0.18);
        p[1] = floorY - 0.045 + noise() * 0.046;
        dot(p, j % 4 ? gold : ivory, 1.8 + rand() * 3.8, (3.8 - 0.56 * i) * rand());
      }
    }
    for (let i = 0; i < 530; i++) dot([(rand() - 0.5) * 11, rand() * 6.7 - 3.3, noise() * 3], gold, 1.5 + rand() * 2.5, rand());

    style = 0;
    const river = lane => t => {
      const h = 0.025 + 0.91 * t, a = 2.36 * TAU * t;
      const p = cone(h, a + 0.44 * sin(1.75 * a) + lane * 0.08, 1.08 + 0.046 * lane * cos(a));
      p[1] += 0.14 * sin(1.32 * a) + lane * (0.06 + 0.045 * cos(a * 1.7));
      return p;
    };
    for (let j = -4; j <= 4; j++) ribbon(river(j / 4), 460, j ? 2.6 : 9, j ? 0.68 : 0.48, [0xffe7ad, 0xf4be62, 0xffe7ad]);
    spray(river(0), 1150, 0xffe7ad, 0.16, 1.9);
    for (let i = 0; i < 17; i++) dot(river(0)((i + rand()) / 17), ivory, 24 + 23 * rand(), 3.4, GLINT);

    style = 1;
    for (let i = 0; i < 8; i++) {
      const top = mix(0.58, 0.84, (i * 3 % 8) / 7), bottom = mix(0.04, 0.09, (i * 5 % 8) / 7);
      const drape = lane => t => {
        const fold = sin(PI * t) * sin(2 * TAU * t + i);
        const angle = i * TAU / 8 + 1.15 * TAU * t + 0.24 * fold + lane * 0.048 * sin(PI * t);
        return cone(mix(top, bottom, t), angle, 1.04 + 0.045 * fold);
      };
      for (const lane of [-1, 0, 1]) ribbon(drape(lane), 156, lane ? 1.8 : 6, lane ? 0.54 : 0.61, [0xfff5df, 0xf7d694, 0xe89b48]);
      spray(drape(0), 90, 0xf7d694, 0.075, 1.6);
    }

    style = 2;
    function tassel(p, length, pearl = 0xfff8ee) {
      const drop = t => [p[0], p[1] - t * length, p[2]];
      ribbon(drop, 14, 2.4, 0.27, [ice, silver]);
      beads(drop, 0.065, (q, i, n) => {
        if (i) dot(q, i % 2 ? ice : pearl, i === n ? 13 : 6, i === n ? 4.8 : 2.75, PEARL);
      });
      dot(drop(1), silver, 21, 1.25, GLINT);
    }
    [0.17, 0.36, 0.54, 0.72].forEach((h, tier) => {
      const count = [9, 8, 7, 5][tier];
      for (let i = 0; i < count; i++) {
        const swag = t => cone(h - (0.063 - tier * 0.009) * sag(t), (i + t) * TAU / count + 0.43 * tier, 1.12);
        ribbon(swag, 36, 1.55, 0.34, [ice, 0xfff8ee, ice]);
        beads(swag, 0.064, (p, j) => dot(p, j % 2 ? ice : 0xfff8ee, j % 4 ? 6.3 : 9.2, j % 4 ? 2.6 : 4, PEARL), true);
        tassel(swag(0.5), 0.28 + 0.29 * rand());
        if (!tier) tassel(swag(0), 0.62 + 0.35 * rand());
      }
    });

    style = 3;
    const apex = [0, tip + 0.06, 0];
    dot(apex, gold, 204, 0.8, MIST);
    dot(apex, ivory, 135, 7, CROWN);
    for (let i = 0; i < 8; i++) {
      const angle = i * TAU / 8, length = i % 2 ? 0.46 : 0.68;
      const direction = [cos(angle), sin(angle), 0.28 * cos(angle * 3)];
      const needle = t => apex.map((v, axis) => v + direction[axis] * length * t);
      ribbon(needle, 24, 2, 1.65, [ivory, gold]);
    }
    for (let i = 0; i < 30; i++) {
      const angle = i * 2.39996, elevation = -0.48 + 1.98 * (i + 0.5) / 30;
      const length = 0.31 + 0.29 * rand();
      const ray = t => polar(angle, length * t * cos(elevation), apex[1] + length * t * sin(elevation));
      ribbon(ray, 24, 1.55, 0.76, [ivory, gold]);
      dot(ray(1), ivory, i % 5 ? 5 : 17, 2.4, i % 5 ? PEARL : GLINT);
    }
    for (let i = 0; i < 6; i++) {
      const top = 0.80 + 0.02 * (i * 5 % 6);
      const gauze = t => cone(top - 0.24 * t, i * TAU / 6 + 0.55 * TAU * t, 1.08 + 0.065 * sin(TAU * t + i));
      ribbon(gauze, 108, 6, 0.22, [gold, ivory, gold]);
    }
    for (let i = 0; i < 470; i++) dot(cone(0.04 + rand() * 0.84, TAU * rand(), 1 + 0.65 * rand()), ivory, 3 + rand() * 4, 2.45, RISE);

    style = 4;
    const opal = [0xc2f5ee, 0xdceeff, 0xf6e7c8];
    for (let i = 0; i < 6; i++) {
      const top = mix(0.62, 0.80, (i * 5 % 6) / 5), bottom = mix(0.06, 0.14, i / 5);
      const aurora = t => {
        const fold = sin(PI * t) * sin(2 * TAU * t + i);
        return cone(mix(top, bottom, t), i * TAU / 6 - 1.65 * TAU * t + 0.36 * fold, 1.06 + 0.07 * fold);
      };
      ribbon(aurora, 288, 1.85, 0.94, opal);
      ribbon(aurora, 288, 12, 0.12, opal);
      spray(aurora, 90, opal[i % 3], 0.045, 1.7);
      for (let j = 0; j < 5; j++) tassel(aurora(0.12 + 0.18 * j + 0.04 * rand()), 0.18 + 0.16 * rand(), opal[0]);
    }

    style = 5;
    // Opposite threads advance half a sector per row, so their crossings are exact.
    for (let i = 0; i < 6; i++) {
      for (const direction of [-1, 1]) {
        const thread = t => cone(0.06 + 0.81 * t, (i + direction * 4 * t) * TAU / 6, 0.965);
        ribbon(thread, 224, 1.65, 0.38, [0xdceeff, 0xfff6dc]);
        beads(thread, 0.075, (p, j) => dot(p, j % 2 ? silver : 0xfff6dc, 4.6, 1.9, PEARL));
        if (direction === 1) for (let j = 1; j < 8; j++) {
          const large = (i + j) % 3 === 0;
          dot(thread(j / 8), j % 2 ? 0xfff6dc : silver, large ? 31 : 12, 3.8, large ? FLAKE : PEARL);
        }
      }
    }

    style = 6;
    const platinum = 0xeaf2ff;
    for (let i = 0; i < 2; i++) {
      const vortex = lane => t => cone(0.055 + 0.74 * t + lane * 0.009, i * PI - 1.48 * TAU * t, 1.035);
      ribbon(vortex(0), 320, 12, 0.46, [0x070810, 0x0f1422], true);
      ribbon(vortex(0), 320, 5, 1.5, [0x4f6894, 0x7d96c4]);
      for (const lane of [-1, 1]) ribbon(vortex(lane), 320, 1.75, 1.45, [platinum, 0xbfd4f5]);
      for (let k = 0; k < 15; k++) {
        const a = vortex(-1)(k / 15), b = vortex(-1)((k + 1) / 15);
        const chord = t => a.map((v, j) => mix(v, b[j], t));
        beads(chord, 0.078, (p, j) => dot(p, j % 2 ? platinum : 0xb8cbe8, j % 2 ? 6 : 12, j % 2 ? 3.7 : 1.9, j % 2 ? PEARL : ONYX), true);
      }
      for (let j = 0; j < 295; j++) dot(jitter(vortex(0)(rand()), 0.12), j % 2 ? 0xffe3a8 : platinum, 3 + 3 * rand(), 3, RISE);
    }

    style = 7;
    const brass = [0xd8963e, 0xf2cf82, 0xfff7dd];
    for (let i = 0; i < 3; i++) {
      const wave = lane => t => {
        const a = TAU * 1.56 * t - 1.7, phase = 2.2 * a + i * TAU / 3;
        const h = 0.228 + 0.435 * t + 0.052 * sin(2 * a) + 0.036 * sin(phase) + 0.006 * lane * cos(phase);
        return cone(h, a + 0.032 * lane, 1.105 + 0.035 * cos(phase));
      };
      for (let j = -2; j <= 2; j++) ribbon(wave(j), 420, j ? 2.1 : 8.5, j ? 0.77 : 0.53, [brass[i], brass[(i + 1) % 3], brass[(i + 2) % 3]]);
      spray(wave(0), 235, brass[i], 0.14, 1.55);
      for (let j = i; j < 12; j += 3) {
        const swag = t => {
          const p = wave(0)((j + t) / 12);
          p[1] -= (0.17 + 0.045 * i) * sag(t);
          return p;
        };
        ribbon(swag, 44, 1.65, 0.35, brass);
        beads(swag, 0.066, (p, k) => dot(p, k % 2 ? 0xdceeff : 0xfff8e6, k % 4 ? 6.5 : 9, 3.1, PEARL));
      }
      for (let j = 0; j < 45; j++) dot(jitter(wave(0)(rand()), 0.35), brass[i], 11 + rand() * 23, 0.115, BOKEH);
    }
    return [geometry(silk, indices), geometry(velvet, shadows), geometry(dots)];
  }

  const motion = /* glsl */ `
  attribute vec3 destination;
  attribute vec4 ink, params;
  uniform float time, scatter, disk, scale, pixel, yaw, gain[9];
  uniform vec4 energy;
  varying vec4 light;
  mat2 turn(float a) { float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
  vec3 movePoint(vec3 p, vec3 arm, int layer) {
    float angle=yaw;
    if(layer==0) angle+=time*.13;
    if(layer==1) angle+=time*.065;
    if(layer==2) p.x+=.026*sin(.75*time+p.y*1.7+p.z);
    if(layer==4) angle+=.065*sin(time*.87+p.y*1.8);
    if(layer==5) angle-=.036*time;
    if(layer==6) { angle-=.105*time; p.xz*=1.+.045*energy.x; }
    if(layer==7) {
      p.y+=(.082+.04*energy.y)*sin(.76*time+2.3*p.x+1.7*p.z);
      angle+=.112*time;
    }
    p.xz=turn(angle)*p.xz;
    arm.xz=turn(.19*time-.44*length(arm.xz))*arm.xz;
    arm.yz=turn(.49)*arm.yz;
    arm.xy=turn(.26)*arm.xy;
    vec3 q=mix(p,arm*disk,scatter);
    q.xz=turn(sin(scatter*3.14159265)*(1.25+.36*p.y))*q.xz;
    return q;
  }
  `;

  const silkVertex = motion + /* glsl */ `
  attribute vec3 adjacent, armNext;
  varying float across;
  void main() {
    int layer=int(params.x);
    vec3 p=movePoint(position,destination,layer);
    vec3 q=movePoint(adjacent,armNext,layer);
    vec4 eye=modelViewMatrix*vec4(p,1.);
    float viewZ=(modelViewMatrix*vec4(p,0.)).z;
    vec2 dir=(modelViewMatrix*vec4(q-p,0.)).xy;
    vec2 normal2=vec2(-dir.y,dir.x)/max(.000001,length(dir));
    float t=params.z, phase=params.w;
    float pulse=.5+.5*sin(23.*t-1.55*time+phase);
    float flow=.68+.51*pulse+.36*energy.y;
    float edge=smoothstep(0.,.10,min(t,1.-t));
    float taper=1.;
    if(layer>=0 && layer!=3) taper=mix(1.,.5,smoothstep(.65,2.35,p.y));
    float depth=mix(.32,1.,smoothstep(-.65,.55,viewZ));
    float width=max(1.25/(pixel*scale),abs(params.y)*(.81+.32*pulse)/117.);
    if(t==1.) normal2=-normal2;
    across=sign(params.y);
    eye.xy+=normal2*across*width*taper*(1.-.4*scatter);
    light=vec4(ink.rgb,ink.w*gain[layer]*flow*edge*taper*depth*(1.-.89*scatter));
    gl_Position=projectionMatrix*eye;
  }`;
  const silkFragment = /* glsl */ `
  varying vec4 light;
  varying float across;
  void main() {
    float d=across*across;
    float f=light.a*(.83*exp(-13.*d)+.17*exp(-4.8*d));
    #ifdef VELVET
      gl_FragColor=vec4(light.rgb,min(.52,f));
    #else
      gl_FragColor=vec4(light.rgb*f,0.);
    #endif
  }`;

  const pointVertex = motion + /* glsl */ `
  uniform float pointLimit;
  varying float shape;
  void main() {
    int layer=int(params.x);
    float phase=params.w, k=params.z;
    float strength=gain[layer];
    if(strength<=0.) {
      light=vec4(0.);
      shape=0.;
      gl_Position=vec4(2.,2.,2.,1.);
      gl_PointSize=1.;
      return;
    }
    vec3 p=position;
    float twinkle=.77+.23*sin(phase*5.+time*(1.1+phase*.31));
    if(k==${RISE}.) {
      float life=fract(phase+time*(layer==6?.29:.12));
      p.y+=life*(layer==6?.52+.35*energy.x:.81);
      strength*=sin(life*3.14159265)*(layer==6?1.+energy.x:1.);
    }
    if(layer==8 && p.y> -2.78) {
      p.xz=turn(.052*time+.045*sin(time*.7+phase))*p.xz;
      p.y+=.023*sin(phase+time*.54);
    } else if(layer==8) p.xz=turn(.13*time)*p.xz;
    p=movePoint(p,destination,layer);
    float viewZ=(modelViewMatrix*vec4(p,0.)).z;
    float depth=mix(.37,1.,smoothstep(-.85,.4,viewZ));
    if(k==${MIST}.) twinkle=.95;
    if(k==${GLINT}. || k==${FLAKE}.) twinkle*=twinkle;
    float size=mix(params.y,min(params.y,5.5),scatter);
    gl_PointSize=clamp(size*scale*pixel/117.,1.75,pointLimit);
    light=vec4(ink.rgb,ink.w*strength*twinkle*depth*(1.+.23*energy.z));
    shape=k;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`;
  const pointFragment = /* glsl */ `
  varying vec4 light;
  varying float shape;
  uniform float scatter;
  float crossRay(vec2 p,float sharp) {
    vec2 a=abs(p);
    return exp(-sharp*min(a.x,a.y)-2.8*max(a.x,a.y));
  }
  void main() {
    vec2 p=gl_PointCoord*2.-1.;
    float r2=dot(p,p), r=sqrt(r2);
    if(r>=1.) discard;
    float pin=exp(-8.*r2)+.09*exp(-3.*r2);
    float f=pin;
    int k=int(shape+.5);
    if(k==${MIST}) f=exp(-8.8*r2);
    if(k==${BOKEH}) f=.65*exp(-3.7*r2)+.18*exp(-42.*(r-.57)*(r-.57));
    if(k==${PEARL}) {
      float d=abs(p.x)*1.26+abs(p.y)*.88;
      f=.47*pin+.83*(1.-smoothstep(.08,.61,d))+.24*crossRay(p,17.);
    }
    vec3 color=light.rgb;
    if(k==${ONYX}) {
      vec2 spot=p-vec2(-.21,-.28);
      float ring=exp(-210.*(r-.55)*(r-.55))*(.92-.39*p.y);
      float glint=1.4*exp(-95.*dot(spot,spot))+.82*crossRay(spot*1.65,19.);
      vec3 core=vec3(.012,.032,.078)*(1.-smoothstep(.38,.56,r));
      color=mix(core+light.rgb*(ring+glint),light.rgb,scatter);
      f=1.;
    }
    if(k==${GLINT} || k==${CROWN}) {
      float sharp=k==${CROWN}?105.:38.;
      vec2 diag=mat2(.707,.707,-.707,.707)*p;
      f=1.6*exp(-235.*r2)+.22*exp(-12.*r2)+crossRay(p,sharp)+.67*crossRay(diag*1.38,sharp);
    }
    if(k==${FLAKE}) {
      float a=mod(atan(p.y,p.x+.000001)+.523599,1.047198)-.523599;
      vec2 q=r*vec2(cos(a),abs(sin(a)));
      float branch=abs(q.y-abs(q.x-.36))+.7*max(0.,.36-q.x);
      f=exp(-36.*q.y)*(1.-smoothstep(.65,.96,r))+.72*exp(-42.*branch)*(1.-smoothstep(.12,.21,q.y))+exp(-54.*r2);
    }
    f=mix(f,pin,scatter)*(1.-smoothstep(.8,1.,r));
    gl_FragColor=vec4(color*light.a*f,0.);
  }`;

  class RibbonTreeEngine {
    constructor(options = {}) {
      this.renderer = options.renderer;
      this.disposed = false;
      const gl = this.renderer.getContext();
      this.camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 60);
      this.camera.position.set(0, 1.66, 14);
      this.camera.lookAt(0, TARGET_Y, 0);
      this.scene = new THREE.Scene();
      this.aspect = 1;
      this.canvasHeightPx = 1;
      this.targetScatter = this.scatter = 0;
      this.weights = new Float32Array(8);
      this.levels = new Float32Array(8);
      this.audio = new THREE.Vector4(0, 0, 0, 0);
      const u = this.uniforms = {
        time: { value: 0 },
        scatter: { value: 0 },
        disk: { value: 1.32 },
        yaw: { value: 0 },
        pixel: { value: 1 },
        scale: { value: 1 },
        pointLimit: { value: gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] },
        energy: { value: new THREE.Vector4(0, 0, 0, 0) },
        gain: { value: new Float32Array(9) },
      };
      const baseOpt = { uniforms: u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false };
      const additiveOpt = { ...baseOpt, ..._ADDITIVE_BLEND };
      const strip = { ...additiveOpt, side: THREE.DoubleSide, forceSinglePass: true, vertexShader: silkVertex, fragmentShader: silkFragment };
      const [silk, velvet, dots] = weave();
      const veil = this.veil = new THREE.Mesh(
        velvet,
        new THREE.ShaderMaterial({ ...strip, ..._VELVET_BLEND, defines: { VELVET: 1 } })
      );
      const threads = new THREE.Mesh(silk, new THREE.ShaderMaterial(strip));
      const grains = new THREE.Points(dots, new THREE.ShaderMaterial({ ...additiveOpt, vertexShader: pointVertex, fragmentShader: pointFragment }));
      [veil, threads, grains].forEach((object, index) => {
        object.frustumCulled = false;
        object.renderOrder = index + 1;
        this.scene.add(object);
      });
      if (options.initialWeights) this.setStyleWeights(options.initialWeights);
      if (options.initialEnergy) this.setEnergy(options.initialEnergy);
      if (options.initialScatter) {
        this.targetScatter = this.scatter = 1;
        u.scatter.value = 1;
      }
    }

    resize(w, h, dpr) {
      this.aspect = w / max(1, h);
      this.canvasHeightPx = this.renderer.domElement.height || Math.max(1, Math.round(h * dpr));
      this.uniforms.pixel.value = dpr;
      this.updateView(1);
    }

    updateView(zoom = 1) {
      const baseSpan = max(7.66, mix(4.86, 7.56, this.uniforms.scatter.value) / this.aspect);
      const baseHalfW = (baseSpan * this.aspect) / 2;
      // Match Stardust's ~77.5% viewport width in galaxy mode on wide screens while preventing clipping on narrow screens
      this.uniforms.disk.value = min(1.32, (baseHalfW * 0.94) / 3.59);
      const safeZoom = _clampRange(zoom, 0.55, 2.35);
      const span = baseSpan / safeZoom;
      this.uniforms.scale.value = this.canvasHeightPx / (span * this.uniforms.pixel.value);
      const halfH = span / 2;
      const halfW = halfH * this.aspect;
      if (this.camera.top === halfH && this.camera.right === halfW) return;
      this.camera.top = halfH;
      this.camera.bottom = -halfH;
      this.camera.right = halfW;
      this.camera.left = -halfW;
      this.camera.updateProjectionMatrix();
    }

    setEnergy(energy) {
      this.audio.set(clamp(energy?.bass), clamp(energy?.mid), clamp(energy?.treble), clamp(energy?.rms));
    }

    setStyleWeights(weightsArray) {
      for (let i = 0; i < 8; i++) {
        this.weights[i] = clamp(weightsArray?.[i], 1.25);
        if (!this.weights[i]) this.levels[i] = 0;
      }
    }

    toggleScatter(forceValue = null) {
      this.targetScatter = forceValue === null ? 1 - this.targetScatter : Number(Boolean(forceValue));
      return this.targetScatter > 0.5;
    }

    getScatter() {
      return this.uniforms.scatter.value;
    }

    render(dt, orbit) {
      if (this.disposed) return;
      const u = this.uniforms, energy = u.energy.value;
      energy.lerp(this.audio, 1 - Math.exp(-dt * 9));
      u.time.value += dt * (1 + energy.w * 0.22);
      this.scatter += Math.sign(this.targetScatter - this.scatter) * min(dt / 1.95, abs(this.targetScatter - this.scatter));
      u.scatter.value = this.scatter * this.scatter * (3 - 2 * this.scatter);

      const el = _clampRange(BASE_PITCH + orbit.pitch, -0.62, 0.94);
      const cosEl = cos(el);
      this.camera.position.set(
        BASE_DIST * cosEl * sin(orbit.yaw),
        TARGET_Y + BASE_DIST * sin(el),
        BASE_DIST * cosEl * cos(orbit.yaw)
      );
      this.camera.lookAt(0, TARGET_Y, 0);
      this.updateView(orbit.zoom);
      u.yaw.value = 0.073 * sin(u.time.value * 0.139);

      // Sum of active gains is capped even for eight simultaneous fortissimo voices.
      let load = 0;
      for (let i = 0; i < 8; i++) {
        this.levels[i] += (this.weights[i] - this.levels[i]) * (1 - Math.exp(-dt * 7));
        load += this.levels[i];
      }
      const styleFill = load / 10;
      const full = clamp((load - 5) / 3);
      const compression = mix(1, 0.76, full * full * (3 - 2 * full));
      const budget = min(1, 4.15 / max(1, load)) * compression / (1 + 0.21 * energy.w + 0.12 * energy.y + 0.1 * energy.z);
      for (let i = 0; i < 8; i++) u.gain.value[i] = this.levels[i] * budget;
      u.gain.value[BASE] = 0.55 * (1 - 0.35 * styleFill);
      this.veil.visible = this.levels[6] > 0;
      this.renderer.render(this.scene, this.camera);
    }

    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      for (const object of this.scene.children) {
        object.geometry.dispose();
        object.material.dispose();
      }
    }
  }

  return RibbonTreeEngine;
};

const _createStardustTreeEngine = () => {
  const TAU = Math.PI * 2, FLOOR = -3.23, HEIGHT = 6.43, CAMERA = 16;
  const { sin, cos, sqrt } = Math;
  const clamp = (x, high = 1) => Number.isFinite(x) ? Math.min(high, Math.max(0, x)) : 0;
  const polar = (a, r, y) => [cos(a) * r, y, sin(a) * r];
  const cone = (t, a, rho) => polar(a, (.055 + 2.52 * (1 - t)) * rho, FLOOR + HEIGHT * t);
  const sag = u => (Math.cosh(1.2) - Math.cosh(2.4 * u - 1.2)) / (Math.cosh(1.2) - 1);
  const gradient = (...colors) => {
    const stops = colors.map(c => new THREE.Color(c));
    return t => {
      const x = clamp(t) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x));
      return stops[i].clone().lerp(stops[i + 1], x - i);
    };
  };

  const MOTION = `
    uniform float clockTime, flow, scatter, disk, pixels, gain, layer;
    uniform vec4 audio;
    attribute vec3 tint, orbit;
    varying vec3 lightColor;
    mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    vec3 movePoint(vec3 p, vec3 arm){
      float a=flow*.043;
      if(layer==0.){a+=flow*.105; p.y+=.045*sin(flow*.7+p.y*2.);}
      if(layer==1.){a+=flow*.036; p.xz*=1.+.023*sin(1.6*p.y-flow*.8);}
      if(layer==2.) p.x+=.026*sin(flow*.71+p.z*2.+p.y);
      if(layer==4.) a+=.065*sin(p.y*1.8-flow*.78)-flow*.08;
      if(layer==5.) p.xz*=1.+.015*sin(flow-p.y*2.);
      if(layer==6.){a-=flow*.14; p.xz*=1.+.035*audio.x;}
      if(layer==7.) a+=flow*.075;
      p.xz=turn(a+sin(scatter*3.141593)*(1.55+.37*p.y))*p.xz;
      vec3 g=vec3(cos(arm.x+flow*.14)*arm.y,arm.z,sin(arm.x+flow*.14)*arm.y);
      g.yz=turn(.54+.11*sin(flow*.15))*g.yz;
      return mix(p,g*disk,scatter);
    }
    float depthLight(vec3 p){
      float viewZ=(modelViewMatrix*vec4(p,0.)).z;
      return mix(.24+.76*smoothstep(-.65,.42,viewZ),1.,scatter);
    }
  `;

  // Point modes: dust, smoke, bokeh, glint, crown, pearl, snow, rising mote, steel pearl.
  const POINT_VERT = MOTION + `
    uniform float dustScale, pointLimit;
    attribute vec4 spec;
    varying float kind, diameter, opacity;
    void main(){
      float phase=spec.w;
      kind=spec.z;
      vec3 p=position;
      float pulse=.5+.5*sin(phase+clockTime*(1.2+.67*sin(phase*7.)));
      float power=spec.y*(.57+.59*pulse+.56*pulse*pulse*pulse*audio.z);
      if(kind==1.){
        p.xz=turn(.065*flow+.14*sin(p.y*2.+flow*.4))*p.xz;
        p.y+=.11*sin(flow*.49+phase); power=spec.y*(1.-.8*scatter);
      }
      if(kind==2.) p.y+=.05*sin(phase+flow*.65);
      if(kind==7.){
        float rise=fract(phase+flow*(layer==6.?.29:.115));
        p.y+=rise*(layer==6.?1.15:.85);
        power*=sin(3.141593*rise)*(layer==6.?1.+2.*audio.x:1.);
      }
      if(kind==4.) power=spec.y;
      p=movePoint(p,orbit);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      float size=spec.x*pixels/max(1.,-eye.z);
      if(kind==4.) size*=mix(1.,.032,smoothstep(0.,.68,scatter));
      if(kind==0.) size*=dustScale*(1.-.22*scatter);
      diameter=clamp(size,2.,pointLimit);
      gl_PointSize=diameter;
      opacity=gain*depthLight(p)*power*min(1.,size*size*.25);
      lightColor=tint;
    }
  `;
  const POINT_FRAG = `
    varying vec3 lightColor;
    varying float kind, diameter, opacity;
    float crossLight(vec2 q,float w){return exp(-min(abs(q.x),abs(q.y))*w);}
    void main(){
      vec2 q=gl_PointCoord*2.-1.;
      float d=dot(q,q);
      if(d>1.) discard;
      float r=sqrt(d), f=exp(-8.*d)+.065*exp(-3.8*d);
      if(kind==1.) f=exp(-5.8*d);
      if(kind==2.) f=.57*exp(-3.*d)+.19*exp(-45.*(r-.58)*(r-.58));
      if(kind==3.||kind==4.){
        float w=diameter*.79;
        float rays=crossLight(q,w);
        if(kind==4.){
          rays+=.62*crossLight(mat2(.707,.707,-.707,.707)*q,w);
          f=1.45*exp(-420.*d)+.23*exp(-15.*d)+rays*exp(-3.2*r);
        }else{
          rays+=.6*crossLight(mat2(.707,.707,-.707,.707)*q,w);
          f=exp(-85.*d)+rays*exp(-3.8*r)+.08*exp(-6.*d);
        }
      }
      if(kind==5.) f=exp(-5.*d)+.38*crossLight(q,14.)*exp(-3.*r);
      if(kind==6.){
        vec2 b=abs(q);
        float ray=min(b.x,abs(.5*b.x-.866*b.y));
        float stepLight=floor(5.*(1.-r))*.25;
        f=exp(-10.*(b.x+b.y))+.85*stepLight*exp(-ray*diameter*.75)+.12*exp(-6.*d);
      }
      vec3 color=lightColor*f;
      if(kind==8.){
        float rim=exp(-145.*(r-.62)*(r-.62));
        vec2 glint=q-vec2(-.36,-.48);
        float shine=crossLight(glint,24.)*exp(-13.*dot(glint,glint));
        // Linear RGB for the #b8cbe8 rim and #eef5ff glint.
        color=lightColor*exp(-5.*d)+vec3(.4793,.5972,.8070)*rim+vec3(.855,.913,1.)*shine;
      }
      gl_FragColor=vec4(color*opacity*(1.-smoothstep(.8,1.,r)),0.);
    }
  `;

  const SILK_VERT = MOTION + `
    attribute vec3 tangent, orbitDelta;
    attribute vec4 stroke;
    varying vec2 silk;
    varying float strength;
    void main(){
      vec3 p=movePoint(position,orbit);
      vec3 nextPoint=movePoint(position+tangent,orbit+orbitDelta);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      vec3 delta=mat3(modelViewMatrix)*(nextPoint-p);
      vec2 axis=delta.xy-eye.xy*delta.z/eye.z;
      vec2 side=vec2(-axis.y,axis.x)/max(length(axis),.000001);
      float wave=.5+.5*sin(stroke.y*19.-flow*1.45+layer);
      float width=stroke.z*(.61+.39*wave)*(1.-.68*scatter);
      float taper=1.;
      if(layer>=0. && layer!=3.) taper=1.-.5*smoothstep(1.1,2.7,p.y);
      width*=taper;
      float aa=max(width,1.35*(-eye.z)/pixels);
      eye.xy+=side*stroke.x*aa;
      gl_Position=projectionMatrix*eye;
      silk=stroke.xy;
      strength=stroke.w*taper*gain*depthLight(p)*width/aa*(.64+.64*wave*wave)*(1.-.88*scatter);
      lightColor=tint;
    }
  `;
  const SILK_FRAG = `
    uniform float flow, shadowPass;
    varying vec3 lightColor;
    varying vec2 silk;
    varying float strength;
    void main(){
      float x=silk.x*silk.x;
      float w=.5+.5*cos(39.*silk.y-flow*2.1+silk.x*1.6);
      float f=strength*(.32*exp(-4.7*x)+(.58+.48*w*w)*exp(-33.*x));
      if(shadowPass>.5) gl_FragColor=vec4(lightColor,clamp(f,0.,.38));
      else gl_FragColor=vec4(lightColor*f,0.);
    }
  `;

  function material(uniforms, vertexShader, fragmentShader, shadow = false) {
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      ...(shadow ? _VELVET_BLEND : _ADDITIVE_BLEND),
    });
  }

  function weave(scene, uniforms) {
    let seed = 0xade103;
    function rand() {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const noise = () => rand()+rand()+rand()-1.5;
    const ivory = new THREE.Color('#fff8ee'), ice = new THREE.Color('#dfeef5');
    const gold = gradient('#f4be62','#ffe7ad'), moon = gradient('#baccdf','#fff5dc','#efbc73');
    const batches = new Map();
    const gains = Array.from({length:9},()=>({value:0}));
    function batch(layer, strip, shadow) {
      const key = `${layer}:${strip}:${shadow}`;
      if (!batches.has(key)) batches.set(key,{layer,strip,shadow,position:[],tint:[],orbit:[],spec:[],
        tangent:[],orbitDelta:[],stroke:[],indices:[]});
      return batches.get(key);
    }
    function galaxy(r, arm, height) {
      return [arm*TAU/4 + 1.13*r, r, height];
    }
    function dot(layer,p,c,size,light,kind=0) {
      const b=batch(layer,false,false);
      b.position.push(...p);
      b.tint.push(c.r,c.g,c.b);
      b.spec.push(size,light,kind,rand()*TAU);
      b.orbit.push(...galaxy(.13+5.35*sqrt(rand()),Math.floor(rand()*4)+noise()*.23,noise()*.68));
    }
    // Adjacent sections share a centre and follow a single continuous spiral arm.
    function ribbon(layer,path,color,width,light,n=144,shadow=false,loop=false) {
      const b=batch(layer,true,shadow), arm=rand()*4, h=noise()*.56;
      const orbit=u=>galaxy(.44+4.87*u,arm,h+.16*sin(TAU*u));
      const points=Array.from({length:n+1},(_,i)=>path(i/n));
      for(let i=0;i<=n;i++) {
        const u=i/n, lo=Math.max(0,i-1), hi=Math.min(n,i+1), j=b.position.length/3;
        const a=orbit(lo/n), z=orbit(hi/n), c=typeof color==='function'?color(u):color;
        const taper = loop ? 1 : Math.min(1, 10 * u, 10 * (1 - u));
        for(const side of [-1,1]) {
          b.position.push(...points[i]);
          b.orbit.push(...orbit(u));
          b.tint.push(c.r,c.g,c.b);
          b.stroke.push(side,u,width*(.45+.55*taper),light*taper);
          for(let k=0;k<3;k++) {
            b.tangent.push(points[hi][k]-points[lo][k]);
            b.orbitDelta.push(z[k]-a[k]);
          }
        }
        if(i<n) b.indices.push(j,j+1,j+2,j+2,j+1,j+3);
      }
    }
    function spray(layer,path,color,count,spread) {
      for(let i=0;i<count;i++) {
        const u=rand(), p=path(u).map(x=>x+noise()*spread), c=color(u);
        if(i%13===0) dot(layer,p,c,.11+rand()*.24,.17,2);
        else if(i%71===1) dot(layer,p,ivory,.22+rand()*.27,4,3);
        else dot(layer,p,c,.021+rand()*.042,.45+rand()*2);
      }
    }

    // Silver pockets interrupt the warm shell, leaving open space between tiers.
    for(let i=0;i<24000;i++) {
      const t=1-rand()**.55, a=rand()*TAU;
      const tier=TAU*7.4*t+.46*sin(5*a+7*t)+.24*sin(11*a);
      const edge=.915+.092*cos(tier)-.033*sin(2*tier)+.038*sin(9*a+14*t);
      const rho=edge*(i%4===0?sqrt(rand()):.86+.21*noise());
      const p=cone(t,a,rho);
      p[1]+=.046*noise()-.094*rho*rho*(1-t);
      const c=moon(.53+.26*sin(a*3+t*17)+.56*noise());
      const spark=rand()**8;
      dot(-1,p,c,.017+.019*rand()+.036*spark,.12+rand()*.43+34*spark);
      if(i%47===0) dot(-1,p,c,.13+.19*rand(),.071,2);
    }
    for(let i=0;i<920;i++) {
      const t=.015+.95*rand(), a=t*TAU*2.3+(i%3)*TAU/3+.65*noise();
      const p=cone(t,a,.8+.36*noise()+.18*sin(21*t+a));
      dot(-1,p,moon(i%3===0?.83:.06),(.65+rand()*1.22)*(1-.52*t),.0055,1);
    }
    for(let i=0;i<3200;i++) {
      const r=3.85*sqrt(rand()), p=polar(rand()*TAU,r,FLOOR-.045+.045*noise());
      dot(-1,p,gold(rand()),.018+rand()*.04,(.22+rand()**5*4)*(1-(r/3.9)**3));
      if(i%14===0) dot(-1,p,gold(.31),.35+rand()*.55,.018*(1-r/4),1);
    }

    // 0 · Champagne river, separating into fine streamlines at each bend.
    const river=(u,k=0)=>{
      const a=TAU*(2.67*u+.04*sin(12*u))+.33;
      const p=cone(.045+.902*u,a,1.08+.045*sin(3*a)+k*.018*cos(2*a));
      p[1]+=.126*sin(2*a+.6)+k*(.029+.025*sin(2*a));
      return p;
    };
    for(let k=-4;k<=4;k++) ribbon(0,u=>river(u,k),u=>gold(.5+.5*sin(13*u+k)),k===0?.165:.026,k===0?1.85:.92,440);
    spray(0,river,gold,1550,.155);

    // 1 · Eight staggered amber spirals.
    const amber=gradient('#fff5df','#f7d694','#e89b48');
    for(let j=0;j<8;j++) {
      const start=.58+.26*((j*3)%8)/7, end=.04+.05*((j*5)%8)/7;
      const drape=(u,k=0)=>cone(start+(end-start)*u,j*TAU/8+.3+TAU*1.15*u+k*.032*sin(Math.PI*u),1.02+.04*sin(7*u+j));
      ribbon(1,drape,amber,.137,1.16);
      for(const k of [-1,1]) ribbon(1,u=>drape(u,k),amber,.021,.81);
      spray(1,drape,amber,117,.09);
    }

    // 2 · Crystal festoons; tassels share the exact attachment point of the swag.
    for(const [tier,t] of [.17,.36,.54,.72].entries()) {
      const arcs=[7,7,6,5][tier], count=[28,24,20,16][tier];
      for(let j=0;j<arcs;j++) {
        const swag=u=>cone(t-(.061-.009*tier)*sag(u),TAU*(j+u)/arcs+.36*tier,1.115);
        ribbon(2,swag,ice,.026,.54,48);
        for(let i=0;i<count;i++) dot(2,swag(i/count),i%2?ice:ivory,i%4?.061:.091,3.7,5);
        for(const anchor of tier===0?[0,.5]:[.5]) {
          const [x,y,z]=swag(anchor), length=.26+.39*rand();
          const drop=u=>[x,y-length*u,z];
          ribbon(2,drop,ice,.038,.49,18);
          const n=Math.ceil(length/.064);
          for(let i=1;i<=n;i++) dot(2,drop(i/n),ice,i===n?.134:.063,4.3,5);
          dot(2,drop(1),ivory,.28,2.9,3);
        }
      }
    }

    // 3 · The whole crown, including its optical halo, belongs to the choir.
    const top=FLOOR+HEIGHT+.09;
    dot(3,[0,top,0],gold(.62),1.98,3.6,4);
    for(let j=0;j<30;j++) {
      const a=j*TAU/30, elevation=Math.asin(2*((j*13)%30+.5)/30-1);
      const length=.32+.41*rand(), radius=length*cos(elevation);
      const ray=u=>polar(a,radius*u,top+length*sin(elevation)*u);
      ribbon(3,ray,gold(.78),.014,.92,16);
      dot(3,ray(1),ivory,.048+.026*rand(),2.8,5);
    }
    for(let j=0;j<6;j++) {
      const start=.80+.10*((j*5)%6)/5;
      const veil=u=>cone(start-.23*u,j*TAU/6+TAU*.55*u,1.08+.05*sin(TAU*u+j));
      ribbon(3,veil,gold,.068,.43,96);
    }
    for(let i=0;i<510;i++) dot(3,cone(rand()*.88,rand()*TAU,1.14+rand()*.46),ivory,.025+rand()*.047,2.5,7);

    // 4 · Opal veils with short crystal drops.
    const opal=gradient('#c2f5ee','#dceeff','#f6faff');
    for(let j=0;j<6;j++) {
      const start=[.74,.62,.80,.68,.77,.71][j], end=[.06,.12,.09,.14,.08,.11][j];
      const veil=u=>cone(start+(end-start)*u,j*TAU/6-TAU*1.65*u+.28*sin(TAU*2*u),1.06+.045*sin(TAU*2*u+j));
      ribbon(4,veil,opal,.032,.86,256);
      ribbon(4,veil,u=>opal(.5+.5*sin(8*u+j)),.15,.17,256);
      for(let i=0;i<4;i++) {
        const [x,y,z]=veil(.12+.23*i+.07*rand()), length=.18+.16*rand();
        const drop=u=>[x,y-length*u,z], n=Math.ceil(length/.06);
        ribbon(4,drop,ice,.018,.54,16);
        for(let k=1;k<=n;k++) dot(4,drop(k/n),opal(k/n),k===n?.094:.052,2.7,5);
      }
    }

    // 5 · Relative pitch is eight lattice cells; crossings occur at k/8.
    const silver=new THREE.Color('#dceeff'), champagne=new THREE.Color('#fff8e6');
    for(let j=0;j<6;j++) for(const dir of [-1,1]) {
      const thread=u=>cone(.088+.78*u,(j+dir*4*u)*TAU/6,.906);
      ribbon(5,thread,silver,.018,.59);
      for(let i=1;i<128;i++) {
        if(i%16) dot(5,thread(i/128),i%3?silver:champagne,.043,1.84,5);
        else if(dir===1) dot(5,thread(i/128),champagne,i%32?.27:.39,6.9,6);
      }
    }

    // 6 · Velvet underpainting precedes the two metallic selvedges.
    const onyx=new THREE.Color('#070810'), platinum=new THREE.Color('#eaf2ff');
    const steel=gradient('#4f6894', '#7d96c4'), core=steel(0), ember=new THREE.Color('#ffe3a8');
    for(const dir of [-1,1]) {
      const vortex=(u,k=0)=>cone(.066+.72*u+.008*k,dir*(u*TAU*1.41+.48)+1.3,1.035);
      ribbon(6,vortex,onyx,.245,.31,288,true);
      ribbon(6,vortex,steel,.105,1.08,288);
      ribbon(6,u=>vortex(u,dir),platinum,.023,1.52,288);
      for(let j=0;j<18;j++) {
        const a=vortex(j/18,-dir*2), b=vortex((j+1)/18,-dir*2);
        const n=Math.max(4,2*Math.round(Math.hypot(...a.map((x,i)=>x-b[i]))/.16));
        const chain=u=>a.map((x,i)=>x+(b[i]-x)*u);
        ribbon(6,chain,platinum,.015,.84,8);
        for(let i=0;i<n;i++) dot(6,chain(i/n),i%2?core:platinum,i%2?.082:.061,i%2?1.65:2.8,i%2?8:5);
      }
      for(let i=0;i<290;i++) dot(6,vortex(rand()).map(x=>x+.16*noise()),i%2?platinum:ember,.028+rand()*.052,2.45,7);
    }

    // 7 · Three interlaced voices with mother-of-pearl grace notes.
    const brass = gradient('#d8963e', '#f2cf82', '#fff7dd');
    for(let j=0;j<3;j++) {
      const voice=(u,k=0)=>{
        const a=TAU*2.8*u+j*TAU/3, phase=TAU*3*u;
        const t=.10+.74*u+.028*sin(phase);
        return cone(t,a,1.104+.036*cos(phase)+k*.016);
      };
      const color=u=>brass(.5+.49*sin(TAU*u*2+j*1.7));
      ribbon(7,voice,color,.118,1.22,420,false,false);
      for(const k of [-2,-1,1,2]) ribbon(7,u=>voice(u,k),color,.019,.58,420,false,false);
      spray(7,voice,color,330,.12);
      for(let m=j;m<12;m+=3) {
        const swag=u=>{
          const p=voice((m+u)/12);
          p[1]-=(.24+.055*j)*sag(u);
          return p;
        };
        ribbon(7,swag,champagne,.021,.62,36);
        for(let i=1;i<16;i++) dot(7,swag(i/16),i%2?champagne:silver,i%4?.065:.104,3.7,5);
      }
    }

    for(const b of batches.values()) {
      const g=new THREE.BufferGeometry();
      for(const key of ['position','tint','orbit','spec','tangent','orbitDelta','stroke']) {
        if(b[key].length) g.setAttribute(key,new THREE.Float32BufferAttribute(b[key],key==='spec'||key==='stroke'?4:3));
      }
      if(b.strip) g.setIndex(b.indices);
      const u={...uniforms,layer:{value:b.layer},gain:gains[b.layer+1],shadowPass:{value:Number(b.shadow)}};
      const obj=b.strip?new THREE.Mesh(g,material(u,SILK_VERT,SILK_FRAG,b.shadow)):
        new THREE.Points(g,material(u,POINT_VERT,POINT_FRAG,b.shadow));
      obj.renderOrder=b.layer<0?0:b.shadow?1:2;
      obj.frustumCulled=false;
      scene.add(obj);
    }
    return gains;
  }

  class StardustTreeEngine {
    constructor(options = {}) {
      this.renderer = options.renderer;
      this.disposed = false;
      const gl = this.renderer.getContext();
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
      this.camera.position.set(0, 0, CAMERA);
      this.weights = new Float32Array(8);
      this.levels = new Float32Array(8);
      this.energy = new THREE.Vector4(0, 0, 0, 0);
      this.targetScatter = this.progress = 0;
      const u = this.uniforms = {
        clockTime: { value: 0 },
        flow: { value: 0 },
        audio: { value: this.energy.clone() },
        pixels: { value: 1 },
        dustScale: { value: 1 },
        pointLimit: { value: gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] },
        scatter: { value: 0 },
        disk: { value: 1 },
      };
      this.gains = weave(this.scene, u);
      if (options.initialWeights) this.setStyleWeights(options.initialWeights);
      if (options.initialEnergy) this.setEnergy(options.initialEnergy);
      if (options.initialScatter) {
        this.targetScatter = this.progress = 1;
        u.scatter.value = 1;
      }
    }

    setEnergy(energy) {
      this.energy.set(clamp(energy?.bass), clamp(energy?.mid), clamp(energy?.treble), clamp(energy?.rms));
    }

    setStyleWeights(weightsArray) {
      for (let i = 0; i < 8; i++) {
        this.weights[i] = clamp(weightsArray?.[i], 1.25) / 1.25;
        if (!this.weights[i]) this.levels[i] = 0;
      }
    }

    toggleScatter(forceValue = null) {
      this.targetScatter = Number(forceValue === null ? !this.targetScatter : Boolean(forceValue));
      return !!this.targetScatter;
    }

    getScatter() {
      return this.uniforms.scatter.value;
    }

    resize(w, h, dpr) {
      if (!w || !h) return;
      const aspect = w / h;
      const canvasHeightPx = this.renderer.domElement.height || Math.max(1, Math.round(h * dpr));
      const half = Math.max(4.42, 2.94 / aspect), u = this.uniforms;
      this.camera.aspect = aspect;
      this.camera.fov = (2 * Math.atan(half / CAMERA) * 180) / Math.PI;
      this.camera.updateProjectionMatrix();
      u.pixels.value = 0.5 * canvasHeightPx * this.camera.projectionMatrix.elements[5];
      // Keep the projected area of glitter cores proportional to the frame area.
      u.dustScale.value = Math.min(1.15, (half * sqrt(aspect)) / 6.25);
      u.disk.value = Math.min(1, (half * aspect) / 6.1);
    }

    render(dt, orbit) {
      if (this.disposed) return;
      const u = this.uniforms;
      const ease = 1 - Math.exp(-7 * dt);
      const audio = u.audio.value.lerp(this.energy, ease);
      u.clockTime.value += dt;
      u.flow.value += dt * (1 + 0.38 * audio.w + 0.21 * audio.y);
      this.progress += Math.sign(this.targetScatter - this.progress) * Math.min(dt * 0.62, Math.abs(this.targetScatter - this.progress));
      const s = this.progress;
      u.scatter.value = s * s * (3 - 2 * s);

      const safeZoom = _clampRange(orbit.zoom, 0.55, 2.35);
      const dist = CAMERA / safeZoom;
      const el = _clampRange(orbit.pitch, -0.62, 0.85);
      const cosEl = cos(el);
      this.camera.position.set(
        dist * cosEl * sin(orbit.yaw),
        dist * sin(el),
        dist * cosEl * cos(orbit.yaw)
      );
      this.camera.lookAt(0, 0, 0);

      let sum = 0;
      for (let i = 0; i < 8; i++) {
        this.levels[i] += (this.weights[i] - this.levels[i]) * ease;
        sum += this.levels[i];
      }
      const styleFill = sum / 8;
      const load = clamp((sum - 5) / 3);
      const budget = (1 - 0.22 * load * load * (3 - 2 * load)) / sqrt(1 + 0.72 * Math.max(0, sum - 1));
      const exposure = (1 + 0.09 * audio.w) / (1 + 0.23 * audio.z + 0.12 * audio.x * styleFill);
      this.gains[0].value = 1 - 0.45 * styleFill;
      for (let i = 0; i < 8; i++) this.gains[i + 1].value = this.levels[i] * budget * exposure;
      for (const obj of this.scene.children) obj.visible = obj.material.uniforms.gain.value > 0;
      this.renderer.render(this.scene, this.camera);
    }

    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      for (const obj of this.scene.children) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
    }
  }

  return StardustTreeEngine;
};

const _RibbonTreeEngine = _createRibbonTreeEngine();
const _StardustTreeEngine = _createStardustTreeEngine();

function _normalizeSceneTreeStyle(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "stardust" || s === "b" || s === "3") return "stardust";
  return "ribbon";
}

export class LuxuryChristmasScene {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.disposed = false;
    this.sharedRenderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false });
    this.sharedRenderer.setClearColor(0x000000, 1);
    this.treeStyle = _normalizeSceneTreeStyle(options.treeStyle);
    this.backdropUrl = options.initialBackdrop || "/static/assets/hogwarts_hall_bg.jpg";
    this.weights = new Float32Array(8);
    this.energy = { bass: 0, mid: 0, treble: 0, rms: 0 };
    this.isScattered = false;
    this.activeEngine = null;
    this.viewportW = 1;
    this.viewportH = 1;
    this.dpr = 1;

    this.treeTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.backdrop = new _BackdropController(this.backdropUrl);
    this.orbit = new _TreeOrbitController(canvas);

    this.compositeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.compositeScene = new THREE.Scene();
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.compositeUniforms = {
      uTreeMap: { value: this.treeTarget.texture },
      uRoomMap: { value: this.backdrop.activeTexture },
      uCover: { value: this.backdrop.cover },
      uExposure: { value: 0 },
      uScatter: { value: 0 },
      uToneMode: { value: this.treeStyle === "stardust" ? 1 : 0 },
    };
    const compositeMesh = new THREE.Mesh(
      triangle,
      new THREE.ShaderMaterial({
        uniforms: this.compositeUniforms,
        vertexShader: _SCREEN_VERTEX,
        fragmentShader: _COMPOSITE_FRAGMENT,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      })
    );
    compositeMesh.frustumCulled = false;
    this.compositeScene.add(compositeMesh);

    this.resize = this.resize.bind(this);
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas);
    window.addEventListener("resize", this.resize);
    this.resize();

    this._mountEngine(this.treeStyle);

    this.lastTime = performance.now();
    this.frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this.frame);
  }

  _mountEngine(style) {
    const EngineClass = style === "stardust" ? _StardustTreeEngine : _RibbonTreeEngine;
    this.activeEngine = new EngineClass({
      renderer: this.sharedRenderer,
      initialWeights: this.weights,
      initialEnergy: this.energy,
      initialScatter: this.isScattered,
    });
    this.activeEngine.resize(this.viewportW, this.viewportH, this.dpr);
    this.compositeUniforms.uToneMode.value = style === "stardust" ? 1 : 0;
    console.info("[AirDeNoel:Scene] Active 3D particle tree style:", style);
  }

  resize() {
    if (this.disposed) return;
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4500000 / (w * h)));
    this.viewportW = w;
    this.viewportH = h;
    this.dpr = dpr;
    this.sharedRenderer.setPixelRatio(dpr);
    this.sharedRenderer.setSize(w, h, false);
    this.treeTarget.setSize(this.canvas.width, this.canvas.height);
    this.backdrop.setAspect(w / h);
    this.activeEngine?.resize(w, h, dpr);
  }

  frame(now) {
    if (this.disposed) return;
    const dt = _clampRange((now - this.lastTime) / 1000, 0.001, 0.075);
    this.lastTime = now;

    this.orbit.update(dt);
    this.backdrop.update(dt);

    if (this.activeEngine) {
      this.sharedRenderer.setRenderTarget(this.treeTarget);
      this.sharedRenderer.setClearColor(0x000000, 1);
      this.sharedRenderer.clear(true, false, false);
      this.activeEngine.render(dt, this.orbit);
    }

    const u = this.compositeUniforms;
    u.uRoomMap.value = this.backdrop.activeTexture;
    u.uExposure.value = this.backdrop.exposure;
    u.uScatter.value = this.activeEngine ? this.activeEngine.getScatter() : 0;

    this.sharedRenderer.setRenderTarget(null);
    this.sharedRenderer.render(this.compositeScene, this.compositeCamera);

    this.raf = requestAnimationFrame(this.frame);
  }

  getTreeStyle() {
    return this.treeStyle;
  }

  getBackdropUrl() {
    return this.backdropUrl;
  }

  getOrbitState() {
    return this.orbit.getState();
  }

  resetView() {
    if (this.disposed) return;
    this.orbit.resetView();
  }

  setTreeStyle(style) {
    if (this.disposed) return this.treeStyle;
    const next = _normalizeSceneTreeStyle(style);
    if (next === this.treeStyle && this.activeEngine) return this.treeStyle;
    const prev = this.treeStyle;
    this.treeStyle = next;
    if (this.activeEngine) {
      this.activeEngine.dispose();
      this.activeEngine = null;
    }
    this._mountEngine(next);
    console.info("[AirDeNoel:Scene] Switched 3D particle tree style:", prev, "->", next, "backdrop:", this.backdropUrl);
    return this.treeStyle;
  }

  cycleTreeStyle() {
    return this.setTreeStyle(this.treeStyle === "ribbon" ? "stardust" : "ribbon");
  }

  preloadBackdrop(url) {
    this.backdrop.preload(url);
  }

  setBackdrop(url) {
    if (this.disposed || !url) return;
    this.backdropUrl = url;
    this.backdrop.setBackdrop(url);
  }

  setEnergy(energy) {
    if (energy) {
      this.energy = {
        bass: Number(energy.bass) || 0,
        mid: Number(energy.mid) || 0,
        treble: Number(energy.treble) || 0,
        rms: Number(energy.rms) || 0,
      };
    }
    this.activeEngine?.setEnergy(this.energy);
  }

  setStyleWeights(weightsArray) {
    for (let i = 0; i < 8; i++) {
      const v = Number(weightsArray?.[i]);
      this.weights[i] = Number.isFinite(v) ? Math.min(1.25, Math.max(0, v)) : 0;
    }
    this.activeEngine?.setStyleWeights(this.weights);
  }

  toggleScatter(forceValue = null) {
    if (this.disposed || !this.activeEngine) return this.isScattered;
    this.isScattered = Boolean(this.activeEngine.toggleScatter(forceValue));
    console.info("[AirDeNoel:Scene] Scatter toggled:", this.isScattered, "style:", this.treeStyle);
    return this.isScattered;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    window.removeEventListener("resize", this.resize);
    this.orbit.dispose();
    this.activeEngine?.dispose();
    this.activeEngine = null;
    this.backdrop.dispose();
    this.treeTarget.dispose();
    for (const object of this.compositeScene.children) {
      object.geometry.dispose();
      object.material.dispose();
    }
    this.sharedRenderer.setRenderTarget(null);
    const gl = this.sharedRenderer.getContext();
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.sharedRenderer.dispose();
  }
}
