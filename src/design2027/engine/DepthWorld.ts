import * as THREE from 'three';
import { proceduralPlate, renderTextTexture, type DepthText } from './canvasArt';
import { layerFragment, layerVertex, particleFragment, particleVertex } from './shaders';

export interface LayerManifest {
  id: string;
  blend: 'opaque' | 'key' | 'add';
  depth: number;
  drift: number;
  wave: number;
  aspect: number;
  files: { lg: string; sm: string };
}

export interface ChamberManifest {
  id: string;
  fog: string;
  accent: string;
  layers: LayerManifest[];
}

export interface WorldStats {
  fps: number;
  /** Camera depth in world units (positive, grows as you descend). */
  depth: number;
  /** Fractional chamber index the camera is at. */
  position: number;
}

interface WorldOptions {
  chambers: ChamberManifest[];
  assetBase: string;
  quality: 'lg' | 'sm';
  reducedMotion: boolean;
  onStats?: (stats: WorldStats) => void;
  onChamberReady?: (index: number) => void;
}

/** Distance between two chamber rest positions along the camera axis. */
export const CHAMBER_GAP = 36;
const FOV = 45;
const TEXT_DEPTH = 16.5;
const MODE = { opaque: 0, key: 1, add: 2, text: 3 } as const;

interface LayerObject {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  depth: number;
  aspect: number;
  drift: number;
  phase: number;
  opaque: boolean;
  /** Fraction of visible height/width used when sizing (text uses its own rules). */
  overscan: number;
  fadeIn: number;
  text?: DepthText;
}

interface Chamber {
  index: number;
  manifest: ChamberManifest;
  z: number;
  layers: LayerObject[];
  textLayer?: LayerObject;
  loading: boolean;
  loaded: boolean;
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

  private targetPos = 0;
  private pos = 0;
  private pointerTarget = new THREE.Vector2();
  private pointer = new THREE.Vector2();
  private viewAspect = 1;
  private frames = 0;
  private fpsTime = 0;
  private fps = 60;
  private statsTime = 0;
  private fogA = new THREE.Color();
  private fogB = new THREE.Color();

