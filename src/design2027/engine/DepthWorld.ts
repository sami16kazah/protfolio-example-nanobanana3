import * as THREE from 'three';
import { proceduralPlate, renderTextTexture, type DepthText } from './canvasArt';
import { layerFragment, layerVertex, particleFragment, particleVertex } from './shaders';
import type { OrbitTileArt } from '../orbitTiles';
import { CHAMBER_OFFSET_X } from '../stage/director';

export interface LayerManifest {
  id: string;
  blend: 'opaque' | 'key' | 'add';
  depth: number;
  drift: number;
  wave: number;
  aspect: number;
  overscan?: number;
  exposure?: number;
  /** Additive layers only: packets of light run along the trails. */
  flow?: number;
  files: { lg: string; sm: string };
}

export interface ChamberManifest {
  id: string;
  fog: string;
  accent: string;
  layers: LayerManifest[];
  /** Blueprint drawing of the plate, and how the scan front crosses the picture. */
  twin?: { files: { lg: string; sm: string }; build: 'radial' | 'sweep' | 'up' | 'depth' };
  /** Depth map of the plate, for per-pixel relief. */
  relief?: { file: string; strength: number };
  /** Single cut-out objects that float on their own. */
  objects?: { id: number; file: string; aspect: number }[];
  /** Isometric platforms (used by the architecture scene, in HTML). */
  slabs?: { id: string; file: string; aspect: number }[];
  twinkle?: number;
}

/** Where a floating object rests: x / y in screen halves, depth in world units, size in screen heights. */
type Placement = [x: number, y: number, depth: number, size: number];
const PLACEMENTS: Record<string, Placement[]> = {
  hero: [
    [-0.84, -0.3, 11, 0.3],
    [0.83, -0.44, 10, 0.25],
    [0.72, 0.5, 14, 0.2],
    [-0.7, 0.58, 15, 0.2],
    [0.99, 0.1, 9, 0.2],
    [-0.99, 0.2, 9, 0.22],
    [-0.55, -0.82, 8.5, 0.22],
    [0.47, -0.88, 8, 0.2],
    [0.3, 0.68, 19, 0.12],
  ],
  skills: [
    [-0.24, -0.62, 12, 0.32],
    [0.9, 0.56, 11, 0.26],
    [-0.92, -0.78, 10, 0.24],
    [0.9, -0.56, 10, 0.28],
    [-0.22, 0.44, 17, 0.15],
    [0.1, -0.86, 9, 0.18],
    [0.6, 0.86, 18, 0.15],
    [-0.62, 0.9, 16, 0.14],
    [0.99, 0.02, 15, 0.13],
  ],
};
const BUILD_KIND = { radial: 0, sweep: 1, up: 2, depth: 3 } as const;
/** Seconds the scan front needs to turn a blueprint into the real scene. */
const BUILD_TIME = 2.6;

export interface OrbitHover {
  id: string;
  code: string;
  label: string;
  detail: string;
  accent: string;
  target: string;
}

interface WorldOptions {
  chambers: ChamberManifest[];
  assetBase: string;
  quality: 'lg' | 'sm';
  reducedMotion: boolean;
  onChamberReady?: (index: number) => void;
  onOrbitHover?: (hover: OrbitHover | null) => void;
}

/** Distance along the camera axis between two chambers. */
const GAP = 36;
/** Chambers alternate left / right (and slightly up / down), so every flight curves and turns. */
const OFFSET_X = CHAMBER_OFFSET_X;
const OFFSET_Y = [0, -1.2, -5.5, 0.9, -1.2, 0.9, -1.2, 4.5];
/** How far a stage can slide the camera sideways (world units), e.g. along the projects track. */
const TRUCK = 5.5;
const FOV = 45;
const TEXT_DEPTH = 16.5;
/** How far the camera cranes down while you read a chamber's content (world units). */
const CRANE = 2.2;
const MODE = { opaque: 0, key: 1, add: 2, text: 3 } as const;

const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

interface LayerObject {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  depth: number;
  aspect: number;
  drift: number;
  phase: number;
  plate: boolean;
  overscan: number;
  fadeIn: number;
  baseY: number;
  text?: DepthText;
  runRatio?: number;
  /** Floating object: rest placement plus its current push away from the pointer. */
  object?: { at: Placement; push: THREE.Vector2 };
  /** The lake photograph flips in right-to-left layouts, so you never stand behind the text. */
  mirrorable: boolean;
}

