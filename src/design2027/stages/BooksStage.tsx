import React from 'react';
import { ArrowUpRight, Download } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_BOOKS, PORTFOLIO_COPY, getBookLibraryLinks, getLocalizedText, type Locale } from '../../data/portfolioData';
import { LABELS } from '../i18n';
import { enter, seg, smooth } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

const TONES = ['#6366f1', '#10b981', '#f59e0b'];
const FOCUS = [0.22, 0.8] as const;
const N = DEFAULT_BOOKS.length;

export function focusAt(p: number): number {
  const u = seg(p, FOCUS[0], FOCUS[1]) * (N - 1);
  const k = Math.min(N - 2, Math.floor(u));
  return k + smooth(seg(u - k, 0.22, 0.78));
}

/** The library: three books on the table, one picked up at a time, the text set on the shelves above. */
export const BooksStage: React.FC<{ locale: Locale }> = ({ locale }) => {
  const copy = PORTFOLIO_COPY[locale];

  return (
    <Stage id="books" index={5} picture={5} length={4} drift={0.04} className="bk">
      <Layer depth={0.5} className="bk-head" pose={(p) => enter(p, 0, 0.14, { y: -4 })}>
        <SectionHeader code={copy.sections.books.code} label={copy.sections.books.label} meta="" />
      </Layer>

      {DEFAULT_BOOKS.map((b, i) => (
        <Layer
          key={b._id}
          depth={0.8}
          className="bk-info"
          style={{ '--tone': TONES[i % TONES.length] } as React.CSSProperties}
          pose={(p) => {
            const rel = i - focusAt(p);
            const show = 1 - smooth(seg(Math.abs(rel), 0.16, 0.42));
            return { ...enter(p, 0.04, 0.12, { y: 8 }), ...(p > 0.16 ? { x: rel * 9, o: show } : i ? { o: 0 } : {}) };
          }}
        >
          <span className="bk-downloads">
            <Download size={12} /> {b.downloadsLabel}
          </span>
          <h2>{getLocalizedText(b, 'title', locale)}</h2>
          <p className="bk-sub">{getLocalizedText(b, 'subtitle', locale)}</p>
          <p className="bk-text">{getLocalizedText(b, 'description', locale)}</p>
          <div className="bk-topics">{(b.topics ?? []).join('  ·  ')}</div>
          <div className="bk-actions">
            {getBookLibraryLinks(b).map((k) => (
              <a key={k.url} className="sk-btn sk-btn-primary sk-btn-sm" href={k.url} target="_blank" rel="noreferrer">
                {copy.books.openLibrary} {k.name} <ArrowUpRight size={13} />
              </a>
            ))}
          </div>
        </Layer>
      ))}

      {DEFAULT_BOOKS.map((b, i) => (
        <Layer
          key={b._id}
          depth={1}
          className="bk-book"
          style={{ '--tone': TONES[i % TONES.length], '--i': i } as React.CSSProperties}
          pose={(p, c) => {
            // All three stand side by side; the one being read is lifted off the table and turned towards you.
            const rel = i - focusAt(p);
            const up = 1 - smooth(seg(Math.abs(rel), 0.1, 0.8));
            const pose = enter(p, 0.06 + i * 0.03, 0.12, { y: -34, rz: i % 2 ? 7 : -7 });
            return { ...pose, y: (pose.y ?? 0) - up * 3.4, z: up * (c.mobile ? 60 : 120), ry: -26 + up * 20, rx: up * 3 };
          }}
        >
          <div className="bk-3d" aria-hidden="true">
            <div className="bk-cover">
              <span className="bk-vol">VOL. {String(i + 1).padStart(2, '0')}</span>
              <span className="bk-cover-title">{getLocalizedText(b, 'title', locale)}</span>
              <span className="bk-cover-author">Sami Kazah</span>
            </div>
          </div>
        </Layer>
      ))}

      {/* The readership, set under the books (not behind them). */}
      <Layer depth={0.9} className="bk-stat" pose={(p) => enter(p, 0.12, 0.12, { y: 6 })}>
        <strong>{LABELS[locale].downloadsCount}</strong>
        <span className="sk-micro-label">{LABELS[locale].downloads}</span>
      </Layer>
    </Stage>
  );
};
