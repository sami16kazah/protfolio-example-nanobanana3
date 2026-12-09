import React from 'react';
import { ArrowDownRight, FileText, Github, Layers, Linkedin, Mail } from 'lucide-react';
import { PORTFOLIO_COPY, getLocalizedList, getLocalizedText, type Locale, type ProfileData } from '../data/portfolioData';
import type { OrbitHover } from './engine/DepthWorld';
import { PopOutAvatar, type PhotoLayers } from './LayeredPhoto';
import { flow, type Pose } from './stage/director';
import { Layer, Stage } from './stage/Stage';

interface Props {
  locale: Locale;
  profile: ProfileData;
  onNavigate: (id: string) => void;
  nameRef: React.RefObject<HTMLHeadingElement>;
  hover: OrbitHover | null;
  portrait?: PhotoLayers;
  assetBase: string;
  fallbackAvatar: string;
}

const TICKER = [
  'SOFTWARE ENGINEER @ CLOUDVIBE GMBH',
  'CO-ARCHITECT OF SHELFORIA.DE',
  'AWS FRANKFURT · MULTI-TENANT CLOUD',
  'TYPESCRIPT · REACT · NEXT.JS · NODE.JS',
  'POSTGRESQL · MONGODB · GOBD / XRECHNUNG',
  'REAL-TIME LOGISTICS · ANGULAR · FLUTTER',
  'GOCH, GERMANY · EN / DE / AR',
];

/** Each line of the hero copy leaves on its own path and depth once you start scrolling. */
const leave = (to: Pose, start = 0.3, end = 0.78) => (p: number) => flow(p, 0, 0, start, end, {}, {}, { ...to, o: 0 });

/**
 * The original orbital hero as a pinned stage: the name and the capability tiles live inside the
 * Three.js hero chamber; the copy, actions and links stay in the original classes as HTML layers.
 */
export const Hero3D: React.FC<Props> = ({ locale, profile, onNavigate, nameRef, hover, portrait, assetBase, fallbackAvatar }) => {
  const copy = PORTFOLIO_COPY[locale];
  const name = getLocalizedText(profile, 'name', locale, 'Sami Kazah');
  const title = getLocalizedText(profile, 'title', locale, 'Software & Full-Stack Engineer');
  const lead = getLocalizedList(profile, 'bio', locale)[0] || '';
  const email = profile.email || '';

  return (
    <Stage id="hero" index={0} length={1.9} flightIn={false} className="sk27-hero">
      <div className="sk27-hero-center">
        <Layer depth={0.6} pose={leave({ s: 1.8, z: 260, y: -6 }, 0.18, 0.6)} className="sk27-hero-avatar">
          <PopOutAvatar layers={portrait} assetBase={assetBase} fallbackSrc={fallbackAvatar} alt={name} />
        </Layer>
        <h1 ref={nameRef} className="sk-hero-name sk27-hero-name">
          {name}
        </h1>
        <div className="sk27-hero-copy">
          <Layer depth={0.8} pose={leave({ x: -34, z: -420, ry: 24 })} className="sk27-hero-line">
            <p className="sk-hero-role">
              <span className="sk-brand-highlight">{title}</span>
            </p>
          </Layer>
          <Layer depth={1} pose={leave({ x: 38, z: 180, ry: -18 }, 0.26, 0.74)} className="sk27-hero-line">
            <p className="sk-hero-subtitle">{lead}</p>
          </Layer>
          <Layer depth={1.3} pose={leave({ y: 40, z: 320, rx: -30 }, 0.22, 0.7)} className="sk27-hero-line">
            <div className="sk-hero-actions">
              <button type="button" className="sk-btn sk-btn-primary" onClick={() => onNavigate('projects')}>
                <Layers size={15} />
                <span>{copy.hero.viewWork}</span>
              </button>
              <button type="button" className="sk-btn sk-btn-outline" onClick={() => onNavigate('contact')}>
                <Mail size={15} />
                <span>{copy.hero.contactMe}</span>
              </button>
              {profile.cvUrl && (
                <a href={profile.cvUrl} target="_blank" rel="noopener noreferrer" className="sk-btn sk-btn-outline">
                  <FileText size={15} />
                  <span>{copy.hero.resume}</span>
                </a>
              )}
            </div>
          </Layer>
          <Layer depth={1.1} pose={leave({ x: -46, y: 12, z: 120 }, 0.2, 0.66)} className="sk27-hero-line">
            <div className="sk-hero-direct-links">
              <a href={`mailto:${email}`} className="sk-inline-link">
                <Mail size={13} />
                <span>{email}</span>
              </a>
              {profile.socialLinks?.github && (
                <>
                  <span className="sk-dot-sep" aria-hidden="true">·</span>
                  <a href={profile.socialLinks.github} target="_blank" rel="noopener noreferrer" className="sk-inline-link">
                    <Github size={13} />
                    <span>GitHub</span>
                  </a>
                </>
              )}
              {profile.socialLinks?.linkedin && (
                <>
                  <span className="sk-dot-sep" aria-hidden="true">·</span>
                  <a href={profile.socialLinks.linkedin} target="_blank" rel="noopener noreferrer" className="sk-inline-link">
                    <Linkedin size={13} />
                    <span>LinkedIn</span>
                  </a>
                </>
              )}
              <span className="sk-dot-sep" aria-hidden="true">·</span>
              <a href="https://shelforia.de/" target="_blank" rel="noopener noreferrer" className="sk-inline-link">
                <span>{copy.hero.flagship}</span>
                <ArrowDownRight size={13} />
              </a>
            </div>
          </Layer>
          <Layer depth={0.5} pose={leave({ x: 30, z: -600 }, 0.16, 0.6)} className="sk27-hero-line">
            <div className="sk-hero-meta-strip">
              <span>{copy.hero.workingAt}</span>
              {(profile.languages || []).map((lang) => (
                <span key={lang.name}>
                  {getLocalizedText(lang, 'name', locale, lang.name)} {lang.proficiency}
                </span>
              ))}
            </div>
          </Layer>
        </div>
      </div>

      <div className={`sk-orbit-hud sk27-orbit-hud ${hover ? 'is-visible' : ''}`} role="status" aria-live="polite">
        {hover && (
          <>
            <span className="sk-orbit-hud-dot" style={{ background: hover.accent }} />
            <span className="sk-orbit-hud-index">{hover.code}</span>
            <strong>{hover.label}</strong>
            <span className="sk-orbit-hud-sep">·</span>
            <span className="sk-orbit-hud-hint">{hover.detail}</span>
          </>
        )}
      </div>

      <Layer depth={0.4} pose={leave({ y: 12 }, 0.1, 0.4)} className="sk27-hero-marquee">
        <div className="sk-marquee" dir="ltr" aria-label="Core expertise">
          <div className="sk-marquee-track">
            {[...TICKER, ...TICKER].map((label, idx) => (
              <span key={idx} className="sk-marquee-item">
                <span className="sk-marquee-diamond" aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </Layer>
    </Stage>
  );
};
