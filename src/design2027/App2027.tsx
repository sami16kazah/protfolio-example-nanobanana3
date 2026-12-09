import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import { BooksSection } from '../components/BooksSection';
import { ContactSection } from '../components/ContactSection';
import { CredentialsGallerySection } from '../components/CredentialsGallerySection';
import { ExperienceSection } from '../components/ExperienceSection';
import { MobileNavSheet } from '../components/MobileNavSheet';
import { PortfolioFooter } from '../components/PortfolioFooter';
import { ProjectsSection } from '../components/ProjectsSection';
import { SamiBrandLogo } from '../components/SamiBrandLogo';
import { ScrollRuler } from '../components/ScrollRuler';
import { SkillsSection } from '../components/SkillsSection';
import { TopBar } from '../components/TopBar';
import {
  DEFAULT_BOOKS,
  DEFAULT_CERTIFICATIONS,
  DEFAULT_EDUCATION,
  DEFAULT_JOBS,
  DEFAULT_PHOTOS,
  DEFAULT_PROFILE,
  DEFAULT_PROJECTS,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_SKILLS,
  PORTFOLIO_COPY,
  resolveAssetUrl,
  type Locale,
} from '../data/portfolioData';
import type { DepthText } from './engine/canvasArt';
import { DepthWorld, type ChamberManifest, type OrbitHover } from './engine/DepthWorld';
import { Hero3D } from './Hero3D';
import { CHAMBER_IDS, CHAMBER_PALETTE } from './i18n';
import type { PhotoLayers } from './LayeredPhoto';
import { buildOrbitTiles } from './orbitTiles';
import { ContentDepth } from './contentDepth';

const ASSET_BASE = new URL('./assets/2027/', document.baseURI).href;
/** Fraction of the viewport over which the camera flies from one chamber to the next. */
const FLIGHT = 0.62;

const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function readParam<T extends string>(key: string, allowed: readonly T[]): T | null {
  const v = new URLSearchParams(window.location.search).get(key);
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : null;
}

/** A clear stretch of page between two sections, where the 3D chamber is fully visible. */
const Window: React.FC<{ index: number }> = ({ index }) => <div className="sk27-window" data-window={index} aria-hidden="true" />;

