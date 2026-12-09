import * as THREE from 'three';

export interface DepthText {
  lines: string[];
  /** 'display' = hero name, 'word' = chamber label. */
  kind: 'display' | 'word';
  rtl: boolean;
  /** Vertical placement in the viewport at rest: -1 bottom … 1 top (NDC). */
  y: number;
  /** Fraction of the visible width the text block should span (upper bound). */
  width: number;
}

const DISPLAY = '"Bricolage Grotesque", "Archivo", system-ui, sans-serif';
const ARABIC = '"IBM Plex Sans Arabic", system-ui, sans-serif';

/** Renders type to a transparent canvas texture in the portfolio's own display face. */
export function renderTextTexture(spec: DepthText): { texture: THREE.CanvasTexture; aspect: number; runRatio: number } {
  const fontPx = spec.kind === 'display' ? 260 : 220;
  const font = spec.rtl ? `700 ${Math.round(fontPx * 0.8)}px ${ARABIC}` : `800 ${fontPx}px ${DISPLAY}`;
  const tracking = spec.rtl ? 0 : spec.kind === 'display' ? -0.035 : -0.01;
  const lineGap = spec.rtl ? fontPx * 1.1 : fontPx * 0.98;

  const measureCtx = document.createElement('canvas').getContext('2d')!;
  measureCtx.font = font;
  setTracking(measureCtx, tracking * fontPx);
  const widths = spec.lines.map((l) => measureCtx.measureText(l).width);
  const padX = fontPx * 0.25;
  const padY = fontPx * 0.3;
  const w = Math.ceil(Math.max(...widths) + padX * 2);
  const h = Math.ceil(lineGap * (spec.lines.length - 1) + fontPx * 1.2 + padY * 2);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.font = font;
  setTracking(ctx, tracking * fontPx);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.direction = spec.rtl ? 'rtl' : 'ltr';
  spec.lines.forEach((line, i) => {
    const y = padY + fontPx * 0.95 + i * lineGap;
    ctx.save();
    ctx.shadowColor = 'rgba(4, 6, 14, 0.55)';
    ctx.shadowBlur = fontPx * 0.12;
    ctx.shadowOffsetY = fontPx * 0.03;
    ctx.fillStyle = '#f4f3ef';
    ctx.fillText(line, w / 2, y);
    ctx.restore();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  // runRatio: share of the canvas width taken by the glyphs themselves (for exact on-screen sizing).
  return { texture, aspect: w / h, runRatio: Math.max(...widths) / w };
}

function setTracking(ctx: CanvasRenderingContext2D, px: number) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in c) c.letterSpacing = `${px.toFixed(1)}px`;
}

type RGB = [number, number, number];

function hexRgb(hex: string): RGB {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function css(c: RGB, a = 1): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a})`;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Procedural stand-in plate used until the Nano Banana layers exist (or if a file fails to load):
 * a dusk gradient tinted by the chamber's fog/accent with soft painted cloud banks.
 */
export function proceduralPlate(fog: string, accent: string, seed: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 576;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const fogC = hexRgb(fog);
  const accC = hexRgb(accent);
  const deep = css(mix(fogC, [0, 0, 0], 0.4));
  const mid = css(mix(fogC, accC, 0.18));
  const glow = css(mix(fogC, accC, 0.55));

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, deep);
  sky.addColorStop(0.58, mid);
  sky.addColorStop(0.74, glow);
  sky.addColorStop(1, deep);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const rand = rng(seed * 9973 + 17);
  for (let i = 0; i < 70; i++) {
    const x = rand() * w;
    const y = h * (0.45 + rand() * 0.5);
    const r = 40 + rand() * 160;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = mix(fogC, accC, 0.2 + rand() * 0.5);
    g.addColorStop(0, css(tone, 0.07 + rand() * 0.08));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = `rgba(255, 245, 230, ${rand() * 0.5})`;
    ctx.fillRect(rand() * w, rand() * h * 0.45, 1.2, 1.2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
