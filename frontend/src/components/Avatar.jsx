import React, { useState } from 'react';
import { mediaUrl } from '../lib/api';

// Photo de profil avec repli sur les initiales.
// Une seule tentative de chargement : si l'image échoue, on affiche les initiales
// (pas d'échange d'image en boucle, donc pas de « tremblement »).
const palette = ['bg-amber-600', 'bg-emerald-600', 'bg-sky-600', 'bg-rose-600', 'bg-violet-600', 'bg-orange-600'];

export const initialsOf = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
};

const Avatar = ({ src, name, size = 40, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const url = src && !failed ? (mediaUrl ? mediaUrl(src) : src) : null;
  const color = palette[[...String(name || '')].reduce((n, c) => n + c.charCodeAt(0), 0) % palette.length];
  const style = { width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.38)) };
  if (url) {
    return <img src={url} alt={name || ''} style={style} loading="lazy" onError={() => setFailed(true)} className={`flex-shrink-0 rounded-full bg-white/10 object-cover ${className}`} />;
  }
  return (
    <span style={style} aria-label={name || ''} className={`flex flex-shrink-0 select-none items-center justify-center rounded-full font-bold text-white ${color} ${className}`}>
      {initialsOf(name)}
    </span>
  );
};

export default Avatar;
