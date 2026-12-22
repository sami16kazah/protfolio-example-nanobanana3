import React from 'react';
import { ContactSection } from '../../components/ContactSection';
import { DEFAULT_PROFILE, DEFAULT_SITE_SETTINGS, type Locale } from '../../data/portfolioData';
import { enter } from '../stage/director';
import { Layer, Stage } from '../stage/Stage';

/** Where navigation lands: the camera is back in orbit and the form is in place. */
export const FORM_PROGRESS = 0.8;

/** The way home: the camera pulls back through every picture to orbit, where the sun has come up. */
export const ContactStage: React.FC<{ locale: Locale }> = ({ locale }) => (
  <Stage id="contact-stage" index={7} picture={0} length={2.7} flightIn={0.62} flightOut={1} drift={0.02} unpinMobile className="ct">
    <Layer depth={0} className="ct-form" pose={(p, c) => (c.mobile ? {} : enter(p, 0.58, 0.14, { y: 5 }))}>
      <ContactSection locale={locale} profile={DEFAULT_PROFILE} siteSettings={DEFAULT_SITE_SETTINGS} />
    </Layer>
  </Stage>
);
