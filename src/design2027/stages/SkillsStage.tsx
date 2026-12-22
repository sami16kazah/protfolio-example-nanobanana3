import React, { useMemo } from 'react';
import { Activity, Cloud, Code2, Cpu, Database, HardDrive, Lock, Server } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_SKILLS, PORTFOLIO_COPY, getLocalizedText, resolveAssetUrl, type Locale } from '../../data/portfolioData';
import { enter, seg, smooth } from '../stage/director';
import { Layer, Stage, useStageProgress } from '../stage/Stage';

const ORDER = ['Cloud', 'Frontend', 'Backend', 'Database', 'Languages', 'Tools'];
const WALK = [0.24, 0.8] as const;

const CLOUD_ICONS: Record<string, [typeof Cloud, string]> = {
  SiAmazonec2: [Server, '#f59e0b'],
  SiAmazons3: [HardDrive, '#34d399'],
  SiAmazonrds: [Database, '#38bdf8'],
  SiAwslambda: [Cpu, '#fbbf24'],
  SiAmazoniam: [Lock, '#fb7185'],
  SiAmazoncloudwatch: [Activity, '#f472b6'],
  SiAmazonwebservices: [Cloud, '#f59e0b'],
};

export const progressForCategory = (k: number, n: number) => WALK[0] + ((k + 0.5) / n) * (WALK[1] - WALK[0]);

/** Macro shot of a circuit board: the stack is soldered onto it, one powered row per category. */
export const SkillsStage: React.FC<{ locale: Locale; onSelect: (k: number, n: number) => void }> = ({ locale, onSelect }) => {
  const copy = PORTFOLIO_COPY[locale];
  const groups = useMemo(() => ORDER.map((cat) => ({ cat, items: DEFAULT_SKILLS.filter((s) => s.category === cat) })).filter((g) => g.items.length), []);
  const n = groups.length;
  const p = useStageProgress('skills', 300);
  const active = p < WALK[0] ? -1 : Math.min(n - 1, Math.floor(seg(p, WALK[0], WALK[1]) * n));

  return (
    <Stage id="skills" index={4} picture={4} length={4.2} drift={0.04} className="ic">
      <Layer depth={0.5} className="ic-head" pose={(q) => enter(q, 0, 0.14, { y: -5 })}>
        <SectionHeader code={copy.sections.skills.code} label={copy.sections.skills.label} meta="" />
        <h2>
          {copy.skills.heading} <em>{copy.skills.headingAccent}</em>
        </h2>
        <p>{copy.skills.subtitle}</p>
      </Layer>

      <div className="ic-board" style={{ '--rows': n } as React.CSSProperties}>
        {groups.map((g, k) => {
          const on = active === k || active === -1;
          return (
            <div key={g.cat} className={`ic-row ${active === k ? 'is-on' : ''} ${on ? '' : 'is-idle'}`}>
              <Layer depth={0.4} className="ic-name" pose={(q) => enter(q, 0.05 + k * 0.018, 0.1, { x: -6 })}>
                <button type="button" onClick={() => onSelect(k, n)}>
                  <small>U{k + 1}</small>
                  {copy.skills.categories[g.cat] ?? g.cat}
                </button>
              </Layer>
              <div className="ic-chips">
                {g.items.map((s, i) => {
                  const cloud = CLOUD_ICONS[s.icon ?? ''];
                  const Icon = cloud?.[0] ?? Code2;
                  return (
                    // Placed from above, like a pick-and-place machine; the powered row stands a little proud of the board.
                    <Layer
                      key={s._id}
                      depth={0.4}
                      className="ic-chip"
                      pose={(q) => {
                        const pose = enter(q, 0.07 + k * 0.018 + i * 0.008, 0.11, { y: -26, z: 420, rz: i % 2 ? 9 : -7 });
                        const lift = smooth(seg(q, WALK[0] + (k / n) * (WALK[1] - WALK[0]) - 0.012, WALK[0] + (k / n) * (WALK[1] - WALK[0]) + 0.02)) * (1 - smooth(seg(q, WALK[0] + ((k + 1) / n) * (WALK[1] - WALK[0]) - 0.012, WALK[0] + ((k + 1) / n) * (WALK[1] - WALK[0]) + 0.02)) * (k === n - 1 ? 0 : 1));
                        return { ...pose, z: (pose.z ?? 0) + lift * 46 };
                      }}
                    >
                      <div className="ic-body">
                        {s.icon?.startsWith('/assets/') ? <img src={resolveAssetUrl(s.icon)} alt="" /> : <Icon size={22} style={{ color: cloud?.[1] }} />}
                        <strong>{getLocalizedText(s, 'name', locale)}</strong>
                        <span className="ic-level">
                          <i style={{ width: `${s.proficiency ?? 70}%` }} />
                        </span>
                        <small>{s.proficiency}</small>
                      </div>
                    </Layer>
                  );
                })}
              </div>
              <span className="ic-trace" aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </Stage>
  );
};
