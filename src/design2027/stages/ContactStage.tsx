import React from 'react';
import { ContactSection } from '../../components/ContactSection';
import { DEFAULT_PROFILE, DEFAULT_SITE_SETTINGS, type Locale } from '../../data/portfolioData';
import { flow, lerp } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

/** The original contact section as the final scene: it lands in depth, then holds perfectly still for typing. */
export const ContactStage: React.FC<{ locale: Locale }> = ({ locale }) => (
  <Stage id="contact-stage" index={6} length={1.7} flightOut={false} unpinMobile className="sk27-ct">
    <Layer depth={0.25} className="ct-far" pose={(p, c) => ({ ...flow(p, 0, 0.16, 1, 1, { x: c.dirIn * 30, o: 0 }, {}, {}), z: -650, y: lerp(4, -6, p) })}>
      {DEFAULT_PROFILE.email}
    </Layer>
    <Layer depth={0} className="ct-form" pose={(p, c) => flow(p, 0.02, 0.18, 1, 1, { x: c.dirIn * 36, z: -480, ry: c.dirIn * -14, o: 0 }, {}, {})}>
      <ContactSection locale={locale} profile={DEFAULT_PROFILE} siteSettings={DEFAULT_SITE_SETTINGS} />
    </Layer>
  </Stage>
);
