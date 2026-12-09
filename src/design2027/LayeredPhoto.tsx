import React from 'react';

/** One of your own photos split by Nano Banana 3 into a person-free plate and a person cut-out. */
export interface PhotoLayers {
  id: string;
  title: string;
  /** Original photo path, e.g. /assets/images/sami.jpg */
  src: string;
  aspect: number;
  files: { plate: string; subject: string };
}

/**
 * The original hero avatar (gradient ring, round frame) as two layers: the background plate stays
 * inside the circle while your cut-out (original photo pixels) breaks out over its top edge.
 */
export const PopOutAvatar: React.FC<{ layers?: PhotoLayers; assetBase: string; fallbackSrc: string; alt: string }> = ({
  layers,
  assetBase,
  fallbackSrc,
  alt,
}) => {
  if (!layers) {
    return (
      <div className="sk-hero-avatar-frame">
        <img src={fallbackSrc} alt={alt} className="sk-hero-avatar" />
      </div>
    );
  }
  return (
    <div className="sk27-popout" aria-label={alt} role="img">
      <div className="sk-hero-avatar-frame sk27-popout-frame">
        <img src={assetBase + layers.files.plate} alt="" className="sk-hero-avatar sk27-popout-plate" aria-hidden="true" />
      </div>
      <img src={assetBase + layers.files.subject} alt="" className="sk27-popout-subject" aria-hidden="true" />
    </div>
  );
};

/**
 * A 2.5D photograph: the person-free plate (pushed back, softly defocused), a light haze, and you
 * (original pixels) in front. Pointer position arrives as --px / --py on the stage.
 */
export const LayeredCard: React.FC<{ layers?: PhotoLayers; assetBase: string; fallbackSrc: string; title: string; focus?: string }> = ({
  layers,
  assetBase,
  fallbackSrc,
  title,
  focus = '50% 50%',
}) => (
  <figure className="sk27-lcard" style={{ '--focus': focus } as React.CSSProperties}>
    {layers ? (
      <>
        <img className="sk27-lcard-plate" src={assetBase + layers.files.plate} alt="" aria-hidden="true" loading="lazy" />
        <span className="sk27-lcard-haze" aria-hidden="true" />
        <img className="sk27-lcard-subject" src={assetBase + layers.files.subject} alt={title} loading="lazy" />
      </>
    ) : (
      <img className="sk27-lcard-flat" src={fallbackSrc} alt={title} loading="lazy" />
    )}
    <figcaption>{title}</figcaption>
  </figure>
);
