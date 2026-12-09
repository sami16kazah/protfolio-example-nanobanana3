import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_PROFILE, PORTFOLIO_COPY, type Locale } from '../data/portfolioData';
import type { DepthText } from './engine/canvasArt';
import { DepthWorld, type ChamberManifest, type WorldStats } from './engine/DepthWorld';
import { CHAMBER_IDS, CHAMBER_PALETTE, STRINGS, type ChamberId } from './i18n';
import type { PhotoLayers } from './LayeredPhoto';
import { BooksStratum, ContactStratum, ExperienceStratum, HeroStratum, ProjectsStratum, SkillsStratum } from './Strata';
import { useTiltDelegation } from './useTilt';

const ASSET_BASE = new URL('../assets/2027/', document.baseURI).href;

const NAV: { id: ChamberId; key: 'experience' | 'projects' | 'skills' | 'books' | 'contact' }[] = [
  { id: 'experience', key: 'experience' },
  { id: 'projects', key: 'projects' },
  { id: 'skills', key: 'skills' },
  { id: 'books', key: 'books' },
  { id: 'contact', key: 'contact' },
];

function initialLocale(): Locale {
  const param = new URLSearchParams(window.location.search).get('lang');
  if (param === 'en' || param === 'de' || param === 'ar') return param;
  try {
    const stored = localStorage.getItem('sk-2027-lang');
    if (stored === 'en' || stored === 'de' || stored === 'ar') return stored;
  } catch {
    // ignore
  }
  return 'en';
}

function fallbackChambers(): ChamberManifest[] {
  return CHAMBER_IDS.map((id) => ({ id, ...CHAMBER_PALETTE[id], layers: [] }));
}