export const App2027: React.FC = () => {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => readParam('theme', ['dark', 'light'] as const) ?? 'dark');
  const [locale, setLocale] = useState<Locale>(() => readParam('lang', ['en', 'de', 'ar'] as const) ?? 'en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('hero');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  const [selectedProjectIdx, setSelectedProjectIdx] = useState(0);

  const [chambers, setChambers] = useState<ChamberManifest[] | null>(null);
  const [photos, setPhotos] = useState<PhotoLayers[]>([]);
  const [ready, setReady] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [hover, setHover] = useState<OrbitHover | null>(null);
  const [nameInScene, setNameInScene] = useState(false);
  const [portrait, setPortrait] = useState(() => window.innerWidth / window.innerHeight < 0.9);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const worldRef = useRef<DepthWorld | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const anchors = useRef<number[]>([]);
  const contentDepth = useRef<ContentDepth | null>(null);

  const rtl = locale === 'ar';
  const copy = PORTFOLIO_COPY[locale];
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const quality: 'lg' | 'sm' = useMemo(
    () => (window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 700 ? 'sm' : 'lg'),
    [],
  );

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
      { id: 'projects', label: rtl ? copy.nav.projects : copy.nav.projects.toUpperCase() },
      { id: 'skills', label: rtl ? copy.nav.skills : copy.nav.skills.toUpperCase() },
      { id: 'books', label: rtl ? copy.nav.books : copy.nav.books.toUpperCase() },
      { id: 'credentials', label: rtl ? copy.nav.education : copy.nav.education.toUpperCase() },
      { id: 'contact', label: rtl ? copy.nav.contact : copy.nav.contact.toUpperCase() },
    ],
    [copy, rtl],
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
      console.warn('[2027] WebGL unavailable, showing the flat layout', err);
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
  }, [chambers, quality, reducedMotion]);

  /** Where the hero name sits in the layout: the 3D name is drawn exactly there, between layers. */
  const measureName = useCallback(() => {
    const el = nameRef.current;
    if (!el) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return { y: 1 - 2 * ((r.top + r.height / 2) / window.innerHeight), width: r.width / window.innerWidth };
  }, []);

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
            : { lines: [rtl ? words[id] : words[id].toUpperCase()], kind: 'word', rtl, y: portrait ? 0.5 : 0.44, width: 0.56 },
        );
        world.setTexts(texts);
        setNameInScene(true);
      });
    return () => {
      cancelled = true;
    };
  }, [copy, rtl, portrait, chambers, measureName]);

  // ---------------------------------------------------------------- scroll → camera
  const measure = useCallback(() => {
    contentDepth.current?.collect();
    const windows = Array.from(document.querySelectorAll<HTMLElement>('[data-window]')).sort(
      (a, b) => Number(a.dataset.window) - Number(b.dataset.window),
    );
    anchors.current = [0, ...windows.map((w) => w.getBoundingClientRect().top + window.scrollY)];
  }, []);

  const onScroll = useCallback(() => {
    const y = window.scrollY;
    const vh = window.innerHeight;
    const docH = document.documentElement.scrollHeight - vh;
    setScrollProgress(docH > 0 ? y / docH : 0);
    setScrolled(y > 24);
    const heroEl = document.getElementById('hero');
    setPastHero(y > (heroEl ? Math.max(260, heroEl.offsetHeight * 0.42) : 340));

    let current = 'hero';
    for (const sec of rulerSections) {
      const el = document.getElementById(sec.id);
      // A section is active once its header has risen into the lower half of the viewport.
      if (el && el.getBoundingClientRect().top + y - vh * 0.55 <= y) current = sec.id;
    }
    setActiveSection(current);

    // Chamber i holds while you read (the camera cranes slightly), then the camera flies to i+1
    // while the window in front of section i+1 rises through the viewport.
    const A = anchors.current;
    let pos = 0;
    let crane = 0;
    for (let i = 0; i < A.length; i++) {
      const next = A[i + 1];
      if (next === undefined) {
        pos = i;
        crane = clamp01((y - A[i]) / Math.max(1, docH - A[i]));
        break;
      }
      const flightStart = next - FLIGHT * vh;
      if (y < flightStart) {
        pos = i;
        crane = clamp01((y - A[i]) / Math.max(1, flightStart - A[i]));
        break;
      }
      if (y < next) {
        pos = i + smoother(clamp01((y - flightStart) / (FLIGHT * vh)));
        crane = 1;
        break;
      }
    }
    worldRef.current?.setTarget(pos, crane);
    contentDepth.current?.update();
    const name = measureName();
    if (name) worldRef.current?.setHeroAnchor(name.y);
  }, [rulerSections, measureName]);

  // The sections' own layers (headers, intros, cards) move in depth with the camera.
  useEffect(() => {
    contentDepth.current = new ContentDepth(!reducedMotion);
    return () => {
      contentDepth.current?.reset();
      contentDepth.current = null;
    };
  }, [reducedMotion]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      measure();
      onScroll();
    });
    return () => window.cancelAnimationFrame(id);
  }, [locale, selectedProjectIdx, measure, onScroll]);

  useEffect(() => {
    const lenis = new Lenis({ autoRaf: true, lerp: reducedMotion ? 1 : 0.085, smoothWheel: !reducedMotion });
    lenisRef.current = lenis;
    lenis.on('scroll', onScroll);
    const onNativeScroll = () => onScroll();
    window.addEventListener('scroll', onNativeScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onNativeScroll);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [onScroll, reducedMotion]);

  useEffect(() => {
    const onResize = () => {
      setPortrait(window.innerWidth / window.innerHeight < 0.9);
      worldRef.current?.resize();
      measure();
      onScroll();
    };
    const ro = new ResizeObserver(() => {
      measure();
      onScroll();
    });
    ro.observe(document.body);
    measure();
    onScroll();
    window.addEventListener('resize', onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [measure, onScroll, chambers]);

  const handleNavigate = useCallback((id: string) => {
    setMobileMenuOpen(false);
    const lenis = lenisRef.current;
    if (id === 'hero') {
      if (lenis) lenis.scrollTo(0, { duration: 1.6 });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(id);
    if (!el) return;
    // Land so the chamber is still visible above the section header.
    const top = el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.42;
    if (lenis) lenis.scrollTo(top, { duration: 1.6 });
    else window.scrollTo({ top, behavior: 'smooth' });
  }, []);

  // ---------------------------------------------------------------- pointer → parallax and orbit tiles
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      worldRef.current?.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    };
    const onLeave = () => worldRef.current?.clearPointer();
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
  }, [handleNavigate]);

  useEffect(() => {
    document.documentElement.classList.toggle('sk27-pointer', Boolean(hover));
  }, [hover]);

  const portraitLayers = photos.find((p) => p.id === 'portrait');
  const gl = webgl && nameInScene;

  return (
    <div className={`sk-app-shell sk27 ${gl ? 'sk27-gl' : ''} ${webgl ? '' : 'sk27-nogl'}`} dir={rtl ? 'rtl' : 'ltr'}>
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
        activeSection={activeSection}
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
        projects={DEFAULT_PROJECTS}
        onClose={() => setMobileMenuOpen(false)}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onChangeLocale={setLocale}
        onNavigate={handleNavigate}
        onSelectProject={setSelectedProjectIdx}
      />

      <ScrollRuler sections={rulerSections} onNavigate={handleNavigate} rtl={rtl} />

      <div className="sk-main-frame sk27-frame">
        <main>
          <Hero3D
            locale={locale}
            profile={DEFAULT_PROFILE}
            onNavigate={handleNavigate}
            nameRef={nameRef}
            hover={hover}
            portrait={portraitLayers}
            assetBase={ASSET_BASE}
            fallbackAvatar={resolveAssetUrl(DEFAULT_PROFILE.avatarUrl)}
          />
          <Window index={1} />
          <ExperienceSection locale={locale} jobs={DEFAULT_JOBS} showTelemetry />
          <Window index={2} />
          <ProjectsSection locale={locale} projects={DEFAULT_PROJECTS} selectedIndex={selectedProjectIdx} onSelectIndex={setSelectedProjectIdx} />
          <Window index={3} />
          <SkillsSection locale={locale} skills={DEFAULT_SKILLS} />
          <Window index={4} />
          <BooksSection locale={locale} books={DEFAULT_BOOKS} />
          <Window index={5} />
          <CredentialsGallerySection
            locale={locale}
            education={DEFAULT_EDUCATION}
            certifications={DEFAULT_CERTIFICATIONS}
            languages={DEFAULT_PROFILE.languages || []}
            photos={DEFAULT_PHOTOS}
          />
          <Window index={6} />
          <ContactSection locale={locale} profile={DEFAULT_PROFILE} siteSettings={DEFAULT_SITE_SETTINGS} />
        </main>

        <PortfolioFooter locale={locale} profile={DEFAULT_PROFILE} onNavigate={handleNavigate} onChangeLocale={setLocale} />
        <p className="sk27-credit">3D layers generated with Nano Banana 3 · rendered with Three.js</p>
      </div>
    </div>
  );
};

export default App2027;
