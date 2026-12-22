import React, { useState } from 'react';
import { ArrowUpRight, Github, LayoutGrid, Play } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { PORTFOLIO_COPY, getLocalizedList, getLocalizedText, resolveAssetUrl, type Locale, type ProjectData } from '../../data/portfolioData';
import { LABELS } from '../i18n';
import { ALL_PROJECTS, SPOTLIGHT, brandOf, posterFor, videoPoster } from '../projects';
import { clamp01, enter, leave, seg, smooth, type Pose } from '../stage/director';
import { Layer, Stage, useStageProgress } from '../stage/Stage';

/** Spotlight track, then the full list (everything from the dashboard). */
const TRACK = [0.18, 0.54] as const;
const SWITCH = [0.57, 0.64] as const;
const GRID_AT = 0.6;
export const GRID_PROGRESS = 0.72;
const N = SPOTLIGHT.length;

/** Track position 0…N-1, resting on each spotlight project while you read it. */
export function trackAt(p: number): number {
  if (N < 2) return 0;
  const u = seg(p, TRACK[0], TRACK[1]) * (N - 1);
  const k = Math.min(N - 2, Math.floor(u));
  return k + smooth(seg(u - k, 0.22, 0.78));
}

/** Scroll progress at which spotlight project k is centred. */
export function progressForProject(k: number): number {
  return N < 2 ? TRACK[0] : TRACK[0] + (k / (N - 1)) * (TRACK[1] - TRACK[0]);
}

const switchOut = (p: number) => smooth(seg(p, SWITCH[0], SWITCH[1]));

