import React from 'react';
import { ArrowDown, ArrowDownRight, Github, Layers, Linkedin, Mail } from 'lucide-react';
import { PORTFOLIO_COPY, getLocalizedList, getLocalizedText, type Locale, type ProfileData } from '../../data/portfolioData';
import type { OrbitHover } from '../engine/Journey';
import { LABELS } from '../i18n';
import { PopOutAvatar, type PhotoLayers } from '../LayeredPhoto';
import { Callout, Layer, Stage } from '../stage/Stage';

interface Props {
  locale: Locale;
  profile: ProfileData;
  onNavigate: (id: string) => void;
  hover: OrbitHover | null;
  portrait?: PhotoLayers;
  assetBase: string;
  fallbackAvatar: string;
}

/** Orbit, minutes before sunrise. The name is drawn by the engine, standing behind the planet. */
export const HeroStage: React.FC<Props> = ({ locale, profile, onNavigate, hover, portrait, assetBase, fallbackAvatar }) => {
  const copy = PORTFOLIO_COPY[locale];
  const l = LABELS[locale];
  const name = getLocalizedText(profile, 'name', locale, 'Sami Kazah');
  const title = getLocalizedText(profile, 'title', locale, 'Software & Full-Stack Engineer');
  const lead = getLocalizedList(profile, 'bio', locale)[0] || '';

  return (
    <>
      <Stage id="hero" index={0} picture={0} length={1.7} flightIn={0} flightOut={0.42} drift={0.05} className="h">
        <h1 className="h-name">{name}</h1>
        <Layer depth={0.7} pose={() => ({})} className="h-copy">
          <div className="h-who h-line">
            <PopOutAvatar layers={portrait} assetBase={assetBase} fallbackSrc={fallbackAvatar} alt={name} />
            <div>
              <p className="h-role">
                <span className="sk-brand-highlight">{title}</span>
              </p>
              <p className="h-at">{copy.hero.workingAt}</p>
            </div>
          </div>
          <p className="h-lead h-line">{lead}</p>
          <div className="h-actions h-line">
            <button type="button" className="sk-btn sk-btn-primary" onClick={() => onNavigate('projects')}>
              <Layers size={15} />
              <span>{copy.hero.viewWork}</span>
            </button>
            <button type="button" className="sk-btn sk-btn-outline" onClick={() => onNavigate('contact')}>
              <Mail size={15} />
              <span>{copy.hero.contactMe}</span>
            </button>
          </div>
          <div className="h-links h-line">
            <a href={`mailto:${profile.email}`} className="sk-inline-link">
              <Mail size={13} />
              <span>{profile.email}</span>
            </a>
            {profile.socialLinks?.github && (
              <a href={profile.socialLinks.github} target="_blank" rel="noopener noreferrer" className="sk-inline-link">
                <Github size={13} />
                <span>GitHub</span>
              </a>
            )}
            {profile.socialLinks?.linkedin && (
              <a href={profile.socialLinks.linkedin} target="_blank" rel="noopener noreferrer" className="sk-inline-link">
                <Linkedin size={13} />
                <span>LinkedIn</span>
              </a>
            )}
            <a href="https://shelforia.de/" target="_blank" rel="noopener noreferrer" className="sk-inline-link">
              <span>{copy.hero.flagship}</span>
              <ArrowDownRight size={13} />
            </a>
          </div>
        </Layer>

        <div className={`sk-orbit-hud h-hud ${hover ? 'is-visible' : ''}`} role="status" aria-live="polite">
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
      </Stage>
      <Callout picture={0} x={0.6} y={0.63} className="h-target">
        <button type="button" onClick={() => onNavigate('experience')}>
          <i aria-hidden="true" />
          <span>
            <strong>{l.frankfurt}</strong>
            <small>
              {l.dive} <ArrowDown size={11} />
            </small>
          </span>
        </button>
      </Callout>
    </>
  );
};