interface Chamber {
  index: number;
  manifest: ChamberManifest;
  origin: THREE.Vector3;
  layers: LayerObject[];
  stand?: LayerObject;
  textLayer?: LayerObject;
  loading: boolean;
  loaded: boolean;
  /** 0 = blueprint, 1 = built. */
  build: number;
  /** 0…1 arrival of the floating objects. Both restart when the camera comes back after leaving. */
  enter: number;
}

interface OrbitTile {
  art: OrbitTileArt;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  ring: number;
  angle: number;
  speed: number;
  scale: number;
}

/** Cubic Hermite position and derivative; both ends leave/arrive along `tangent`. */
function hermite(p0: THREE.Vector3, p1: THREE.Vector3, tangent: THREE.Vector3, t: number, out: THREE.Vector3, deriv: THREE.Vector3) {
  const t2 = t * t;
  const t3 = t2 * t;
  out.set(0, 0, 0)
    .addScaledVector(p0, 2 * t3 - 3 * t2 + 1)
    .addScaledVector(tangent, t3 - 2 * t2 + t + (t3 - t2))
    .addScaledVector(p1, -2 * t3 + 3 * t2);
  deriv.set(0, 0, 0)
    .addScaledVector(p0, 6 * t2 - 6 * t)
    .addScaledVector(tangent, 3 * t2 - 4 * t + 1 + (3 * t2 - 2 * t))
    .addScaledVector(p1, -6 * t2 + 6 * t);
}

export class DepthWorld {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private chambers: Chamber[] = [];
  private particles?: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private loader = new THREE.TextureLoader();
  private timer = new THREE.Timer();
  private raf = 0;
  private disposed = false;

