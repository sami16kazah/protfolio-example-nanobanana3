import { DEFAULT_PROJECTS, resolveAssetUrl, type ProjectData } from '../data/portfolioData';
import { DASHBOARD_PROJECTS } from './data/projects.generated';

/** Every project managed in the dashboard (synced at build time), in dashboard order. */
export const ALL_PROJECTS: ProjectData[] = DASHBOARD_PROJECTS.length ? DASHBOARD_PROJECTS : DEFAULT_PROJECTS;

/** The animated spotlight: the first three projects marked "featured" in the dashboard. */
const featured = ALL_PROJECTS.filter((p) => p.featured);
export const SPOTLIGHT: ProjectData[] = (featured.length ? featured : ALL_PROJECTS).slice(0, 3);

const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/(?:image|video)\/upload\/)(.+)$/;

/** A lighter Cloudinary rendition for thumbnails (other hosts pass through unchanged). */
export function thumbUrl(url: string, width = 720): string {
  const m = url.match(CLOUDINARY);
  return m ? `${m[1]}w_${width},c_limit,q_auto,f_auto/${m[2]}` : resolveAssetUrl(url);
}

/** A still frame from a Cloudinary video, used when a project has no screenshot. */
export function videoPoster(url?: string, width = 720): string {
  if (!url) return '';
  const m = url.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.+)\.(mp4|webm|mov)$/i);
  return m ? `${m[1]}so_30p,w_${width},c_limit/${m[2]}.jpg` : '';
}

export function posterFor(p: ProjectData, width = 720): string {
  if (p.imageUrl) return thumbUrl(p.imageUrl, width);
  return videoPoster(p.videoUrl ?? p.videoChapters?.[0]?.url, width);
}

/** Project accent; dashboard colours too dark to read on the night scene are lifted towards white. */
export function brandOf(p: ProjectData): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(p.brandColor ?? '')?.[1];
  if (!hex) return '#6366f1';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (l >= 0.45) return `#${hex}`;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `hsl(${Math.round((h * 60 + 360) % 360)}, ${Math.round(Math.max(s, 0.45) * 100)}%, 58%)`;
}
