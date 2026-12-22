import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { PORTFOLIO_COPY, type Locale } from '../../data/portfolioData';
import { LABELS } from '../i18n';
import { easeOut, enter, lerp, seg, smooth, type Pose, type StageCtx } from '../stage/director';
import { Layer, Stage, useStageProgress } from '../stage/Stage';

/** The four platforms, top to bottom, in the order of the pipeline steps in the site's copy. */
const ORDER = ['client', 'core', 'cloud', 'backup'] as const;
const N = ORDER.length;
const EXPLODE = [0.19, 0.31] as const;
const WALK = [0.31, 0.76] as const;
const REGROUP = [0.77, 0.82] as const;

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

/** The walk as a page-turner: it rests on every layer and moves quickly between two. */
function leaf(p: number): number {
  const w = Math.min(N - 1, Math.max(0, walkAt(p) - 0.5));
  const k = Math.min(N - 2, Math.floor(w));
  return k + smooth(seg(w - k, 0.24, 0.76));
}

function slabY(p: number, c: StageCtx, k: number): number {
  const even = (k - (N - 1) / 2) * lerp(c.mobile ? 2.4 : 3.4, c.mobile ? 7.4 : 14.6, spread(p));
  // Like leafing through a stack: the platform in focus lies open, the others close up above and below it.
  const rel = k - leaf(p);
  const near = Math.max(-1, Math.min(1, rel));
  const open = near * (c.mobile ? 9.4 : 16.5) + (rel - near) * (c.mobile ? 2.6 : 6.2);
  return lerp(even, open, walking(p));
}

function slabPose(p: number, c: StageCtx, k: number): Pose {
  // Assembly: the platforms drop in one after another, bottom first.
  const at = 0.02 + (N - 1 - k) * 0.028;
  const land = easeOut(seg(p, at, at + 0.09));
  const f = focus(p, k);
  // Reassembled, the stack lifts off and clears the way to the far wall.
  const out = smooth(seg(p, 0.8, 0.9));
  return {
    y: slabY(p, c, k) - (1 - land) * 70 - out * 62,
    z: f * 70,
    o: Math.min(1, land * 1.6) * (1 - out),
  };
}

export interface Slab {
  id: string;
  file: string;
}

/** The white hall: shelforia hangs in the aisle and is taken apart, with its parts labelled on both sides. */
export const ArchitectureStage: React.FC<{ locale: Locale; slabs?: Slab[]; assetBase: string; onSelect: (k: number) => void }> = ({ locale, slabs, assetBase, onSelect }) => {
  const copy = PORTFOLIO_COPY[locale];
  const l = LABELS[locale];
  const steps = copy.jobs.pipelineSteps;
  const p = useStageProgress('architecture', 300);
  const active = p > WALK[0] + 0.01 && p < REGROUP[0] ? Math.min(N - 1, Math.floor(walkAt(p))) : -1;
  const off = (q: number) => 1 - smooth(seg(q, 0.78, 0.84));

  return (
    <Stage id="architecture" index={2} picture={2} tone="light" length={4.4} drift={0.05} className="ar">
      <Layer depth={0.6} className="ar-head" pose={(q) => ({ ...enter(q, 0, 0.14, { y: -5 }), ...(q > 0.7 ? { o: off(q) } : {}) })}>
        <SectionHeader code="01.2" label={l.archLabel} meta="" />
        <h2>
          {l.archTitle} <em>{l.archAccent}</em>
        </h2>
        <p>{l.archLead}</p>
        <a className="sk-btn sk-btn-outline sk-btn-sm" href="https://shelforia.de/" target="_blank" rel="noreferrer">
          shelforia.de <ArrowUpRight size={13} />
        </a>
      </Layer>

      <Layer depth={1} className="ar-beam" pose={(q) => ({ o: spread(q), extra: `scaleY(${lerp(0.2, 1, spread(q)).toFixed(3)})` })}>
        <i />
        <i />
        <i />
      </Layer>

      {/* Painted bottom to top, so each platform really covers the one below it. */}
      {[...ORDER.keys()].reverse().map((k) => {
        const slab = slabs?.find((s) => s.id === ORDER[k]);
        return (
          slab && (
            <Layer key={slab.id} depth={1.1} className={`ar-slab ${active === k ? 'is-on' : active >= 0 ? 'is-idle' : ''}`} pose={(q, c) => slabPose(q, c, k)}>
              <img src={assetBase + slab.file} alt="" />
            </Layer>
          )
        );
      })}

      {steps.map((s, k) => (
        <Layer
          key={s.code}
          depth={1.2}
          className={`ar-note ${active === k ? 'is-on' : active >= 0 ? 'is-idle' : ''}`}
          pose={(q, c) => {
            const open = smooth(seg(spread(q), 0.55, 1));
            // On a phone there is room for one note at a time, under the stack.
            if (c.mobile) return { y: (1 - focus(q, k)) * 3, o: focus(q, k) * open };
            return { x: (1 - open) * 6, y: slabY(q, c, k), o: open };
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
