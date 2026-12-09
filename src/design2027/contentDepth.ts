/**
 * Multilayer content transitions for the original sections.
 *
 * Every section's header, intro and cards become separate depth layers that swing in from the side the
 * camera is turning toward and leave the same way, in step with the chamber flight in the 3D world:
 * chambers alternate right / left, so section i enters from `dir(i)` and exits toward `dir(i)`.
 * Positions come from untransformed layout (cached absolute tops), so the transforms never feed back.
 */

interface Item {
  el: HTMLElement;
  /** Absolute document top / height, measured without our transforms. */
  top: number;
  height: number;
  /** Relative depth: farther layers travel further. */
  depth: number;
  /** 0…1 entry delay, for staggering cards. */
  stagger: number;
  dir: number;
  enter: boolean;
}

const SECTION_ORDER = ['hero', 'experience', 'projects', 'skills', 'books', 'credentials', 'contact'];
const dirFor = (index: number) => (index % 2 === 1 ? 1 : -1);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

function absTop(el: HTMLElement): number {
  let y = 0;
  let node: HTMLElement | null = el;
  while (node) {
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return y;
}

function columns(el: HTMLElement): number {
  const cs = getComputedStyle(el);
  if (cs.display.includes('grid')) {
    const cols = cs.gridTemplateColumns.split(' ').filter(Boolean).length;
    return Math.max(1, cols);
  }
  return Math.max(1, el.children.length);
}

export class ContentDepth {
  private items: Item[] = [];
  private enabled: boolean;
  private compact = false;

  constructor(enabled: boolean) {
    this.enabled = enabled;
  }

  /** (Re)collect layers; call after render, locale changes and resizes. */
  collect() {
    this.reset();
    if (!this.enabled) return;
    this.compact = window.innerWidth < 768;
    const items: Item[] = [];
    const add = (el: HTMLElement, depth: number, stagger: number, dir: number, enter = true) =>
      items.push({ el, top: 0, height: 0, depth, stagger, dir, enter });

    SECTION_ORDER.forEach((id, index) => {
      const section = document.getElementById(id);
      if (!section) return;
      const dir = dirFor(index);
      if (id === 'hero') {
        const center = section.querySelector<HTMLElement>('.sk-hero-center');
        if (center) add(center, 1.1, 0, dir, false);
        return;
      }
      const container = section.querySelector<HTMLElement>(':scope > .sk-container');
      if (!container) return;
      Array.from(container.children).forEach((child) => {
        const el = child as HTMLElement;
        const cls = el.className.toString();
        if (cls.includes('sk-section-header')) return add(el, 1.5, 0, dir);
        if (cls.includes('intro') || cls.includes('-head')) return add(el, 1.2, 0.08, dir);
        const kids = Array.from(el.children) as HTMLElement[];
        const display = getComputedStyle(el).display;
        if (kids.length >= 2 && kids.length <= 24 && (display.includes('grid') || display.includes('flex'))) {
          const cols = columns(el);
          kids.forEach((k, i) => {
            const col = i % cols;
            const row = Math.floor(i / cols);
            add(k, 0.75 + (cols > 1 ? (col / (cols - 1)) * 0.5 : 0.2), Math.min(0.45, 0.12 + col * 0.07 + row * 0.03), dir);
          });
          return;
        }
        add(el, 0.9, 0.12, dir);
      });
    });

    const footer = document.querySelector<HTMLElement>('.sk-footer');
    if (footer) {
      const dir = dirFor(SECTION_ORDER.length - 1);
      footer.querySelectorAll<HTMLElement>('.sk-footer-banner-inner, .sk-footer-body > *').forEach((el, i) => add(el, 0.9, 0.05 * i, dir));
    }

    for (const item of items) {
      item.top = absTop(item.el);
      item.height = item.el.offsetHeight;
      item.el.style.transformOrigin = item.dir > 0 ? '100% 50%' : '0% 50%';
    }
    this.items = items;
    this.update();
  }

  /** Apply transforms for the current scroll position (call on every scroll frame). */
  update() {
    if (!this.enabled) return;
    const y = window.scrollY;
    const vh = window.innerHeight;
    const amp = this.compact ? 0.45 : 1;
    for (const it of this.items) {
      const top = it.top - y;
      const bottom = top + it.height;
      // Entry: from the moment the item's top crosses the bottom edge until it reaches ~55% of the viewport.
      const e = it.enter ? ease((vh * (1.02 - it.stagger * 0.18) - top) / (vh * 0.42)) : 1;
      // Exit: as its bottom rises through the top third of the viewport.
      const x = ease((vh * 0.32 - bottom) / (vh * 0.34));
      if (top > vh * 1.3 || bottom < -vh * 0.3) {
        if (it.el.style.opacity !== '0') {
          it.el.style.opacity = '0';
          it.el.style.transform = '';
        }
        continue;
      }
      const inv = 1 - e;
      const d = it.depth;
      const tx = it.dir * (inv * 180 + x * 150) * d * amp;
      const ty = inv * 36 * amp;
      const tz = (-inv * 280 + x * 90) * d * amp;
      const ry = (-it.dir * inv * 14 + it.dir * x * 9) * Math.min(1.2, d) * amp;
      const opacity = clamp01(e * 1.2) * (1 - x);
      it.el.style.transform =
        inv < 0.001 && x < 0.001 ? '' : `perspective(1600px) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, ${tz.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg)`;
      it.el.style.opacity = opacity > 0.999 ? '' : opacity.toFixed(3);
    }
  }

  reset() {
    for (const it of this.items) {
      it.el.style.transform = '';
      it.el.style.opacity = '';
      it.el.style.transformOrigin = '';
    }
    this.items = [];
  }
}