  constructor(private canvas: HTMLCanvasElement, private opts: WorldOptions) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.quality === 'sm' ? 1.5 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(new THREE.Color(opts.chambers[0]?.fog ?? '#0b0c12'), 1);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);

    opts.chambers.forEach((manifest, index) => {
      const chamber: Chamber = { index, manifest, z: -index * CHAMBER_GAP, layers: [], loading: false, loaded: false };
      this.chambers.push(chamber);
      // Procedural plate first, so every chamber has a backdrop before (or without) its images.
      const plate = proceduralPlate(manifest.fog, manifest.accent, index + 1);
      const backDepth = manifest.layers.find((l) => l.blend === 'opaque')?.depth ?? 30;
      chamber.layers.push(this.makeLayer(chamber, plate, { blend: 'opaque', depth: backDepth + 0.01, aspect: 16 / 9, drift: 0, wave: 0 }, 1));
    });

    this.buildParticles();
    this.resize();
    this.loadChamber(0).then(() => opts.onChamberReady?.(0));
    this.loadChamber(1);
    this.loop();
  }

  // ---------------------------------------------------------------- public API

  /** Fractional chamber index to fly to (0 = first chamber). */
  setTarget(position: number) {
    this.targetPos = Math.max(0, Math.min(this.chambers.length - 1, position));
  }

  /** Pointer in -1..1 on both axes (y up). */
  setPointer(x: number, y: number) {
    if (this.opts.reducedMotion) return;
    this.pointerTarget.set(x, y);
  }

  /** Replace the typographic layer of every chamber (called on locale/resize changes). */
  setTexts(texts: (DepthText | null)[]) {
    texts.forEach((text, i) => {
      const chamber = this.chambers[i];
      if (!chamber) return;
      if (chamber.textLayer) {
        this.scene.remove(chamber.textLayer.mesh);
        chamber.textLayer.mesh.material.uniforms.uMap.value?.dispose();
        chamber.textLayer.mesh.material.dispose();
        chamber.textLayer.mesh.geometry.dispose();
        chamber.textLayer = undefined;
      }
      if (!text) return;
      const { texture, aspect } = renderTextTexture(text, chamber.manifest.accent);
      const layer = this.makeLayer(chamber, texture, { blend: 'key', depth: TEXT_DEPTH, aspect, drift: 0.15, wave: 0 }, 1, MODE.text);
      layer.text = text;
      layer.fadeIn = 1;
      chamber.textLayer = layer;
      this.sizeLayer(layer, chamber);
    });
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.viewAspect = w / h;
    this.camera.aspect = this.viewAspect;
    this.camera.updateProjectionMatrix();
    for (const chamber of this.chambers) {
      for (const layer of chamber.layers) this.sizeLayer(layer, chamber);
      if (chamber.textLayer) this.sizeLayer(chamber.textLayer, chamber);
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.ShaderMaterial | undefined;
      if (mat) {
        (mat.uniforms?.uMap?.value as THREE.Texture | undefined)?.dispose();
        mat.dispose();
      }
    });
    this.renderer.dispose();
  }

  // ---------------------------------------------------------------- construction

  private makeLayer(
    chamber: Chamber,
    texture: THREE.Texture,
    spec: Pick<LayerManifest, 'blend' | 'depth' | 'aspect' | 'drift' | 'wave'>,
    initialOpacity: number,
    mode: number = MODE[spec.blend],
  ): LayerObject {
    const wave = spec.wave > 0;
    const geometry = new THREE.PlaneGeometry(1, 1, wave ? 48 : 1, wave ? 27 : 1);
    const material = new THREE.ShaderMaterial({
      vertexShader: layerVertex,
      fragmentShader: layerFragment,
      uniforms: {
        uMap: { value: texture },
        uMode: { value: mode },
        uTime: { value: 0 },
        uOpacity: { value: initialOpacity },
        uDissolve: { value: 0 },
        uFogAmt: { value: 0 },
        uFog: { value: new THREE.Color(chamber.manifest.fog) },
        uEdge: { value: new THREE.Color(chamber.manifest.accent).multiplyScalar(1.6) },
        uSeed: { value: Math.random() * 100 },
        uWave: { value: spec.wave },
        uAspect: { value: spec.aspect },
        // Plates sit a little lower in exposure so type and glass panels keep their contrast.
        uExposure: { value: mode === MODE.opaque ? 0.78 : mode === MODE.add ? 0.85 : mode === MODE.text ? 1 : 0.94 },
      },
      // A real plate crossfades over its procedural stand-in, so it starts transparent.
      transparent: mode !== MODE.opaque || initialOpacity < 1,
      depthWrite: mode === MODE.opaque,
      blending: mode === MODE.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.z = chamber.z - spec.depth;
    // Back-to-front order within a chamber keeps transparent layers stable.
    mesh.renderOrder = -chamber.index * 100 - spec.depth;
    this.scene.add(mesh);
    const layer: LayerObject = {
      mesh,
      depth: spec.depth,
      aspect: spec.aspect,
      drift: spec.drift,
      phase: Math.random() * Math.PI * 2,
      opaque: mode === MODE.opaque,
      overscan: mode === MODE.opaque ? 1.22 : 1.1,
      fadeIn: initialOpacity,
    };
    this.sizeLayer(layer, chamber);
    return layer;
  }

  /** Cover-fit a plane to the viewport as seen from its chamber's rest position. */
  private sizeLayer(layer: LayerObject, _chamber: Chamber) {
    const visibleH = 2 * layer.depth * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const visibleW = visibleH * this.viewAspect;
    if (layer.text) {
      const portrait = this.viewAspect < 0.9;
      const targetW = visibleW * (portrait ? Math.min(0.96, layer.text.width + 0.3) : layer.text.width);
      let w = targetW;
      let h = w / layer.aspect;
      const maxH = visibleH * (layer.text.kind === 'display' ? 0.5 : 0.36);
      if (h > maxH) {
        h = maxH;
        w = h * layer.aspect;
      }
      layer.mesh.scale.set(w, h, 1);
      layer.mesh.position.y = (layer.text.y * visibleH) / 2;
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
    layer.mesh.scale.set(w, h, 1);
  }

  private buildParticles() {
    const count = this.opts.quality === 'sm' ? 900 : 1800;
    const total = this.chambers.length * CHAMBER_GAP + 40;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const warm = new THREE.Color('#ffe3b8');
    for (let i = 0; i < count; i++) {
      const z = 4 - Math.random() * total;
      positions[i * 3] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 2] = z;
      sizes[i] = 0.6 + Math.pow(Math.random(), 3) * 3.2;
      phases[i] = Math.random();
      const chamberIdx = Math.min(this.chambers.length - 1, Math.max(0, Math.floor(-z / CHAMBER_GAP)));
      const accent = new THREE.Color(this.chambers[chamberIdx]?.manifest.accent ?? '#ffffff');
      const c = warm.clone().lerp(accent, 0.55 * Math.random());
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

  private loadTexture(url: string): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
          tex.generateMipmaps = true;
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
    const results = await Promise.allSettled(
      chamber.manifest.layers.map(async (spec) => {
        const tex = await this.loadTexture(this.opts.assetBase + spec.files[this.opts.quality]);
        if (this.disposed) return;
        const layer = this.makeLayer(chamber, tex, spec, 0);
        chamber.layers.push(layer);
      }),
    );
    results.forEach((r) => r.status === 'rejected' && console.warn('[2027] layer failed to load', r.reason));
    chamber.loaded = true;
    chamber.loading = false;
  }

  // ---------------------------------------------------------------- frame loop

  private loop = (now?: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    this.timer.update(now);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const t = this.timer.getElapsed();

    const k = this.opts.reducedMotion ? 9 : 3.6;
    this.pos += (this.targetPos - this.pos) * (1 - Math.exp(-dt * k));
    if (Math.abs(this.targetPos - this.pos) < 0.0002) this.pos = this.targetPos;
    this.pointer.lerp(this.pointerTarget, 1 - Math.exp(-dt * 3));

    // Keep the current and the next chamber loaded.
    const current = Math.floor(this.pos + 0.001);
    this.loadChamber(current);
    this.loadChamber(current + 1);
    if (this.pos > current + 0.3) this.loadChamber(current + 2);

    // Transition energy peaks halfway between chambers: widen FOV and roll slightly.
    const frac = this.pos - current;
    const travel = Math.sin(Math.PI * THREE.MathUtils.smoothstep(frac, 0.04, 1));
    const camZ = -this.pos * CHAMBER_GAP;
    const camX = this.pointer.x * 0.9;
    const camY = this.pointer.y * 0.55 + Math.sin(t * 0.21) * 0.06;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(camX * 0.25, camY * 0.25, camZ - 30);
    this.camera.rotateZ(travel * 0.035 * (current % 2 ? -1 : 1));
    const fov = FOV + travel * 10;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    const next = this.chambers[Math.min(current + 1, this.chambers.length - 1)];
    this.fogA.set(this.chambers[current]?.manifest.fog ?? '#0b0c12');
    this.fogB.set(next?.manifest.fog ?? '#0b0c12');
    this.renderer.setClearColor(this.fogA.lerp(this.fogB, THREE.MathUtils.smoothstep(frac, 0.6, 1)), 1);

    for (const chamber of this.chambers) {
      const near = Math.abs(chamber.index - this.pos) < 2.2;
      const all = chamber.textLayer ? [...chamber.layers, chamber.textLayer] : chamber.layers;
      for (const layer of all) {
        const mesh = layer.mesh;
        mesh.visible = near;
        if (!near) continue;
        const u = mesh.material.uniforms;
        const dist = camZ - mesh.position.z;
        if (dist < 0.15) {
          mesh.visible = false;
          continue;
        }
        layer.fadeIn = Math.min(1, layer.fadeIn + dt * 1.4);
        if (layer.opaque && mesh.material.transparent && layer.fadeIn >= 1) {
          mesh.material.transparent = false;
          mesh.material.needsUpdate = true;
        }
        u.uTime.value = t;
        u.uOpacity.value = layer.fadeIn;
        u.uDissolve.value = 1 - THREE.MathUtils.smoothstep(dist, 0.9, layer.opaque ? 4.5 : 3.4);
        u.uFogAmt.value = THREE.MathUtils.clamp((dist - 8) / 80, 0, 0.42);
        if (layer.drift && !this.opts.reducedMotion) {
          mesh.position.x = Math.sin(t * 0.07 + layer.phase) * layer.drift;
          mesh.position.y = (layer.text ? (layer.text.y * 2 * layer.depth * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / 2 : 0) + Math.cos(t * 0.09 + layer.phase) * layer.drift * 0.6;
        }
      }
    }
    // A procedural plate is hidden once its real plate has faded in.
    for (const chamber of this.chambers) {
      const real = chamber.layers.find((l, i) => i > 0 && l.opaque);
      if (real && real.fadeIn >= 1) chamber.layers[0].mesh.visible = false;
    }

    if (this.particles) this.particles.material.uniforms.uTime.value = t;
    this.renderer.render(this.scene, this.camera);

    this.frames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.fps = Math.round(this.frames / this.fpsTime);
      this.frames = 0;
      this.fpsTime = 0;
    }
    this.statsTime += dt;
    if (this.opts.onStats && this.statsTime > 0.08) {
      this.statsTime = 0;
      this.opts.onStats({ fps: this.fps, depth: -camZ, position: this.pos });
    }
  };
}
