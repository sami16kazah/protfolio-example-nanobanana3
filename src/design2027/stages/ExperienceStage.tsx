import React, { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Cloud, Database, Globe, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_JOBS, PORTFOLIO_COPY, getLocalizedList, getLocalizedText, resolveAssetUrl, type Locale } from '../../data/portfolioData';
import { flow, mix, seg, smooth, type Pose, type StageCtx } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

const IN = [0, 0.16] as const;
const OUT = [0.84, 0.98] as const;
const PIPE_ICONS = [MonitorSmartphone, ShieldCheck, Cloud, Database];

/** Live browser numbers, like the original "Browser Runtime" panel. */
function useRuntime() {
  const [fps, setFps] = useState(60);
  const [t, setT] = useState<{ fcp?: number; dom?: number; ttfb?: number }>({});
  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      frames++;
      if (now - last > 600) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const read = () => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      setT({
        fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        dom: nav?.domContentLoadedEventEnd,
        ttfb: nav ? nav.responseStart - nav.requestStart : undefined,
      });
    };
    const id = window.setTimeout(read, 1200);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(id);
    };
  }, []);
  return { fps, ...t };
}

const ms = (v?: number) => (v === undefined ? '—' : `${Math.max(0, Math.round(v))} ms`);

/** Enter from the camera's side, rest, step back while the pipeline plays, then leave with the camera. */
function scene(p: number, c: StageCtx, delay: number, enterFrom: Pose, recede: Pose, exitTo: Pose): Pose {
  const a = IN[0] + delay;
  const base = flow(p, a, a + 0.14, OUT[0] + delay * 0.4, OUT[1], { x: c.dirIn * 40, z: -520, ry: c.dirIn * -16, o: 0, ...enterFrom }, {}, { x: c.dirOut * 44, z: 160, ry: c.dirOut * 14, o: 0, ...exitTo });
  const r = smooth(seg(p, 0.55, 0.62)) * (1 - smooth(seg(p, 0.8, 0.86)));
  return r > 0 && p < OUT[0] ? mix(base, { ...base, ...recede }, r) : base;
}

