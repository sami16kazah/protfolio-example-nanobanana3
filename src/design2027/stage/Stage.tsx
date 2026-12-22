import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Anchor } from '../engine/Journey';
import { FLIGHT_IN, FLIGHT_OUT, type PoseFn, type StageDirector } from './director';

export const DirectorContext = createContext<StageDirector | null>(null);
const StageIdContext = createContext<string>('');

interface StageProps {
  id: string;
  index: number;
  /** Which picture of the journey this stage lives in. */
  picture: number;
  /** Bright pictures carry dark ink. */
  tone?: 'dark' | 'light';
  /** Scroll length in viewport heights. */
  length: number;
  flightIn?: number;
  flightOut?: number;
  /** How far the camera keeps moving towards the next frame while the stage holds. */
  drift?: number;
  className?: string;
  /** Let the content scroll normally on small screens (long forms). */
  unpinMobile?: boolean;
  /** Elements placed by the engine in exact window coordinates (never scaled with the sheet). */
  raw?: React.ReactNode;
  children: React.ReactNode;
}

/** A tall scroll track whose content sheet stands in one picture of the journey. */
export const Stage: React.FC<StageProps> = ({ id, index, picture, tone = 'dark', length, flightIn = FLIGHT_IN, flightOut = FLIGHT_OUT, drift = 0.06, className = '', unpinMobile, raw, children }) => {
  const director = useContext(DirectorContext);
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (!director || !ref.current) return;
    return director.registerStage(id, ref.current, index, { flightIn, flightOut, picture, drift });
  }, [director, id, index, flightIn, flightOut, picture, drift]);

  return (
    <StageIdContext.Provider value={id}>
      <section
        id={id}
        ref={ref}
        className={`sk27-stage is-${tone} ${unpinMobile ? 'is-unpin-mobile' : ''} ${className}`}
        style={{ '--len': length } as React.CSSProperties}
      >
        <div className="sk27-stage-shade" aria-hidden="true" />
        {raw && <div className="sk27-stage-raw">{raw}</div>}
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

export type AddAnchor = (anchor: Anchor) => () => void;
export const AnchorContext = createContext<AddAnchor | null>(null);

/** A label pinned to a point of a picture: it follows that point through every camera move. */
export const Callout: React.FC<{ picture: number; x: number; y: number; className?: string; children: React.ReactNode }> = ({ picture, x, y, className = '', children }) => {
  const add = useContext(AnchorContext);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (add && ref.current ? add({ el: ref.current, scene: picture, x, y }) : undefined), [add, picture, x, y]);
  return (
    <div ref={ref} className={`sk27-callout ${className}`}>
      {children}
    </div>
  );
};