function NetworkGraphic() {
  const nodes = [[60, 70], [170, 40], [280, 90], [380, 50], [110, 170], [230, 190], [340, 170], [420, 140], [70, 250], [200, 270], [320, 260], [430, 240]];
  const edges = [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 2], [5, 6], [6, 7], [3, 7], [4, 8], [8, 9], [9, 5], [9, 10], [10, 6], [10, 11], [11, 7]];
  return (
    <svg viewBox="0 0 480 310" className="pj-network" role="img" aria-label="Real-time network">
      {edges.map(([a, b], i) => (
        <g key={i}>
          <line x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} />
          <circle r="3" className="pj-network-pulse">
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

function Media({ project, active, locale }: { project: ProjectData; active: boolean; locale: Locale }) {
  const [chapter, setChapter] = useState(0);
  const chapters = project.videoChapters ?? [];
  if (project.imageUrl) return <img src={resolveAssetUrl(project.imageUrl)} alt={`${project.title} preview`} className="pj-media-img" />;
  const src = chapters[chapter]?.url ?? project.videoUrl;
  if (src) {
    return (
      <div className="pj-video">
        {active ? (
          <video key={src} src={src} poster={videoPoster(src, 1280) || undefined} muted loop playsInline autoPlay preload="metadata" />
        ) : (
          <div className="pj-video-idle" style={{ backgroundImage: `url(${videoPoster(src, 1280)})` }}>
            <Play size={28} />
          </div>
        )}
        {chapters.length > 1 && (
          <div className="pj-chapters">
            {chapters.map((c, i) => (
              <button key={c.url} type="button" className={i === chapter ? 'is-on' : ''} onClick={() => setChapter(i)}>
                {String(i + 1).padStart(2, '0')} · {getLocalizedText(c, 'title', locale)}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  return <NetworkGraphic />;
}

function Links({ project, locale, compact }: { project: ProjectData; locale: Locale; compact?: boolean }) {
  const copy = PORTFOLIO_COPY[locale];
  const l = LABELS[locale];
  const cls = compact ? 'pj-link' : 'sk-btn sk-btn-sm';
  return (
    <>
      {project.demoUrl && (
        <a className={compact ? cls : `${cls} sk-btn-primary`} href={project.demoUrl} target="_blank" rel="noreferrer">
          {compact ? l.live : copy.projects.visitSite} <ArrowUpRight size={12} />
        </a>
      )}
      {project.repoUrl && (
        <a className={compact ? cls : `${cls} sk-btn-outline`} href={project.repoUrl} target="_blank" rel="noreferrer">
          <Github size={12} /> {compact ? l.code : copy.projects.viewCode}
        </a>
      )}
      {!project.demoUrl && project.videoUrl && (
        <a className={compact ? cls : `${cls} sk-btn-outline`} href={project.videoUrl} target="_blank" rel="noreferrer">
          <Play size={12} /> {l.video}
        </a>
      )}
    </>
  );
}

/** The night studio: every spotlight project plays on the wall display itself. */
export const ProjectsStage: React.FC<{ locale: Locale; onSelect: (k: number) => void; onShowAll: () => void }> = ({ locale, onSelect, onShowAll }) => {
  const copy = PORTFOLIO_COPY[locale];
  const l = LABELS[locale];
  const p = useStageProgress('projects', 400);
  const T = trackAt(p);
  const active = p < SWITCH[1] ? Math.round(T) : -1;
  const cols = ALL_PROJECTS.length <= 9 ? 3 : 4;
  const rows = Math.ceil(ALL_PROJECTS.length / cols);
  const power = smooth(seg(p, 0.03, 0.1)) * (1 - switchOut(p));

  return (
    <Stage
      id="projects"
      index={3}
      picture={3}
      length={6.2}
      drift={0.05}
      className="pj"
      raw={
        <div className="pj-wall" style={{ opacity: power, visibility: power < 0.01 ? 'hidden' : undefined }}>
          <div className="pj-reel" style={{ transform: `translateX(${(-T * 100).toFixed(2)}%)` }}>
            {SPOTLIGHT.map((proj, k) => (
              <div key={proj._id} className="pj-slide" style={{ '--brand': brandOf(proj), left: `${k * 100}%` } as React.CSSProperties}>
                <Media project={proj} active={active === k} locale={locale} />
              </div>
            ))}
          </div>
          <span className="pj-glass" aria-hidden="true" />
        </div>
      }
    >
      <Layer depth={0.5} className="pj-head" pose={(q) => leave(q, SWITCH[0] - 0.02, 0.06, enter(q, 0, 0.14, { y: -4 }), { y: -4 })}>
        <SectionHeader code={copy.sections.projects.code} label={copy.sections.projects.label} meta="" />
      </Layer>

      {SPOTLIGHT.map((proj, k) => {
        const title = getLocalizedText(proj, 'title', locale);
        const subtitle = getLocalizedText(proj, 'subtitle', locale);
        const highlights = getLocalizedList(proj, 'highlights', locale).slice(0, 3);
        const brand = { '--brand': brandOf(proj) } as React.CSSProperties;
        const at = (q: number, depth: number): Pose => {
          const rel = k - trackAt(q);
          return { x: rel * 34 * depth, o: (1 - smooth(seg(Math.abs(rel), 0.22, 0.5))) * smooth(seg(q, 0.05, 0.14)) * (1 - switchOut(q)) };
        };
        return (
          <React.Fragment key={proj._id}>
            <Layer depth={1} className="pj-title" style={brand} pose={(q) => at(q, 1)}>
              <span className="sk-micro-label">
                {String(k + 1).padStart(2, '0')} / {String(N).padStart(2, '0')} · {proj.date}
              </span>
              <h2>
                {proj.logoUrl && <img src={resolveAssetUrl(proj.logoUrl)} alt="" />}
                {title}
              </h2>
              {subtitle && <p>{subtitle}</p>}
            </Layer>
            <Layer depth={1.2} className="pj-side" style={brand} pose={(q) => at(q, 1.5)}>
              {highlights.length > 0 && (
                <ul>
                  {highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              )}
              {proj.tags?.length ? <div className="pj-tags">{proj.tags.join('  ·  ')}</div> : null}
              <div className="pj-actions">
                <Links project={proj} locale={locale} />
              </div>
            </Layer>
          </React.Fragment>
        );
      })}

      <Layer depth={0.4} className="pj-index" pose={(q) => leave(q, SWITCH[0], 0.06, enter(q, 0.06, 0.1, { y: 8 }), { y: 8 })}>
        {SPOTLIGHT.map((proj, k) => (
          <button
            key={proj._id}
            type="button"
            className={`pj-index-item ${active === k ? 'is-on' : ''}`}
            style={{ '--brand': brandOf(proj), '--fill': clamp01(1 - Math.abs(T - k)) } as React.CSSProperties}
            onClick={() => onSelect(k)}
          >
            <span className="pj-index-code">{String(k + 1).padStart(2, '0')}</span>
            <span className="pj-index-title">{getLocalizedText(proj, 'title', locale)}</span>
            <span className="pj-index-date">{proj.date}</span>
            <span className="pj-index-bar" aria-hidden="true" />
          </button>
        ))}
        <button type="button" className="pj-index-item pj-index-all" onClick={onShowAll}>
          <LayoutGrid size={14} />
          <span className="pj-index-title">
            {l.allProjects} · {ALL_PROJECTS.length}
          </span>
        </button>
      </Layer>

      {/* Every project from the dashboard, in an aligned grid that arrives from depth row by row. */}
      <Layer
        depth={0.6}
        className="pj-all-head"
        pose={(q) => leave(q, 0.82, 0.05, enter(q, GRID_AT - 0.01, 0.08, { y: -6 }), { y: -4 })}
      >
        <span className="sk-micro-label">
          {copy.sections.projects.code} / {copy.sections.projects.label}
        </span>
        <h3 className="pj-all-title">
          {l.allProjects} <span className="sk-brand-highlight">· {String(ALL_PROJECTS.length).padStart(2, '0')}</span>
        </h3>
      </Layer>
      {ALL_PROJECTS.map((proj, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const poster = posterFor(proj);
        const subtitle = getLocalizedText(proj, 'subtitle', locale) || (proj.tags ?? []).join(' · ');
        return (
          <Layer
            key={proj._id}
            depth={0.9}
            className="pj-card"
            style={{ '--col': col, '--row': row, '--cols': cols, '--rows': rows, '--i': i, '--n': ALL_PROJECTS.length, '--brand': brandOf(proj) } as React.CSSProperties}
            pose={(q, c) => {
              // Hung on the wall row by row; before the dive they part to the sides and free the display.
              const t0 = GRID_AT + (c.mobile ? i * 0.012 : row * 0.03 + col * 0.012);
              const pose = enter(q, t0, 0.09, { z: 260, y: 10 });
              const side = c.mobile ? (i % 2 ? 1 : -1) : col - (cols - 1) / 2 || (row % 2 ? 0.6 : -0.6);
              return leave(q, 0.81 + Math.abs(side) * 0.006, 0.06, pose, { x: Math.sign(side) * 60, z: 200 });
            }}
          >
            <article className="pj-card-inner">
              <div className="pj-card-thumb" style={poster ? { backgroundImage: `url(${poster})` } : undefined}>
                {!poster && <span>{getLocalizedText(proj, 'title', locale).slice(0, 2)}</span>}
              </div>
              <div className="pj-card-body">
                <span className="pj-card-meta">
                  <span className="pj-card-dot" />
                  {String(i + 1).padStart(2, '0')} · {proj.date}
                </span>
                <strong className="pj-card-title">{getLocalizedText(proj, 'title', locale)}</strong>
                {subtitle && <span className="pj-card-sub">{subtitle}</span>}
                <span className="pj-card-links">
                  <Links project={proj} locale={locale} compact />
                </span>
              </div>
            </article>
          </Layer>
        );
      })}
    </Stage>
  );
};
