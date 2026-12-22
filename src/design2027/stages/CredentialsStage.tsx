import React from 'react';
import { Award, GraduationCap, Languages } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_CERTIFICATIONS, DEFAULT_EDUCATION, DEFAULT_PHOTOS, DEFAULT_PROFILE, PORTFOLIO_COPY, getLocalizedText, resolveAssetUrl, type Locale } from '../../data/portfolioData';
import { LABELS } from '../i18n';
import { LayeredCard, type PhotoLayers } from '../LayeredPhoto';
import { flow, mix, seg, smooth, type Pose, type StageCtx } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

/** Gallery entries point at the original photos; Img2 is the same picture as the portrait. */
const ALIAS: Record<string, string> = { '/assets/gallery/Img2.jpg': '/assets/images/sami.jpg' };
const FOCUS: Record<string, string> = { portrait: '50% 30%', park: '70% 50%', canal: '74% 50%', pier: '50% 55%' };

/** Education and certificates step back (still faintly visible) when the photographs come forward. */
const recede = (p: number, pose: Pose): Pose => {
  const r = smooth(seg(p, 0.6, 0.67));
  return r > 0 && p < 0.84 ? mix(pose, { ...pose, z: (pose.z ?? 0) - 380, y: (pose.y ?? 0) - 6, o: (pose.o ?? 1) * 0.14, blur: 2.5 }, r) : pose;
};

const exitWith = (p: number, c: StageCtx, pose: Pose): Pose =>
  p > 0.84 ? mix(pose, { ...pose, x: (pose.x ?? 0) + c.dirOut * 50, z: (pose.z ?? 0) + 140, o: 0 }, smooth(seg(p, 0.84, 0.97))) : pose;

/** Arrive from deep in the scene at `at`, settle at `rest` (kept close to the viewer so every card stays readable). */
const arrive = (p: number, c: StageCtx, at: number, rest: Pose): Pose => {
  const t = smooth(seg(p, at, at + 0.1));
  const from: Pose = { ...rest, z: (rest.z ?? 0) - 1300, y: (rest.y ?? 0) - 10, ry: (rest.ry ?? 0) + c.dirIn * 18, o: 0 };
  return exitWith(p, c, recede(p, mix(from, rest, t)));
};

export const CredentialsStage: React.FC<{ locale: Locale; photos: PhotoLayers[]; assetBase: string }> = ({ locale, photos, assetBase }) => {
  const copy = PORTFOLIO_COPY[locale];
  const labels = LABELS[locale];
  const tilt = (deg: number, c: StageCtx) => (c.mobile ? 0 : deg * (c.rtl ? -1 : 1));

  return (
    <Stage id="credentials" index={6} length={4.4} className="sk27-cr">
      <Layer depth={0.6} className="cr-head" pose={(p, c) => exitWith(p, c, recede(p, flow(p, 0, 0.15, 1, 1, { x: c.dirIn * 40, z: -500, o: 0 }, {}, {})))}>
        <SectionHeader code={copy.sections.credentials.code} label={copy.sections.credentials.label} meta={copy.sections.credentials.meta} />
        <h2 className="sk-display-h2">
          {copy.credentials.heading} <span className="sk-brand-highlight">{copy.credentials.headingAccent}</span>
        </h2>
      </Layer>

      <Layer depth={0.8} className="cr-label cr-label-edu" pose={(p, c) => arrive(p, c, 0.12, {})}>
        <GraduationCap size={14} /> {labels.education}
      </Layer>
      {DEFAULT_EDUCATION.map((e, k) => (
        <Layer key={e._id} depth={0.9 - k * 0.1} className={`cr-mile cr-edu-${k}`} pose={(p, c) => arrive(p, c, 0.14 + k * 0.04, { ry: tilt(3, c) })}>
          <div className="sk-cred-panel cr-card">
            <span className="cr-icon">
              <GraduationCap size={18} />
            </span>
            <span className="sk-micro-label">{e.year}</span>
            <strong>{getLocalizedText(e, 'degree', locale)}</strong>
            <span className="cr-place">{getLocalizedText(e, 'institution', locale)}</span>
            <span className="cr-note">{getLocalizedText(e, 'description', locale)}</span>
          </div>
        </Layer>
      ))}

      <Layer depth={1.1} className="cr-label cr-label-cert" pose={(p, c) => arrive(p, c, 0.2, {})}>
        <Award size={14} /> {labels.certifications}
      </Layer>
      {DEFAULT_CERTIFICATIONS.map((cert, j) => (
        <Layer key={cert._id} depth={1.2} className={`cr-mile cr-cert cr-cert-${j}`} pose={(p, c) => arrive(p, c, 0.22 + j * 0.04, { ry: tilt(-3, c) })}>
          <div className="sk-cred-panel cr-card cr-card-cert">
            <span className="cr-icon cr-icon-cert">
              <Award size={18} />
            </span>
            <span className="cr-cert-tag">
              {labels.certificate}
              {cert.date ? ` · ${cert.date}` : ''}
            </span>
            <strong>{getLocalizedText(cert, 'name', locale)}</strong>
            <span className="cr-place">{cert.issuer}</span>
          </div>
        </Layer>
      ))}

      {(DEFAULT_PROFILE.languages ?? []).map((l, k) => (
        <Layer
          key={l.name}
          depth={1.4}
          className={`cr-lang cr-lang-${k}`}
          pose={(p, c) => {
            // One even row: same depth and baseline, only the arrival is staggered.
            const show = smooth(seg(p, 0.3 + k * 0.04, 0.4 + k * 0.04));
            const pose: Pose = { y: (1 - show) * 12, z: 40, o: show };
            return exitWith(p, c, recede(p, pose));
          }}
        >
          <div className="cr-lang-badge">
            <Languages size={14} />
            <span>{getLocalizedText(l, 'name', locale)}</span>
            <strong>{l.proficiency}</strong>
          </div>
        </Layer>
      ))}

      {DEFAULT_PHOTOS.map((ph, j) => {
        const src = ALIAS[ph.url] ?? ph.url;
        const layers = photos.find((x) => x.src === src);
        // Four frames in a shallow arc across the left two thirds; you stand to their right.
        const side = (c: StageCtx) => (c.rtl ? -1 : 1);
        const arc = (c: StageCtx): Pose => ({ x: j * 15.4 * side(c), y: [2, -2, -2, 2][j], z: [-60, 0, 0, -60][j], ry: [12, 5, -5, -12][j] * side(c) });
        return (
          <Layer
            key={ph.url}
            depth={1 + (j === 1 || j === 2 ? 0.3 : 0)}
            className="cr-photo"
            pose={(p, c) => {
              const t = 0.62 + j * 0.035;
              const rest = c.mobile ? { x: j % 2 ? 22 : -22, y: j < 2 ? -12 : 20, z: -40 * (j % 2), ry: j % 2 ? -8 : 8 } : arc(c);
              return flow(p, t, t + 0.12, 0.84, 0.97, { ...rest, y: (rest.y ?? 0) + 40, z: -700, rx: 30, o: 0 }, rest, { ...rest, x: (rest.x ?? 0) + c.dirOut * 50, z: 150, o: 0 });
            }}
          >
            <LayeredCard
              layers={layers}
              assetBase={assetBase}
              fallbackSrc={resolveAssetUrl(ph.url)}
              title={ph.title ?? ''}
              focus={layers ? FOCUS[layers.id] : undefined}
            />
          </Layer>
        );
      })}
    </Stage>
  );
};
