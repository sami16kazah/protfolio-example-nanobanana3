import React from 'react';
import { Award, GraduationCap } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_CERTIFICATIONS, DEFAULT_EDUCATION, DEFAULT_PHOTOS, DEFAULT_PROFILE, PORTFOLIO_COPY, getLocalizedText, resolveAssetUrl, type Locale } from '../../data/portfolioData';
import { LABELS } from '../i18n';
import { LayeredCard, type PhotoLayers } from '../LayeredPhoto';
import { enter, leave, type Pose } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

/** Gallery entries point at the original photos; Img2 is the same picture as the portrait. */
const ALIAS: Record<string, string> = { '/assets/gallery/Img2.jpg': '/assets/images/sami.jpg' };
const FOCUS: Record<string, string> = { portrait: '50% 30%', park: '70% 50%', canal: '74% 50%', pier: '50% 55%' };

/** First the record, then the photographs take its place. */
const TURN = 0.55;
const record = (p: number, at: number, from: Pose): Pose => leave(p, TURN, 0.08, enter(p, at, 0.13, from), { y: -10, z: -220 });

/** Home by the lake: you stand on the right, so the record runs along the quay on the left. */
export const CredentialsStage: React.FC<{ locale: Locale; photos: PhotoLayers[]; assetBase: string }> = ({ locale, photos, assetBase }) => {
  const copy = PORTFOLIO_COPY[locale];
  const labels = LABELS[locale];

  return (
    <Stage id="credentials" index={6} picture={6} length={4} drift={0.05} className="cr">
      <Layer depth={0.5} className="cr-head" pose={(p) => enter(p, 0, 0.14, { y: -5 })}>
        <SectionHeader code={copy.sections.credentials.code} label={copy.sections.credentials.label} meta="" />
        <h2>
          {copy.credentials.heading} <em>{copy.credentials.headingAccent}</em>
        </h2>
      </Layer>

      {DEFAULT_EDUCATION.map((e, k) => (
        <Layer key={e._id} depth={0.8} className={`cr-edu cr-edu-${k}`} pose={(p) => record(p, 0.08 + k * 0.05, { y: 12 })}>
          <span className="cr-kind">
            <GraduationCap size={14} /> {labels.education}
          </span>
          <span className="cr-year">{e.year}</span>
          <strong>{getLocalizedText(e, 'degree', locale)}</strong>
          <span className="cr-place">{getLocalizedText(e, 'institution', locale)}</span>
        </Layer>
      ))}

      {DEFAULT_CERTIFICATIONS.map((cert, j) => (
        <Layer key={cert._id} depth={1.1} className={`cr-paper cr-paper-${j}`} pose={(p) => record(p, 0.2 + j * 0.05, { y: 30, z: 260, rz: 6 })}>
          <span className="cr-kind">
            <Award size={14} /> {labels.certificate}
          </span>
          <strong>{getLocalizedText(cert, 'name', locale)}</strong>
          <span className="cr-place">{cert.issuer}</span>
          {cert.date && <span className="cr-date">{cert.date}</span>}
          <span className="cr-seal" aria-hidden="true">
            <Award size={20} />
          </span>
        </Layer>
      ))}

      <Layer depth={1} className="cr-langs" pose={(p) => record(p, 0.28, { y: 10 })}>
        {(DEFAULT_PROFILE.languages ?? []).map((l) => (
          <span key={l.name}>
            <strong>{l.proficiency}</strong>
            {getLocalizedText(l, 'name', locale)}
          </span>
        ))}
      </Layer>

      {DEFAULT_PHOTOS.map((ph, j) => {
        const layers = photos.find((x) => x.src === (ALIAS[ph.url] ?? ph.url));
        return (
          <Layer
            key={ph.url}
            depth={1 + (j % 2) * 0.35}
            className={`cr-photo cr-photo-${j}`}
            style={{ '--j': j } as React.CSSProperties}
            pose={(p, c) => {
              // Prints laid out one after another, each a little differently.
              const rest: Pose = c.mobile ? { rz: [-2, 2, 1.5, -1.5][j] } : { rz: [-2.4, 1.2, -1, 2.2][j], y: [1, -2, 1.5, -1][j] };
              return enter(p, TURN + 0.05 + j * 0.035, 0.12, { ...rest, y: 60, z: 420, rz: (rest.rz ?? 0) + 12 }, rest);
            }}
          >
            <LayeredCard layers={layers} assetBase={assetBase} fallbackSrc={resolveAssetUrl(ph.url)} title={ph.title ?? ''} focus={layers ? FOCUS[layers.id] : undefined} />
            <span className="cr-caption">{ph.title}</span>
          </Layer>
        );
      })}
    </Stage>
  );
};
