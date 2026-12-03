import React, { useEffect, useState } from 'react';
import api from '../lib/api';
import { SOCIAL_NETWORKS } from '../lib/socials';

const ORDER = ['facebook', 'instagram', 'tiktok', 'youtube', 'x'];

// Comptes officiels de SONIMUSIC : n'affiche que les réseaux dont le lien est renseigné dans l'administration.
export default function BrandSocials({ className = '' }) {
  const [links, setLinks] = useState([]);
  useEffect(() => {
    let alive = true;
    api.get('/api/social').then(({ data }) => { if (alive && Array.isArray(data)) setLinks(data); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const list = ORDER.map((k) => links.find((l) => l.key === k)).filter(Boolean);
  if (!list.length) return null;
  return (
    <ul className={`flex flex-wrap items-center gap-2 ${className}`} aria-label="SONIMUSIC sur les réseaux sociaux">
      {list.map((l) => {
        const meta = SOCIAL_NETWORKS.find((n) => n.key === l.key);
        return (
          <li key={l.key}>
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer me"
              aria-label={`SONIMUSIC sur ${l.label}`}
              title={l.label}
              className={`flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-xs font-extrabold text-white transition hover:scale-105 ${meta?.color || 'bg-white/10'}`}
            >
              {meta?.short || l.label.slice(0, 2)}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
