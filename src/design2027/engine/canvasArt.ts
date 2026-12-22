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
