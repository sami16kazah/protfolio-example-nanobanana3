import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BookOpen, Briefcase, Cloud, Code2, Cpu, Database, Globe, Layers, Server, ShieldCheck, Terminal, Zap } from 'lucide-react';

/** Same capability tiles as the original OrbitalHero, rebuilt as textures for the 3D orbit. */
export const ORBIT_DEFS: { id: string; code: string; label: string; detail: string; accent: string; target: string; Icon: ComponentType<Record<string, unknown>> }[] = [
  { id: 'aws', code: '01', label: 'AWS Frankfurt', detail: 'EC2 · VPC · RDS · S3 · Lambda', accent: '#f59e0b', target: 'skills', Icon: Cloud },
  { id: 'ts', code: '02', label: 'TypeScript', detail: 'Strict Full-Stack Architecture', accent: '#3b82f6', target: 'skills', Icon: Code2 },
  { id: 'shelforia', code: '03', label: 'shelforia.de', detail: 'Multi-Tenant Cloud ERP', accent: '#10b981', target: 'projects', Icon: Layers },
  { id: 'react', code: '04', label: 'React & Next.js', detail: 'SSR · App Router · Performance', accent: '#06b6d4', target: 'skills', Icon: Zap },
  { id: 'pg', code: '05', label: 'PostgreSQL', detail: 'Immutable GoBD Ledger & Indexing', accent: '#6366f1', target: 'skills', Icon: Database },
  { id: 'gobd', code: '06', label: 'GoBD & XRechnung', detail: 'EN 16931 & ZUGFeRD Compliance', accent: '#14b8a6', target: 'experience', Icon: ShieldCheck },
  { id: 'node', code: '07', label: 'Node.js & APIs', detail: 'Event-Driven Services & Sync', accent: '#22c55e', target: 'skills', Icon: Server },
  { id: 'books', code: '08', label: '23,000+ Readers', detail: 'Published CS & Compiler Author', accent: '#f97316', target: 'books', Icon: BookOpen },
  { id: 'spring', code: '09', label: 'Java & Spring', detail: 'Enterprise Backend & OOP', accent: '#8b5cf6', target: 'skills', Icon: Cpu },
  { id: 'mongo', code: '10', label: 'MongoDB', detail: 'Flexible CMS & Document Models', accent: '#16a34a', target: 'skills', Icon: Terminal },
  { id: 'cloudvibe', code: '11', label: 'cloudvibe GmbH', detail: 'Software & Cloud Systems · Goch', accent: '#2563eb', target: 'experience', Icon: Briefcase },
  { id: 'web', code: '12', label: 'EN · DE · AR', detail: 'Multilingual & RTL Engineering', accent: '#ec4899', target: 'credentials', Icon: Globe },
];

export interface OrbitTileArt {
  id: string;
  code: string;
  label: string;
  detail: string;
  accent: string;
  target: string;
  canvas: HTMLCanvasElement;
}

function mixHex(hex: string, other: [number, number, number], t: number): string {
  const v = parseInt(hex.slice(1), 16);
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  return `rgb(${c.map((x, i) => Math.round(x + (other[i] - x) * t)).join(', ')})`;
}

function loadSvg(markup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws each tile like the original `.sk-orbit-tile`: accent gradient, glow, inner highlight, icon, code. */
export async function buildOrbitTiles(): Promise<OrbitTileArt[]> {
  await document.fonts.load('700 30px "Geist Mono"').catch(() => undefined);
  return Promise.all(
    ORBIT_DEFS.map(async (def) => {
      const size = 320;
      const tile = 236;
      const o = (size - tile) / 2;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;

      ctx.save();
      ctx.shadowColor = mixHex(def.accent, [0, 0, 0], 0).replace('rgb', 'rgba').replace(')', ', 0.55)');
      ctx.shadowBlur = 34;
      roundRect(ctx, o, o, tile, tile, 58);
      const g = ctx.createLinearGradient(o, o, o + tile, o + tile);
      g.addColorStop(0, mixHex(def.accent, [255, 255, 255], 0.08));
      g.addColorStop(1, mixHex(def.accent, [0, 0, 0], 0.22));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();

      roundRect(ctx, o + 1.5, o + 1.5, tile - 3, tile - 3, 56);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.stroke();
      const hl = ctx.createLinearGradient(0, o, 0, o + 40);
      hl.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
      hl.addColorStop(1, 'rgba(255, 255, 255, 0)');
      // Clipped to the tile: a 40px strip is too short for the tile's own corner radius.
      ctx.save();
      roundRect(ctx, o + 3, o + 3, tile - 6, tile - 6, 55);
      ctx.clip();
      ctx.fillStyle = hl;
      ctx.fillRect(o, o, tile, 40);
      ctx.restore();

      const markup = renderToStaticMarkup(createElement(def.Icon, { size: 92, color: '#ffffff', strokeWidth: 2 }));
      const icon = await loadSvg(markup).catch(() => null);
      if (icon) ctx.drawImage(icon, size / 2 - 46, size / 2 - 46, 92, 92);

      ctx.font = '700 28px "Geist Mono", ui-monospace, monospace';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.textAlign = 'right';
      ctx.fillText(def.code, o + tile - 22, o + 44);

      const { Icon: _icon, ...rest } = def;
      void _icon;
      return { ...rest, canvas };
    }),
  );
}
