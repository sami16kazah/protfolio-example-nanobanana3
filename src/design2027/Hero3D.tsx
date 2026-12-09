import React from 'react';
import { ArrowDownRight, FileText, Github, Layers, Linkedin, Mail } from 'lucide-react';
import { PORTFOLIO_COPY, getLocalizedList, getLocalizedText, type Locale, type ProfileData } from '../data/portfolioData';
import type { OrbitHover } from './engine/DepthWorld';
import { PopOutAvatar, type PhotoLayers } from './LayeredPhoto';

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

/**
 * The original orbital hero, re-staged in depth: the name and the capability tiles live inside the
 * Three.js hero chamber (between Nano Banana 3 layers); this component keeps the copy, actions and
 * links in the original classes, and reserves the name's place in the layout.
 */
export const Hero3D: React.FC<Props> = ({ locale, profile, onNavigate, nameRef, hover, portrait, assetBase, fallbackAvatar }) => {
  const copy = PORTFOLIO_COPY[locale];
  const name = getLocalizedText(profile, 'name', locale, 'Sami Kazah');
  const title = getLocalizedText(profile, 'title', locale, 'Software & Full-Stack Engineer');
  const lead = getLocalizedList(profile, 'bio', locale)[0] || '';
  const email = profile.email || '';

  return (
    <section id="hero" className="sk-hero-section sk27-hero">
      <div className="sk-hero-stage sk27-hero-stage">
        <div className="sk-hero-center sk27-hero-center">
          <PopOutAvatar layers={portrait} assetBase={assetBase} fallbackSrc={fallbackAvatar} alt={name} />
          <h1 ref={nameRef} className="sk-hero-name sk27-hero-name">
            {name}
          </h1>
          <div className="sk27-hero-copy">
          <p className="sk-hero-role">
            <span className="sk-brand-highlight">{title}</span>
          </p>
          <p className="sk-hero-subtitle">{lead}</p>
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
          <div className="sk-hero-meta-strip">
            <span>{copy.hero.workingAt}</span>
            {(profile.languages || []).map((lang) => (
              <span key={lang.name}>
                {getLocalizedText(lang, 'name', locale, lang.name)} {lang.proficiency}
              </span>
            ))}
          </div>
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
      </div>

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
    </section>
  );
};
