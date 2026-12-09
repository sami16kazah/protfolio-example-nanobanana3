import React, { useState } from 'react';
import { ArrowUpRight, Github, LayoutGrid, Play } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { PORTFOLIO_COPY, getLocalizedList, getLocalizedText, resolveAssetUrl, type Locale, type ProjectData } from '../../data/portfolioData';
import { LABELS } from '../i18n';
import { ALL_PROJECTS, SPOTLIGHT, brandOf, posterFor, videoPoster } from '../projects';
import { clamp01, flow, mix, seg, smooth, type Pose, type StageCtx } from '../stage/director';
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

function panelPose(p: number, c: StageCtx, k: number, speed: number, extra: (rel: number) => Pose = () => ({})): Pose {
  const rel = k - trackAt(p);
  const dir = c.rtl ? -1 : 1;
  const enter = 1 - smooth(seg(p, 0.02, 0.17));
  const away = switchOut(p);
  const x = rel * 100 * speed * dir + enter * c.dirIn * 50 * speed;
  const o = (1 - smooth(seg(Math.abs(rel), 0.55, 1))) * (1 - enter) * (1 - away);
  return { x, z: enter * -400 - away * 600, o, ...extra(rel) };
}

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

export const ProjectsStage: React.FC<{ locale: Locale; onSelect: (k: number) => void; onShowAll: () => void }> = ({ locale, onSelect, onShowAll }) => {
  const copy = PORTFOLIO_COPY[locale];
  const l = LABELS[locale];
  const p = useStageProgress('projects', 400);
  const T = trackAt(p);
  const active = p < SWITCH[1] ? Math.round(T) : -1;
  const cols = ALL_PROJECTS.length <= 9 ? 3 : 4;
  const rows = Math.ceil(ALL_PROJECTS.length / cols);

  return (
    <Stage
      id="projects"
      index={2}
      length={6.4}
      className="sk27-pj"
      truck={(hold, c) => (c.rtl ? -1 : 1) * (N < 2 ? 0 : trackAt(0.16 + hold * 0.68) / (N - 1))}
    >
      <Layer depth={0.6} className="pj-head" pose={(q, c) => flow(q, 0, 0.15, 0.25, 0.33, { x: c.dirIn * 40, z: -500, o: 0 }, {}, { y: -14, z: -300, o: 0 })}>
        <SectionHeader code={copy.sections.projects.code} label={copy.sections.projects.label} meta={copy.sections.projects.meta} />
        <h2 className="sk-display-h2">
          {copy.projects.heading} <span className="sk-brand-highlight">{copy.projects.headingAccent}</span>
        </h2>
      </Layer>

      {SPOTLIGHT.map((proj, k) => {
        const title = getLocalizedText(proj, 'title', locale);
        const subtitle = getLocalizedText(proj, 'subtitle', locale);
        const desc = getLocalizedList(proj, 'description', locale)[0];
        const highlights = getLocalizedList(proj, 'highlights', locale).slice(0, 3);
        const brand = { '--brand': brandOf(proj) } as React.CSSProperties;
        return (
          <React.Fragment key={proj._id}>
            <Layer depth={0.3} className="pj-num" style={brand} pose={(q, c) => panelPose(q, c, k, 0.45)}>
              {String(k + 1).padStart(2, '0')}
            </Layer>
            <Layer depth={0.8} className="pj-media" style={brand} pose={(q, c) => panelPose(q, c, k, 0.82, (rel) => ({ ry: rel * -32 * (c.rtl ? -1 : 1), z: -60 - Math.abs(rel) * 260 }))}>
              <div className="pj-media-frame">
                <Media project={proj} active={active === k} locale={locale} />
              </div>
            </Layer>
            <Layer depth={1} className="pj-text" style={brand} pose={(q, c) => panelPose(q, c, k, 1)}>
              <span className="sk-micro-label">
                {String(k + 1).padStart(2, '0')} / {String(N).padStart(2, '0')} · {proj.date}
              </span>
              <h3 className="pj-title">
                {proj.logoUrl && <img src={resolveAssetUrl(proj.logoUrl)} alt="" />}
                {title}
              </h3>
              {subtitle && <p className="pj-sub">{subtitle}</p>}
              {desc && <p className="sk-lead pj-desc">{desc}</p>}
              {proj.tags?.length ? (
                <div className="sk-tag-row">
                  {proj.tags.map((t) => (
                    <span key={t} className="sk-tech-chip">
                      {t}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="pj-actions">
                <Links project={proj} locale={locale} />
              </div>
            </Layer>
            {/* Highlights sit in one aligned row under the media, all the same size and depth. */}
            {highlights.map((h, j) => (
              <Layer key={h} depth={1.25} className={`pj-chip pj-chip-${j}`} style={brand} pose={(q, c) => panelPose(q, c, k, 1.15, () => ({ z: 90 }))}>
                <span className="pj-chip-dot" />
                <span>{h}</span>
              </Layer>
            ))}
          </React.Fragment>
        );
      })}

      <Layer
        depth={0.4}
        className="pj-index"
        pose={(q, c) => flow(q, 0.08, 0.2, SWITCH[0], SWITCH[1], { y: 14, o: 0, x: c.dirIn * 10 }, {}, { y: 14, o: 0 })}
      >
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
        pose={(q, c) => flow(q, GRID_AT - 0.02, GRID_AT + 0.08, 0.86, 0.97, { z: -500, y: -6, o: 0 }, {}, { x: c.dirOut * 40, z: 120, o: 0 })}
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
              const t0 = GRID_AT + (c.mobile ? i * 0.012 : row * 0.03 + col * 0.012);
              const rest: Pose = {};
              const pose = flow(q, t0, t0 + 0.09, 1, 1, { z: -900, y: 8, rx: 18, o: 0 }, rest, rest);
              return q > 0.86 ? mix(pose, { x: c.dirOut * 50, z: 150, o: 0 }, smooth(seg(q, 0.86 + col * 0.01, 0.97))) : pose;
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
