/**
 * Stage director: every section is a stage on one continuous camera move (see engine/Journey.ts).
 * Scrolling is time. While a stage holds, its layers follow pose functions of its own progress p (0…1);
 * between two stages the camera dives, and the whole content sheet is flown through together with the picture.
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
  /** Share of the track (or, for long stages, screens) the arriving camera needs. */
  flightIn: number;
  flightOut: number;
  /** Which picture of the journey this stage lives in, and how far the camera keeps drifting while it holds. */
  picture: number;
  drift: number;
  view: HTMLElement | null;
  raw: HTMLElement | null;
  shade: HTMLElement | null;
  shown: string;
  listeners: Set<(p: number) => void>;
  lastP: number;
}

export interface CameraState {
  /** Position on the journey (see Journey). */
  u: number;
  /** 1 once the journey has returned to orbit. */
  finale: number;
  stageId: string;
}

/** What the director needs to know about the camera to move a content sheet with it. */
export interface CameraView {
  sheet(picture: number): { s: number; ox: number; oy: number };
}

/** Scroll share (of a stage's track) used by the camera flight in and out. */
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
  ctx: StageCtx = { mobile: false, rtl: false, vw: 1, vh: 1 };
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
    opts: { flightIn: number; flightOut: number; picture: number; drift: number },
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
      picture: opts.picture,
      drift: opts.drift,
      view: el.querySelector<HTMLElement>(':scope > .sk27-stage-view'),
      raw: el.querySelector<HTMLElement>(':scope > .sk27-stage-raw'),
      shade: el.querySelector<HTMLElement>(':scope > .sk27-stage-shade'),
      shown: '',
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
      stage = { id: stageId, el: el, index: -1, layers: new Set(), top: 0, height: 0, flightIn: 0, flightOut: 1, picture: 0, drift: 0, view: null, raw: null, shade: null, shown: '', listeners: new Set(), lastP: -1 };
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
      stage = { id: stageId, el: document.body, index: -1, layers: new Set(), top: 0, height: 0, flightIn: 0, flightOut: 1, picture: 0, drift: 0, view: null, raw: null, shade: null, shown: '', listeners: new Set(), lastP: -1 };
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
    // Portrait tablets get the phone arrangement too: the pictures are cropped to a tall slice there.
    this.ctx.mobile = window.innerWidth < 768 || window.innerWidth <= window.innerHeight;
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

  /** The page has moved on from this stage to what follows it. */
  hasLeft(id: string): boolean {
    const s = this.stages.get(id);
    return !!s && s.index >= 0 && window.scrollY + this.ctx.vh * 0.4 > s.top + s.height;
  }

  /** Scroll range in which the camera rests in this stage's picture. */
  private hold(s: StageReg): [number, number] {
    const track = Math.max(1, s.height - this.ctx.vh);
    return [s.top + Math.min(s.flightIn * track, s.flightIn > 0.3 ? 1.15 * this.ctx.vh : Infinity), s.top + s.flightOut * track];
  }

  camera(y: number): CameraState {
    const stages = this.ordered();
    if (!stages.length) return { u: 0, finale: 0, stageId: 'hero' };
    let k = 0;
    while (k < stages.length - 1 && y >= this.hold(stages[k + 1])[0]) k++;
    const s = stages[k];
    const [a, b] = this.hold(s);
    const next = stages[k + 1];
    const end = s.picture + s.drift;
    if (y <= b || !next) {
      const last = k === stages.length - 1;
      return { u: s.picture + s.drift * seg(y, a, b), finale: last ? 1 : 0, stageId: s.id };
    }
    const t = seg(y, b, this.hold(next)[0]);
    const back = next.picture < s.picture;
    return {
      u: lerp(end, next.picture, lerp(t, smooth(t), 0.85)),
      finale: back ? smooth(seg(t, 0.45, 0.95)) : 0,
      stageId: t > 0.6 ? next.id : s.id,
    };
  }

  /**
   * Move whole content sheets with the camera. A sheet hangs a little in front of its picture, so it arrives
   * after it and is flown through before the camera reaches the frame.
   */
  placeViews(cam: CameraView) {
    if (!this.enabled) return;
    const y = window.scrollY;
    const stages = this.ordered();
    stages.forEach((s, k) => {
      if (!s.view) return;
      if (this.ctx.mobile && s.el.classList.contains('is-unpin-mobile')) {
        // A long form scrolls like a normal page there.
        if (s.shown !== 'page') s.view.style.cssText = 'visibility: visible; opacity: 1;';
        s.shown = 'page';
        return;
      }
      const from = k === 0 ? -1 : this.hold(stages[k - 1])[1];
      const to = k === stages.length - 1 ? Infinity : this.hold(stages[k + 1])[0];
      let o = 0;
      let size = 1;
      let origin = '50% 50%';
      let rel = 1;
      if (y > from && y < to) {
        const v = cam.sheet(s.picture);
        rel = v.s;
        o = rel < 1 ? smooth(seg(rel, 0.55, 0.94)) : 1 - smooth(seg(rel, 1.14, 1.95));
        size = rel < 1 ? Math.pow(rel, 0.85) : Math.pow(rel, 1.3);
        origin = `${v.ox.toFixed(1)}px ${v.oy.toFixed(1)}px`;
      }
      const flat = Math.abs(size - 1) < 0.0004;
      // While the picture only drifts, the sheet stays put: text must not swim under the reader's eyes.
      const calm = rel >= 1 && rel < 1.14;
      const key = o < 0.01 ? 'off' : flat || calm ? 'on' : `${size.toFixed(4)}|${o.toFixed(3)}|${origin}`;
      if (key === s.shown) return;
      s.shown = key;
      const st = s.view.style;
      if (key === 'off') {
        st.visibility = 'hidden';
        st.opacity = '0';
      } else {
        const rest = Math.pow(1.14, 1.3);
        st.visibility = 'visible';
        st.opacity = key === 'on' ? '1' : o.toFixed(3);
        st.transformOrigin = origin;
        st.transform = key === 'on' ? 'none' : `scale(${(rel > 1 ? size / rest : size).toFixed(4)})`;
      }
      for (const el of [s.raw, s.shade]) {
        if (!el) continue;
        el.style.visibility = st.visibility;
        el.style.opacity = st.opacity;
      }
    });
  }

  private frame() {
    const y = window.scrollY;
    const vh = this.ctx.vh;
    this.pointer.x += (this.pointerTarget.x - this.pointer.x) * 0.08;
    this.pointer.y += (this.pointerTarget.y - this.pointer.y) * 0.08;

    for (const s of this.ordered()) {
      const near = y > s.top - vh * 1.8 && y < s.top + s.height + vh * 0.9;
      const p = this.progressOf(s, y);
      if (near && Math.abs(p - s.lastP) > 0.0005) {
        s.lastP = p;
        s.listeners.forEach((fn) => fn(p));
      }
      if (!near || !this.enabled) continue;
      const ctx = this.ctx;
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
      s.view?.removeAttribute('style');
      s.raw?.removeAttribute('style');
      s.shade?.removeAttribute('style');
      s.shown = '';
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

/** Appear at `at`, over `dur` of the stage's progress, out of `from`. */
export const enter = (p: number, at: number, dur: number, from: Pose, rest: Pose = {}): Pose => mix({ o: 0, ...from }, rest, easeOut(seg(p, at, at + dur)));
/** …and leave towards `to`. */
export const leave = (p: number, at: number, dur: number, pose: Pose, to: Pose): Pose => (p <= at ? pose : mix(pose, { ...to, o: to.o ?? 0 }, smooth(seg(p, at, at + dur))));