  private target = 0;
  private pos = 0;
  private vel = 0;
  private craneTarget = 0;
  private crane = 0;
  private truckTarget = 0;
  private truck = 0;
  private pointerTarget = new THREE.Vector2();
  private pointer = new THREE.Vector2();
  private pointerNdc = new THREE.Vector2(9, 9);
  private viewAspect = 1;
  private started = false;
  private blueprint = false;
  private mirrored = false;
  private lensOn = false;
  private lensMoved = -10;
  private lensRadius = 0;
  private lensNdc = new THREE.Vector2();
  private lens = { value: new THREE.Vector3() };
  private blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);

  private orbit: OrbitTile[] = [];
  private orbitGroup = new THREE.Group();
  private orbitRings: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>[] = [];
  private raycaster = new THREE.Raycaster();
  private hovered: OrbitTile | null = null;
  /** NDC y of the hero name's slot in the HTML layout (follows scrolling). */
  private heroAnchor = 0.1;
  private heroTextY = 0;

  private camPos = new THREE.Vector3();
  private deriv = new THREE.Vector3();
  private p0 = new THREE.Vector3();
  private tangent = new THREE.Vector3(0, 0, -GAP * 1.15);
  private look = new THREE.Vector3();
  private lookTarget = new THREE.Vector3();
  private center = new THREE.Vector3();
  private fogA = new THREE.Color();
  private fogB = new THREE.Color();

  constructor(private canvas: HTMLCanvasElement, private opts: WorldOptions) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.quality === 'sm' ? 1.5 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);
    this.blank.needsUpdate = true;

    opts.chambers.forEach((manifest, index) => {
      const origin = new THREE.Vector3(OFFSET_X[index % OFFSET_X.length], OFFSET_Y[index % OFFSET_Y.length], -index * GAP);
      const chamber: Chamber = { index, manifest, origin, layers: [], loading: false, loaded: false, build: opts.reducedMotion ? 1 : 0, enter: opts.reducedMotion ? 1 : 0 };
      this.chambers.push(chamber);
      // A procedural stand-in plate, crossfaded away once the real plate has loaded.
      const backDepth = manifest.layers.find((l) => l.blend === 'opaque')?.depth ?? 30;
      chamber.stand = this.makeLayer(chamber, proceduralPlate(manifest.fog, manifest.accent, index + 1), {
        blend: 'opaque', depth: backDepth + 0.02, aspect: 16 / 9, drift: 0, wave: 0, overscan: 1.3,
      }, 1);
    });

    this.scene.add(this.orbitGroup);
    this.buildParticles();
    this.resize();
    this.loadChamber(0).then(() => opts.onChamberReady?.(0));
    this.loadChamber(1);
    this.loop();
  }

  // ---------------------------------------------------------------- public API

  /** Fractional chamber index, how far into the chamber's content you are (0…1), and a sideways truck (-1…1). */
  setTarget(position: number, crane: number, truck = 0) {
    this.target = THREE.MathUtils.clamp(position, 0, this.chambers.length - 1);
    this.craneTarget = THREE.MathUtils.clamp(crane, 0, 1);
    this.truckTarget = THREE.MathUtils.clamp(truck, -1, 1);
  }

  /** Let the hero build itself (called once the preloader lifts). */
  start() {
    this.started = true;
  }

  setMirrored(on: boolean) {
    if (on === this.mirrored) return;
    this.mirrored = on;
    this.resize();
  }

  /** Turn the whole world into its blueprint, or build it again. */
  setBlueprint(on: boolean) {
    this.blueprint = on;
  }

  /** Pointer in -1…1 (y up). `lens`: the pointer is over open scenery, so the x-ray lens may show. */
  setPointer(x: number, y: number, lens = false) {
    this.lensOn = lens;
    this.lensMoved = this.timer.getElapsed();
    this.pointerNdc.set(x, y);
    if (!this.opts.reducedMotion) this.pointerTarget.set(x, y);
  }

  clearPointer() {
    this.lensOn = false;
    this.pointerNdc.set(9, 9);
    this.pointerTarget.set(0, 0);
  }

  /** Keep the 3D hero name glued to its slot in the page layout. */
  setHeroAnchor(ndcY: number) {
    this.heroAnchor = ndcY;
  }

  getHovered(): OrbitHover | null {
    return this.hovered ? this.toHover(this.hovered) : null;
  }

  setTexts(texts: (DepthText | null)[]) {
    texts.forEach((text, i) => {
      const chamber = this.chambers[i];
      if (!chamber) return;
      if (chamber.textLayer) {
        this.disposeLayer(chamber.textLayer);
        chamber.textLayer = undefined;
      }
      if (!text) return;
      const { texture, aspect, runRatio } = renderTextTexture(text);
      const layer = this.makeLayer(chamber, texture, { blend: 'key', depth: TEXT_DEPTH, aspect, drift: i === 0 ? 0 : 0.12, wave: 0 }, 1, MODE.text);
      layer.text = text;
      layer.runRatio = runRatio;
      if (i === 0) this.heroAnchor = text.y;
      chamber.textLayer = layer;
      this.sizeLayer(layer);
    });
  }

  /** The original hero's capability tiles, orbiting through the hero chamber's depth layers. */
  setOrbit(tiles: OrbitTileArt[]) {
    this.orbit.forEach((o) => {
      o.mesh.geometry.dispose();
      o.mesh.material.map?.dispose();
      o.mesh.material.dispose();
      this.orbitGroup.remove(o.mesh);
    });
    this.orbit = tiles.map((art, i) => {
      const ring = i % 3;
      const tex = new THREE.CanvasTexture(art.canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }),
      );
      mesh.visible = false;
      this.orbitGroup.add(mesh);
      return {
        art,
        mesh,
        ring,
        angle: (Math.floor(i / 3) / 4) * Math.PI * 2 + ring * 0.52 + 0.35,
        speed: ring === 0 ? 0.15 : ring === 1 ? -0.115 : 0.09,
        scale: 1,
      };
    });
    if (!this.orbitRings.length) {
      ['#6366f1', '#10b981', '#f59e0b'].forEach((color) => {
        const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 180 }, () => new THREE.Vector3()));
        const line = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
        line.frustumCulled = false;
        this.orbitRings.push(line);
        this.orbitGroup.add(line);
      });
    }
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.viewAspect = w / h;
    this.camera.aspect = this.viewAspect;
    this.camera.updateProjectionMatrix();
    for (const chamber of this.chambers) {
      for (const layer of this.allLayers(chamber)) this.sizeLayer(layer);
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as (THREE.Material & { map?: THREE.Texture | null; uniforms?: Record<string, { value: unknown }> }) | undefined;
      if (mat) {
        (mat.uniforms?.uMap?.value as THREE.Texture | undefined)?.dispose();
        mat.map?.dispose();
        mat.dispose();
      }
    });
    this.blank.dispose();
    this.renderer.dispose();
  }

  // ---------------------------------------------------------------- construction

  private allLayers(chamber: Chamber): LayerObject[] {
    const list = [...chamber.layers];
    if (chamber.stand) list.push(chamber.stand);
    if (chamber.textLayer) list.push(chamber.textLayer);
    return list;
  }

  private disposeLayer(layer: LayerObject) {
    this.scene.remove(layer.mesh);
    (layer.mesh.material.uniforms.uMap.value as THREE.Texture | null)?.dispose();
    layer.mesh.material.dispose();
    layer.mesh.geometry.dispose();
  }

  private makeLayer(
    chamber: Chamber,
    texture: THREE.Texture,
    spec: Pick<LayerManifest, 'blend' | 'depth' | 'aspect' | 'drift' | 'wave' | 'overscan' | 'exposure' | 'flow'> & { id?: string },
    initialOpacity: number,
    mode: number = MODE[spec.blend],
    placement?: Placement,
  ): LayerObject {
    const wave = spec.wave > 0;
    const geometry = new THREE.PlaneGeometry(1, 1, wave ? 48 : 1, wave ? 27 : 1);
    const material = new THREE.ShaderMaterial({
      vertexShader: layerVertex,
      fragmentShader: layerFragment,
      uniforms: {
        uMap: { value: texture },
        uTwin: { value: this.blank },
        uRelief: { value: this.blank },
        uHasTwin: { value: 0 },
        uHasRelief: { value: 0 },
        uAccent: { value: new THREE.Color(chamber.manifest.accent) },
        uFlow: { value: spec.flow ?? 0 },
        uTwinkle: { value: (mode === MODE.opaque || mode === MODE.key) && !placement ? chamber.manifest.twinkle ?? 0 : 0 },
        uBuild: { value: 1 },
        // You stay real, even when the world around you is still a drawing.
        uDrawable: { value: spec.id === 'subject' ? 0 : 1 },
        uBuildKind: { value: BUILD_KIND[chamber.manifest.twin?.build ?? 'radial'] },
        uAspect: { value: spec.aspect },
        uEdge: { value: (mode === MODE.key || mode === MODE.add) && !placement ? 1 : 0 },
        uShift: { value: new THREE.Vector2() },
        // One shared lens for every layer, so it cuts through the whole stack.
        uLens: this.lens,
        uTexel: { value: new THREE.Vector2(1.5 / 1376, 1.5 / 768) },
        uMode: { value: mode },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uFogAmt: { value: 0 },
        uFog: { value: new THREE.Color(chamber.manifest.fog) },
        uWave: { value: spec.wave },
        // Plates sit a little lower in exposure so type and UI keep their contrast.
        uExposure: { value: spec.exposure ?? (mode === MODE.opaque ? 0.8 : mode === MODE.add ? 0.85 : mode === MODE.text ? 1 : 0.95) },
      },
      // Every layer is blended so chambers can crossfade; three sorts them back-to-front by distance.
      transparent: true,
      depthWrite: false,
      blending: mode === MODE.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(chamber.origin);
    mesh.position.z -= spec.depth;
    mesh.visible = false;
    this.scene.add(mesh);
    const plate = mode === MODE.opaque;
    const layer: LayerObject = {
      mesh,
      depth: spec.depth,
      aspect: spec.aspect,
      drift: spec.drift,
      phase: Math.random() * Math.PI * 2,
      plate,
      overscan: spec.overscan ?? (plate ? 1.3 : 1.12),
      fadeIn: initialOpacity,
      baseY: chamber.origin.y,
      object: placement && { at: placement, push: new THREE.Vector2() },
      mirrorable: chamber.manifest.id === 'credentials' && mode !== MODE.text,
    };
    this.sizeLayer(layer);
    return layer;
  }

  /** Cover-fit a plane to the viewport as seen from its chamber's rest position. */
  private sizeLayer(layer: LayerObject) {
    const visibleH = 2 * layer.depth * tanHalf;
    const visibleW = visibleH * this.viewAspect;
    if (layer.text) {
      const portrait = this.viewAspect < 0.9;
      const display = layer.text.kind === 'display';
      const share = display ? layer.text.width : portrait ? Math.min(0.9, layer.text.width + 0.25) : layer.text.width;
      let w = (visibleW * share) / (layer.runRatio ?? 1);
      let h = w / layer.aspect;
      const maxH = visibleH * (display ? 0.4 : 0.18);
      if (h > maxH) {
        h = maxH;
        w = h * layer.aspect;
      }
      layer.mesh.scale.set(w, h, 1);
      layer.mesh.position.y = layer.baseY + (layer.text.y * visibleH) / 2;
      return;
    }
    if (layer.object) {
      // Objects are sized against the shorter side, so they never fill a phone screen.
      const size = layer.object.at[3] * Math.min(visibleH, visibleW * 1.15);
      const h = layer.aspect > 1 ? size / Math.sqrt(layer.aspect) : size;
      layer.mesh.scale.set(h * layer.aspect, h, 1);
      return;
    }
    let h = visibleH * layer.overscan;
    let w = h * layer.aspect;
    const minW = visibleW * layer.overscan;
    if (w < minW) {
      const s = minW / w;
      w *= s;
      h *= s;
    }
    layer.mesh.scale.set(this.mirrored && layer.mirrorable ? -w : w, h, 1);
  }

  private buildParticles() {
    const count = this.opts.quality === 'sm' ? 900 : 1700;
    const total = this.chambers.length * GAP + 40;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const base = new THREE.Color('#dfe6ff');
    for (let i = 0; i < count; i++) {
      const z = 4 - Math.random() * total;
      positions[i * 3] = (Math.random() - 0.5) * 50;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 2] = z;
      sizes[i] = 0.5 + Math.pow(Math.random(), 3) * 2.8;
      phases[i] = Math.random();
      const idx = THREE.MathUtils.clamp(Math.floor(-z / GAP), 0, this.chambers.length - 1);
      const c = base.clone().lerp(new THREE.Color(this.chambers[idx]?.manifest.accent ?? '#ffffff'), 0.6 * Math.random());
      colors.set([c.r, c.g, c.b], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.ShaderMaterial({
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: this.renderer.getPixelRatio() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particles = new THREE.Points(geometry, material);
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 10;
    this.scene.add(this.particles);
  }

  // ---------------------------------------------------------------- loading

  private loadTexture(url: string, data = false): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (tex) => {
          tex.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          this.renderer.initTexture(tex);
          resolve(tex);
        },
        undefined,
        reject,
      );
    });
  }

  private async loadChamber(index: number): Promise<void> {
    const chamber = this.chambers[index];
    if (!chamber || chamber.loading || chamber.loaded) return;
    chamber.loading = true;
    const { layers, twin, relief, objects = [], id } = chamber.manifest;
    const base = this.opts.assetBase;
    // The plate waits for its blueprint and depth map, so it never pops from flat to relief.
    const companions = Promise.all([
      twin ? this.loadTexture(base + twin.files[this.opts.quality]).catch(() => null) : null,
      relief ? this.loadTexture(base + relief.file, true).catch(() => null) : null,
    ]);
    const results = await Promise.allSettled([
      ...layers.map(async (spec) => {
        const tex = await this.loadTexture(base + spec.files[this.opts.quality]);
        const [twinTex, reliefTex] = spec.blend === 'opaque' ? await companions : [null, null];
        if (this.disposed) return;
        const layer = this.makeLayer(chamber, tex, spec, 0);
        const u = layer.mesh.material.uniforms;
        if (twinTex) {
          u.uTwin.value = twinTex;
          u.uHasTwin.value = 1;
        }
        if (reliefTex) {
          u.uRelief.value = reliefTex;
          u.uHasRelief.value = 1;
        }
        chamber.layers.push(layer);
      }),
      ...objects.map(async (obj, i) => {
        const at = PLACEMENTS[id]?.[i];
        if (!at) return;
        const tex = await this.loadTexture(base + obj.file);
        if (this.disposed) return;
        const layer = this.makeLayer(chamber, tex, { blend: 'key', depth: at[2], aspect: obj.aspect, drift: 0, wave: 0 }, 0, MODE.key, at);
        const image = tex.image as { width: number; height: number };
        layer.mesh.material.uniforms.uTexel.value.set(1.5 / image.width, 1.5 / image.height);
        chamber.layers.push(layer);
      }),
    ]);
    results.forEach((r) => r.status === 'rejected' && console.warn('[2027] layer failed to load', r.reason));
    chamber.loaded = true;
    chamber.loading = false;
  }

  // ---------------------------------------------------------------- per frame

  /** How present a chamber is at camera position p: neighbours crossfade, plates last out and first in. */
  private weight(index: number, p: number, plate: boolean): number {
    const cur = Math.floor(p + 1e-4);
    const t = p - cur;
    if (index === cur) return 1 - THREE.MathUtils.smoothstep(t, plate ? 0.4 : 0.2, plate ? 0.8 : 0.6);
    if (index === cur + 1) return THREE.MathUtils.smoothstep(t, plate ? 0.28 : 0.4, plate ? 0.72 : 0.88);
    return 0;
  }

  /** Advance a chamber between blueprint (0) and built (1). It builds on arrival, and again after you have left it. */
  private stepBuild(chamber: Chamber, dt: number) {
    const away = Math.abs(chamber.index - this.pos);
    if (this.opts.reducedMotion) {
      chamber.build = this.blueprint ? 0 : 1;
      return;
    }
    if (away > 1.2) {
      chamber.build = 0;
      chamber.enter = 0;
      return;
    }
    const arrived = chamber.index === 0 ? this.started : away < 0.42;
    const goal = this.blueprint ? 0 : arrived || chamber.build > 0 ? 1 : 0;
    const step = dt / BUILD_TIME;
    if (arrived || chamber.enter > 0) chamber.enter = Math.min(1, chamber.enter + step);
    chamber.build = THREE.MathUtils.clamp(chamber.build + THREE.MathUtils.clamp(goal - chamber.build, -step * 1.4, step), 0, 1);
  }

  /** Relief offset, from where the camera stands in the chamber, in the plate's own uv. */
  private aimPlate(layer: LayerObject, chamber: Chamber, time: number) {
    const u = layer.mesh.material.uniforms;
    const { scale } = layer.mesh;
    if (u.uHasRelief.value) {
      const strength = (chamber.manifest.relief?.strength ?? 0) * 1.25;
      const sway = this.opts.reducedMotion ? 0 : 0.35;
      const soft = (v: number) => 0.03 * Math.tanh(v / 0.03);
      u.uShift.value.set(
        -soft(((this.camPos.x - chamber.origin.x + Math.sin(time * 0.31) * sway) / scale.x) * strength),
        -soft(((this.camPos.y - chamber.origin.y + Math.cos(time * 0.27) * sway * 0.6) / scale.y) * strength),
      );
    }
  }

  /** Each object bobs on its own clock, flies in from the outside while the scene builds, and dodges the pointer. */
  private floatObject(layer: LayerObject, chamber: Chamber, entered: number, dt: number, time: number) {
    const { at, push } = layer.object!;
    const halfH = layer.depth * tanHalf;
    const halfW = halfH * this.viewAspect;
    // On a phone the hero copy fills the middle, so the upper objects keep to the strip above the name.
    const atY = this.viewAspect < 0.9 && chamber === this.chambers[0] && at[1] > 0.4 ? Math.max(at[1], 0.66) : at[1];
    const inX = THREE.MathUtils.smoothstep(entered, 0.05 + (layer.phase / 6.3) * 0.25, 0.62 + (layer.phase / 6.3) * 0.38);
    const out = (1 - inX) * (1 - inX);
    const still = this.opts.reducedMotion ? 0 : 1;
    const dx = at[0] - this.pointerNdc.x;
    const dy = atY - this.pointerNdc.y;
    const near = Math.exp(-(dx * dx * this.viewAspect * this.viewAspect + dy * dy) * 7) * still;
    const len = Math.hypot(dx, dy) || 1;
    push.x += ((dx / len) * near * 0.16 * halfH - push.x) * (1 - Math.exp(-dt * 5));
    push.y += ((dy / len) * near * 0.16 * halfH - push.y) * (1 - Math.exp(-dt * 5));
    layer.mesh.position.set(
      chamber.origin.x + at[0] * halfW * (1 + out * 0.9) + push.x + Math.sin(time * 0.23 + layer.phase) * 0.16 * still,
      chamber.origin.y + atY * halfH * (1 + out * 0.9) + push.y + Math.sin(time * 0.41 + layer.phase * 2) * 0.2 * still,
      chamber.origin.z - layer.depth + out * 5,
    );
    layer.mesh.rotation.set(0, Math.sin(time * 0.19 + layer.phase) * 0.22 * still + push.x * 0.12, Math.sin(time * 0.27 + layer.phase * 3) * 0.07 * still - out * 0.6 - push.x * 0.06);
  }

  private toHover(o: OrbitTile): OrbitHover {
    const { id, code, label, detail, accent, target } = o.art;
    return { id, code, label, detail, accent, target };
  }

  private updateOrbit(dt: number) {
    const hero = this.chambers[0];
    if (!hero || !this.orbit.length) return;
    const portrait = this.viewAspect < 0.9;
    const visibleH = 2 * TEXT_DEPTH * tanHalf;
    const visibleW = visibleH * this.viewAspect;
    const c = this.center.copy(hero.origin);
    c.z -= TEXT_DEPTH;
    c.y = this.heroTextY;
    const rings = portrait
      ? [{ rx: 0.98, ry: 0.6, rz: 3.2 }, { rx: 1.12, ry: 0.72, rz: 4.4 }, { rx: 0, ry: 0, rz: 0 }]
      : [{ rx: 0.6, ry: 0.62, rz: 3.6 }, { rx: 0.78, ry: 0.78, rz: 5 }, { rx: 0.96, ry: 0.94, rz: 6.4 }];
    const fade = this.weight(0, this.pos, false);
    const slow = this.hovered ? 0.14 : 1;
    const point = (r: { rx: number; ry: number; rz: number }, a: number, out: THREE.Vector3) =>
      out.set(c.x + Math.cos(a) * r.rx * (visibleW / 2), c.y + Math.sin(a) * r.ry * (visibleH / 2), c.z - Math.sin(a) * r.rz);

    this.orbitRings.forEach((line, i) => {
      const r = rings[i];
      const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < attr.count; k++) {
        point(r, (k / attr.count) * Math.PI * 2, this.look);
        attr.setXYZ(k, this.look.x, this.look.y, this.look.z);
      }
      attr.needsUpdate = true;
      line.material.opacity = r.rx ? 0.18 * fade : 0;
      line.visible = r.rx > 0 && fade > 0.01;
    });

    const tileSize = portrait ? 1.0 : 1.22;
    for (const tile of this.orbit) {
      const r = rings[tile.ring];
      const hidden = r.rx === 0;
      if (!this.opts.reducedMotion) tile.angle += tile.speed * dt * slow;
      const m = tile.mesh;
      point(r, tile.angle, m.position);
      m.quaternion.copy(this.camera.quaternion);
      tile.scale += ((this.hovered === tile ? 1.16 : 1) - tile.scale) * Math.min(1, dt * 10);
      m.scale.setScalar(tileSize * tile.scale);
      // As in the original: tiles crossing in front of the name step back in opacity.
      const inFront = m.position.z > c.z;
      const dx = Math.abs(m.position.x - c.x);
      const dy = m.position.y - c.y;
      const overName = dx < visibleW * 0.3 && Math.abs(dy) < visibleH * 0.14;
      // …and so do tiles passing under the copy, buttons and links below it.
      const overCopy = dx < visibleW * (portrait ? 0.5 : 0.24) && dy < -visibleH * 0.08 && dy > -visibleH * 0.46;
      const dim = this.hovered === tile ? 1 : overCopy ? 0.12 : inFront && overName ? 0.28 : 1;
      m.material.opacity = hidden ? 0 : fade * dim;
      m.visible = !hidden && fade > 0.01;
    }
  }

  private updateHover() {
    if (this.pointerNdc.x > 2 || !this.orbit.length) {
      this.setHovered(null);
      return;
    }
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const meshes = this.orbit.filter((o) => o.mesh.visible && o.mesh.material.opacity > 0.5).map((o) => o.mesh);
    const hit = this.raycaster.intersectObjects(meshes, false)[0];
    this.setHovered(hit ? this.orbit.find((o) => o.mesh === hit.object) ?? null : null);
  }

  private setHovered(tile: OrbitTile | null) {
    if (tile === this.hovered) return;
    this.hovered = tile;
    this.opts.onOrbitHover?.(tile ? this.toHover(tile) : null);
  }

  private loop = (now?: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    this.timer.update(now);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const time = this.timer.getElapsed();

    // Critically damped spring: smooth start and stop, no overshoot.
    const k = this.opts.reducedMotion ? 14 : 5.2;
    this.vel += (k * k * (this.target - this.pos) - 2 * k * this.vel) * dt;
    this.pos += this.vel * dt;
    // The spring only approaches its target; land on it, so "arrived" is a real state.
    if (Math.abs(this.target - this.pos) < 0.002 && Math.abs(this.vel) < 0.02) {
      this.pos = this.target;
      this.vel = 0;
    }
    this.crane += (this.craneTarget - this.crane) * (1 - Math.exp(-dt * 4));
    this.truck += (this.truckTarget - this.truck) * (1 - Math.exp(-dt * 4));
    this.pointer.lerp(this.pointerTarget, 1 - Math.exp(-dt * 3));

    const last = this.chambers.length - 1;
    const cur = THREE.MathUtils.clamp(Math.floor(this.pos + 1e-4), 0, last);
    const t = THREE.MathUtils.clamp(this.pos - cur, 0, 1);
    this.loadChamber(cur);
    this.loadChamber(cur + 1);
    if (t > 0.3) this.loadChamber(cur + 2);

    // Camera: an S-curve from this chamber's rest point to the next one (they sit on opposite sides).
    const a = this.chambers[cur].origin;
    const b = this.chambers[Math.min(cur + 1, last)].origin;
    this.p0.copy(a);
    this.p0.y -= CRANE * this.crane;
    this.p0.x += TRUCK * this.truck;
    hermite(this.p0, b, this.tangent, t, this.camPos, this.deriv);
    const speed = this.deriv.length();
    const lateral = speed > 1e-4 && cur < last ? this.deriv.x / speed : 0;
    const vertical = speed > 1e-4 && cur < last ? this.deriv.y / speed : 0;
    const travel = Math.sin(Math.PI * t);
    this.heroTextY = this.chambers[0].origin.y - CRANE * (cur === 0 ? this.crane : 1) + this.heroAnchor * TEXT_DEPTH * tanHalf;

    this.camPos.x += this.pointer.x * 0.85;
    this.camPos.y += this.pointer.y * 0.5 + Math.sin(time * 0.21) * 0.05;
    this.camera.position.copy(this.camPos);
    // Look ahead into the turn, then bank with it.
    this.look.set(lateral * 0.55 - this.pointer.x * 0.02, vertical * 0.3 - this.pointer.y * 0.012, -1).normalize();
    this.camera.lookAt(this.lookTarget.copy(this.camPos).addScaledVector(this.look, 30));
    this.camera.rotateZ(-lateral * 0.12);
    const fov = FOV + travel * 6;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this.fogA.set(this.chambers[cur].manifest.fog);
    this.fogB.set(this.chambers[Math.min(cur + 1, last)].manifest.fog);
    this.renderer.setClearColor(this.fogA.lerp(this.fogB, THREE.MathUtils.smoothstep(t, 0.35, 0.8)), 1);

    // X-ray lens: follows the pointer over open scenery and closes when it rests.
    const lensWanted = this.lensOn && !this.blueprint && time - this.lensMoved < 2.6 ? 0.115 : 0;
    this.lensRadius += (lensWanted - this.lensRadius) * (1 - Math.exp(-dt * 7));
    if (this.pointerNdc.x < 2) this.lensNdc.lerp(this.pointerNdc, 1 - Math.exp(-dt * 14));
    const { width, height } = this.renderer.domElement;
    this.lens.value.set((this.lensNdc.x * 0.5 + 0.5) * width, (this.lensNdc.y * 0.5 + 0.5) * height, this.lensRadius > 0.002 ? this.lensRadius * height : 0);

    // Layers: chamber crossfade × proximity fade × load fade.
    for (const chamber of this.chambers) {
      const near = chamber.index >= cur - 1 && chamber.index <= cur + 2;
      this.stepBuild(chamber, dt);
      const realPlate = chamber.layers.find((l) => l.plate);
      for (const layer of this.allLayers(chamber)) {
        const mesh = layer.mesh;
        const dist = this.camPos.z - mesh.position.z;
        if (!near || dist < 0.2) {
          mesh.visible = false;
          continue;
        }
        layer.fadeIn = Math.min(1, layer.fadeIn + dt * 1.2);
        let w = this.weight(chamber.index, this.pos, layer.plate) * layer.fadeIn;
        if (layer === chamber.stand && realPlate) w *= 1 - realPlate.fadeIn;
        if (layer.text && chamber.index > 0) {
          // A chamber's word announces it mid-flight and is gone before the content has landed.
          const ahead = chamber.index - this.pos;
          w = THREE.MathUtils.smoothstep(ahead, 0.06, 0.2) * (1 - THREE.MathUtils.smoothstep(ahead, 0.42, 0.62));
        }
        w *= THREE.MathUtils.smoothstep(dist, 0.8, layer.plate ? 5 : 3.2);
        mesh.visible = w > 0.002;
        if (!mesh.visible) continue;
        const u = mesh.material.uniforms;
        u.uOpacity.value = w;
        u.uTime.value = time;
        u.uFogAmt.value = layer.text ? 0 : THREE.MathUtils.clamp((dist - 9) / 70, 0, 0.45);
        const b = THREE.MathUtils.smoothstep(chamber.build, 0, 1);
        if (layer.plate) {
          u.uBuild.value = b;
          this.aimPlate(layer, chamber, time);
        } else if (!layer.text) {
          // Cut-outs materialise after the front has crossed the picture, the farthest first.
          const lag = 0.25 + (1 - layer.depth / 30) * 0.4;
          u.uBuild.value = THREE.MathUtils.smoothstep(b, lag, lag + 0.3);
        }
        if (layer.object) {
          this.floatObject(layer, chamber, THREE.MathUtils.smoothstep(chamber.enter, 0, 1), dt, time);
          u.uOpacity.value = w * THREE.MathUtils.smoothstep(chamber.enter, 0.1, 0.4);
          continue;
        }
        if (layer.text && chamber.index === 0) {
          mesh.position.y = this.heroTextY;
        } else if (layer.drift && !this.opts.reducedMotion) {
          mesh.position.x = chamber.origin.x + Math.sin(time * 0.07 + layer.phase) * layer.drift;
          const textY = layer.text ? layer.text.y * layer.depth * tanHalf : 0;
          mesh.position.y = layer.baseY + textY + Math.cos(time * 0.09 + layer.phase) * layer.drift * 0.5;
        }
      }
    }

    this.updateOrbit(dt);
    this.updateHover();
    if (this.particles) this.particles.material.uniforms.uTime.value = time;
    this.renderer.render(this.scene, this.camera);
  };
}