export const ExperienceStage: React.FC<{ locale: Locale }> = ({ locale }) => {
  const copy = PORTFOLIO_COPY[locale];
  const job = DEFAULT_JOBS[0];
  const highlights = getLocalizedList(job, 'highlights', locale);
  const runtime = useRuntime();
  const steps = copy.jobs.pipelineSteps;

  return (
    <Stage id="experience" index={1} length={4.4} className="sk27-xp">
      <Layer depth={0.6} className="xp-head" pose={(p, c) => scene(p, c, 0, {}, { z: -260, o: 0.18, blur: 2 }, {})}>
        <SectionHeader code={copy.sections.experience.code} label={copy.sections.experience.label} meta={copy.sections.experience.meta} />
        <h2 className="sk-display-h2">
          {copy.jobs.heading} <span className="sk-brand-highlight">{copy.jobs.headingAccent}</span>
        </h2>
        <p className="sk-lead">{copy.jobs.subtitle}</p>
      </Layer>

      <Layer
        depth={0.9}
        className="xp-role"
        pose={(p, c) => {
          const pose = scene(p, c, 0.05, { y: 26, rx: 14 }, { z: -320, x: -2, o: 0.14, blur: 2.5 }, {});
          // On a phone the dealt cards take the same column, so the role card steps back first.
          if (!c.mobile || p >= 0.84) return pose;
          return mix(pose, { ...pose, z: -320, o: 0.1, blur: 2.5 }, smooth(seg(p, 0.17, 0.22)));
        }}
      >
        <div className="sk-cred-panel xp-role-card">
          <div className="xp-role-top">
            <img src={resolveAssetUrl(job.logoUrl)} alt="" className="xp-role-logo" />
            <div>
              <div className="xp-role-company">
                <strong>{job.company}</strong>
                <span className="sk-mono-tag is-emerald">{copy.jobs.currentBadge}</span>
              </div>
              <div className="xp-role-title">{getLocalizedText(job, 'role', locale)}</div>
              <div className="sk-micro-label">
                {getLocalizedText(job, 'location', locale)} · {job.startDate} – {job.endDate}
              </div>
            </div>
            {job.companyUrl && (
              <a href={job.companyUrl} target="_blank" rel="noreferrer" className="sk-btn sk-btn-outline sk-btn-sm">
                cloudvibe <ArrowUpRight size={13} />
              </a>
            )}
          </div>
          <p className="sk-lead xp-role-summary">{getLocalizedText(job, 'summary', locale)}</p>
          <div className="sk-tag-row">
            {(job.techStack ?? []).map((t) => (
              <span key={t} className="sk-tech-chip">
                {t}
              </span>
            ))}
          </div>
        </div>
      </Layer>

      {highlights.map((h, i) => (
        <Layer
          key={h}
          depth={1.15}
          className={`xp-hl xp-hl-${i}`}
          pose={(p, c) => {
            // Dealt one by one from the far side, landing in a slightly fanned column.
            const t0 = 0.2 + i * 0.075;
            const land = smooth(seg(p, t0, t0 + 0.11));
            const rest: Pose = {};
            // Dealt in from the outer edge of their own column (right in LTR, left in RTL), never across the heading.
            const side = c.rtl ? -1 : 1;
            const from: Pose = { x: side * 62, y: -8, z: -260, ry: -side * 42, o: 0 };
            let pose = mix(from, rest, land);
            const r = smooth(seg(p, 0.55, 0.62)) * (1 - smooth(seg(p, 0.8, 0.86)));
            if (r > 0) pose = mix(pose, { ...pose, z: -340, x: 3, o: 0.12, blur: 2.5 }, r);
            if (p > OUT[0]) pose = mix(pose, { x: c.dirOut * 52, y: -18, z: 200, rz: c.dirOut * 12, o: 0 }, smooth(seg(p, OUT[0] + i * 0.02, OUT[1])));
            return pose;
          }}
        >
          <div className="xp-hl-card">
            <span className="xp-hl-num">{String(i + 1).padStart(2, '0')}</span>
            <CheckCircle2 size={16} className="sk-check-icon" />
            <p>{h}</p>
          </div>
        </Layer>
      ))}

      {/* System flow: the shelforia pipeline builds node by node while the rest steps back. */}
      <Layer
        depth={0.8}
        className="xp-pipe-head"
        pose={(p) => flow(p, 0.56, 0.64, 0.8, 0.86, { z: -400, y: 8, o: 0 }, {}, { z: 200, y: -10, o: 0 })}
      >
        <span className="sk-micro-label">{copy.jobs.tabPipeline} · shelforia.de</span>
        <h3 className="xp-pipe-title">
          Client <span className="sk-brand-highlight">→ AWS Frankfurt</span>
        </h3>
      </Layer>
      <Layer depth={0.9} className="xp-pipe-line" pose={(p) => ({ sx: smooth(seg(p, 0.6, 0.76)), o: p > 0.86 ? 0 : 1 - smooth(seg(p, 0.8, 0.86)) })}>
        <span />
      </Layer>
      {steps.map((s, k) => {
        const Icon = PIPE_ICONS[k] ?? Globe;
        return (
          <Layer
            key={s.code}
            depth={1 + k * 0.12}
            className={`xp-node xp-node-${k}`}
            pose={(p) => {
              const t0 = 0.6 + k * 0.04;
              const pop = flow(p, t0, t0 + 0.08, 0.8 + k * 0.01, 0.87, { z: -500, y: 10, rx: 30, o: 0 }, {}, { z: 260, y: -16, o: 0 });
              return pop;
            }}
          >
            <div className="xp-node-card">
              <span className="xp-node-icon">
                <Icon size={18} />
              </span>
              <span className="sk-micro-label">{s.code}</span>
              <strong>{s.title}</strong>
              <span>{s.detail}</span>
            </div>
          </Layer>
        );
      })}
      <Layer depth={1.2} className="xp-live" pose={(p) => flow(p, 0.66, 0.74, 0.8, 0.87, { x: 20, z: -300, o: 0 }, {}, { x: 30, z: 120, o: 0 })}>
        <div className="xp-live-card">
          <span className="sk-micro-label">
            <span className="xp-live-dot" /> {copy.jobs.tabTelemetry}
          </span>
          <div className="xp-live-grid">
            <div className="sk-runtime-cell">
              <span className="sk-micro-label">{copy.jobs.fpsLabel}</span>
              <strong>{runtime.fps} FPS</strong>
            </div>
            <div className="sk-runtime-cell">
              <span className="sk-micro-label">{copy.jobs.fcpLabel}</span>
              <strong>{ms(runtime.fcp)}</strong>
            </div>
            <div className="sk-runtime-cell">
              <span className="sk-micro-label">{copy.jobs.domLabel}</span>
              <strong>{ms(runtime.dom)}</strong>
            </div>
            <div className="sk-runtime-cell">
              <span className="sk-micro-label">{copy.jobs.ttfbLabel}</span>
              <strong>{ms(runtime.ttfb)}</strong>
            </div>
          </div>
        </div>
      </Layer>

      {/* Key metrics land beside the pipeline. */}
      {(job.performanceMetrics ?? []).map((m, k) => (
        <Layer
          key={m.label}
          depth={1.7}
          className={`xp-metric xp-metric-${k}`}
          pose={(p, c) =>
            // They drop in from near the camera (the pipeline nodes rise from far away).
            flow(p, 0.62 + k * 0.03, 0.72 + k * 0.03, 0.8, 0.87, { z: 320, y: -12, rx: -24, o: 0 }, {}, { x: c.dirOut * 30, z: 260, o: 0 })
          }
        >
          <div className="xp-metric-chip">
            <span className="sk-micro-label">{getLocalizedText(m, 'label', locale)}</span>
            <strong>{m.value}</strong>
            <span>{getLocalizedText(m, 'detail', locale)}</span>
          </div>
        </Layer>
      ))}
    </Stage>
  );
};
