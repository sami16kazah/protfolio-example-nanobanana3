import React from 'react';
import { ContactSection } from '../../components/ContactSection';
import { DEFAULT_PROFILE, DEFAULT_SITE_SETTINGS, PORTFOLIO_COPY, type Locale } from '../../data/portfolioData';
import { flow } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

/** Where navigation lands: the form is in place. */
export const FORM_PROGRESS = 0.6;

/** The original contact section as the final scene: it lands in depth, then holds perfectly still for typing. */
export const ContactStage: React.FC<{ locale: Locale }> = ({ locale }) => (
  <Stage id="contact-stage" index={7} length={2.4} flightOut={false} unpinMobile className="sk27-ct">
    {/* The ground station gets a moment to itself, with the one line that matters. */}
    <Layer depth={0.7} className="ct-hello" pose={(p, c) => flow(p, 0.02, 0.15, 0.32, 0.46, { x: c.dirIn * 34, z: -420, o: 0 }, {}, { y: -22, z: -320, o: 0 })}>
      <span className="sk-micro-label">{PORTFOLIO_COPY[locale].sections.contact.meta}</span>
      <a href={`mailto:${DEFAULT_PROFILE.email}`}>{DEFAULT_PROFILE.email}</a>
    </Layer>
    <Layer depth={0} className="ct-form" pose={(p, c) => (c.mobile ? {} : flow(p, 0.34, 0.52, 2, 3, { x: c.dirIn * 30, y: 10, z: -620, ry: c.dirIn * -18, o: 0 }, {}, {}))}>
      <ContactSection locale={locale} profile={DEFAULT_PROFILE} siteSettings={DEFAULT_SITE_SETTINGS} />
    </Layer>
  </Stage>
);
