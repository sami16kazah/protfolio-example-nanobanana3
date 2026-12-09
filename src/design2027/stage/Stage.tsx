import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PoseFn, StageCtx, StageDirector } from './director';

export const DirectorContext = createContext<StageDirector | null>(null);
const StageIdContext = createContext<string>('');

interface StageProps {
  id: string;
  index: number;
  /** Scroll length in viewport heights (the pinned view is one of them). */
  length: number;
  flightIn?: boolean;
  flightOut?: boolean;
  truck?: (hold: number, ctx: StageCtx) => number;
  className?: string;
  /** Unpin on small screens (long forms). */
  unpinMobile?: boolean;
  children: React.ReactNode;
}

/** A pinned scene: a tall scroll track with a sticky 3D viewport holding the layers. */
export const Stage: React.FC<StageProps> = ({ id, index, length, flightIn = true, flightOut = true, truck, className = '', unpinMobile, children }) => {
  const director = useContext(DirectorContext);
  const ref = useRef<HTMLElement>(null);
  const truckRef = useRef(truck);
  truckRef.current = truck;

  useLayoutEffect(() => {
    if (!director || !ref.current) return;
    return director.registerStage(id, ref.current, index, {
      flightIn,
      flightOut,
      truck: truckRef.current ? (h, c) => truckRef.current!(h, c) : undefined,
    });
  }, [director, id, index, flightIn, flightOut]);

  return (
    <StageIdContext.Provider value={id}>
      <section
        id={id}
        ref={ref}
        className={`sk27-stage ${unpinMobile ? 'is-unpin-mobile' : ''} ${className}`}
        style={{ '--len': length } as React.CSSProperties}
      >
        <div className="sk27-stage-view">{children}</div>
      </section>
    </StageIdContext.Provider>
  );
};

interface LayerProps extends React.HTMLAttributes<HTMLDivElement> {
  pose: PoseFn;
  /** Pointer parallax strength: ~0.3 far … 1.6 near. */
  depth?: number;
}

/** One depth layer of a stage; its pose is recomputed from the stage's scroll progress every frame. */
export const Layer: React.FC<LayerProps> = ({ pose, depth = 1, className = '', children, ...rest }) => {
  const director = useContext(DirectorContext);
  const stageId = useContext(StageIdContext);
  const ref = useRef<HTMLDivElement>(null);
  const poseRef = useRef(pose);
  poseRef.current = pose;

  useLayoutEffect(() => {
    if (!director || !ref.current) return;
    return director.registerLayer(stageId, ref.current, (p, c) => poseRef.current(p, c), depth);
  }, [director, stageId, depth]);

  return (
    <div ref={ref} className={`sk27-layer ${className}`} {...rest}>
      {children}
    </div>
  );
};

/** Stage progress as React state (throttled to `steps` buckets) for UI such as an index bar. */
export function useStageProgress(stageId: string, steps = 200): number {
  const director = useContext(DirectorContext);
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!director) return;
    let last = -1;
    return director.subscribe(stageId, (v) => {
      const q = Math.round(v * steps) / steps;
      if (q !== last) {
        last = q;
        setP(q);
      }
    });
  }, [director, stageId, steps]);
  return p;
}

export function useDirector() {
  return useContext(DirectorContext);
}
