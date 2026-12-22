import { forwardRef, useImperativeHandle, useRef } from 'react';

export interface ZoomMeterHandle {
  update(zoom: number, position: number): void;
}

/** The true magnification of the shot so far, and which of the nested pictures you are in. Written straight to the DOM every frame. */
export const ZoomMeter = forwardRef<ZoomMeterHandle, { label: string; levels: number }>(({ label, levels }, ref) => {
  const value = useRef<HTMLElement>(null);
  const frames = useRef<SVGSVGElement>(null);
  const last = useRef({ text: '', at: -1 });

  useImperativeHandle(ref, () => ({
    update(zoom, position) {
      const text = `×${zoom < 10 ? zoom.toFixed(1) : Math.round(zoom).toLocaleString('en-US')}`;
      if (text !== last.current.text && value.current) {
        value.current.textContent = text;
        last.current.text = text;
      }
      const at = Math.round(position);
      if (at !== last.current.at && frames.current) {
        last.current.at = at;
        frames.current.querySelectorAll('rect').forEach((r, i) => r.classList.toggle('is-on', i === at));
      }
    },
  }));

  return (
    <div className="sk27-meter" dir="ltr" aria-hidden="true">
      <svg ref={frames} viewBox="0 0 48 27">
        {Array.from({ length: levels }, (_, i) => {
          const k = 1 - i / (levels + 0.6);
          return <rect key={i} x={24 - 23.5 * k} y={13.5 - 13 * k} width={47 * k} height={26 * k} />;
        })}
      </svg>
      <span>{label}</span>
      <b ref={value}>×1.0</b>
    </div>
  );
});
ZoomMeter.displayName = 'ZoomMeter';
