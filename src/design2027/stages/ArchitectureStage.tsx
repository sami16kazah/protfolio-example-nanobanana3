import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { PORTFOLIO_COPY, type Locale } from '../../data/portfolioData';
import type { ChamberManifest } from '../engine/DepthWorld';
import { LABELS } from '../i18n';
import { easeOut, flow, lerp, seg, smooth, type Pose, type StageCtx } from '../stage/director';
import { Layer, Stage, useStageProgress } from '../stage/Stage';

/** The four platforms, top to bottom, in the order of the pipeline steps in the site's copy. */
const ORDER = ['client', 'core', 'cloud', 'backup'] as const;
const N = ORDER.length;
const EXPLODE = [0.19, 0.31] as const;
const WALK = [0.31, 0.77] as const;
const REGROUP = [0.78, 0.84] as const;

/** Reading position 0…N: k + 0.5 means layer k is in focus. */
const walkAt = (p: number) => seg(p, WALK[0], WALK[1]) * N;
export const progressForLayer = (k: number) => lerp(WALK[0], WALK[1], (k + 0.5) / N);

/** 0 = assembled product, 1 = fully exploded view. */
const spread = (p: number) => smooth(seg(p, EXPLODE[0], EXPLODE[1])) * (1 - smooth(seg(p, REGROUP[0], REGROUP[1])));

/** How much layer k is in focus; before the walk starts and after it ends, nobody is. */
function focus(p: number, k: number): number {
  const w = walkAt(p);
  const bell = 1 - smooth(seg(Math.abs(w - (k + 0.5)), 0.4, 0.66));
  return bell * smooth(seg(p, WALK[0], WALK[0] + 0.03)) * (1 - smooth(seg(p, REGROUP[0] - 0.02, REGROUP[0] + 0.02)));
}
const walking = (p: number) => smooth(seg(p, WALK[0], WALK[0] + 0.03)) * (1 - smooth(seg(p, REGROUP[0] - 0.02, REGROUP[0] + 0.02)));

function slabY(p: number, c: StageCtx, k: number): number {
  const on = walking(p);
  const gap = lerp(c.mobile ? 2.4 : 3.4, lerp(c.mobile ? 9 : 14.2, c.mobile ? 8 : 12.6, on), spread(p));
  // The stack opens a little wider around the platform in focus.
  const at = Math.min(N - 1, Math.max(0, walkAt(p) - 0.5));
  const room = Math.max(-1, Math.min(1, (k - at) * 1.2)) * on * (c.mobile ? 1.6 : 2.6);
  return (k - (N - 1) / 2) * gap + room;
}

function slabPose(p: number, c: StageCtx, k: number): Pose {
  // Assembly: the platforms drop in one after another, bottom first.
  const at = 0.02 + (N - 1 - k) * 0.028;
  const land = easeOut(seg(p, at, at + 0.09));
  const f = focus(p, k);
  const out = smooth(seg(p, 0.85, 0.98));
  return {
    x: f * (c.mobile ? 0 : c.rtl ? -0.8 : 0.8) + out * c.dirOut * 60,
    y: slabY(p, c, k) - (1 - land) * 70,
    z: f * 70 + out * 120,
    o: Math.min(1, land * 1.6) * lerp(1, 0.46 + 0.54 * f, walking(p)) * (1 - out),
  };
}

export const ArchitectureStage: React.FC<{ locale: Locale; slabs: ChamberManifest['slabs']; assetBase: string; onSelect: (k: number) => void }> = ({ locale, slabs, assetBase, onSelect }) => {
  const copy = PORTFOLIO_COPY[locale];
  const l = LABELS[locale];
  const steps = copy.jobs.pipelineSteps;
  const p = useStageProgress('architecture', 300);
  const active = p > WALK[0] + 0.01 && p < REGROUP[0] ? Math.min(N - 1, Math.floor(walkAt(p))) : -1;

  return (
    <Stage id="architecture" index={2} length={4.6} className="sk27-ar">
      <Layer depth={0.6} className="ar-head" pose={(q, c) => flow(q, 0, 0.15, 0.85, 0.96, { x: c.dirIn * 40, z: -500, o: 0 }, {}, { x: c.dirOut * 40, z: 140, o: 0 })}>
        <SectionHeader code="01.2" label={l.archLabel} meta={l.archMeta} />
        <h2 className="sk-display-h2">
          {l.archTitle} <span className="sk-brand-highlight">{l.archAccent}</span>
        </h2>
        <p className="sk-lead">{l.archLead}</p>
        <a className="sk-btn sk-btn-outline sk-btn-sm" href="https://shelforia.de/" target="_blank" rel="noreferrer">
          shelforia.de <ArrowUpRight size={13} />
        </a>
      </Layer>

      {/* Requests travel down through the platforms once the stack has opened. */}
      <Layer depth={1} className="ar-beam" pose={(q, c) => ({ o: spread(q), extra: `scaleY(${lerp(0.2, 1, spread(q)).toFixed(3)})`, x: 0, y: c.mobile ? 0 : 1 })}>
        <i />
        <i />
        <i />
      </Layer>

      {/* Painted bottom to top, so each platform really covers the one below it. */}
      {[...ORDER.keys()].reverse().map((k) => {
        const slab = slabs?.find((s) => s.id === ORDER[k]);
        return (
          slab && (
            <Layer key={slab.id} depth={1.1} className={`ar-slab ${active === k ? 'is-on' : ''}`} pose={(q, c) => slabPose(q, c, k)}>
              <img src={assetBase + slab.file} alt="" />
            </Layer>
          )
        );
      })}

      {steps.map((s, k) => (
        <Layer
          key={s.code}
          depth={1.3}
          className={`ar-note ${active === k ? 'is-on' : ''}`}
          pose={(q, c) => {
            const open = smooth(seg(spread(q), 0.55, 1));
            // On a phone there is room for one note at a time, under the stack.
            if (c.mobile) return { y: (1 - focus(q, k)) * 3, o: focus(q, k) * open };
            return { x: (1 - open) * (c.rtl ? -8 : 8), y: slabY(q, c, k), o: open * lerp(1, 0.55 + 0.45 * focus(q, k), walking(q)) };
          }}
        >
          <button type="button" onClick={() => onSelect(k)}>
            <span className="sk-micro-label">{s.code}</span>
            <strong>{s.title}</strong>
            <span>{s.detail}</span>
          </button>
        </Layer>
      ))}
    </Stage>
  );
};
