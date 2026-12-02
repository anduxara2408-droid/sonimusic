import React from 'react';
import { Music2 } from 'lucide-react';
import { mediaUrl } from '../lib/api';

export const Cover = ({ src, alt, className = '' }) => (
  <div className={`relative overflow-hidden bg-gradient-to-br from-amber-500/30 via-orange-600/20 to-fuchsia-700/30 ${className}`}>
    {src ? (
      <img src={mediaUrl(src)} alt={alt} loading="lazy" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
    ) : null}
    {!src && <Music2 className="absolute inset-0 m-auto h-1/3 w-1/3 text-white/40" />}
  </div>
);
