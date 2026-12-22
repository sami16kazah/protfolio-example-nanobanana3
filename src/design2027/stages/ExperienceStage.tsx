import React, { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_JOBS, PORTFOLIO_COPY, getLocalizedList, getLocalizedText, resolveAssetUrl, type Locale } from '../../data/portfolioData';
import { enter, leave, seg, smooth } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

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
    const id = window.setTimeout(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      setT({
        fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        dom: nav?.domContentLoadedEventEnd,
        ttfb: nav ? nav.responseStart - nav.requestStart : undefined,
      });
    }, 1200);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(id);
    };
  }, []);
  return { fps, ...t };
}

const ms = (v?: number) => (v === undefined ? '—' : `${Math.max(0, Math.round(v))} ms`);
/** First the role, then what it involves. */
const TURN = 0.38;

/** Sunrise over Frankfurt: dark ink set straight onto the morning sky, no boxes. */
export const ExperienceStage: React.FC<{ locale: Locale }> = ({ locale }) => {
  const copy = PORTFOLIO_COPY[locale];
  const job = DEFAULT_JOBS[0];
  const highlights = getLocalizedList(job, 'highlights', locale);
  const rt = useRuntime();

  return (
    <Stage id="experience" index={1} picture={1} tone="light" length={3.9} drift={0.05} className="xp">
      <Layer depth={0.5} className="xp-head" pose={(p) => enter(p, 0, 0.14, { y: -4 })}>
        <SectionHeader code={copy.sections.experience.code} label={copy.sections.experience.label} meta={copy.sections.experience.meta} />
      </Layer>

      <Layer depth={0.7} className="xp-role" pose={(p) => leave(p, TURN - 0.04, 0.09, enter(p, 0.02, 0.16, { y: 9, z: -120 }), { y: -16, z: -160 })}>
        <div className="xp-company">
          <img src={resolveAssetUrl(job.logoUrl)} alt={job.company} />
          <span>
            {getLocalizedText(job, 'location', locale)}
            <br />
            {job.startDate} – {job.endDate}
          </span>
          <span className="sk-mono-tag is-emerald">{copy.jobs.currentBadge}</span>
        </div>
        <h2>{getLocalizedText(job, 'role', locale)}</h2>
        <p>{getLocalizedText(job, 'summary', locale)}</p>
        <div className="xp-stack">{(job.techStack ?? []).join('  ·  ')}</div>
        {job.companyUrl && (
          <a href={job.companyUrl} target="_blank" rel="noreferrer" className="sk-btn sk-btn-outline sk-btn-sm">
            cloudvibe <ArrowUpRight size={13} />
          </a>
        )}
      </Layer>

      <div className="xp-list" role="list" aria-label={copy.jobs.highlightsTitle}>
        {highlights.map((h, i) => (
          <Layer key={h} depth={0.8 + i * 0.08} role="listitem" className="xp-item" pose={(p) => enter(p, TURN + 0.02 + i * 0.05, 0.1, { y: 14, z: 90 })}>
            <span>{String(i + 1).padStart(2, '0')}</span>
            <p>{h}</p>
          </Layer>
        ))}
      </div>

      <div className="xp-facts">
        {(job.performanceMetrics ?? []).map((m, k) => (
          <Layer key={m.label} depth={1} className="xp-fact" pose={(p) => enter(p, 0.6 + k * 0.03, 0.09, { y: 8 })}>
            <span className="sk-micro-label">{getLocalizedText(m, 'label', locale)}</span>
            <strong>{m.value}</strong>
            <small>{getLocalizedText(m, 'detail', locale)}</small>
          </Layer>
        ))}
      </div>

      <Layer depth={1} className="xp-live" pose={(p) => ({ o: smooth(seg(p, 0.7, 0.76)) })}>
        <i /> {copy.jobs.tabTelemetry}
        <b>{rt.fps} FPS</b>
        <span>
          {copy.jobs.fcpLabel} <b>{ms(rt.fcp)}</b>
        </span>
        <span>
          {copy.jobs.domLabel} <b>{ms(rt.dom)}</b>
        </span>
        <span>
          {copy.jobs.ttfbLabel} <b>{ms(rt.ttfb)}</b>
        </span>
      </Layer>
    </Stage>
  );
};
