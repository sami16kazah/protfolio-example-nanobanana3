import * as THREE from 'three';
import type { OrbitTileArt } from '../orbitTiles';
import { renderTextTexture, type DepthText } from './canvasArt';
import {
  dustFragment, dustVertex, finalFragment, frontFragment, frontVertex, nameFragment, nameVertex, plateFragment, quadVertex, spriteFragment,
} from './journeyShaders';

/** One picture of the journey, painted around the next one (see scripts/nanobanana/journey.py). */
export interface SceneManifest {
  id: string;
  tone: 'dark' | 'light';
  accent: string;
  files: { xs: string; sm: string; lg: string };
  relief?: string;
  matte?: string;
  depth0: number;
  sun?: { x: number; y: number };
  /** Height of the horizon in the middle of the first picture (0 = top). */
  limb?: number;
  portal?: { x: number; y: number; w: number; soft?: number; round?: number };
  fronts: { id: string; file: string; aspect: number; kind: 'frame' | 'object' | 'subject' }[];
}

export interface OrbitHover {
  id: string;
  code: string;
  label: string;
  detail: string;
  accent: string;
  target: string;
}

export interface Anchor {
  el: HTMLElement;
  scene: number;
  /** Picture coordinates, 0…1 from the top left. */
  x: number;
  y: number;
}

interface Options {
  scenes: SceneManifest[];
  assetBase: string;
  quality: 'lg' | 'sm';
  reducedMotion: boolean;
  onProgress?: (share: number) => void;
  onReady?: () => void;
  onOrbitHover?: (tile: OrbitHover | null) => void;
  onFrame?: (journey: Journey) => void;
}

/** Aspect ratio of every picture. */
const A = 16 / 9;
/** Pictures are a touch larger than the window, so leaning against the pointer never shows an edge. */
const OVERSCAN = 1.045;
/** The pictures hold about this much detail; drawing more pixels only costs frames. */
const PIXEL_BUDGET = { lg: 2.4e6, sm: 1.5e6 };

/** beta: how close it hangs (it rushes past earlier), rest: how far outside the window it waits. */
const FRONT: Record<string, { beta: number; lean: number; drift: number; rest?: number }> = {
  clouds: { beta: 0.42, lean: 0.03, drift: 0.02 },
  racks: { beta: 0.5, lean: 0.035, drift: 0, rest: 1.3 },
  desk: { beta: 0.42, lean: 0.03, drift: 0 },
  parts: { beta: 0.5, lean: 0.04, drift: 0, rest: 1.1 },
  stacks: { beta: 0.45, lean: 0.035, drift: 0 },
  subject: { beta: 0.1, lean: 0.012, drift: 0 },
};

type Mat = THREE.ShaderMaterial;
type Quad = THREE.Mesh<THREE.PlaneGeometry, Mat>;

interface Scene {
  man: SceneManifest;
  plate: Quad;
  /** Portal centre in picture units (height = 1, origin in the middle) and its size. */
  px: number;
  py: number;
  r: number;
  fronts: { mesh: Quad; kind: string; beta: number; lean: number; rest: number; ready: boolean }[];
  ready: boolean;
  full: boolean;
}

const clamp = THREE.MathUtils.clamp;
const smoothstep = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * One continuous camera move through nested pictures. Position u is a single number: u = 2 shows picture 2 edge to
 * edge, u = 2.5 is halfway (in magnification) into the frame inside it that holds picture 3.
 */
