import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Github, Play } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_PROJECTS, PORTFOLIO_COPY, getLocalizedList, getLocalizedText, resolveAssetUrl, type Locale, type ProjectData } from '../../data/portfolioData';
import { clamp01, flow, seg, smooth, type Pose, type StageCtx } from '../stage/director';
import { Layer, Stage, useStageProgress } from '../stage/Stage';

const TRACK = [0.24, 0.8] as const;
const N = DEFAULT_PROJECTS.length;

/** Track position 0…N-1, resting on each project while you read it. */
export function trackAt(p: number): number {
  const u = seg(p, TRACK[0], TRACK[1]) * (N - 1);
  const k = Math.min(N - 2, Math.floor(u));
  return k + smooth(seg(u - k, 0.22, 0.78));
}

/** Scroll progress at which project k is centred. */
export function progressForProject(k: number): number {
  return TRACK[0] + (k / (N - 1)) * (TRACK[1] - TRACK[0]);
}

function panelPose(p: number, c: StageCtx, k: number, speed: number, extra: (rel: number) => Pose = () => ({})): Pose {
  const T = trackAt(p);
  const rel = k - T;
  const dir = c.rtl ? -1 : 1;
  const enter = 1 - smooth(seg(p, 0.02, 0.18));
  const exit = smooth(seg(p, 0.84, 0.98));
  const x = rel * 100 * speed * dir + enter * c.dirIn * 50 * speed + exit * c.dirOut * 50 * speed;
  const o = (1 - smooth(seg(Math.abs(rel), 0.55, 1))) * (1 - enter) * (1 - exit);
  return { x, z: enter * -400 + exit * 140, o, ...extra(rel) };
}

function NetworkGraphic() {
  const nodes = [[60, 70], [170, 40], [280, 90], [380, 50], [110, 170], [230, 190], [340, 170], [420, 140], [70, 250], [200, 270], [320, 260], [430, 240]];
  const edges = [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 2], [5, 6], [6, 7], [3, 7], [4, 8], [8, 9], [9, 5], [9, 10], [10, 6], [10, 11], [11, 7]];
  return (
    <svg viewBox="0 0 480 310" className="pj-network" role="img" aria-label="Real-time driver network">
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
  if (project.imageUrl) return <img src={resolveAssetUrl(project.imageUrl)} alt={`${project.title} preview`} className="pj-media-img" />;
  if (project.videoChapters?.length) {
    const ch = project.videoChapters[chapter];
    return (
      <div className="pj-video">
        {active ? <video key={ch.url} src={ch.url} muted loop playsInline autoPlay preload="metadata" /> : <div className="pj-video-idle"><Play size={28} /></div>}
        <div className="pj-chapters">
          {project.videoChapters.map((c, i) => (
            <button key={c.url} type="button" className={i === chapter ? 'is-on' : ''} onClick={() => setChapter(i)}>
              {String(i + 1).padStart(2, '0')} · {getLocalizedText(c, 'title', locale)}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return <NetworkGraphic />;
}

export const ProjectsStage: React.FC<{ locale: Locale; onSelect: (k: number) => void }> = ({ locale, onSelect }) => {
  const copy = PORTFOLIO_COPY[locale];
  const p = useStageProgress('projects', 400);
  const T = trackAt(p);
  const active = Math.round(T);
  const projects = useMemo(() => DEFAULT_PROJECTS, []);

  return (
    <Stage
      id="projects"
      index={2}
      length={5.2}
      className="sk27-pj"
      truck={(hold, c) => (c.rtl ? -1 : 1) * trackAt(0.16 + hold * 0.68) / (N - 1)}
    >
      <Layer depth={0.6} className="pj-head" pose={(q, c) => flow(q, 0, 0.15, 0.27, 0.36, { x: c.dirIn * 40, z: -500, o: 0 }, {}, { y: -14, z: -300, o: 0 })}>
        <SectionHeader code={copy.sections.projects.code} label={copy.sections.projects.label} meta={copy.sections.projects.meta} />
        <h2 className="sk-display-h2">
          {copy.projects.heading} <span className="sk-brand-highlight">{copy.projects.headingAccent}</span>
        </h2>
        <p className="sk-lead">{copy.projects.subtitle}</p>
      </Layer>

      {projects.map((proj, k) => {
        const title = getLocalizedText(proj, 'title', locale);
        const desc = getLocalizedList(proj, 'description', locale)[0];
        const highlights = getLocalizedList(proj, 'highlights', locale).slice(0, 4);
        const brand = { '--brand': proj.brandColor ?? '#6366f1' } as React.CSSProperties;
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
              <p className="pj-sub">{getLocalizedText(proj, 'subtitle', locale)}</p>
              {desc && <p className="sk-lead pj-desc">{desc}</p>}
              <div className="sk-tag-row">
                {(proj.tags ?? []).map((t) => (
                  <span key={t} className="sk-tech-chip">
                    {t}
                  </span>
                ))}
              </div>
              <p className="pj-credits">{getLocalizedText(proj, 'credits', locale)}</p>
              <div className="pj-actions">
                {proj.demoUrl && (
                  <a className="sk-btn sk-btn-primary sk-btn-sm" href={proj.demoUrl} target="_blank" rel="noreferrer">
                    {copy.projects.visitSite} <ArrowUpRight size={13} />
                  </a>
                )}
                {proj.repoUrl && (
                  <a className="sk-btn sk-btn-outline sk-btn-sm" href={proj.repoUrl} target="_blank" rel="noreferrer">
                    <Github size={13} /> {copy.projects.viewCode}
                  </a>
                )}
              </div>
            </Layer>
            {highlights.map((h, j) => (
              <Layer
                key={h}
                depth={1.4 + j * 0.1}
                className={`pj-chip pj-chip-${j}`}
                style={brand}
                pose={(q, c) => panelPose(q, c, k, 1.25 + j * 0.08, (rel) => ({ y: Math.abs(rel) * (j % 2 ? 14 : -14), z: 120 + j * 30 }))}
              >
                <span className="pj-chip-dot" />
                {h}
              </Layer>
            ))}
          </React.Fragment>
        );
      })}

      <Layer depth={0.4} className="pj-index" pose={(q, c) => flow(q, 0.08, 0.2, 0.84, 0.95, { y: 14, o: 0, x: c.dirIn * 10 }, {}, { y: 14, o: 0 })}>
        {projects.map((proj, k) => (
          <button
            key={proj._id}
            type="button"
            className={`pj-index-item ${active === k ? 'is-on' : ''}`}
            style={{ '--brand': proj.brandColor ?? '#6366f1', '--fill': clamp01(1 - Math.abs(T - k)) } as React.CSSProperties}
            onClick={() => onSelect(k)}
          >
            <span className="pj-index-code">{String(k + 1).padStart(2, '0')}</span>
            <span className="pj-index-title">{getLocalizedText(proj, 'title', locale)}</span>
            <span className="pj-index-date">{proj.date}</span>
            <span className="pj-index-bar" aria-hidden="true" />
          </button>
        ))}
      </Layer>
    </Stage>
  );
};
