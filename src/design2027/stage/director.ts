/**
 * Stage director: every section is a pinned stage whose content is split into depth layers.
 * Each layer has a pose function of the stage's scroll progress p (0…1); the director applies
 * them every frame, adds pointer parallax by depth, and derives the 3D camera from the same progress,
 * so the HTML layers and the Three.js chambers move as one composition.
 */

export interface Pose {
  /** vw */
  x?: number;
  /** vh */
  y?: number;
  /** px (towards the viewer is positive) */
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number;
  sx?: number;
  o?: number;
  blur?: number;
  /** Extra transform appended after the standard ones (e.g. cylinder placement). */
  extra?: string;
}

export interface StageCtx {
  mobile: boolean;
  rtl: boolean;
  /** Side the content enters from (-1 left, 1 right), matching the camera's turn into this chamber. */
  dirIn: number;
  /** Side the content leaves towards. */
  dirOut: number;
  vw: number;
  vh: number;
}

export type PoseFn = (p: number, ctx: StageCtx) => Pose;

interface LayerReg {
  el: HTMLElement;
  fn: PoseFn;
  parallax: number;
  last: string;
  lastO: string;
  lastF: string;
  hidden: boolean;
}

interface StageReg {
  id: string;
  el: HTMLElement;
  index: number;
  layers: Set<LayerReg>;
  top: number;
  height: number;
  flightIn: boolean;
  flightOut: boolean;
  truck?: (hold: number, ctx: StageCtx) => number;
  listeners: Set<(p: number) => void>;
  lastP: number;
}

export interface CameraState {
  pos: number;
  crane: number;
  truck: number;
  stageId: string;
}

/** Chamber lateral offsets in the 3D world; content directions are derived from them. */
export const CHAMBER_OFFSET_X = [0, 9, -9, 9, -8.5, 9, -8.5, 9];

/** Scroll share (of a stage's pinned range) used by the camera flight in and out. */
export const FLIGHT_IN = 0.16;
export const FLIGHT_OUT = 0.84;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Mix two poses (missing values count as identity). */
export function mix(a: Pose, b: Pose, t: number): Pose {
  const keys: (keyof Pose)[] = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's', 'sx', 'o', 'blur'];
  const out: Pose = {};
  for (const k of keys) {
    const def = k === 's' || k === 'sx' || k === 'o' ? 1 : 0;
    const av = (a[k] as number | undefined) ?? def;
    const bv = (b[k] as number | undefined) ?? def;
    (out[k] as number) = av + (bv - av) * t;
  }
  return out;
}

/**
 * The standard choreography: enter from `from` during [inA, inB], rest, then leave to `to` during [outA, outB].
 */
export function flow(p: number, inA: number, inB: number, outA: number, outB: number, from: Pose, rest: Pose, to: Pose): Pose {
  if (p < inB) return mix(from, rest, easeOut(seg(p, inA, inB)));
  if (p > outA) return mix(rest, to, smooth(seg(p, outA, outB)));
  return rest;
}

