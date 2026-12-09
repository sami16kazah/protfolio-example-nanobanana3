import React, { useEffect, useMemo, useState } from 'react';
import { BooksSection } from './components/BooksSection';
import { ContactSection } from './components/ContactSection';
import { CredentialsGallerySection } from './components/CredentialsGallerySection';
import { ExperienceSection } from './components/ExperienceSection';
import { MobileNavSheet } from './components/MobileNavSheet';
import { OrbitalHero } from './components/OrbitalHero';
import { PortfolioFooter } from './components/PortfolioFooter';
import { ProjectsSection } from './components/ProjectsSection';
import { ScrollRuler } from './components/ScrollRuler';
import { SkillsSection } from './components/SkillsSection';
import { TopBar } from './components/TopBar';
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
  type Locale,
} from './data/portfolioData';

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('theme');
      if (param === 'light' || param === 'dark') return param;
    }
    if (typeof document !== 'undefined') {
      const attr = document.documentElement.getAttribute('data-theme');
      if (attr === 'light' || attr === 'dark') return attr;
    }
    return 'dark';
  });

  const [locale, setLocale] = useState<Locale>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('lang');
      if (param === 'en' || param === 'de' || param === 'ar') return param;
    }
    return 'en';
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('hero');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  const [selectedProjectIdx, setSelectedProjectIdx] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem('sk-portfolio-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  const copy = PORTFOLIO_COPY[locale];

  const rulerSections = useMemo(
    () => [
      { id: 'hero', label: locale === 'ar' ? 'سامي قزح' : 'SAMI KAZAH' },
      { id: 'experience', label: locale === 'ar' ? copy.nav.experience : copy.nav.experience.toUpperCase() },
      { id: 'projects', label: locale === 'ar' ? copy.nav.projects : copy.nav.projects.toUpperCase() },
      { id: 'skills', label: locale === 'ar' ? copy.nav.skills : copy.nav.skills.toUpperCase() },
      { id: 'books', label: locale === 'ar' ? copy.nav.books : copy.nav.books.toUpperCase() },
      { id: 'credentials', label: locale === 'ar' ? copy.nav.education : copy.nav.education.toUpperCase() },
      { id: 'contact', label: locale === 'ar' ? copy.nav.contact : copy.nav.contact.toUpperCase() },
    ],
    [copy, locale]
  );

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(docH > 0 ? y / docH : 0);
      setScrolled(y > 24);

      const heroEl = document.getElementById('hero');
      const heroThreshold = heroEl ? Math.max(260, heroEl.offsetHeight * 0.42) : 340;
      setPastHero(y > heroThreshold);

      const offset = 180;
      let current = 'hero';
      for (const sec of rulerSections) {
        const el = document.getElementById(sec.id);
        if (el && el.offsetTop - offset <= y) current = sec.id;
      }
      setActiveSection(current);
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [rulerSections]);

  const handleNavigate = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="sk-app-shell" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <div className="sk-top-progress" aria-hidden="true">
        <div
          className="sk-top-progress-bar"
          style={{ transform: `scaleX(${Math.max(0, Math.min(1, scrollProgress))})` }}
        />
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

      <ScrollRuler sections={rulerSections} onNavigate={handleNavigate} rtl={locale === 'ar'} />

      <div className="sk-main-frame">
        <main>
          <OrbitalHero locale={locale} profile={DEFAULT_PROFILE} onNavigate={handleNavigate} />
          <ExperienceSection locale={locale} jobs={DEFAULT_JOBS} showTelemetry />
          <ProjectsSection
            locale={locale}
            projects={DEFAULT_PROJECTS}
            selectedIndex={selectedProjectIdx}
            onSelectIndex={setSelectedProjectIdx}
          />
          <SkillsSection locale={locale} skills={DEFAULT_SKILLS} />
          <BooksSection locale={locale} books={DEFAULT_BOOKS} />
          <CredentialsGallerySection
            locale={locale}
            education={DEFAULT_EDUCATION}
            certifications={DEFAULT_CERTIFICATIONS}
            languages={DEFAULT_PROFILE.languages || []}
            photos={DEFAULT_PHOTOS}
          />
          <ContactSection
            locale={locale}
            profile={DEFAULT_PROFILE}
            siteSettings={DEFAULT_SITE_SETTINGS}
          />
        </main>

        <PortfolioFooter
          locale={locale}
          profile={DEFAULT_PROFILE}
          onNavigate={handleNavigate}
          onChangeLocale={setLocale}
        />
      </div>
    </div>
  );
};

export default App;