export class Journey {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, -10, 10);
  private target: THREE.WebGLRenderTarget;
  private finalScene = new THREE.Scene();
  private finalMat: Mat;
  private quad = new THREE.PlaneGeometry(1, 1);
  private scenes: Scene[] = [];
  private dust: THREE.Points<THREE.BufferGeometry, Mat>;
  private name: Quad | null = null;
  private nameAspect = 1;
  private nameRun = 1;
  /** Arabic letters reach below the line, so that name stands a little higher over the planet. */
  private nameLift = 0;
  private tiles: { mesh: Quad; art: OrbitTileArt; phase: number; sx: number; sy: number; size: number }[] = [];
  private ring: THREE.LineLoop | null = null;
  private anchors = new Set<Anchor>();
  private loader = new THREE.ImageBitmapLoader();
  private blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);

  private view = { w: A, k: OVERSCAN };
  /** Point of the window that stands still during the current dive (window height = 1). */
  private fix = new THREE.Vector2();
  private goal = 0;
  private u = 0;
  private jump: { from: number; to: number; t: number; time: number } | null = null;
  private boot = { t: 0, on: false, done: false, from: 0 };
  private rise = 0;
  private pointer = new THREE.Vector2();
  private pointerGoal = new THREE.Vector2();
  private pointerPx = new THREE.Vector2(-1, -1);
  private speed = 0;
  private lastLog = 0;
  private blue = { on: false, r: 0, x: 0, y: 0 };
  private hovered: OrbitHover | null = null;
  private finale = 0;
  private finaleGoal = 0;
  private time = 0;
  private last = 0;
  private raf = 0;
  private disposed = false;
  private upgrades: (() => Promise<void>)[] = [];
  /** Slower graphics chips get fewer pixels instead of fewer frames. */
  private pace = { scale: 1, sum: 0, n: 0, before: 0, fixed: false };

  constructor(private canvas: HTMLCanvasElement, private opts: Options) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.renderer.sortObjects = true;
    this.loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    this.blank.needsUpdate = true;
    this.target = new THREE.WebGLRenderTarget(2, 2, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.finalMat = new THREE.ShaderMaterial({
      vertexShader: quadVertex,
      fragmentShader: finalFragment,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uScene: { value: this.target.texture }, uSize: { value: new THREE.Vector2(1, 1) }, uCenter: { value: new THREE.Vector2(0.5, 0.5) },
        uBlur: { value: 0 }, uGlow: { value: 1 }, uTime: { value: 0 }, uVignette: { value: 0.4 },
        uBlue: { value: new THREE.Vector3() }, uLens: { value: new THREE.Vector3() },
      },
    });
    const full = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), this.finalMat);
    full.frustumCulled = false;
    this.finalScene.add(full);

    this.scenes = opts.scenes.map((man, i) => this.buildScene(man, i));
    this.dust = this.buildDust();
    this.scene.add(this.dust);
    this.resize();
    this.load();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  // ---------------------------------------------------------------- building

  private buildScene(man: SceneManifest, i: number): Scene {
    const p = man.portal;
    const mat = new THREE.ShaderMaterial({
      vertexShader: quadVertex,
      fragmentShader: plateFragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uMap: { value: this.blank }, uRelief: { value: this.blank }, uHasRelief: { value: 0 }, uDepth0: { value: man.depth0 },
        uDolly: { value: 0 }, uShift: { value: new THREE.Vector2() },
        uPortal: { value: new THREE.Vector4(p?.x ?? 0.5, 1 - (p?.y ?? 0.5), p?.w ?? 0.2, p?.w ?? 0.2) },
        uEdge: { value: 0.01 }, uOrganic: { value: 0 }, uRound: { value: 0 }, uOpacity: { value: 0 }, uTime: { value: 0 }, uLive: { value: 0 },
        uSun: { value: 0 }, uSunAt: { value: new THREE.Vector2(man.sun?.x ?? 0.9, 1 - (man.sun?.y ?? 0.5)) }, uFx: { value: i },
      },
    });
    const plate = new THREE.Mesh(this.quad, mat);
    plate.renderOrder = i * 2;
    plate.frustumCulled = false;
    plate.visible = false;
    this.scene.add(plate);
    const fronts = man.fronts.map((f, j) => {
      const spec = FRONT[f.id] ?? { beta: 0.3, lean: 0.03, drift: 0 };
      const mesh: Quad = new THREE.Mesh(
        this.quad,
        new THREE.ShaderMaterial({
          vertexShader: frontVertex, fragmentShader: frontFragment, transparent: true, depthTest: false, depthWrite: false,
          uniforms: { uMap: { value: this.blank }, uOpacity: { value: 0 }, uTime: { value: 0 }, uDrift: { value: spec.drift },
            uClip: { value: new THREE.Vector4(0, 0, 9, 9) }, uClipSoft: { value: 0.002 },
          },
        }),
      );
      // A person standing in a picture belongs to that picture; everything else hangs in front of all of them.
      mesh.renderOrder = f.kind === 'subject' ? i * 2 + 1 : f.kind === 'object' ? 0.25 : 200 - i * 4 + j;
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.scene.add(mesh);
      return { mesh, kind: f.kind, beta: spec.beta, lean: spec.lean, rest: spec.rest ?? 1, ready: false };
    });
    return { man, plate, px: ((p?.x ?? 0.5) - 0.5) * A, py: 0.5 - (p?.y ?? 0.5), r: p?.w ?? 0.2, fronts, ready: false, full: false };
  }

  private buildDust() {
    const n = this.opts.quality === 'lg' ? 420 : 200;
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.12 + Math.pow(Math.random(), 0.6) * 0.95;
      seed.set([Math.cos(a) * r, Math.sin(a) * r, Math.random()], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    const pts = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: dustVertex, fragmentShader: dustFragment, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: {
          uZoom: { value: 0 }, uTime: { value: 0 }, uPixel: { value: 1 }, uSpeed: { value: 0 }, uCenter: { value: new THREE.Vector2() },
          uColor: { value: new THREE.Color('#ffe9c8') }, uOpacity: { value: 0 },
        },
      }),
    );
    pts.frustumCulled = false;
    pts.renderOrder = 400;
    return pts;
  }

  // ---------------------------------------------------------------- loading

  private async texture(file: string): Promise<THREE.Texture> {
    const bmp = await this.loader.loadAsync(this.opts.assetBase + file);
    const tex = new THREE.Texture(bmp);
    tex.flipY = false;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    if (!this.disposed) this.renderer.initTexture(tex);
    return tex;
  }

  /** Small versions of every picture first (the opening shot needs them all), then the sharp ones, nearest first. */
  private async load() {
    let done = 0;
    const total = this.scenes.length + 1;
    const step = () => this.opts.onProgress?.(++done / total);
    const sharp = (s: Scene) => async () => {
      const tex = await this.texture(s.man.files[this.opts.quality]);
      if (this.disposed) return;
      s.plate.material.uniforms.uMap.value = tex;
      s.full = true;
    };
    const extras = (s: Scene) => async () => {
      if (s.man.relief) {
        const tex = await this.texture(s.man.relief);
        s.plate.material.uniforms.uRelief.value = tex;
        s.plate.material.uniforms.uHasRelief.value = 1;
      }
      for (const [j, f] of s.man.fronts.entries()) {
        if (s.fronts[j].ready) continue;
        const tex = await this.texture(f.file);
        if (this.disposed) return;
        s.fronts[j].mesh.material.uniforms.uMap.value = tex;
        s.fronts[j].ready = true;
      }
    };
    await Promise.allSettled([
      ...this.scenes.map(async (s) => {
        const tex = await this.texture(s.man.files.xs);
        if (!s.full) s.plate.material.uniforms.uMap.value = tex;
        // The opening shot starts with you standing by the lake.
        const you = s.man.fronts.findIndex((f) => f.kind === 'subject');
        if (you >= 0) {
          s.fronts[you].mesh.material.uniforms.uMap.value = await this.texture(s.man.fronts[you].file);
          s.fronts[you].ready = true;
        }
        s.ready = true;
        step();
      }),
      sharp(this.scenes[0])().then(step),
    ]);
    if (this.disposed) return;
    this.opts.onReady?.();
    this.upgrades = [extras(this.scenes[0]), ...this.scenes.slice(1).flatMap((s) => [sharp(s), extras(s)])];
    while (this.upgrades.length && !this.disposed) {
      // Let the opening shot finish before uploading large pictures, so it never stutters.
      if (this.boot.on) await new Promise((r) => setTimeout(r, 120));
      else await this.upgrades.shift()!().catch((e) => console.warn('[2027] picture failed to load', e));
    }
  }

  // ---------------------------------------------------------------- public API

  /** The opening shot: from deep inside the last picture back out to orbit. */
  open(skip = false) {
    if (this.boot.on || this.boot.done) return;
    if (skip || this.opts.reducedMotion || this.goal > 0.02) {
      this.boot.done = true;
      this.u = this.goal;
      return;
    }
    this.boot = { t: 0, on: true, done: false, from: this.scenes.length - 1 + 0.02 };
    this.u = this.boot.from;
  }

  get started() {
    return this.boot.done;
  }

  get opening() {
    return this.boot.on;
  }

  setGoal(u: number, finale = 0) {
    this.goal = clamp(u, 0, this.scenes.length - 1 + 0.3);
    this.finaleGoal = finale;
    if (this.boot.on && this.goal > 0.03) {
      this.boot.on = false;
      this.boot.done = true;
    }
  }

  /** Navigation: travel straight from here to there, whatever the page scrolls past in between. */
  jumpTo(u: number, time: number) {
    this.boot.on = false;
    this.boot.done = true;
    this.jump = this.opts.reducedMotion ? null : { from: this.u, to: u, t: 0, time };
  }

  setBlueprint(on: boolean, x = window.innerWidth / 2, y = window.innerHeight / 2) {
    const dpr = this.renderer.getPixelRatio();
    this.blue.on = on;
    if (on || this.blue.r > 0) {
      this.blue.x = x * dpr;
      this.blue.y = (window.innerHeight - y) * dpr;
    }
  }

  setPointer(nx: number, ny: number, px: number, py: number, open: boolean) {
    this.pointerGoal.set(nx, ny);
    const dpr = this.renderer.getPixelRatio();
    this.pointerPx.set(open ? px * dpr : -1, (window.innerHeight - py) * dpr);
    this.hover(open ? nx : 9, ny);
  }

  clearPointer() {
    this.pointerGoal.set(0, 0);
    this.pointerPx.set(-1, -1);
    this.hover(9, 9);
  }

  getHovered() {
    return this.hovered;
  }

  addAnchor(a: Anchor) {
    this.anchors.add(a);
    return () => {
      this.anchors.delete(a);
    };
  }

  setName(spec: DepthText) {
    const { texture, aspect, runRatio } = renderTextTexture(spec);
    texture.colorSpace = THREE.NoColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.nameAspect = aspect;
    this.nameRun = runRatio;
    this.nameLift = spec.rtl ? 0.29 : 0;
    if (!this.name) {
      this.name = new THREE.Mesh(
        this.quad,
        new THREE.ShaderMaterial({
          vertexShader: nameVertex, fragmentShader: nameFragment, transparent: true, depthTest: false, depthWrite: false,
          uniforms: {
            uMap: { value: texture }, uMatte: { value: this.blank }, uHasMatte: { value: 0 }, uOpacity: { value: 0 }, uPlate: { value: new THREE.Vector3(0, 0, 1) },
            uSun: { value: 0 }, uSunAt: { value: this.scenes[0].plate.material.uniforms.uSunAt.value },
          },
        }),
      );
      this.name.renderOrder = 0.4;
      this.name.frustumCulled = false;
      this.scene.add(this.name);
      const matte = this.scenes[0].man.matte;
      if (matte)
        this.texture(matte).then((t) => {
          this.name!.material.uniforms.uMatte.value = t;
          this.name!.material.uniforms.uHasMatte.value = 1;
          this.tiles.forEach((o) => {
            o.mesh.material.uniforms.uMatte.value = t;
            o.mesh.material.uniforms.uHasMatte.value = 1;
          });
        });
    } else {
      (this.name.material.uniforms.uMap.value as THREE.Texture).dispose();
      this.name.material.uniforms.uMap.value = texture;
    }
  }

  /** The capability tiles of the original orbital hero: here they really are in orbit. */
  setOrbit(arts: OrbitTileArt[]) {
    arts.forEach((art, i) => {
      const map = new THREE.CanvasTexture(art.canvas);
      map.generateMipmaps = true;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      const mesh: Quad = new THREE.Mesh(
        this.quad,
        new THREE.ShaderMaterial({
          vertexShader: nameVertex, fragmentShader: spriteFragment, transparent: true, depthTest: false, depthWrite: false,
          uniforms: {
            uMap: { value: map }, uMatte: { value: this.name?.material.uniforms.uMatte.value ?? this.blank },
            uHasMatte: { value: this.name?.material.uniforms.uHasMatte.value ?? 0 }, uBehind: { value: 0 }, uOpacity: { value: 0 }, uDim: { value: 1 },
            uPlate: { value: new THREE.Vector3(0, 0, 1) },
          },
        }),
      );
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.tiles.push({ mesh, art, phase: (i / arts.length) * Math.PI * 2, sx: 9, sy: 9, size: 0 });
    });
    const pts = Array.from({ length: 180 }, (_, i) => new THREE.Vector3(Math.cos((i / 180) * Math.PI * 2), Math.sin((i / 180) * Math.PI * 2), 0));
    this.ring = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: '#9fb4ff', transparent: true, opacity: 0, depthTest: false }),
    );
    this.ring.frustumCulled = false;
    this.ring.renderOrder = 0.3;
    this.scene.add(this.ring);
  }

  /** The frame inside picture i, in CSS pixels (the projects play inside the studio's wall display). */
  portalRect(i: number): { x: number; y: number; w: number; h: number } {
    const s = this.scenes[i];
    const { scale, cx, cy } = this.placement(i);
    const vh = window.innerHeight;
    const w = s.r * A * scale * vh;
    const h = s.r * scale * vh;
    return { x: window.innerWidth / 2 + (s.px - cx) * scale * vh - w / 2, y: vh / 2 - (s.py - cy) * scale * vh - h / 2, w, h };
  }

  /** How large picture i currently is (1 = edge to edge) and the point on screen the camera dives towards. */
  sheet(i: number): { s: number; ox: number; oy: number } {
    return { s: this.placement(i).s, ox: (this.fix.x / this.view.w + 0.5) * window.innerWidth, oy: (0.5 - this.fix.y) * window.innerHeight };
  }

  /** Magnification relative to the first picture. */
  get zoom() {
    return Math.exp(this.logZoom(this.u));
  }

  get position() {
    return this.u;
  }

  get tone(): 'dark' | 'light' {
    // The bar and the ruler sit at the rim of the window, which the next picture reaches last.
    return this.scenes[clamp(Math.floor(this.u + 0.24), 0, this.scenes.length - 1)].man.tone;
  }

  resize() {
    const w = window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.opts.quality === 'lg' ? 1.5 : 1.75, Math.sqrt(PIXEL_BUDGET[this.opts.quality] / (w * h))) * this.pace.scale;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const v = w / h;
    this.view = { w: v, k: Math.max(1, v / A) * OVERSCAN };
    this.camera.left = -v / 2;
    this.camera.right = v / 2;
    this.camera.updateProjectionMatrix();
    this.target.setSize(Math.round(w * dpr), Math.round(h * dpr));
    this.finalMat.uniforms.uSize.value.set(Math.round(w * dpr), Math.round(h * dpr));
    this.dust.material.uniforms.uPixel.value = dpr;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.scene.traverse((o) => {
      const m = o as Quad;
      const mat = m.material as Mat | undefined;
      if (mat?.uniforms) Object.values(mat.uniforms).forEach((x) => x.value instanceof THREE.Texture && x.value.dispose());
      mat?.dispose?.();
    });
    this.quad.dispose();
    this.target.dispose();
    this.renderer.dispose();
  }

  // ---------------------------------------------------------------- geometry of the zoom

  /** On tall screens only a slice of each picture fits: rest where its frame and its subject are. */
  private focus(i: number): number {
    const s = this.scenes[i];
    if (!s) return 0;
    const room = Math.max(0, (A - this.view.w / this.view.k) / 2);
    const want = s.man.id === 'lake' ? 0.3 : s.px * (i === 0 ? 0.9 : 0.62);
    return clamp(want, -room, room);
  }

  private split(u: number) {
    const i = Math.min(this.scenes.length - 1, Math.max(0, Math.floor(u + 1e-5)));
    return { i, t: u - i };
  }

  private logZoom(u: number) {
    const { i, t } = this.split(u);
    let l = 0;
    for (let k = 0; k < i; k++) l -= Math.log(this.scenes[k].r);
    return l - Math.log(this.scenes[i].r) * t;
  }

  /** The camera seen from picture j: how large it is drawn and which of its points is in the middle of the window. */
  private placement(j: number): { scale: number; s: number; cx: number; cy: number } {
    const { i, t } = this.split(this.u);
    const a = this.scenes[i];
    const last = i === this.scenes.length - 1;
    const f0 = this.focus(i);
    const f1 = last ? 0 : this.focus(i + 1);
    let s = Math.pow(a.r, -t);
    const k = (1 - Math.pow(a.r, t)) / (1 - a.r);
    let cx = last ? f0 : a.px * k + f0 * (1 - k) + a.r * f1 * k;
    let cy = last ? 0 : a.py * k;
    if (last) s = 1 + t * 0.6;
    // Translate the camera from picture i into picture j.
    for (let n = i; n < j; n++) {
      const q = this.scenes[n];
      cx = (cx - q.px) / q.r;
      cy = (cy - q.py) / q.r;
      s *= q.r;
    }
    for (let n = i - 1; n >= j; n--) {
      const q = this.scenes[n];
      cx = q.px + cx * q.r;
      cy = q.py + cy * q.r;
      s /= q.r;
    }
    return { scale: this.view.k * s, s, cx, cy };
  }

  // ---------------------------------------------------------------- per frame

  private tick = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const frame = now - this.last;
    const dt = Math.min(0.05, frame / 1000);
    this.last = now;
    if (document.hidden) return;
    this.keepPace(frame);
    this.time += this.opts.reducedMotion ? 0 : dt;
    this.advance(dt);
    this.draw(dt);
    this.opts.onFrame?.(this);
  };

  /** Watch the real frame rate; below about 48 fps, draw at a lower resolution, as long as that helps. */
  private keepPace(ms: number) {
    const p = this.pace;
    if (p.fixed || !this.boot.done || this.upgrades.length || ms > 250) return;
    p.sum += ms;
    if (++p.n < 40) return;
    const mean = p.sum / p.n;
    p.sum = p.n = 0;
    if (p.before && mean > p.before * 0.93) {
      // Fewer pixels made no difference, so the limit is elsewhere (a 30 Hz screen, power saving): back to sharp.
      p.scale = Math.min(1, p.scale / 0.84);
      p.fixed = true;
    } else if (mean > 21 && p.scale > 0.6) {
      p.before = mean;
      p.scale *= 0.84;
    } else {
      p.before = 0;
      return;
    }
    this.resize();
  }

  private advance(dt: number) {
    if (this.boot.on) {
      this.boot.t = Math.min(1, this.boot.t + dt / 4.2);
      this.u = this.boot.from * (1 - easeInOut(this.boot.t));
      if (this.boot.t >= 1) {
        this.boot.on = false;
        this.boot.done = true;
      }
    } else if (this.jump) {
      this.jump.t = Math.min(1, this.jump.t + dt / this.jump.time);
      this.u = mix(this.jump.from, this.jump.to, easeInOut(this.jump.t));
      if (this.jump.t >= 1) this.jump = null;
    } else if (this.boot.done) {
      if (this.opts.reducedMotion) this.u = Math.round(this.goal);
      else {
        this.u += (this.goal - this.u) * (1 - Math.exp(-dt * 9));
        if (Math.abs(this.goal - this.u) < 1e-4) this.u = this.goal;
      }
    }
    const log = this.logZoom(this.u);
    const v = dt > 0 ? (log - this.lastLog) / dt : 0;
    this.lastLog = log;
    this.speed += (v - this.speed) * (1 - Math.exp(-dt * 14));
    this.pointer.lerp(this.pointerGoal, 1 - Math.exp(-dt * 5));
    this.finale += (this.finaleGoal - this.finale) * (1 - Math.exp(-dt * 2.2));
    const up = this.boot.done && this.u < 0.5 && this.finaleGoal < 0.5 ? 1 : 0;
    this.rise += (up - this.rise) * (1 - Math.exp(-dt * (up ? 2.1 : 5)));
    const full = Math.hypot(this.finalMat.uniforms.uSize.value.x, this.finalMat.uniforms.uSize.value.y);
    this.blue.r = this.blue.on ? Math.min(full, this.blue.r + (full * 0.25 + this.blue.r * 2.6) * dt) : Math.max(0, this.blue.r - (full * 0.25 + this.blue.r * 2.6) * dt);
  }

  private place(mesh: Quad, w: number, h: number, x: number, y: number) {
    mesh.scale.set(w, h, 1);
    mesh.position.set(x, y, 0);
  }

  private draw(dt: number) {
    const { i, t } = this.split(this.u);
    const n = this.scenes.length;
    const lean = this.opts.reducedMotion ? 0 : 1;

    let veil = 1;
    for (let j = 0; j < n; j++) {
      const s = this.scenes[j];
      const { scale, s: rel, cx, cy } = this.placement(j);
      if (j === i) veil = 1;
      // Visible: the picture we are in, the two nested inside it, and nothing we have already flown through.
      const on = s.ready && j >= i && j <= i + 3 && rel > 0.004;
      s.plate.visible = on;
      const m = s.plate.material.uniforms;
      const near = smoothstep(rel, 0.55, 1) * lean;
      const ox = -cx * scale - this.pointer.x * 0.008 * near;
      const oy = -cy * scale - this.pointer.y * 0.006 * near;
      if (on) {
        this.place(s.plate, A * scale, scale, ox, oy);
        m.uTime.value = this.time;
        m.uDolly.value = (1 - 1 / Math.max(1, rel)) * 0.62;
        m.uShift.value.set(this.pointer.x * 0.013 * near, this.pointer.y * 0.011 * near);
        m.uLive.value = smoothstep(rel, 0.25, 0.8) * lean;
        const from = this.scenes[j - 1];
        if (j === i || !from) {
          m.uOpacity.value = 1;
          m.uEdge.value = 0;
          m.uOrganic.value = 0;
          m.uRound.value = 0;
        } else {
          const soft = from.man.portal?.soft ?? 0;
          const grown = smoothstep(rel, 0.5, 1);
          m.uOrganic.value = soft ? 1 - grown : 0;
          // Whatever is nested behind a gap in the clouds stays hidden until the gap opens.
          if (soft) veil *= smoothstep(rel, 0.17, 0.42);
          m.uOpacity.value = veil;
          m.uEdge.value = soft ? 0.16 * (1 - grown) : 0.012;
          m.uRound.value = (from.man.portal?.round ?? 0) * (1 - smoothstep(rel, 0.6, 0.95));
        }
        if (m.uFx.value === 0) m.uSun.value = 0.02 + 0.05 * this.rise + 0.3 * this.finale;
      }

      for (const [q, f] of s.fronts.entries()) {
        const spec = s.man.fronts[q];
        const show = on && f.ready;
        f.mesh.visible = false;
        if (!show) continue;
        const fly = rel > 1 ? f.rest / Math.max(0.02, 1 - f.beta * (rel - 1)) : mix(1, f.rest, smoothstep(rel, 0.45, 1));
        const soft = this.scenes[j - 1]?.man.portal?.soft ?? 0;
        let o = f.kind === 'subject' ? veil : veil * (soft ? smoothstep(rel, 0.4, 0.9) : 1) * (1 - smoothstep(fly / f.rest, 1.7, 3.2));
        if (rel > 1 && 1 - f.beta * (rel - 1) < 0.05) o = 0;
        const px = -this.pointer.x * f.lean * near;
        const py = -this.pointer.y * f.lean * 0.7 * near;
        const u2 = f.mesh.material.uniforms;
        if (f.kind === 'object') {
          // A satellite crosses the first picture on its own slow orbit.
          const portrait = this.view.w < 0.9;
          const drift = ((this.time * 0.008 + 0.2) % 1.3) - 0.15;
          const size = (portrait ? 0.15 : 0.25) * fly * scale;
          o = smoothstep(this.rise, 0.2, 0.9) * (1 - smoothstep(fly * rel, 1.15, 1.9)) * (1 - this.finale);
          this.place(f.mesh, size * spec.aspect, size, mix(0.42, -0.62, drift) * this.view.w + px * 1.6, 0.33 - 0.12 * Math.sin(drift * 2.6) + (rel - 1) * 0.5 + py);
          f.mesh.rotation.z = -0.25 + Math.sin(this.time * 0.13) * 0.06;
        } else {
          const e = f.kind === 'subject' ? 1 + (Math.max(1, rel) - 1) * 0.12 : fly;
          this.place(f.mesh, A * scale * e, scale * e, ox * e + px, oy * e + py);
        }
        if (f.kind !== 'object' && rel < 1 && j > 0) u2.uClip.value.set(ox, oy, (A * scale) / 2, scale / 2);
        else u2.uClip.value.set(0, 0, 99, 99);
        u2.uClipSoft.value = soft ? 0.22 * scale : 0.003;
        u2.uOpacity.value = o;
        u2.uTime.value = this.time;
        f.mesh.visible = o > 0.004;
      }
    }

    this.drawHero(dt);

    // ---- dust, motion blur and glow follow the point the camera is diving towards
    const a = this.scenes[i];
    const lastScene = i === n - 1;
    const fx = lastScene ? 0 : a.px / (1 - a.r);
    const fy = lastScene ? 0 : a.py / (1 - a.r);
    const p = this.placement(i);
    const sx = (fx - p.cx) * p.scale;
    const sy = (fy - p.cy) * p.scale;
    this.fix.set(sx, sy);
    const f = this.finalMat.uniforms;
    f.uCenter.value.set(clamp(sx / this.view.w + 0.5, -0.5, 1.5), clamp(sy + 0.5, -0.5, 1.5));
    f.uBlur.value = this.opts.reducedMotion ? 0 : clamp(Math.abs(this.speed) * 0.034, 0, 0.16);
    f.uTime.value = this.time;
    // A bright room lights the frame around it long before the camera is inside.
    const here = this.lightOf(i);
    const light = mix(here, this.lightOf(Math.min(n - 1, i + 1)), here ? smoothstep(t, 0.7, 1) : smoothstep(t, 0.12, 0.55));
    // The first picture holds a sun of its own; a full glow on top would burn it out until the finale.
    const orbit = i === 0 ? 1 - smoothstep(t, 0.3, 0.8) : 0;
    f.uGlow.value = mix(1, 0.12, light) * mix(1, 0.34 + 0.3 * this.finale, orbit);
    f.uVignette.value = mix(0.42, 0.05, light);
    f.uBlue.value.set(this.blue.x, this.blue.y, this.blue.r);
    f.uLens.value.set(this.pointerPx.x, this.pointerPx.y, this.blue.on && this.pointerPx.x >= 0 && this.blue.r > 400 ? 130 * this.renderer.getPixelRatio() : 0);
    const d = this.dust.material.uniforms;
    d.uTime.value = this.time;
    d.uZoom.value = this.logZoom(this.u);
    d.uSpeed.value = Math.min(4, Math.abs(this.speed));
    d.uCenter.value.set(clamp(sx, -this.view.w / 2, this.view.w / 2), clamp(sy, -0.5, 0.5)).multiplyScalar(0.6);
    d.uOpacity.value = ((lastScene ? 0.08 : 0.35) + Math.min(1, Math.abs(this.speed)) * 0.5) * (1 - light * 0.8);

    this.renderer.setRenderTarget(this.target);
    this.renderer.setClearColor(0x05060c, 1);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.finalScene, this.camera2);
    this.placeAnchors();
  }

  private camera2 = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, -1, 1);
  private lightOf(i: number) {
    return this.scenes[i].man.tone === 'light' ? 1 : 0;
  }

  /** The name behind the limb, and the tiles circling the planet. */
  private drawHero(dt: number) {
    void dt;
    const { scale, s, cx, cy } = this.placement(0);
    const shown = this.u < 0.98;
    const portrait = this.view.w < 0.9;
    const limb = this.limbY();
    const plate = this.scenes[0].plate.material.uniforms;
    const ox = -cx * scale;
    if (this.name) {
      this.name.visible = shown && this.rise > 0.004;
      if (this.name.visible) {
        const run = (portrait ? 0.9 : Math.min(0.82, 1.5 / this.view.w)) * this.view.w * (this.nameLift ? 0.76 : 1);
        const w = (run / this.nameRun) * Math.pow(s, 0.35);
        const h = w / this.nameAspect;
        // It rises from behind the planet, and sets again when the camera dives.
        const e = 1 - Math.pow(1 - this.rise, 3);
        const base = (limb - cy) * Math.pow(s, 0.55) * this.view.k;
        const y = base + h * ((portrait ? 0.22 : 0.135) + this.nameLift) - (1 - e) * h * 0.62;
        this.place(this.name, w, h, (portrait ? 0 : (ox * 0.35) / s) - this.pointer.x * 0.004, y - this.pointer.y * 0.003);
        const m = this.name.material.uniforms;
        m.uOpacity.value = smoothstep(this.rise, 0.02, 0.5) * (1 - smoothstep(s, 1.6, 3.4)) * (1 - this.finale);
        m.uPlate.value.set(this.scenes[0].plate.position.x, this.scenes[0].plate.position.y, scale);
        m.uSun.value = plate.uSun.value;
      }
    }
    const show = smoothstep(this.rise, 0.35, 0.95) * (1 - smoothstep(s, 1.15, 1.9)) * (1 - this.finale) * (shown ? 1 : 0);
    const rx = portrait ? this.view.w * 0.62 : Math.min(0.80, this.view.w * 0.485);
    const ry = portrait ? 0.042 : 0.105;
    const cy0 = (limb - cy) * scale - (portrait ? -0.012 : 0.02);
    const tilt = -0.055;
    this.tiles.forEach((o) => {
      const a = o.phase + this.time * 0.045;
      const depth = Math.sin(a);
      const x = Math.cos(a) * rx * s;
      const y = -depth * ry * s;
      const near = (1 - depth) / 2;
      const front = depth > 0 ? 1 : 0;
      const size = (portrait ? 0.044 : 0.056) * mix(1.12, 0.62, near) * (this.hovered?.id === o.art.id ? 1.25 : 1);
      o.sx = x * Math.cos(tilt) - y * Math.sin(tilt) - this.pointer.x * 0.012;
      o.sy = cy0 + x * Math.sin(tilt) + y * Math.cos(tilt) - this.pointer.y * 0.008;
      o.size = size;
      const m = o.mesh.material.uniforms;
      m.uOpacity.value = show;
      m.uBehind.value = front ? 0 : 1;
      m.uDim.value = mix(1, 0.62, near);
      m.uPlate.value.set(this.scenes[0].plate.position.x, this.scenes[0].plate.position.y, scale);
      o.mesh.renderOrder = front ? 0.6 : 0.2;
      this.place(o.mesh, size * 1.35, size * 1.35, o.sx, o.sy);
      o.mesh.visible = show > 0.01;
    });
    if (this.ring) {
      this.ring.visible = show > 0.01;
      (this.ring.material as THREE.LineBasicMaterial).opacity = show * 0.16;
      this.ring.scale.set(rx * s, ry * s, 1);
      this.ring.rotation.z = tilt;
      this.ring.position.set(-this.pointer.x * 0.012, cy0 - this.pointer.y * 0.008, 0);
    }
  }

  /** Height of the horizon in the first picture. */
  private limbY() {
    return 0.5 - (this.scenes[0].man.limb ?? 0.43);
  }

  private hover(nx: number, ny: number) {
    let hit: OrbitHover | null = null;
    if (this.u < 0.1 && this.rise > 0.8 && nx < 2) {
      const x = (nx * this.view.w) / 2;
      const y = ny / 2;
      for (const o of this.tiles) {
        if (Math.abs(o.sx - x) < o.size * 0.75 && Math.abs(o.sy - y) < o.size * 0.75) {
          const { id, code, label, detail, accent, target } = o.art;
          hit = { id, code, label, detail, accent, target };
        }
      }
    }
    if (hit?.id !== this.hovered?.id) {
      this.hovered = hit;
      this.opts.onOrbitHover?.(hit);
    }
  }

  private placeAnchors() {
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    for (const a of this.anchors) {
      const { scale, s, cx, cy } = this.placement(a.scene);
      const x = vw / 2 + ((a.x - 0.5) * A - cx) * scale * vh;
      const y = vh / 2 - (0.5 - a.y - cy) * scale * vh;
      const o = smoothstep(s, 0.8, 0.98) * (1 - smoothstep(s, 1.35, 1.9)) * (a.scene === 0 ? this.rise * (1 - this.finale) : 1);
      const off = o < 0.01 || x < 8 || x > vw - 8 || y < 60 || y > vh - 8;
      a.el.style.visibility = off ? 'hidden' : 'visible';
      if (off) continue;
      a.el.style.opacity = o.toFixed(3);
      a.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }
}
