import React, { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_BOOKS,
  DEFAULT_CERTIFICATIONS,
  DEFAULT_EDUCATION,
  DEFAULT_JOBS,
  DEFAULT_PHOTOS,
  DEFAULT_PROFILE,
  DEFAULT_PROJECTS,
  DEFAULT_SKILLS,
  PORTFOLIO_COPY,
  getBookLibraryLinks,
  getLocalizedList,
  getLocalizedText,
  type Locale,
  type ProjectData,
} from '../data/portfolioData';
import { STRINGS } from './i18n';
import { LayeredPhoto, PopOutAvatar, type PhotoLayers } from './LayeredPhoto';

type T = (typeof STRINGS)['en'];
interface StratumProps {
  locale: Locale;
  t: T;
}

const SITE_ROOT = new URL('../', document.baseURI);
/** Resolves the shared /assets/... paths from portfolioData relative to the site root. */
export function asset(url?: string): string {
  if (!url) return '';
  if (/^(https?:|data:)/.test(url)) return url;
  return new URL(`.${url.startsWith('/') ? url : `/${url}`}`, SITE_ROOT).href;
}

function Stratum(props: {
  id: string;
  index: number;
  kicker: string;
  meta?: string;
  title: string;
  accent: string;
  sub?: string;
  passage?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={props.id} className="sk27-stratum" aria-labelledby={`${props.id}-h`}>
      <div className="sk27-stage">
        <div className="sk27-caption">
          <p className="sk27-kicker">
            <span>{String(props.index).padStart(2, '0')}</span>
            <span className="sk27-kicker-rule" />
            <span>{props.kicker}</span>
            {props.meta && <span className="sk27-kicker-meta">{props.meta}</span>}
          </p>
          <h2 id={`${props.id}-h`} className="sk27-h2">
            {props.title} <em>{props.accent}</em>
          </h2>
          {props.sub && <p className="sk27-sub">{props.sub}</p>}
        </div>
      </div>
      <div className="sk27-content">{props.children}</div>
      {props.passage !== false && <div className="sk27-passage" data-passage aria-hidden="true" />}
    </section>
  );
}

// ------------------------------------------------------------------ 00 · Hero

