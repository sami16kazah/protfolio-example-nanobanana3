import React, { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_JOBS, PORTFOLIO_COPY, getLocalizedList, getLocalizedText, resolveAssetUrl, type Locale } from '../../data/portfolioData';
import { flow, mix, seg, smooth, type Pose, type StageCtx } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

const IN = [0, 0.16] as const;
const OUT = [0.84, 0.98] as const;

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

/** Enter from the camera's side, rest, then leave with the camera. */
function scene(p: number, c: StageCtx, delay: number, enterFrom: Pose = {}): Pose {
  const a = IN[0] + delay;
  return flow(p, a, a + 0.14, OUT[0] + delay * 0.4, OUT[1], { x: c.dirIn * 40, z: -520, ry: c.dirIn * -16, o: 0, ...enterFrom }, {}, { x: c.dirOut * 44, z: 160, ry: c.dirOut * 14, o: 0 });
}

export const ExperienceStage: React.FC<{ locale: Locale }> = ({ locale }) => {
  const copy = PORTFOLIO_COPY[locale];
  const job = DEFAULT_JOBS[0];
  const highlights = getLocalizedList(job, 'highlights', locale);
  const runtime = useRuntime();

  return (
    <Stage id="experience" index={1} length={3.9} className="sk27-xp">
      <Layer depth={0.6} className="xp-head" pose={(p, c) => scene(p, c, 0)}>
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
          const pose = scene(p, c, 0.05, { y: 26, rx: 14 });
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
            // Dealt one by one from the far side into an aligned column.
            const t0 = 0.2 + i * 0.075;
            const land = smooth(seg(p, t0, t0 + 0.11));
            const rest: Pose = {};
            // Dealt in from the outer edge of their own column (right in LTR, left in RTL), never across the heading.
            const side = c.rtl ? -1 : 1;
            const from: Pose = { x: side * 62, y: -8, z: -260, ry: -side * 42, o: 0 };
            let pose = mix(from, rest, land);
            // …and filed away upwards, first card first, to make room for the live numbers.
            const file = smooth(seg(p, 0.57 + i * 0.022, 0.64 + i * 0.022));
            if (file > 0) pose = mix(pose, { y: -26, z: -260, rx: 38, o: 0 }, file);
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

      {/* Second act: the dealt cards file away and the live numbers take their column. */}
      <Layer depth={1.2} className="xp-live" pose={(p, c) => flow(p, 0.7, 0.79, OUT[0], OUT[1], { y: 22, z: -300, rx: 24, o: 0 }, {}, { x: c.dirOut * 44, z: 120, o: 0 })}>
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

      {/* Key facts above the live panel. */}
      {(job.performanceMetrics ?? []).map((m, k) => (
        <Layer
          key={m.label}
          depth={1.7}
          className={`xp-metric xp-metric-${k}`}
          pose={(p, c) =>
            // They drop in from near the camera, one after another.
            flow(p, 0.66 + k * 0.025, 0.75 + k * 0.025, OUT[0], OUT[1], { z: 320, y: -12, rx: -24, o: 0 }, {}, { x: c.dirOut * 44, z: 200, o: 0 })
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
