import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import { ScanLine } from 'lucide-react';
import { MobileNavSheet } from '../components/MobileNavSheet';
import { PortfolioFooter } from '../components/PortfolioFooter';
import { SamiBrandLogo } from '../components/SamiBrandLogo';
import { ScrollRuler } from '../components/ScrollRuler';
import { TopBar } from '../components/TopBar';
import { DEFAULT_PROFILE, PORTFOLIO_COPY, resolveAssetUrl, type Locale } from '../data/portfolioData';
import type { DepthText } from './engine/canvasArt';
import { DepthWorld, type ChamberManifest, type OrbitHover } from './engine/DepthWorld';
import { Hero3D } from './Hero3D';
import { CHAMBER_IDS, CHAMBER_PALETTE, LABELS } from './i18n';
import type { PhotoLayers } from './LayeredPhoto';
import { buildOrbitTiles } from './orbitTiles';
import { StageDirector, clamp01, type CameraState } from './stage/director';
import { DirectorContext } from './stage/Stage';
import { ArchitectureStage, progressForLayer } from './stages/ArchitectureStage';
import { BooksStage } from './stages/BooksStage';
import { ContactStage, FORM_PROGRESS } from './stages/ContactStage';
import { CredentialsStage } from './stages/CredentialsStage';
import { ExperienceStage } from './stages/ExperienceStage';
import { GRID_PROGRESS, ProjectsStage, progressForProject } from './stages/ProjectsStage';
import { ALL_PROJECTS, SPOTLIGHT } from './projects';
import { SkillsStage, progressForCategory } from './stages/SkillsStage';

