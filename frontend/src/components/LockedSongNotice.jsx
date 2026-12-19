import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, X } from 'lucide-react';

// Message quand on touche un titre à vendre dont l'artiste n'offre aucune écoute avant l'achat.
export default function LockedSongNotice() {
  const [song, setSong] = useState(null);
  useEffect(() => {
    let t;
    const on = (e) => { setSong(e.detail); clearTimeout(t); t = setTimeout(() => setSong(null), 7000); };
    window.addEventListener('dm-locked-song', on);
    return () => { window.removeEventListener('dm-locked-song', on); clearTimeout(t); };
  }, []);
  if (!song) return null;
  const to = song.releaseId ? `/release/${song.releaseId}` : `/song/${song.id}`;
  return (
    <div role="status" className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-amber-500/40 bg-[#1a1710] p-4 shadow-xl md:bottom-6">
      <Lock className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-400" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm text-gray-200">
        <b className="text-white">{song.title ? `« ${song.title} »` : 'Ce titre'}</b> n’a pas d’extrait : l’artiste réserve l’écoute aux acheteurs.{' '}
        <Link to={to} onClick={() => setSong(null)} className="font-semibold text-amber-400 underline">Voir la sortie</Link>
      </p>
      <button type="button" onClick={() => setSong(null)} aria-label="Fermer" className="flex-shrink-0 text-gray-400 hover:text-white"><X className="h-4 w-4" /></button>
    </div>
  );
}
