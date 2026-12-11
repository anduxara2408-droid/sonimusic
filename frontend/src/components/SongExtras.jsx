import React, { useEffect, useState } from 'react';
import { Loader } from 'lucide-react';
import { isOffline, offlineSupported, removeOffline, saveOffline } from '../lib/offline';
import LyricsPanel from './lyrics/LyricsPanel';
import { CheckIcon, DownloadIcon, LyricsIcon } from './Glyphs';

// Bouton « Écouter sans connexion » (titres gratuits seulement).
export const OfflineButton = ({ song }) => {
  const [saved, setSaved] = useState(() => isOffline(song.id));
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState('');
  useEffect(() => { setSaved(isOffline(song.id)); setErr(''); }, [song.id]);
  if (song.isForSale || !offlineSupported() || !String(song.audioFile || '').includes('/api/stream/')) return null;
  const click = async () => {
    setErr('');
    if (saved) { await removeOffline(song.id); setSaved(false); return; }
    setBusy(true); setPct(0);
    try { await saveOffline(song, setPct); setSaved(true); } catch (e) { setErr(e.message || 'Enregistrement impossible'); }
    setBusy(false);
  };
  return (
    <div>
      <button type="button" onClick={click} disabled={busy} title={saved ? 'Retirer de mon téléphone' : 'Écouter sans connexion'}
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${saved ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-white/15 text-gray-200 hover:bg-white/10'}`}>
        {busy ? <Loader className="h-4 w-4 animate-spin" /> : saved ? <CheckIcon /> : <DownloadIcon />}
        {busy ? `${Math.round(pct * 100)} %` : saved ? 'Enregistré sur le téléphone' : 'Écouter sans connexion'}
      </button>
      {err && <p className="mt-1 text-xs text-red-300">{err}</p>}
    </div>
  );
};

// Paroles (page du titre) : défilantes si synchronisées ; ajout / modification par l'artiste du titre.
export const Lyrics = ({ song }) => (
  <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
    <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-white"><LyricsIcon className="text-amber-400" /> Paroles</h2>
    <LyricsPanel song={song} />
  </section>
);
