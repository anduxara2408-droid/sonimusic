import React from 'react';
import { Music2 } from 'lucide-react';
import { mediaUrl } from '../lib/api';

// Pochette vivante : quand la musique joue, la pochette respire, un halo de sa couleur pulse,
// un disque vinyle glisse derrière et tourne, des anneaux s'étendent et de petites barres dansent.
// Les barres sont décoratives : elles ne suivent pas exactement le son. Tout s'arrête si l'appareil demande moins d'animations.
const AnimatedCover = ({ src, alt = '', playing = false, className = '', eq = true }) => {
  const url = src ? mediaUrl(src) : '';
  return (
    <div className={`sm-cover ${playing ? 'is-playing' : ''} ${className}`}>
      {url && <span className="sm-cover-halo" aria-hidden="true" style={{ backgroundImage: `url(${url})` }} />}
      <span className="sm-cover-ring" aria-hidden="true" />
      <span className="sm-cover-ring" aria-hidden="true" />
      <div className="sm-cover-vinyl" aria-hidden="true">
        <div className="sm-cover-label">{url && <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />}</div>
      </div>
      <div className="sm-cover-art bg-gradient-to-br from-amber-500/30 via-orange-600/20 to-fuchsia-700/30">
        {url ? (
          <img src={url} alt={alt} className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        ) : (
          <Music2 className="absolute inset-0 m-auto h-1/3 w-1/3 text-white/40" />
        )}
        <span className="sm-cover-sheen" aria-hidden="true" />
        {eq && <span className="sm-eq" aria-hidden="true"><i /><i /><i /><i /><i /></span>}
      </div>
    </div>
  );
};

export const Wave = ({ on = false, bars = 28 }) => (
  <div className={`sm-wave ${on ? 'is-on' : ''}`} aria-hidden="true">
    {Array.from({ length: bars }, (_, i) => (
      <i key={i} style={{ animationDelay: `${-((i * 137) % 900)}ms`, animationDuration: `${700 + ((i * 53) % 700)}ms` }} />
    ))}
  </div>
);

export default AnimatedCover;