export const App2027: React.FC = () => {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [chambers, setChambers] = useState<ChamberManifest[] | null>(null);
  const [photos, setPhotos] = useState<PhotoLayers[]>([]);
  const [usingGenerated, setUsingGenerated] = useState(false);
  const [ready, setReady] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [active, setActive] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [portrait, setPortrait] = useState(() => window.innerWidth / window.innerHeight < 0.9);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<DepthWorld | null>(null);
  const depthRef = useRef<HTMLSpanElement>(null);
  const fpsRef = useRef<HTMLSpanElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const fpsValue = useRef(60);
  const anchors = useRef<{ top: number; passage: number; end: number }[]>([]);

  const t = STRINGS[locale];
  const copy = PORTFOLIO_COPY[locale];
  const rtl = locale === 'ar';
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const quality: 'lg' | 'sm' = useMemo(
    () => (window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 700 ? 'sm' : 'lg'),
    [],
  );

  useTiltDelegation(!reducedMotion);

  // ---------------------------------------------------------------- locale
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('sk-2027-lang', locale);
    } catch {
      // ignore
    }
  }, [locale, rtl]);

  // ---------------------------------------------------------------- manifest
  useEffect(() => {
    let cancelled = false;
    fetch(`${ASSET_BASE}manifest.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: { chambers: ChamberManifest[]; photos?: PhotoLayers[] }) => {
        if (cancelled) return;
        setPhotos(m.photos ?? []);
        const byId = new Map(m.chambers.map((c) => [c.id, c]));
        const merged = CHAMBER_IDS.map((id) => byId.get(id) ?? { id, ...CHAMBER_PALETTE[id], layers: [] });
        setUsingGenerated(merged.some((c) => c.layers.length > 0));
        setChambers(merged);
      })
      .catch(() => !cancelled && setChambers(fallbackChambers()));
    return () => {
      cancelled = true;
    };
  }, []);

  // ---------------------------------------------------------------- world
  const onStats = useCallback((s: WorldStats) => {
    fpsValue.current = s.fps;
    if (depthRef.current) depthRef.current.textContent = (s.depth * 2.5).toFixed(1).padStart(6, '0');
    if (fpsRef.current) fpsRef.current.textContent = String(s.fps);
    if (markerRef.current) markerRef.current.style.setProperty('--p', String(s.position / (CHAMBER_IDS.length - 1)));
  }, []);

  useEffect(() => {
    if (!chambers || !canvasRef.current) return;
    let world: DepthWorld;
    try {
      world = new DepthWorld(canvasRef.current, {
        chambers,
        assetBase: ASSET_BASE,
        quality,
        reducedMotion,
        onStats,
        onChamberReady: () => window.setTimeout(() => setReady(true), 350),
      });
    } catch (err) {
      console.warn('[2027] WebGL unavailable, using static layout', err);
      setWebgl(false);
      setReady(true);
      return;
    }
    worldRef.current = world;
    const safety = window.setTimeout(() => setReady(true), 6000);
    return () => {
      window.clearTimeout(safety);
      world.dispose();
      worldRef.current = null;
    };
  }, [chambers, quality, reducedMotion, onStats]);

  // Typography layers live inside the 3D stack, so they are re-rendered per locale and orientation.
  useEffect(() => {
    const world = worldRef.current;
    if (!world || !chambers) return;
    let cancelled = false;
    const fonts = rtl
      ? ['700 80px "IBM Plex Sans Arabic"']
      : ['italic 400 80px "Instrument Serif"', '400 80px "Instrument Serif"'];
    Promise.all(fonts.map((f) => document.fonts.load(f)))
      .catch(() => undefined)
      .then(() => {
        if (cancelled) return;
        const texts: DepthText[] = CHAMBER_IDS.map((id) => {
          const word = t.strata[id];
          if (id === 'hero') {
            const lines = portrait && !rtl ? word.split(' ') : [word];
            return { lines, kind: 'display', rtl, y: portrait ? 0.2 : 0.14, width: 0.8 };
          }
          return { lines: [word], kind: 'word', rtl, y: portrait ? 0.5 : 0.44, width: 0.5 };
        });
        world.setTexts(texts);
      });
    return () => {
      cancelled = true;
    };
  }, [t, rtl, portrait, chambers]);

  // ---------------------------------------------------------------- scroll → depth
  const measure = useCallback(() => {
    anchors.current = CHAMBER_IDS.map((id, i) => {
      const el = document.getElementById(id);
      const passage = el?.querySelector<HTMLElement>('[data-passage]');
      const top = el ? el.getBoundingClientRect().top + window.scrollY : 0;
      const nextEl = document.getElementById(CHAMBER_IDS[i + 1] ?? '');
      const end = nextEl ? nextEl.getBoundingClientRect().top + window.scrollY : document.documentElement.scrollHeight - window.innerHeight;
      const passageTop = passage ? passage.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.55 : end;
      return { top, passage: Math.min(Math.max(passageTop, top + 1), end - 1), end };
    });
  }, []);

  const update = useCallback(() => {
    const y = window.scrollY;
    const a = anchors.current;
    if (!a.length) return;
    let pos = 0;
    for (let i = 0; i < a.length; i++) {
      const { top, passage, end } = a[i];
      if (y < top) break;
      const last = i === a.length - 1;
      if (last || y < passage) {
        const span = Math.max(1, (last ? end : passage) - top);
        pos = i + 0.04 * Math.min(1, (y - top) / span);
      } else {
        const k = Math.min(1, (y - passage) / Math.max(1, end - passage));
        const eased = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        pos = i + 0.04 + 0.96 * eased;
      }
    }
    worldRef.current?.setTarget(pos);
    const idx = Math.min(CHAMBER_IDS.length - 1, Math.round(pos - 0.05));
    setActive((prev) => (prev === idx ? prev : idx));
  }, []);

  useEffect(() => {
    const onResize = () => {
      setPortrait(window.innerWidth / window.innerHeight < 0.9);
      worldRef.current?.resize();
      measure();
      update();
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      worldRef.current?.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    };
    const ro = new ResizeObserver(() => {
      measure();
      update();
    });
    ro.observe(document.body);
    measure();
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onPointer, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
    };
  }, [measure, update, chambers]);

  useEffect(() => {
    measure();
    update();
  }, [locale, measure, update]);

  const go = useCallback((id: string) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (!el) return;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY, behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [reducedMotion]);

  useEffect(() => {
    document.body.classList.toggle('sk27-lock', menuOpen);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const activeId = CHAMBER_IDS[active];
  const localeButtons = (
    <div className="sk27-locale" role="group" aria-label={t.language}>
      {(['en', 'de', 'ar'] as Locale[]).map((l) => (
        <button key={l} type="button" className={l === locale ? 'is-on' : ''} aria-pressed={l === locale} onClick={() => setLocale(l)}>
          {l === 'ar' ? 'ع' : l.toUpperCase()}
        </button>
      ))}
    </div>
  );

  return (
    <div className={`sk27 ${webgl ? '' : 'sk27-nogl'} ${ready ? 'is-ready' : ''}`} dir={rtl ? 'rtl' : 'ltr'} data-active={activeId}>
      <canvas ref={canvasRef} className="sk27-canvas" aria-hidden="true" />
      <div className="sk27-grain" aria-hidden="true" />
      <div className="sk27-vignette" aria-hidden="true" />

      <div className={`sk27-preloader ${ready ? 'is-done' : ''}`} aria-hidden={ready}>
        <div className="sk27-preloader-mark">SK</div>
        <div className="sk27-preloader-label">{t.calibrating}</div>
        <div className="sk27-preloader-bar">
          <span />
        </div>
      </div>

      <header className="sk27-nav">
        <button type="button" className="sk27-brand" onClick={() => go('hero')} aria-label={DEFAULT_PROFILE.name}>
          <span className="sk27-brand-mark">SK</span>
          <span className="sk27-brand-name">{rtl ? DEFAULT_PROFILE.name_ar ?? 'سامي قزح' : DEFAULT_PROFILE.name}</span>
        </button>
        <nav className="sk27-links" aria-label="Primary">
          {NAV.map((n) => (
            <button key={n.id} type="button" className={activeId === n.id ? 'is-on' : ''} aria-current={activeId === n.id ? 'true' : undefined} onClick={() => go(n.id)}>
              {copy.nav[n.key]}
            </button>
          ))}
        </nav>
        <div className="sk27-nav-end">
          {localeButtons}
          <button type="button" className="sk27-cta" onClick={() => go('contact')}>
            {copy.nav.cta}
          </button>
          <button type="button" className="sk27-menu-btn" aria-expanded={menuOpen} aria-controls="sk27-sheet" onClick={() => setMenuOpen((v) => !v)}>
            <span />
            <span />
            <span className="sr-only">{menuOpen ? t.close : t.menu}</span>
          </button>
        </div>
      </header>

      <div id="sk27-sheet" className={`sk27-sheet ${menuOpen ? 'is-open' : ''}`} aria-hidden={!menuOpen}>
        <nav aria-label="Mobile">
          {CHAMBER_IDS.map((id, i) => (
            <button key={id} type="button" tabIndex={menuOpen ? 0 : -1} className={activeId === id ? 'is-on' : ''} onClick={() => go(id)}>
              <span className="sk27-sheet-idx">{String(i).padStart(2, '0')}</span>
              <span className="sk27-sheet-word">{t.strata[id]}</span>
            </button>
          ))}
        </nav>
        {localeButtons}
      </div>

      <aside className="sk27-gauge" aria-hidden="true">
        <span className="sk27-gauge-label">{t.depth}</span>
        <div className="sk27-gauge-track" ref={markerRef}>
          {CHAMBER_IDS.map((id, i) => (
            <button key={id} type="button" tabIndex={-1} className={`sk27-gauge-tick ${i === active ? 'is-on' : ''}`} style={{ '--i': i / (CHAMBER_IDS.length - 1) } as React.CSSProperties} onClick={() => go(id)}>
              <span>{String(i).padStart(2, '0')}</span>
            </button>
          ))}
          <div className="sk27-gauge-marker" />
        </div>
        <span className="sk27-gauge-value">
          <span ref={depthRef}>0000.0</span> m
        </span>
      </aside>

      <footer className="sk27-hudbar" aria-hidden="true">
        <span>
          {t.stratum} {String(active).padStart(2, '0')} · <strong>{t.strata[activeId]}</strong>
        </span>
        <span className="sk27-hudbar-end">
          {t.liveWebgl} · <span ref={fpsRef}>60</span> fps{usingGenerated ? ` · ${t.layersBy}` : ''}
        </span>
      </footer>

      <main className="sk27-main">
        <HeroStratum locale={locale} t={t} onNavigate={go} />
        <ExperienceStratum locale={locale} t={t} fpsRef={fpsValue} />
        <ProjectsStratum locale={locale} t={t} />
        <SkillsStratum locale={locale} t={t} />
        <BooksStratum locale={locale} t={t} />
        <ContactStratum locale={locale} t={t} onNavigate={go} photos={photos} assetBase={ASSET_BASE} />
      </main>
    </div>
  );
};

export default App2027;
