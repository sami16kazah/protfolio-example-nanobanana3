import React from 'react';
import { ArrowUpRight, Download } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_BOOKS, PORTFOLIO_COPY, getBookLibraryLinks, getLocalizedText, type Locale } from '../../data/portfolioData';
import { LABELS } from '../i18n';
import { flow, seg, smooth, type Pose, type StageCtx } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

const TONES = ['#6366f1', '#10b981', '#f59e0b'];
const FOCUS = [0.22, 0.8] as const;
const N = DEFAULT_BOOKS.length;

export function focusAt(p: number): number {
  const u = seg(p, FOCUS[0], FOCUS[1]) * (N - 1);
  const k = Math.min(N - 2, Math.floor(u));
  return k + smooth(seg(u - k, 0.22, 0.78));
}

const inOut = (p: number, c: StageCtx, delay = 0): Pose =>
  flow(p, delay, 0.16 + delay, 0.84, 0.97, { x: c.dirIn * 46, z: -520, o: 0 }, {}, { x: c.dirOut * 50, z: 150, o: 0 });

export const BooksStage: React.FC<{ locale: Locale }> = ({ locale }) => {
  const copy = PORTFOLIO_COPY[locale];

  return (
    <Stage id="books" index={4} length={4} className="sk27-bk">
      <Layer depth={0.6} className="bk-head" pose={(p, c) => inOut(p, c)}>
        <SectionHeader code={copy.sections.books.code} label={copy.sections.books.label} meta={copy.sections.books.meta} />
        <h2 className="sk-display-h2">
          {copy.books.heading} <span className="sk-brand-highlight">{copy.books.headingAccent}</span>
        </h2>
      </Layer>

      {/* All books first: the info cards below are painted on top of them, never under a receding book. */}
      {DEFAULT_BOOKS.map((b, i) => {
        const title = getLocalizedText(b, 'title', locale);
        const tone = { '--tone': TONES[i % TONES.length] } as React.CSSProperties;
        return (
          <Layer
            key={b._id}
            depth={0.9}
            className="bk-book"
            style={tone}
            pose={(p, c) => {
              // The featured book stands in front; the others wait as a deck behind it (left side only).
              const rel = i - focusAt(p);
              const a = Math.min(1, Math.abs(rel));
              const dir = c.rtl ? -1 : 1;
              const base = inOut(p, c, i * 0.03);
              return {
                ...base,
                x: (base.x ?? 0) + rel * (c.mobile ? 9 : 6.5) * dir,
                y: -a * 3,
                z: (base.z ?? 0) - Math.abs(rel) * 360 + (1 - a) * 60,
                ry: (-24 - Math.max(-1, Math.min(1, rel)) * 14) * dir,
                rx: 4,
                o: (base.o ?? 1) * (rel < 0 ? 1 - smooth(seg(-rel, 0.2, 0.7)) : 1 - a * 0.45),
                blur: a * 1.8,
              };
            }}
          >
            <div className="bk-3d" aria-hidden="true">
              <div className="bk-pages" />
              <div className="bk-spine" />
              <div className="bk-cover">
                <span className="bk-vol">VOL. {String(i + 1).padStart(2, '0')}</span>
                <span className="bk-cover-title">{title}</span>
                <span className="bk-cover-topic">{b.topics?.[0]}</span>
                <span className="bk-cover-author">Sami Kazah</span>
              </div>
            </div>
          </Layer>
        );
      })}

      {DEFAULT_BOOKS.map((b, i) => {
        const title = getLocalizedText(b, 'title', locale);
        const tone = { '--tone': TONES[i % TONES.length] } as React.CSSProperties;
        return (
          <Layer
            key={b._id}
            depth={1.2}
            className="bk-info"
            style={tone}
            pose={(p, c) => {
              const rel = i - focusAt(p);
              const base = inOut(p, c, 0.05);
              const show = 1 - smooth(seg(Math.abs(rel), 0.15, 0.42));
              return { ...base, x: (base.x ?? 0) - rel * 16 * (c.rtl ? -1 : 1), y: rel * -6, z: (base.z ?? 0) - Math.abs(rel) * 160, o: (base.o ?? 1) * show };
            }}
          >
            <div className="sk-book-card bk-card">
              <div className="bk-card-top">
                <span className="sk-micro-label">VOL. {String(i + 1).padStart(2, '0')}</span>
                <span className="bk-downloads">
                  <Download size={12} /> {b.downloadsLabel}
                </span>
              </div>
              <h3>{title}</h3>
              <p className="bk-sub">{getLocalizedText(b, 'subtitle', locale)}</p>
              <p className="sk-lead">{getLocalizedText(b, 'description', locale)}</p>
              <div className="sk-tag-row">
                {(b.topics ?? []).map((t) => (
                  <span key={t} className="sk-tech-chip">
                    {t}
                  </span>
                ))}
              </div>
              <div className="bk-actions">
                {getBookLibraryLinks(b).map((l) => (
                  <a key={l.url} className="sk-btn sk-btn-primary sk-btn-sm" href={l.url} target="_blank" rel="noreferrer">
                    {copy.books.openLibrary} {l.name} <ArrowUpRight size={13} />
                  </a>
                ))}
              </div>
            </div>
          </Layer>
        );
      })}

      {/* The readership, set under the books (not behind them). */}
      <Layer depth={1.1} className="bk-stat" pose={(p, c) => inOut(p, c, 0.06)}>
        <strong className="bk-stat-num">
          <span className="sk-brand-highlight">{LABELS[locale].downloadsCount}</span>
        </strong>
        <span className="sk-micro-label">{LABELS[locale].downloads}</span>
      </Layer>
    </Stage>
  );
};