function absTop(el: HTMLElement): number {
  let y = 0;
  let node: HTMLElement | null = el;
  while (node) {
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return y;
}

export class StageDirector {
  private stages = new Map<string, StageReg>();
  private pointer = { x: 0, y: 0 };
  private pointerTarget = { x: 0, y: 0 };
  private raf = 0;
  private running = false;
  ctx: StageCtx = { mobile: false, rtl: false, dirIn: 1, dirOut: -1, vw: 1, vh: 1 };
  enabled = true;

  constructor(private onFrame?: (camera: CameraState) => void) {}

  setLocale(rtl: boolean) {
    this.ctx.rtl = rtl;
  }

  start() {
    if (this.running) return;
    this.running = true;
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      this.frame();
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  setPointer(x: number, y: number) {
    this.pointerTarget = { x, y };
  }

  registerStage(
    id: string,
    el: HTMLElement,
    index: number,
    opts: { flightIn: boolean; flightOut: boolean; truck?: (hold: number, ctx: StageCtx) => number },
  ) {
    const existing = this.stages.get(id);
    const reg: StageReg = {
      id,
      el,
      index,
      layers: existing?.layers ?? new Set(),
      top: 0,
      height: 0,
      flightIn: opts.flightIn,
      flightOut: opts.flightOut,
      truck: opts.truck,
      listeners: existing?.listeners ?? new Set(),
      lastP: -1,
    };
    this.stages.set(id, reg);
    this.measure();
    return () => {
      // Keep layers and listeners for a re-registration; just take the stage out of the order.
      if (this.stages.get(id) === reg) reg.index = -1;
    };
  }

  registerLayer(stageId: string, el: HTMLElement, fn: PoseFn, parallax: number) {
    let stage = this.stages.get(stageId);
    if (!stage) {
      // Layers can mount before their stage registers; park them on a placeholder.
      stage = { id: stageId, el: el, index: -1, layers: new Set(), top: 0, height: 0, flightIn: false, flightOut: false, listeners: new Set(), lastP: -1 };
      this.stages.set(stageId, stage);
    }
    const layer: LayerReg = { el, fn, parallax, last: '', lastO: '', lastF: '', hidden: false };
    stage.layers.add(layer);
    return () => {
      this.stages.get(stageId)?.layers.delete(layer);
    };
  }

  subscribe(stageId: string, fn: (p: number) => void) {
    let stage = this.stages.get(stageId);
    if (!stage) {
      stage = { id: stageId, el: document.body, index: -1, layers: new Set(), top: 0, height: 0, flightIn: false, flightOut: false, listeners: new Set(), lastP: -1 };
      this.stages.set(stageId, stage);
    }
    stage.listeners.add(fn);
    return () => {
      this.stages.get(stageId)?.listeners.delete(fn);
    };
  }

  measure() {
    this.ctx.vw = window.innerWidth;
    this.ctx.vh = window.innerHeight;
    this.ctx.mobile = window.innerWidth < 768;
    for (const s of this.stages.values()) {
      if (s.index < 0) continue;
      s.top = absTop(s.el);
      s.height = s.el.offsetHeight;
    }
  }

  private ordered(): StageReg[] {
    return [...this.stages.values()].filter((s) => s.index >= 0).sort((a, b) => a.index - b.index);
  }

  progressOf(s: StageReg, y: number): number {
    return clamp01((y - s.top) / Math.max(1, s.height - this.ctx.vh));
  }

  /** Scroll position that shows stage `id` at progress p (default: just after its entry). */
  scrollTargetFor(id: string, p = FLIGHT_IN + 0.07): number | null {
    const s = this.stages.get(id);
    if (!s || s.index < 0) return null;
    return s.top + p * Math.max(1, s.height - this.ctx.vh);
  }

  private dirs(index: number) {
    const X = CHAMBER_OFFSET_X;
    const prev = X[index - 1];
    const next = X[index + 1];
    const dirIn = prev === undefined ? 1 : Math.sign(X[index] - prev) || 1;
    const dirOut = next === undefined ? -1 : -Math.sign(next - X[index]) || -1;
    return { dirIn, dirOut };
  }

  camera(y: number): CameraState {
    const stages = this.ordered();
    let pos = 0;
    let crane = 0;
    let truck = 0;
    let stageId = stages[0]?.id ?? 'hero';
    let prevTruckEnd = 0;
    for (const s of stages) {
      if (y < s.top) break;
      stageId = s.id;
      const p = this.progressOf(s, y);
      const { dirIn, dirOut } = this.dirs(s.index);
      const ctx = { ...this.ctx, dirIn, dirOut };
      const holdStart = s.flightIn ? FLIGHT_IN : 0;
      const holdEnd = s.flightOut ? FLIGHT_OUT : 1;
      const hold = seg(p, holdStart, holdEnd);
      const t = s.truck ? s.truck(hold, ctx) : 0;
      if (s.flightIn && p < FLIGHT_IN) {
        // Second half of the flight: keep the previous chamber's exit offsets so the path stays continuous.
        pos = s.index - 0.5 + 0.5 * smooth(p / FLIGHT_IN);
        crane = 1;
        truck = prevTruckEnd;
      } else if (s.flightOut && p > FLIGHT_OUT) {
        pos = s.index + 0.5 * smooth((p - FLIGHT_OUT) / (1 - FLIGHT_OUT));
        crane = 1;
        truck = s.truck ? s.truck(1, ctx) : 0;
      } else {
        pos = s.index;
        crane = hold;
        truck = t;
      }
      prevTruckEnd = s.truck ? s.truck(1, ctx) : 0;
      // Past the end of a stage without an exit flight (e.g. the footer after the last stage).
      if (!s.flightOut && y > s.top + s.height - this.ctx.vh) {
        const docEnd = document.documentElement.scrollHeight - this.ctx.vh;
        crane = clamp01(0.6 + 0.4 * ((y - (s.top + s.height - this.ctx.vh)) / Math.max(1, docEnd - (s.top + s.height - this.ctx.vh))));
      }
    }
    return { pos, crane, truck, stageId };
  }

  private frame() {
    const y = window.scrollY;
    const vh = this.ctx.vh;
    this.pointer.x += (this.pointerTarget.x - this.pointer.x) * 0.08;
    this.pointer.y += (this.pointerTarget.y - this.pointer.y) * 0.08;

    for (const s of this.ordered()) {
      const near = y > s.top - vh * 1.1 && y < s.top + s.height + vh * 0.1;
      const p = this.progressOf(s, y);
      if (near && Math.abs(p - s.lastP) > 0.0005) {
        s.lastP = p;
        s.listeners.forEach((fn) => fn(p));
      }
      if (!near || !this.enabled) continue;
      const { dirIn, dirOut } = this.dirs(s.index);
      const ctx: StageCtx = { ...this.ctx, dirIn, dirOut };
      s.el.style.setProperty('--px', this.pointer.x.toFixed(3));
      s.el.style.setProperty('--py', this.pointer.y.toFixed(3));
      for (const layer of s.layers) this.apply(layer, layer.fn(p, ctx));
    }
    this.onFrame?.(this.camera(y));
  }

  private apply(layer: LayerReg, pose: Pose) {
    const o = pose.o ?? 1;
    const hide = o < 0.005;
    if (hide !== layer.hidden) {
      layer.hidden = hide;
      layer.el.style.visibility = hide ? 'hidden' : '';
    }
    if (hide) return;
    // Nearer layers react more to the pointer, opposite to the 3D camera's own drift.
    const k = layer.parallax;
    const px = (-this.pointer.x * 16 * k).toFixed(1);
    const py = (this.pointer.y * 10 * k).toFixed(1);
    const t =
      `translate3d(${px}px, ${py}px, 0) translate3d(${(pose.x ?? 0).toFixed(3)}vw, ${(pose.y ?? 0).toFixed(3)}vh, ${(pose.z ?? 0).toFixed(1)}px)` +
      (pose.rx ? ` rotateX(${pose.rx.toFixed(2)}deg)` : '') +
      (pose.ry ? ` rotateY(${pose.ry.toFixed(2)}deg)` : '') +
      (pose.rz ? ` rotateZ(${pose.rz.toFixed(2)}deg)` : '') +
      (pose.s !== undefined && pose.s !== 1 ? ` scale(${pose.s.toFixed(4)})` : '') +
      (pose.sx !== undefined && pose.sx !== 1 ? ` scaleX(${pose.sx.toFixed(4)})` : '') +
      (pose.extra ? ` ${pose.extra}` : '');
    if (t !== layer.last) {
      layer.el.style.transform = t;
      layer.last = t;
    }
    const os = o >= 0.999 ? '' : o.toFixed(3);
    if (os !== layer.lastO) {
      layer.el.style.opacity = os;
      layer.lastO = os;
    }
    const f = pose.blur && pose.blur > 0.05 ? `blur(${pose.blur.toFixed(2)}px)` : '';
    if (f !== layer.lastF) {
      layer.el.style.filter = f;
      layer.lastF = f;
    }
  }

  /** Clear every transform (used when switching to the static, reduced-motion layout). */
  reset() {
    for (const s of this.stages.values()) {
      for (const l of s.layers) {
        l.el.style.transform = '';
        l.el.style.opacity = '';
        l.el.style.filter = '';
        l.el.style.visibility = '';
        l.last = l.lastO = l.lastF = '';
        l.hidden = false;
      }
    }
  }
}
