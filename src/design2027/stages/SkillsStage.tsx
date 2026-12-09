import React, { useMemo } from 'react';
import { Activity, Cloud, Code2, Cpu, Database, HardDrive, Lock, Server } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_SKILLS, PORTFOLIO_COPY, getLocalizedText, resolveAssetUrl, type Locale, type SkillData } from '../../data/portfolioData';
import { flow, seg, smooth, type StageCtx } from '../stage/director';
import { Layer, Stage, useStageProgress } from '../stage/Stage';

const ORDER = ['Cloud', 'Frontend', 'Backend', 'Database', 'Languages', 'Tools'];
const SPIN = [0.22, 0.8] as const;

function cloudIcon(name?: string) {
  switch (name) {
    case 'SiAmazonec2':
      return <Server size={18} style={{ color: '#f59e0b' }} />;
    case 'SiAmazons3':
      return <HardDrive size={18} style={{ color: '#10b981' }} />;
    case 'SiAmazonrds':
      return <Database size={18} style={{ color: '#38bdf8' }} />;
    case 'SiAwslambda':
      return <Cpu size={18} style={{ color: '#fbbf24' }} />;
    case 'SiAmazoniam':
      return <Lock size={18} style={{ color: '#f43f5e' }} />;
    case 'SiAmazoncloudwatch':
      return <Activity size={18} style={{ color: '#ec4899' }} />;
    case 'SiAmazonwebservices':
      return <Cloud size={18} style={{ color: '#f59e0b' }} />;
    default:
      return <Code2 size={16} style={{ color: 'var(--sk-indigo)' }} />;
  }
}

/** Rotation (in panel steps) at progress p, pausing with each category facing you. */
export function spinAt(p: number, n: number): number {
  const u = seg(p, SPIN[0], SPIN[1]) * (n - 1);
  const k = Math.min(n - 2, Math.floor(u));
  return k + smooth(seg(u - k, 0.2, 0.8));
}

export function progressForCategory(k: number, n: number): number {
  return SPIN[0] + (k / (n - 1)) * (SPIN[1] - SPIN[0]);
}

/** A wheel of panels 40° apart: the front one faces you, its neighbours turn away on either side. */
function panelPose(p: number, c: StageCtx, i: number, n: number) {
  const step = c.mobile ? 60 : 40;
  const theta = (i - spinAt(p, n)) * step * (c.rtl ? -1 : 1);
  const cos = Math.cos((theta * Math.PI) / 180);
  const r = (c.mobile ? 0.9 : 0.34) * c.vw;
  const base = flow(p, 0.04 + i * 0.015, 0.2, 0.84, 0.97, { x: c.dirIn * 50, z: -500, o: 0 }, {}, { x: c.dirOut * 55, z: 120, o: 0 });
  const limit = c.mobile ? 0.3 : 0.36;
  const facing = cos < limit ? 0 : 0.2 + 0.8 * Math.pow((cos - limit) / (1 - limit), 1.4);
  return { ...base, o: (base.o ?? 1) * facing, extra: `translateZ(${-r}px) rotateY(${theta.toFixed(2)}deg) translateZ(${r}px)` };
}

export const SkillsStage: React.FC<{ locale: Locale; onSelect: (k: number, n: number) => void }> = ({ locale, onSelect }) => {
  const copy = PORTFOLIO_COPY[locale];
  const groups = useMemo(
    () => ORDER.map((cat) => ({ cat, items: DEFAULT_SKILLS.filter((s) => s.category === cat) })).filter((g) => g.items.length),
    [],
  );
  const n = groups.length;
  const p = useStageProgress('skills', 300);
  const active = Math.round(spinAt(p, n));

  const row = (s: SkillData) => (
    <li key={s._id}>
      <span className="sk-skill-icon-box">
        {s.icon?.startsWith('/assets/') ? <img src={resolveAssetUrl(s.icon)} alt="" /> : cloudIcon(s.icon)}
      </span>
      <span className="sk-skills-row-name">{getLocalizedText(s, 'name', locale)}</span>
      <span className="sk-skill-meter">
        <span className="sk-skill-meter-fill" style={{ width: `${s.proficiency ?? 70}%` }} />
      </span>
      <span className="sk-skills-row-val">{s.proficiency}</span>
    </li>
  );

  return (
    <Stage id="skills" index={3} length={4.4} className="sk27-sk">


      {groups.map((g, i) => (
        <Layer key={g.cat} depth={1} className={`sk-panel-layer ${active === i ? 'is-front' : ''}`} pose={(q, c) => panelPose(q, c, i, n)}>
          <div className={`sk-panel ${active === i ? 'is-front' : ''}`}>
            <div className="sk-panel-head">
              <span className="sk-micro-label">
                {String(i + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
              </span>
              <h3>{copy.skills.categories[g.cat] ?? g.cat}</h3>
            </div>
            <ul className="sk-panel-rows">{g.items.map(row)}</ul>
          </div>
        </Layer>
      ))}

      <Layer depth={0.6} className="sk-head-layer" pose={(q, c) => flow(q, 0, 0.15, 0.84, 0.96, { x: c.dirIn * 40, z: -500, o: 0 }, {}, { x: c.dirOut * 40, z: 160, o: 0 })}>
        <SectionHeader code={copy.sections.skills.code} label={copy.sections.skills.label} meta={copy.sections.skills.meta} />
        <h2 className="sk-display-h2">
          {copy.skills.heading} <span className="sk-brand-highlight">{copy.skills.headingAccent}</span>
        </h2>
        <p className="sk-lead">{copy.skills.subtitle}</p>
      </Layer>

      <Layer depth={0.9} className="sk-index-layer" pose={(q, c) => flow(q, 0.08, 0.22, 0.84, 0.95, { x: c.dirIn * 30, z: -300, o: 0 }, {}, { x: c.dirOut * 30, o: 0 })}>
        {groups.map((g, k) => (
          <button key={g.cat} type="button" className={`sk-index-item ${active === k ? 'is-on' : ''}`} onClick={() => onSelect(k, n)}>
            <span className="sk-index-code">{String(k + 1).padStart(2, '0')}</span>
            <span>{copy.skills.categories[g.cat] ?? g.cat}</span>
            <span className="sk-index-count">{g.items.length}</span>
          </button>
        ))}
      </Layer>
    </Stage>
  );
};