export function HeroStratum({ locale, t, onNavigate }: StratumProps & { onNavigate: (id: string) => void }) {
  const copy = PORTFOLIO_COPY[locale];
  const p = DEFAULT_PROFILE;
  return (
    <section id="hero" className="sk27-stratum sk27-hero" aria-labelledby="hero-h">
      <div className="sk27-stage sk27-hero-stage">
        <p className="sk27-hero-eyebrow">
          <span className="sk27-dot" /> {getLocalizedText(p, 'title', locale)} · {copy.contact.locationLabel}
        </p>
        <h1 id="hero-h" className="sk27-hero-h1">
          {getLocalizedText(p, 'name', locale) || p.name}
        </h1>
        <div className="sk27-hero-foot">
          <div className="sk27-hero-intro">
            <p>{t.intro}</p>
            <div className="sk27-hero-actions">
              <button type="button" className="sk27-btn sk27-btn-solid" onClick={() => onNavigate('projects')}>
                {copy.hero.viewWork}
              </button>
              <button type="button" className="sk27-btn" onClick={() => onNavigate('contact')}>
                {copy.hero.contactMe}
              </button>
            </div>
          </div>
          <div className="sk27-hero-side">
            <div className="sk27-now glass">
              <span className="sk27-now-k">{t.now}</span>
              <span>{t.nowRole}</span>
            </div>
            <dl className="sk27-facts">
              {t.facts.map((f) => (
                <div key={f.label}>
                  <dt>{f.value}</dt>
                  <dd>{f.label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <button type="button" className="sk27-descend" onClick={() => onNavigate('experience')}>
          <span>{t.descend}</span>
          <span className="sk27-descend-line" />
        </button>
      </div>
      <div className="sk27-passage" data-passage aria-hidden="true" />
    </section>
  );
}

// ------------------------------------------------------------------ 01 · Experience

function useRuntimeMetrics(fpsRef: React.MutableRefObject<number>) {
  const [fps, setFps] = useState(60);
  const [timings, setTimings] = useState<{ fcp?: number; dom?: number; ttfb?: number }>({});
  useEffect(() => {
    const id = window.setInterval(() => setFps(fpsRef.current), 600);
    const read = () => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
      setTimings({ fcp, dom: nav?.domContentLoadedEventEnd, ttfb: nav ? nav.responseStart - nav.requestStart : undefined });
    };
    if (document.readyState === 'complete') read();
    else window.addEventListener('load', read, { once: true });
    const late = window.setTimeout(read, 2500);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(late);
    };
  }, [fpsRef]);
  return { fps, ...timings };
}

const ms = (v?: number) => (v === undefined || Number.isNaN(v) ? '—' : `${Math.max(0, Math.round(v))} ms`);

export function ExperienceStratum({ locale, t, fpsRef }: StratumProps & { fpsRef: React.MutableRefObject<number> }) {
  const copy = PORTFOLIO_COPY[locale];
  const job = DEFAULT_JOBS[0];
  const runtime = useRuntimeMetrics(fpsRef);
  return (
    <Stratum
      id="experience"
      index={1}
      kicker={copy.sections.experience.label}
      meta={copy.sections.experience.meta}
      title={copy.jobs.heading}
      accent={copy.jobs.headingAccent}
      sub={copy.jobs.subtitle}
    >
      <div className="sk27-exp">
        <article className="glass sk27-tilt sk27-job">
          <header className="sk27-job-head">
            <img src={asset(job.logoUrl)} alt="" className="sk27-job-logo" loading="lazy" />
            <div>
              <p className="sk27-chip sk27-chip-live">{copy.jobs.currentBadge}</p>
              <h3 className="sk27-h3">{getLocalizedText(job, 'role', locale)}</h3>
              <p className="sk27-muted">
                <a href={job.companyUrl} target="_blank" rel="noreferrer">
                  {job.company}
                </a>{' '}
                · {getLocalizedText(job, 'location', locale)} · {job.startDate} – {job.endDate}
              </p>
            </div>
          </header>
          <p className="sk27-body">{getLocalizedText(job, 'summary', locale)}</p>
          <h4 className="sk27-label">{copy.jobs.highlightsTitle}</h4>
          <ol className="sk27-numbered">
            {getLocalizedList(job, 'highlights', locale).map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ol>
        </article>

        <div className="sk27-exp-side">
          <div className="sk27-metrics">
            {(job.performanceMetrics ?? []).map((m) => (
              <div key={m.label} className="glass sk27-tilt sk27-metric">
                <span className="sk27-label">{getLocalizedText(m, 'label', locale)}</span>
                <strong>{m.value}</strong>
                <span className="sk27-muted">{getLocalizedText(m, 'detail', locale)}</span>
              </div>
            ))}
          </div>
          <div className="glass sk27-runtime">
            <h4 className="sk27-label">
              <span className="sk27-dot" /> {t.liveRuntime}
            </h4>
            <dl>
              <div>
                <dt>{t.fps}</dt>
                <dd>{runtime.fps} fps</dd>
              </div>
              <div>
                <dt>{t.firstPaint}</dt>
                <dd>{ms(runtime.fcp)}</dd>
              </div>
              <div>
                <dt>{t.domReady}</dt>
                <dd>{ms(runtime.dom)}</dd>
              </div>
              <div>
                <dt>{t.response}</dt>
                <dd>{ms(runtime.ttfb)}</dd>
              </div>
            </dl>
          </div>
          <div className="glass sk27-stackchips">
            <h4 className="sk27-label">{copy.jobs.stackTitle}</h4>
            <ul className="sk27-chips">
              {(job.techStack ?? []).map((s) => (
                <li key={s} className="sk27-chip">
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </Stratum>
  );
}

// ------------------------------------------------------------------ 02 · Projects

function NetworkGraphic() {
  const nodes = [
    [60, 70], [170, 40], [280, 90], [380, 50], [110, 170], [230, 190], [340, 170], [420, 140], [70, 250], [200, 270], [320, 260], [430, 240],
  ];
  const edges = [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 2], [5, 6], [6, 7], [3, 7], [4, 8], [8, 9], [9, 5], [9, 10], [10, 6], [10, 11], [11, 7]];
  return (
    <svg viewBox="0 0 480 310" className="sk27-network" role="img" aria-label="Real-time driver network">
      {edges.map(([a, b], i) => (
        <g key={i}>
          <line x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} />
          <circle r="3" className="sk27-network-pulse">
            <animateMotion dur={`${3 + (i % 5)}s`} repeatCount="indefinite" path={`M${nodes[a][0]},${nodes[a][1]} L${nodes[b][0]},${nodes[b][1]}`} />
          </circle>
        </g>
      ))}
      {nodes.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 4 === 0 ? 7 : 4.5} className={i % 4 === 0 ? 'is-hub' : ''} />
      ))}
    </svg>
  );
}

function ProjectCard({ project, index, locale, t }: { project: ProjectData; index: number; locale: Locale; t: T }) {
  const copy = PORTFOLIO_COPY[locale];
  const [video, setVideo] = useState<string | null>(null);
  const desc = getLocalizedList(project, 'description', locale);
  const highlights = getLocalizedList(project, 'highlights', locale);
  return (
    <article className="glass sk27-project" style={{ '--brand': project.brandColor ?? '#e9a85b' } as React.CSSProperties}>
      <div className="sk27-project-text">
        <p className="sk27-kicker">
          <span>P/{String(index + 1).padStart(2, '0')}</span>
          <span className="sk27-kicker-rule" />
          <span>{project.date}</span>
        </p>
        <h3 className="sk27-h3 sk27-project-title">
          {project.logoUrl && <img src={asset(project.logoUrl)} alt="" loading="lazy" />}
          {getLocalizedText(project, 'title', locale)}
        </h3>
        <p className="sk27-project-sub">{getLocalizedText(project, 'subtitle', locale)}</p>
        {desc.map((d) => (
          <p key={d.slice(0, 24)} className="sk27-body">
            {d}
          </p>
        ))}
        <ul className="sk27-ticks">
          {highlights.slice(0, 4).map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
        <p className="sk27-credits">{getLocalizedText(project, 'credits', locale)}</p>
        <div className="sk27-project-foot">
          <ul className="sk27-chips">
            {(project.tags ?? []).map((tag) => (
              <li key={tag} className="sk27-chip">
                {tag}
              </li>
            ))}
          </ul>
          <div className="sk27-project-links">
            {project.demoUrl && (
              <a className="sk27-btn sk27-btn-solid" href={project.demoUrl} target="_blank" rel="noreferrer">
                {copy.projects.visitSite} ↗
              </a>
            )}
            {project.repoUrl && (
              <a className="sk27-btn" href={project.repoUrl} target="_blank" rel="noreferrer">
                {copy.projects.viewCode}
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="sk27-project-media sk27-tilt">
        {project.imageUrl && (
          <div className="sk27-plate">
            <img src={asset(project.imageUrl)} alt={`${project.title} preview`} loading="lazy" />
          </div>
        )}
        {project.videoChapters && (
          <div className="sk27-plate sk27-video">
            {video ? (
              <>
                <video src={video} controls autoPlay playsInline />
                <button type="button" className="sk27-video-close" onClick={() => setVideo(null)}>
                  {t.hideVideo}
                </button>
              </>
            ) : (
              <div className="sk27-chapters">
                <p className="sk27-label">{copy.projects.chaptersLabel}</p>
                {project.videoChapters.map((c, i) => (
                  <button key={c.url} type="button" onClick={() => setVideo(c.url)}>
                    <span className="sk27-play" aria-hidden="true">▶</span>
                    <span>{getLocalizedText(c, 'title', locale)}</span>
                    <span className="sk27-muted">{String(i + 1).padStart(2, '0')}</span>
                  </button>
                ))}
                <p className="sk27-muted sk27-small">{t.watch}</p>
              </div>
            )}
          </div>
        )}
        {!project.imageUrl && !project.videoChapters && (
          <div className="sk27-plate sk27-plate-graphic">
            <NetworkGraphic />
          </div>
        )}
      </div>
    </article>
  );
}

export function ProjectsStratum({ locale, t }: StratumProps) {
  const copy = PORTFOLIO_COPY[locale];
  return (
    <Stratum
      id="projects"
      index={2}
      kicker={copy.sections.projects.label}
      meta={copy.sections.projects.meta}
      title={copy.projects.heading}
      accent={copy.projects.headingAccent}
      sub={copy.projects.subtitle}
    >
      <div className="sk27-projects">
        {DEFAULT_PROJECTS.map((p, i) => (
          <ProjectCard key={p._id} project={p} index={i} locale={locale} t={t} />
        ))}
      </div>
    </Stratum>
  );
}

// ------------------------------------------------------------------ 03 · Skills

const CATEGORY_ORDER = ['Cloud', 'Frontend', 'Backend', 'Database', 'Languages', 'Tools'];

export function SkillsStratum({ locale }: StratumProps) {
  const copy = PORTFOLIO_COPY[locale];
  const groups = useMemo(
    () => CATEGORY_ORDER.map((c) => ({ c, items: DEFAULT_SKILLS.filter((s) => s.category === c) })).filter((g) => g.items.length),
    [],
  );
  return (
    <Stratum
      id="skills"
      index={3}
      kicker={copy.sections.skills.label}
      meta={copy.sections.skills.meta}
      title={copy.skills.heading}
      accent={copy.skills.headingAccent}
      sub={copy.skills.subtitle}
    >
      <div className="sk27-skills">
        {groups.map((g) => (
          <div key={g.c} className={`glass sk27-tilt sk27-skillgroup ${g.c === 'Cloud' ? 'is-wide' : ''}`}>
            <h3 className="sk27-label">{copy.skills.categories[g.c] ?? g.c}</h3>
            <ul>
              {g.items.map((s) => (
                <li key={s._id} style={{ '--v': (s.proficiency ?? 70) / 100 } as React.CSSProperties}>
                  {s.icon?.startsWith('/assets/') ? (
                    <img src={asset(s.icon)} alt="" loading="lazy" />
                  ) : (
                    <span className="sk27-mono-icon">{s.name.replace(/^(AWS|Amazon)\s*/, '').slice(0, 2)}</span>
                  )}
                  <span className="sk27-skill-name">{getLocalizedText(s, 'name', locale)}</span>
                  <span className="sk27-skill-bar" aria-hidden="true" />
                  <span className="sk27-skill-val">{s.proficiency}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Stratum>
  );
}

// ------------------------------------------------------------------ 04 · Books & education

const BOOK_TONES = ['#c88b3a', '#5b7fd6', '#a3524a'];

export function BooksStratum({ locale, t }: StratumProps) {
  const copy = PORTFOLIO_COPY[locale];
  return (
    <Stratum
      id="books"
      index={4}
      kicker={copy.sections.books.label}
      meta={t.books18k}
      title={copy.books.heading}
      accent={copy.books.headingAccent}
      sub={copy.books.subtitle}
    >
      <div className="sk27-books">
        {DEFAULT_BOOKS.map((b, i) => {
          const title = getLocalizedText(b, 'title', locale);
          return (
            <article key={b._id} className="sk27-book" style={{ '--tone': BOOK_TONES[i % BOOK_TONES.length] } as React.CSSProperties}>
              <div className="sk27-book3d" aria-hidden="true">
                <div className="sk27-book-pages" />
                <div className="sk27-book-spine" />
                <div className="sk27-book-cover">
                  <span className="sk27-book-topic">{b.topics?.[0]}</span>
                  <span className="sk27-book-title">{title}</span>
                  <span className="sk27-book-author">Sami Kazah</span>
                </div>
              </div>
              <div className="glass sk27-book-info">
                <p className="sk27-chip">{b.downloadsLabel}</p>
                <h3 className="sk27-h3">{title}</h3>
                <p className="sk27-project-sub">{getLocalizedText(b, 'subtitle', locale)}</p>
                <p className="sk27-body">{getLocalizedText(b, 'description', locale)}</p>
                <ul className="sk27-chips">
                  {(b.topics ?? []).map((topic) => (
                    <li key={topic} className="sk27-chip">
                      {topic}
                    </li>
                  ))}
                </ul>
                <div className="sk27-project-links">
                  {getBookLibraryLinks(b).map((l) => (
                    <a key={l.url} className="sk27-btn" href={l.url} target="_blank" rel="noreferrer">
                      {copy.books.openLibrary} {l.name} ↗
                    </a>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="sk27-edu">
        <div className="glass sk27-tilt">
          <h3 className="sk27-label">{copy.credentials.eduTitle}</h3>
          <ul className="sk27-timeline">
            {DEFAULT_EDUCATION.map((e) => (
              <li key={e._id}>
                <span className="sk27-timeline-year">{e.year}</span>
                <strong>{getLocalizedText(e, 'degree', locale)}</strong>
                <span className="sk27-muted">{getLocalizedText(e, 'institution', locale)}</span>
                <span className="sk27-small">{getLocalizedText(e, 'description', locale)}</span>
              </li>
            ))}
            {DEFAULT_CERTIFICATIONS.map((c) => (
              <li key={c._id}>
                <span className="sk27-timeline-year">{c.date}</span>
                <strong>{getLocalizedText(c, 'name', locale)}</strong>
                <span className="sk27-muted">{c.issuer}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="glass sk27-tilt sk27-langs">
          <h3 className="sk27-label">{copy.credentials.langTitle}</h3>
          <ul>
            {(DEFAULT_PROFILE.languages ?? []).map((l) => (
              <li key={l.name}>
                <span>{getLocalizedText(l, 'name', locale)}</span>
                <strong>{l.proficiency}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Stratum>
  );
}

// ------------------------------------------------------------------ 05 · Contact, gallery & footer

/** Gallery entries point at the original photos; Img2 is the same picture as the portrait. */
const PHOTO_ALIAS: Record<string, string> = { '/assets/gallery/Img2.jpg': '/assets/images/sami.jpg' };

interface PhotoProps {
  photos: PhotoLayers[];
  assetBase: string;
}

function layersFor(photos: PhotoLayers[], url: string): PhotoLayers | undefined {
  const src = PHOTO_ALIAS[url] ?? url;
  return photos.find((p) => p.src === src);
}

function Gallery({ locale, t, photos, assetBase }: StratumProps & PhotoProps) {
  const [front, setFront] = useState(0);
  const n = DEFAULT_PHOTOS.length;
  const copy = PORTFOLIO_COPY[locale];
  return (
    <div className="sk27-gallery">
      <h3 className="sk27-label">{copy.credentials.galleryTitle}</h3>
      <div className="sk27-gallery-stack">
        {DEFAULT_PHOTOS.map((photo, i) => {
          const o = (i - front + n) % n;
          return (
            <button
              key={photo.url}
              type="button"
              className="sk27-photo"
              style={{ '--o': o, zIndex: n - o } as React.CSSProperties}
              onClick={() => setFront(i)}
              aria-label={photo.title}
              aria-pressed={o === 0}
            >
              <LayeredPhoto
                layers={layersFor(photos, photo.url)}
                assetBase={assetBase}
                fallbackSrc={asset(photo.url)}
                alt={photo.title ?? ''}
                live={o === 0}
              />
              <span>{photo.title}</span>
            </button>
          );
        })}
      </div>
      <p className="sk27-muted sk27-small">{t.galleryHint}</p>
    </div>
  );
}

export function ContactStratum({ locale, t, onNavigate, photos, assetBase }: StratumProps & PhotoProps & { onNavigate: (id: string) => void }) {
  const copy = PORTFOLIO_COPY[locale];
  const p = DEFAULT_PROFILE;
  const email = p.email ?? '';
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState({ name: '', from: '', subject: '', message: '' });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = `${form.message}\n\n— ${form.name}${form.from ? ` <${form.from}>` : ''}`;
    window.location.href = `mailto:${email}?subject=${encodeURIComponent(form.subject || 'Portfolio inquiry')}&body=${encodeURIComponent(body)}`;
  };
  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };
  const field = (k: keyof typeof form) => ({
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value })),
  });

  return (
    <Stratum
      id="contact"
      index={5}
      kicker={copy.sections.contact.label}
      meta={copy.sections.contact.meta}
      title={copy.contact.heading}
      accent={copy.contact.headingAccent}
      sub={copy.contact.subtitle}
      passage={false}
    >
      <div className="sk27-contact">
        <Gallery locale={locale} t={t} photos={photos} assetBase={assetBase} />
        <div className="glass sk27-contact-card">
          <div className="sk27-contact-head">
            <PopOutAvatar layers={layersFor(photos, p.avatarUrl ?? '')} assetBase={assetBase} fallbackSrc={asset(p.avatarUrl)} alt={p.name ?? ''} />
            <div>
              <strong>{getLocalizedText(p, 'name', locale)}</strong>
              <span className="sk27-muted">{copy.contact.locationLabel}</span>
            </div>
          </div>
          <div className="sk27-email-row">
            <a href={`mailto:${email}`} className="sk27-email">
              {email}
            </a>
            <button type="button" className="sk27-btn" onClick={copyEmail}>
              {copied ? copy.contact.copied : copy.contact.copyEmail}
            </button>
          </div>
          <form className="sk27-form" onSubmit={submit}>
            <label>
              <span>{copy.contact.name}</span>
              <input required autoComplete="name" placeholder={copy.contact.namePlaceholder} {...field('name')} />
            </label>
            <label>
              <span>{copy.contact.email}</span>
              <input type="email" autoComplete="email" placeholder="you@company.com" {...field('from')} />
            </label>
            <label className="is-wide">
              <span>{copy.contact.subject}</span>
              <input placeholder={copy.contact.subjectPlaceholder} {...field('subject')} />
            </label>
            <label className="is-wide">
              <span>{copy.contact.message}</span>
              <textarea required rows={4} placeholder={copy.contact.messagePlaceholder} {...field('message')} />
            </label>
            <div className="sk27-form-foot is-wide">
              <p className="sk27-muted sk27-small">{t.mailtoNote}</p>
              <button type="submit" className="sk27-btn sk27-btn-solid">
                {copy.contact.send} →
              </button>
            </div>
          </form>
          <div className="sk27-socials">
            {p.socialLinks?.github && (
              <a href={p.socialLinks.github} target="_blank" rel="noreferrer">
                GitHub ↗
              </a>
            )}
            {p.socialLinks?.linkedin && (
              <a href={p.socialLinks.linkedin} target="_blank" rel="noreferrer">
                LinkedIn ↗
              </a>
            )}
          </div>
        </div>
      </div>

      <footer className="sk27-footer">
        <span>
          © {new Date().getFullYear()} {getLocalizedText(p, 'name', locale)} · {copy.footer.rights}
        </span>
        <button type="button" className="sk27-btn" onClick={() => onNavigate('hero')}>
          ↑ {t.backToSurface}
        </button>
      </footer>
    </Stratum>
  );
}