const ASSET_BASE = new URL('./assets/2027/', document.baseURI).href;
/** Nav ids that live under a different stage id. */
const STAGE_FOR: Record<string, string> = { contact: 'contact-stage' };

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

  const [chambers, setChambers] = useState<ChamberManifest[] | null>(null);
  const [photos, setPhotos] = useState<PhotoLayers[]>([]);
  const [ready, setReady] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [hover, setHover] = useState<OrbitHover | null>(null);
  const [blueprint, setBlueprint] = useState(false);
  const [nameInScene, setNameInScene] = useState(false);
  const [portrait, setPortrait] = useState(() => window.innerWidth / window.innerHeight < 0.9);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const worldRef = useRef<DepthWorld | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const rtl = locale === 'ar';
  const copy = PORTFOLIO_COPY[locale];
  const labels = LABELS[locale];
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const quality: 'lg' | 'sm' = useMemo(
    () => (window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 700 ? 'sm' : 'lg'),
    [],
  );

  /** Where the hero name sits in the layout: the 3D name is drawn exactly there, between layers. */
  const measureName = useCallback(() => {
    const el = nameRef.current;
    if (!el) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return { y: 1 - 2 * ((r.top + r.height / 2) / window.innerHeight), width: r.width / window.innerWidth };
  }, []);

  // ---------------------------------------------------------------- the stage director drives content and camera
  const lastStage = useRef('hero');
  const director = useMemo(
    () =>
      new StageDirector((cam: CameraState) => {
        worldRef.current?.setTarget(cam.pos, cam.crane, cam.truck);
        if (cam.stageId === 'hero') {
          const name = measureName();
          if (name) worldRef.current?.setHeroAnchor(name.y);
        }
        const id = cam.stageId === 'contact-stage' ? 'contact' : cam.stageId;
        if (id !== lastStage.current) {
          lastStage.current = id;
          setActiveSection(id);
        }
      }),
    [measureName],
  );

  useEffect(() => {
    director.enabled = !reducedMotion;
    if (reducedMotion) director.reset();
    director.start();
    return () => director.stop();
  }, [director, reducedMotion]);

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
    fetch(`${ASSET_BASE}manifest.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: { chambers: ChamberManifest[]; photos?: PhotoLayers[] }) => {
        if (cancelled) return;
        const byId = new Map(m.chambers.map((c) => [c.id, c]));
        setPhotos(m.photos ?? []);
        setChambers(CHAMBER_IDS.map((id) => byId.get(id) ?? { id, ...CHAMBER_PALETTE[id], layers: [] }));
      })
      .catch(() => !cancelled && setChambers(CHAMBER_IDS.map((id) => ({ id, ...CHAMBER_PALETTE[id], layers: [] }))));
    return () => {
      cancelled = true;
    };
  }, []);

  // ---------------------------------------------------------------- the 3D world
  useEffect(() => {
    if (!chambers || !canvasRef.current) return;
    let world: DepthWorld;
    try {
      world = new DepthWorld(canvasRef.current, {
        chambers,
        assetBase: ASSET_BASE,
        quality,
        reducedMotion,
        onChamberReady: () => window.setTimeout(() => setReady(true), 300),
        onOrbitHover: setHover,
      });
    } catch (err) {
      console.warn('[2027] WebGL unavailable, showing the content scenes without the 3D world', err);
      setWebgl(false);
      setReady(true);
      return;
    }
    worldRef.current = world;
    buildOrbitTiles().then((tiles) => worldRef.current === world && world.setOrbit(tiles));
    const safety = window.setTimeout(() => setReady(true), 6000);
    return () => {
      window.clearTimeout(safety);
      world.dispose();
      worldRef.current = null;
    };
  }, [chambers, quality, reducedMotion, director]);

  // In-scene type, re-rendered per locale and orientation once the fonts are ready.
  useEffect(() => {
    const world = worldRef.current;
    if (!world || !chambers) return;
    let cancelled = false;
    const fonts = rtl ? ['700 80px "IBM Plex Sans Arabic"'] : ['800 80px "Bricolage Grotesque"'];
    Promise.all(fonts.map((f) => document.fonts.load(f)))
      .catch(() => undefined)
      .then(() => {
        if (cancelled) return;
        const words: Record<string, string> = {
          experience: copy.nav.experience,
          architecture: labels.archNav,
          projects: copy.nav.projects,
          skills: copy.nav.skills,
          books: copy.nav.books,
          credentials: copy.nav.education,
          contact: copy.nav.contact,
        };
        const name = measureName();
        const texts: DepthText[] = CHAMBER_IDS.map((id) =>
          id === 'hero'
            ? { lines: [nameRef.current?.textContent ?? 'Sami Kazah'], kind: 'display', rtl, y: name?.y ?? 0.1, width: name?.width ?? 0.5 }
            : { lines: [rtl ? words[id] : words[id].toUpperCase()], kind: 'word', rtl, y: portrait ? 0.3 : 0.2, width: 0.6 },
        );
        world.setTexts(texts);
        setNameInScene(true);
      });
    return () => {
      cancelled = true;
    };
  }, [copy, labels, rtl, portrait, chambers, measureName]);

  // The hero builds itself out of its blueprint once the preloader lifts.
  useEffect(() => {
    if (ready) worldRef.current?.start();
  }, [ready, chambers]);

  useEffect(() => {
    worldRef.current?.setBlueprint(blueprint);
  }, [blueprint, chambers]);

  useEffect(() => {
    worldRef.current?.setMirrored(rtl);
  }, [rtl, chambers]);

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
      setPortrait(window.innerWidth / window.innerHeight < 0.9);
      worldRef.current?.resize();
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
  }, [director, onScroll, chambers, locale]);

  const scrollToY = useCallback((top: number) => {
    const lenis = lenisRef.current;
    if (lenis) lenis.scrollTo(top, { duration: 1.8 });
    else window.scrollTo({ top, behavior: 'smooth' });
  }, []);

  const handleNavigate = useCallback(
    (id: string) => {
      setMobileMenuOpen(false);
      if (id === 'hero') return scrollToY(0);
      const stageId = STAGE_FOR[id] ?? id;
      const top = director.scrollTargetFor(stageId, stageId === 'contact-stage' ? FORM_PROGRESS : undefined);
      if (top !== null) return scrollToY(top);
      const el = document.getElementById(id);
      if (el) scrollToY(el.getBoundingClientRect().top + window.scrollY);
    },
    [director, scrollToY],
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
      // The x-ray lens only opens over scenery, never over text or controls.
      const open = !(e.target as HTMLElement).closest('.sk27-layer, header, footer, nav, button, a, h1');
      worldRef.current?.setPointer(x, y, open);
      if (!reducedMotion) director.setPointer(x, y);
    };
    const onLeave = () => {
      worldRef.current?.clearPointer();
      director.setPointer(0, 0);
    };
    const onClick = (e: MouseEvent) => {
      const hovered = worldRef.current?.getHovered();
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

  const gl = webgl && nameInScene;

  return (
    <DirectorContext.Provider value={director}>
      <div className={`sk-app-shell sk27 ${gl ? 'sk27-gl' : ''} ${webgl ? '' : 'sk27-nogl'} ${reducedMotion ? 'sk27-static' : ''} ${ready ? 'is-booted' : ''} ${blueprint ? 'is-blueprint' : ''}`} dir={rtl ? 'rtl' : 'ltr'}>
        <canvas ref={canvasRef} className="sk27-canvas" aria-hidden="true" />
        <div className="sk27-vignette" aria-hidden="true" />

        <div className={`sk27-preloader ${ready ? 'is-done' : ''}`} aria-hidden="true">
          <SamiBrandLogo variant="mark" />
          <div className="sk27-preloader-bar">
            <span />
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

        {webgl && (
          <button
            type="button"
            className={`sk27-xray ${blueprint ? 'is-on' : ''} ${activeSection === 'hero' ? 'is-raised' : ''} ${activeSection === 'contact' ? 'is-over-form' : ''}`}
            aria-pressed={blueprint}
            title={`${labels.blueprintHint} (X)`}
            onClick={() => setBlueprint((v) => !v)}
          >
            <ScanLine size={14} />
            <span>{labels.blueprint}</span>
          </button>
        )}

        <ScrollRuler sections={rulerSections} onNavigate={handleNavigate} rtl={rtl} />

        <div className="sk-main-frame sk27-frame">
          <main>
            <Hero3D
              locale={locale}
              profile={DEFAULT_PROFILE}
              onNavigate={handleNavigate}
              nameRef={nameRef}
              hover={hover}
              portrait={photos.find((p) => p.id === 'portrait')}
              assetBase={ASSET_BASE}
              fallbackAvatar={resolveAssetUrl(DEFAULT_PROFILE.avatarUrl)}
            />
            <ExperienceStage locale={locale} />
            <ArchitectureStage locale={locale} slabs={chambers?.find((c) => c.id === 'architecture')?.slabs} assetBase={ASSET_BASE} onSelect={selectLayer} />
            <ProjectsStage locale={locale} onSelect={selectSpotlight} onShowAll={showAllProjects} />
            <SkillsStage locale={locale} onSelect={selectCategory} />
            <BooksStage locale={locale} />
            <CredentialsStage locale={locale} photos={photos} assetBase={ASSET_BASE} />
            <ContactStage locale={locale} />
          </main>

          <PortfolioFooter locale={locale} profile={DEFAULT_PROFILE} onNavigate={handleNavigate} onChangeLocale={setLocale} />
          <p className="sk27-credit">3D layers generated with Nano Banana 3 · rendered with Three.js</p>
        </div>
      </div>
    </DirectorContext.Provider>
  );
};

export default App2027;
