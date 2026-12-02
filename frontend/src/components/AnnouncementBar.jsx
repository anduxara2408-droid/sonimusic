import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import api from '../lib/api';

const KEY = 'sonimusic_ann_closed';
const TONE = { INFO: 'bg-sky-600', PROMO: 'bg-amber-500 text-black', WARNING: 'bg-red-600' };
const readClosed = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

// Bandeau d'annonce publié depuis l'administration. Le visiteur peut le fermer.
export default function AnnouncementBar() {
  const [a, setA] = useState(null);
  useEffect(() => {
    api.get('/api/announcements').then(({ data }) => {
      const closed = readClosed();
      setA((data || []).find((x) => x.kind === 'BANNER' && !closed.includes(x.id)) || null);
    }).catch(() => {});
  }, []);
  if (!a) return null;
  const close = () => {
    try { localStorage.setItem(KEY, JSON.stringify([...readClosed(), a.id].slice(-30))); } catch { /* stockage indisponible */ }
    setA(null);
  };
  const external = a.linkUrl && /^https?:\/\//.test(a.linkUrl);
  return (
    <div className={`relative z-50 flex items-center justify-center gap-3 px-10 py-2 text-center text-sm font-semibold text-white ${TONE[a.level] || TONE.INFO}`}>
      <span>{a.title}</span>
      {a.linkUrl && (external
        ? <a href={a.linkUrl} target="_blank" rel="noopener noreferrer" className="underline">{a.linkLabel || 'En savoir plus'}</a>
        : <Link to={a.linkUrl} className="underline">{a.linkLabel || 'En savoir plus'}</Link>)}
      <button type="button" onClick={close} aria-label="Fermer" className="absolute right-3 top-1/2 -translate-y-1/2 opacity-80 hover:opacity-100"><X className="h-4 w-4" /></button>
    </div>
  );
}
