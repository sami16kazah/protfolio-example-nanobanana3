import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import { ScanLine } from 'lucide-react';
import { MobileNavSheet } from '../components/MobileNavSheet';
import { PortfolioFooter } from '../components/PortfolioFooter';
import { SamiBrandLogo } from '../components/SamiBrandLogo';
import { ScrollRuler } from '../components/ScrollRuler';
import { TopBar } from '../components/TopBar';
import { DEFAULT_PROFILE, PORTFOLIO_COPY, getLocalizedText, resolveAssetUrl, type Locale } from '../data/portfolioData';
import type { DepthText } from './engine/canvasArt';
import { Journey, type Anchor, type OrbitHover, type SceneManifest } from './engine/Journey';
import { LABELS } from './i18n';
import type { PhotoLayers } from './LayeredPhoto';
import { buildOrbitTiles } from './orbitTiles';
import { StageDirector, clamp01, type CameraState } from './stage/director';
import { AnchorContext, DirectorContext } from './stage/Stage';
import { ArchitectureStage, progressForLayer, type Slab } from './stages/ArchitectureStage';
import { BooksStage } from './stages/BooksStage';
import { ContactStage, FORM_PROGRESS } from './stages/ContactStage';
import { CredentialsStage } from './stages/CredentialsStage';
import { ExperienceStage } from './stages/ExperienceStage';
import { HeroStage } from './stages/HeroStage';
import { GRID_PROGRESS, ProjectsStage, progressForProject } from './stages/ProjectsStage';
import { ALL_PROJECTS, SPOTLIGHT } from './projects';
import { SkillsStage, progressForCategory } from './stages/SkillsStage';
import { ZoomMeter, type ZoomMeterHandle } from './ZoomMeter';

const ASSET_BASE = new URL('./assets/2027/', document.baseURI).href;
/** Nav ids that live under a different stage id. */
const STAGE_FOR: Record<string, string> = { contact: 'contact-stage' };

/** Where a link lands inside a section, if not right after its entrance: with everything it promises in view. */
const LANDING: Record<string, number> = {
  architecture: 0.28,
  projects: progressForProject(0),
  credentials: 0.42,
  'contact-stage': FORM_PROGRESS,
};

function readParam<T extends string>(key: string, allowed: readonly T[]): T | null {
  const v = new URLSearchParams(window.location.search).get(key);
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : null;
}

