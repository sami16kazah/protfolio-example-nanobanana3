import React from 'react';
import { Award, GraduationCap, Languages } from 'lucide-react';
import { SectionHeader } from '../../components/SectionHeader';
import { DEFAULT_CERTIFICATIONS, DEFAULT_EDUCATION, DEFAULT_PHOTOS, DEFAULT_PROFILE, PORTFOLIO_COPY, getLocalizedText, resolveAssetUrl, type Locale } from '../../data/portfolioData';
import { LayeredCard, type PhotoLayers } from '../LayeredPhoto';
import { flow, lerp, mix, seg, smooth, type Pose, type StageCtx } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

/** Gallery entries point at the original photos; Img2 is the same picture as the portrait. */
const ALIAS: Record<string, string> = { '/assets/gallery/Img2.jpg': '/assets/images/sami.jpg' };
const FOCUS: Record<string, string> = { portrait: '50% 30%', park: '70% 50%', canal: '74% 50%', pier: '50% 55%' };

/** Milestones step back when the photographs come forward. */
const recede = (p: number, pose: Pose): Pose => {
  const r = smooth(seg(p, 0.58, 0.66));
  return r > 0 && p < 0.84 ? mix(pose, { ...pose, z: (pose.z ?? 0) - 380, y: (pose.y ?? 0) - 6, o: (pose.o ?? 1) * 0.14, blur: 2.5 }, r) : pose;
};

const exitWith = (p: number, c: StageCtx, pose: Pose): Pose =>
  p > 0.84 ? mix(pose, { ...pose, x: (pose.x ?? 0) + c.dirOut * 50, z: (pose.z ?? 0) + 140, o: 0 }, smooth(seg(p, 0.84, 0.97))) : pose;

export const CredentialsStage: React.FC<{ locale: Locale; photos: PhotoLayers[]; assetBase: string }> = ({ locale, photos, assetBase }) => {
  const copy = PORTFOLIO_COPY[locale];
  const milestones = [
    ...DEFAULT_EDUCATION.map((e) => ({
      id: e._id,
      icon: GraduationCap,
      year: e.year,
      title: getLocalizedText(e, 'degree', locale),
      place: getLocalizedText(e, 'institution', locale),
      note: getLocalizedText(e, 'description', locale),
    })),
    ...DEFAULT_CERTIFICATIONS.map((c) => ({ id: c._id, icon: Award, year: c.date, title: getLocalizedText(c, 'name', locale), place: c.issuer, note: '' })),
  ];
  // A receding staircase: nearest on the left, farthest on the right.
  const slots: Pose[] = [
    { x: 0, y: 0, z: 0 },
    { x: 30, y: -5, z: -170 },
    { x: 58, y: -10, z: -340 },
  ];

  return (
    <Stage id="credentials" index={5} length={4.2} className="sk27-cr">
      <Layer
        depth={0.6}
        className="cr-head"
        pose={(p, c) => exitWith(p, c, recede(p, flow(p, 0, 0.15, 1, 1, { x: c.dirIn * 40, z: -500, o: 0 }, {}, {})))}
      >
        <SectionHeader code={copy.sections.credentials.code} label={copy.sections.credentials.label} meta={copy.sections.credentials.meta} />
        <h2 className="sk-display-h2">
          {copy.credentials.heading} <span className="sk-brand-highlight">{copy.credentials.headingAccent}</span>
        </h2>
      </Layer>

      {milestones.map((m, k) => {
        const Icon = m.icon;
        const slot = slots[k] ?? slots[slots.length - 1];
        return (
          <Layer
            key={m.id}
            depth={1.1 - k * 0.2}
            className="cr-mile"
            pose={(p, c) => {
              const a = 0.14 + k * 0.1;
              const arrive = smooth(seg(p, a, a + 0.12));
              const rest = { ...slot, x: (slot.x ?? 0) * (c.mobile ? 0 : 1) * (c.rtl ? -1 : 1), y: c.mobile ? k * 21 : slot.y ?? 0 };
              const from: Pose = { ...rest, z: -1500, y: (rest.y ?? 0) - 12, o: 0 };
              return exitWith(p, c, recede(p, mix(from, rest, arrive)));
            }}
          >
            <div className="sk-cred-panel cr-card">
              <span className="cr-icon">
                <Icon size={18} />
              </span>
              <span className="sk-micro-label">{m.year}</span>
              <strong>{m.title}</strong>
              <span className="cr-place">{m.place}</span>
              {m.note && <span className="cr-note">{m.note}</span>}
            </div>
          </Layer>
        );
      })}

      {(DEFAULT_PROFILE.languages ?? []).map((l, k) => (
        <Layer
          key={l.name}
          depth={1.5 + k * 0.15}
          className={`cr-lang cr-lang-${k}`}
          pose={(p, c) => {
            const show = smooth(seg(p, 0.4 + k * 0.04, 0.5 + k * 0.04));
            const pose: Pose = { y: lerp(18, -8, p) + (1 - show) * 16, z: 60 + k * 60, o: show };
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
        const arc: Pose[] = [
          { x: -33, y: 4, z: -120, ry: 22, rz: -2 },
          { x: -11, y: -2, z: 0, ry: 7, rz: 1 },
          { x: 11, y: -2, z: 0, ry: -7, rz: -1 },
          { x: 33, y: 4, z: -120, ry: -22, rz: 2 },
        ];
        return (
          <Layer
            key={ph.url}
            depth={1 + (j === 1 || j === 2 ? 0.3 : 0)}
            className="cr-photo"
            pose={(p, c) => {
              const t = 0.6 + j * 0.035;
              const rest = c.mobile ? { x: j % 2 ? 22 : -22, y: j < 2 ? -12 : 20, z: -40 * (j % 2), ry: j % 2 ? -8 : 8 } : arc[j];
              const pose = flow(p, t, t + 0.12, 0.84, 0.97, { ...rest, y: (rest.y ?? 0) + 40, z: -700, rx: 30, o: 0 }, rest, { ...rest, x: (rest.x ?? 0) + c.dirOut * 50, z: 150, o: 0 });
              return pose;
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
