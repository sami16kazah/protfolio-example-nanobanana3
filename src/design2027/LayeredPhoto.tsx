import React from 'react';

/** One of your own photos split by Nano Banana 3 into a person-free plate and a person cut-out. */
export interface PhotoLayers {
  id: string;
  title: string;
  /** Original photo path, e.g. /assets/gallery/Img0.jpg */
  src: string;
  aspect: number;
  files: { plate: string; subject: string };
}

/** Where the person sits in each photo, so cover-cropping keeps them in frame. */
const FOCUS: Record<string, string> = {
  portrait: '50% 30%',
  park: '68% 50%',
  canal: '74% 50%',
  pier: '50% 55%',
};

interface Props {
  layers?: PhotoLayers;
  assetBase: string;
  fallbackSrc: string;
  alt: string;
  className?: string;
  /** Front-most card gets pointer parallax; others idle. */
  live?: boolean;
}

/**
 * 2.5D photograph: plate (pushed back, softly defocused) → light haze → you (pulled forward) → glint.
 * Pointer position comes from the delegated tilt hook as --px / --py (-0.5 … 0.5).
 */
export const LayeredPhoto: React.FC<Props> = ({ layers, assetBase, fallbackSrc, alt, className = '', live = false }) => {
  const focus = (layers && FOCUS[layers.id]) || '50% 50%';
  const style = { '--focus': focus } as React.CSSProperties;
  if (!layers) {
    return (
      <div className={`sk27-lphoto is-flat ${className}`} style={style}>
        <img className="sk27-lphoto-plate" src={fallbackSrc} alt={alt} loading="lazy" />
      </div>
    );
  }
  return (
    <div className={`sk27-lphoto ${live ? 'is-live sk27-parallax' : ''} ${className}`} style={style}>
      <img className="sk27-lphoto-plate" src={assetBase + layers.files.plate} alt="" loading="lazy" aria-hidden="true" />
      <div className="sk27-lphoto-haze" aria-hidden="true" />
      <img className="sk27-lphoto-subject" src={assetBase + layers.files.subject} alt={alt} loading="lazy" />
      <div className="sk27-lphoto-glint" aria-hidden="true" />
    </div>
  );
};

/** Avatar where the portrait breaks out of the top of its frame. */
export const PopOutAvatar: React.FC<{ layers?: PhotoLayers; assetBase: string; fallbackSrc: string; alt: string }> = ({
  layers,
  assetBase,
  fallbackSrc,
  alt,
}) => {
  if (!layers) return <img src={fallbackSrc} alt={alt} className="sk27-avatar" loading="lazy" />;
  return (
    <div className="sk27-popout">
      <div className="sk27-popout-frame">
        <img src={assetBase + layers.files.plate} alt="" aria-hidden="true" loading="lazy" />
      </div>
      <img className="sk27-popout-subject" src={assetBase + layers.files.subject} alt={alt} loading="lazy" />
    </div>
  );
};