export const App2027: React.FC = () => {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => readParam('theme', ['dark', 'light'] as const) ?? 'dark');
  const [locale, setLocale] = useState<Locale>(() => readParam('lang', ['en', 'de', 'ar'] as const) ?? 'en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('hero');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [pastHero, setPastHero] = useState(false);

  const [scenes, setScenes] = useState<SceneManifest[] | null>(null);
  const [photos, setPhotos] = useState<PhotoLayers[]>([]);
  const [slabs, setSlabs] = useState<Slab[]>([]);
  const [loaded, setLoaded] = useState(0);
  const [ready, setReady] = useState(false);
  /** The opening shot is over: the name rises and the copy may come in. */
  const [risen, setRisen] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [hover, setHover] = useState<OrbitHover | null>(null);
  const [blueprint, setBlueprint] = useState(false);
  const [jumping, setJumping] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const blueRef = useRef<HTMLButtonElement>(null);
  const meterRef = useRef<ZoomMeterHandle>(null);
  const journeyRef = useRef<Journey | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const anchors = useRef(new Set<Anchor>());

  const rtl = locale === 'ar';
  const copy = PORTFOLIO_COPY[locale];
  const labels = LABELS[locale];
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const quality: 'lg' | 'sm' = useMemo(
    () => (window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 700 ? 'sm' : 'lg'),
    [],
  );

  // Labels pinned to points of the pictures can mount before the journey exists.
  const addAnchor = useCallback((a: Anchor) => {
    anchors.current.add(a);
    const off = journeyRef.current?.addAnchor(a);
    return () => {
      anchors.current.delete(a);
      off?.();
    };
  }, []);

  // ---------------------------------------------------------------- the stage director drives content and camera
  const lastStage = useRef('hero');
  const director = useMemo(
    () =>
      new StageDirector((cam: CameraState) => {
        journeyRef.current?.setGoal(cam.u, cam.finale);
        const id = cam.stageId === 'contact-stage' ? 'contact' : cam.stageId;
        if (id !== lastStage.current) {
          lastStage.current = id;
          setActiveSection(id);
        }
      }),
    [],
  );
  /** Without WebGL (or with reduced motion) the same content is laid out as a calm, normal page. */
  const calm = reducedMotion || !webgl;

  useEffect(() => {
    director.enabled = !calm;
    if (calm) director.reset();
    director.start();
    return () => director.stop();
  }, [director, calm]);

  useEffect(() => {
    director.setLocale(rtl);
  }, [director, rtl]);

  // ---------------------------------------------------------------- theme & locale (as in the original App)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }, [locale, rtl]);

  const rulerSections = useMemo(
    () => [
      { id: 'hero', label: rtl ? 'سامي قزح' : 'SAMI KAZAH' },
      { id: 'experience', label: rtl ? copy.nav.experience : copy.nav.experience.toUpperCase() },
      { id: 'architecture', label: rtl ? labels.archNav : labels.archNav.toUpperCase() },
      { id: 'projects', label: rtl ? copy.nav.projects : copy.nav.projects.toUpperCase() },
      { id: 'skills', label: rtl ? copy.nav.skills : copy.nav.skills.toUpperCase() },
      { id: 'books', label: rtl ? copy.nav.books : copy.nav.books.toUpperCase() },
      { id: 'credentials', label: rtl ? copy.nav.education : copy.nav.education.toUpperCase() },
      { id: 'contact-stage', label: rtl ? copy.nav.contact : copy.nav.contact.toUpperCase() },
    ],
    [copy, labels, rtl],
  );

  // ---------------------------------------------------------------- manifest
  useEffect(() => {
    let cancelled = false;
    fetch(`${ASSET_BASE}journey/journey.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: { scenes: SceneManifest[]; photos: PhotoLayers[]; slabs: Slab[] }) => {
        if (cancelled) return;
        setPhotos(m.photos);
        setSlabs(m.slabs);
        setScenes(m.scenes);
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('[2027] journey pictures unavailable', err);
        setWebgl(false);
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // ---------------------------------------------------------------- the journey
  useEffect(() => {
    if (!scenes || !canvasRef.current) return;
    let journey: Journey;
    try {
      journey = new Journey(canvasRef.current, {
        scenes,
        assetBase: ASSET_BASE,
        quality,
        reducedMotion,
        onProgress: setLoaded,
        onReady: () => setReady(true),
        onOrbitHover: setHover,
        onFrame: (j) => {
          director.placeViews(j);
          meterRef.current?.update(j.zoom, j.position);
          const root = document.documentElement;
          // Bar and ruler follow the light behind them; over the footer that is the page's own theme.
          root.dataset.tone = director.hasLeft('contact-stage') ? root.dataset.theme : root.querySelector('.is-blueprint') ? 'dark' : j.tone;
          const wall = document.getElementById('projects');
          if (wall && Math.abs(j.position - 3) < 0.9) {
            const r = j.portalRect(3);
            wall.style.setProperty('--wx', `${r.x.toFixed(1)}px`);
            wall.style.setProperty('--wy', `${r.y.toFixed(1)}px`);
            wall.style.setProperty('--ww', `${r.w.toFixed(1)}px`);
            wall.style.setProperty('--wh', `${r.h.toFixed(1)}px`);
          }
          if (!j.opening) setRisen(j.started);
        },
      });
    } catch (err) {
      console.warn('[2027] WebGL unavailable, showing the content as a normal page', err);
      setWebgl(false);
      setReady(true);
      return;
    }
    journeyRef.current = journey;
    anchors.current.forEach((a) => journey.addAnchor(a));
    buildOrbitTiles().then((tiles) => journeyRef.current === journey && journey.setOrbit(tiles));
    const safety = window.setTimeout(() => setReady(true), 9000);
    return () => {
      window.clearTimeout(safety);
      journey.dispose();
      journeyRef.current = null;
    };
  }, [scenes, quality, reducedMotion, director]);

  // The name in the sky, re-rendered per locale once its font is ready.
  useEffect(() => {
    const journey = journeyRef.current;
    if (!journey) return;
    let cancelled = false;
    document.fonts
      .load(rtl ? '700 80px "IBM Plex Sans Arabic"' : '800 80px "Bricolage Grotesque"')
      .catch(() => undefined)
      .then(() => {
        if (cancelled) return;
        const name: DepthText = { lines: [getLocalizedText(DEFAULT_PROFILE, 'name', locale, 'Sami Kazah')], kind: 'display', rtl, y: 0, width: 1 };
        journey.setName(name);
      });
    return () => {
      cancelled = true;
    };
  }, [scenes, locale, rtl]);

  // The opening shot starts as soon as every picture has arrived.
  useEffect(() => {
    if (!ready || !journeyRef.current) return;
    // Once per visit: whoever reloads or comes back from a project starts right at the name.
    let seen = false;
    try {
      seen = sessionStorage.getItem('sk27-opened') === '1';
      sessionStorage.setItem('sk27-opened', '1');
    } catch {
      // Storage can be blocked; then the shot simply plays again.
    }
    journeyRef.current.open(seen);
  }, [ready, scenes]);

  useEffect(() => {
    const r = blueRef.current?.getBoundingClientRect();
    journeyRef.current?.setBlueprint(blueprint, r ? r.left + r.width / 2 : undefined, r ? r.top + r.height / 2 : undefined);
  }, [blueprint, scenes]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'x' || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      setBlueprint((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---------------------------------------------------------------- scroll
  const onScroll = useCallback(() => {
    const y = window.scrollY;
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    setScrollProgress(docH > 0 ? y / docH : 0);
    setScrolled(y > 24);
    setPastHero(y > window.innerHeight * 0.42);
  }, []);

  useEffect(() => {
    const lenis = new Lenis({ autoRaf: true, lerp: reducedMotion ? 1 : 0.085, smoothWheel: !reducedMotion });
    lenisRef.current = lenis;
    lenis.on('scroll', onScroll);
    return () => {
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [onScroll, reducedMotion]);

  useEffect(() => {
    const remeasure = () => {
      journeyRef.current?.resize();
      director.measure();
      onScroll();
    };
    const ro = new ResizeObserver(() => director.measure());
    ro.observe(document.body);
    remeasure();
    window.addEventListener('resize', remeasure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', remeasure);
    };
  }, [director, onScroll, scenes, locale]);

  const jumpTimer = useRef(0);
  /** Navigation is one straight camera move, however much page lies in between. */
  const scrollToY = useCallback(
    (top: number) => {
      const journey = journeyRef.current;
      const lenis = lenisRef.current;
      if (calm || !journey || !lenis) {
        window.scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });
        return;
      }
      const to = director.camera(top).u;
      const far = Math.abs(to - journey.position);
      const time = 1.1 + 0.42 * Math.min(4, far);
      journey.jumpTo(to, time);
      lenis.scrollTo(top, { duration: time, easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
      if (Math.abs(top - window.scrollY) > window.innerHeight * 1.2) {
        setJumping(true);
        window.clearTimeout(jumpTimer.current);
        jumpTimer.current = window.setTimeout(() => setJumping(false), time * 1000 - 220);
      }
    },
    [director, calm],
  );

  const handleNavigate = useCallback(
    (id: string) => {
      setMobileMenuOpen(false);
      if (id === 'hero') return scrollToY(0);
      if (calm) {
        const el = document.getElementById(STAGE_FOR[id] ?? id);
        if (el) scrollToY(el.getBoundingClientRect().top + window.scrollY - 40);
        return;
      }
      const stageId = STAGE_FOR[id] ?? id;
      const form = document.querySelector<HTMLElement>('.ct-form');
      if (stageId === 'contact-stage' && director.ctx.mobile && form) return scrollToY(form.getBoundingClientRect().top + window.scrollY - 60);
      const top = director.scrollTargetFor(stageId, LANDING[stageId]);
      if (top !== null) return scrollToY(top);
      const el = document.getElementById(id);
      if (el) scrollToY(el.getBoundingClientRect().top + window.scrollY);
    },
    [director, scrollToY, calm],
  );

  /** Spotlight project k on the animated track. */
  const selectSpotlight = useCallback(
    (k: number) => {
      setMobileMenuOpen(false);
      const top = director.scrollTargetFor('projects', progressForProject(k));
      if (top !== null) scrollToY(top);
    },
    [director, scrollToY],
  );

  const showAllProjects = useCallback(() => {
    setMobileMenuOpen(false);
    const top = director.scrollTargetFor('projects', GRID_PROGRESS);
    if (top !== null) scrollToY(top);
  }, [director, scrollToY]);

  /** Any project from the full list: its spotlight slot if it has one, otherwise the grid. */
  const selectProject = useCallback(
    (idx: number) => {
      const k = SPOTLIGHT.findIndex((p) => p._id === ALL_PROJECTS[idx]?._id);
      if (k >= 0) selectSpotlight(k);
      else showAllProjects();
    },
    [selectSpotlight, showAllProjects],
  );

  const selectLayer = useCallback(
    (k: number) => {
      const top = director.scrollTargetFor('architecture', progressForLayer(k));
      if (top !== null) scrollToY(top);
    },
    [director, scrollToY],
  );

  const selectCategory = useCallback(
    (k: number, n: number) => {
      const top = director.scrollTargetFor('skills', progressForCategory(k, n));
      if (top !== null) scrollToY(top);
    },
    [director, scrollToY],
  );

  // ---------------------------------------------------------------- pointer → parallax and orbit tiles
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -((e.clientY / window.innerHeight) * 2 - 1);
      // Tiles and the lens react over open scenery only, never through text or controls.
      const open = !(e.target as HTMLElement).closest('.sk27-layer, .sk27-callout, header, footer, nav, button, a');
      journeyRef.current?.setPointer(x, y, e.clientX, e.clientY, open);
      if (!reducedMotion) director.setPointer(x, y);
    };
    const onLeave = () => {
      journeyRef.current?.clearPointer();
      director.setPointer(0, 0);
    };
    const onClick = (e: MouseEvent) => {
      const hovered = journeyRef.current?.getHovered();
      if (!hovered) return;
      if ((e.target as HTMLElement).closest('a, button, input, textarea, select, label, [role="button"]')) return;
      handleNavigate(hovered.target);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('click', onClick);
    };
  }, [handleNavigate, director, reducedMotion]);

  useEffect(() => {
    document.documentElement.classList.toggle('sk27-pointer', Boolean(hover));
  }, [hover]);


  return (
    <DirectorContext.Provider value={director}>
      <AnchorContext.Provider value={addAnchor}>
        <div
          className={`sk-app-shell sk27 ${webgl ? 'sk27-gl' : 'sk27-nogl'} ${calm ? 'sk27-static' : 'sk27-live'} ${ready ? 'is-booted' : ''} ${risen || calm ? 'is-risen' : ''} ${blueprint ? 'is-blueprint' : ''} ${jumping ? 'is-jumping' : ''}`}
          dir={rtl ? 'rtl' : 'ltr'}
        >
          <canvas ref={canvasRef} className="sk27-canvas" aria-hidden="true" />

          <div className={`sk27-preloader ${ready ? 'is-done' : ''}`} aria-hidden="true">
            <SamiBrandLogo variant="mark" />
            <div className="sk27-preloader-bar">
              <span style={{ transform: `scaleX(${loaded})` }} />
            </div>
          </div>

          <div className="sk-top-progress" aria-hidden="true">
            <div className="sk-top-progress-bar" style={{ transform: `scaleX(${clamp01(scrollProgress)})` }} />
          </div>

          <TopBar
            theme={theme}
            locale={locale}
            activeSection={activeSection === 'architecture' ? 'experience' : activeSection}
            scrolled={scrolled}
            pastHero={pastHero}
            mobileMenuOpen={mobileMenuOpen}
            profile={DEFAULT_PROFILE}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onChangeLocale={setLocale}
            onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
            onNavigate={handleNavigate}
          />

          <MobileNavSheet
            open={mobileMenuOpen}
            locale={locale}
            theme={theme}
            activeSection={activeSection}
            profile={DEFAULT_PROFILE}
            projects={ALL_PROJECTS}
            onClose={() => setMobileMenuOpen(false)}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onChangeLocale={setLocale}
            onNavigate={handleNavigate}
            onSelectProject={selectProject}
          />

          {!calm && (
            <div className={`sk27-tools ${activeSection === 'contact' ? 'is-over-form' : ''}`}>
              <button ref={blueRef} type="button" className={`sk27-xray ${blueprint ? 'is-on' : ''}`} aria-pressed={blueprint} title={`${labels.blueprintHint} (X)`} onClick={() => setBlueprint((v) => !v)}>
                <ScanLine size={14} />
                <span>{labels.blueprint}</span>
              </button>
              <ZoomMeter ref={meterRef} label={labels.zoom} levels={scenes?.length ?? 7} />
            </div>
          )}

          <ScrollRuler sections={rulerSections} onNavigate={handleNavigate} rtl={rtl} />

          <div className="sk-main-frame sk27-frame">
            <main>
              <HeroStage
                locale={locale}
                profile={DEFAULT_PROFILE}
                onNavigate={handleNavigate}
                hover={hover}
                portrait={photos.find((p) => p.id === 'portrait')}
                assetBase={ASSET_BASE}
                fallbackAvatar={resolveAssetUrl(DEFAULT_PROFILE.avatarUrl)}
              />
              <ExperienceStage locale={locale} />
              <ArchitectureStage locale={locale} slabs={slabs} assetBase={ASSET_BASE} onSelect={selectLayer} />
              <ProjectsStage locale={locale} onSelect={selectSpotlight} onShowAll={showAllProjects} />
              <SkillsStage locale={locale} onSelect={selectCategory} />
              <BooksStage locale={locale} />
              <CredentialsStage locale={locale} photos={photos} assetBase={ASSET_BASE} />
              <ContactStage locale={locale} />
            </main>

            <PortfolioFooter locale={locale} profile={DEFAULT_PROFILE} onNavigate={handleNavigate} onChangeLocale={setLocale} />
            <p className="sk27-credit">One continuous shot · pictures by Nano Banana 3 · rendered with Three.js</p>
          </div>
        </div>
      </AnchorContext.Provider>
    </DirectorContext.Provider>
  );
};

export default App2027;
