import React from 'react';
import { Link } from 'react-router-dom';
import { Disc3, Pause, Play } from 'lucide-react';
import { mediaUrl } from '../../lib/api';
import { useBeatAudio } from './useBeatAudio';

export const TIER_NAME = { FREE: 'Gratuit', BASIC: 'Basic', PREMIUM: 'Premium', UNLIMITED: 'Illimitée', EXCLUSIVE: 'Exclusive' };
export const mru = (n) => `${Number(n || 0).toLocaleString('fr-FR')} MRU`;

export const PlayBtn = ({ id, size = 'h-12 w-12' }) => {
  const { playingId, toggle } = useBeatAudio();
  const on = playingId === id;
  return (
    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(id); }} aria-label={on ? 'Pause' : 'Écouter'}
      className={`flex ${size} flex-shrink-0 items-center justify-center rounded-full bg-amber-500 text-black shadow-lg hover:bg-amber-400`}>
      {on ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
    </button>
  );
};

export const PriceTag = ({ b }) => {
  const paid = b.priceFrom != null;
  if (b.free && !paid) return <span className="flex flex-col items-end gap-0.5"><span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">Gratuit</span><span className="text-[10px] text-gray-400">{b.freeDistribution ? 'Spotify permis' : 'YouTube seulement'}</span></span>;
  if (!paid) return null;
  return (
    <span className="flex flex-col items-end gap-0.5">
      {b.free && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">Gratuit + payant</span>}
      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">dès {mru(b.priceFrom)}</span>
    </span>
  );
};

const BeatCard = ({ b }) => (
  <Link to={`/beat/${b.id}`} className="group flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 transition hover:border-white/25 hover:bg-white/[0.06]">
    <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-amber-600/30 to-fuchsia-700/30 sm:h-20 sm:w-20">
      {b.cover ? <img src={mediaUrl(b.cover)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Disc3 className="absolute inset-0 m-auto h-8 w-8 text-white/60" />}
    </div>
    <div className="min-w-0 flex-1">
      <p className="truncate font-semibold text-white">{b.title}</p>
      <p className="truncate text-xs text-gray-400">Prod. {b.beatmakerName}</p>
      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-400">
        <span className="rounded bg-white/10 px-1.5 py-0.5 font-semibold text-gray-200">{b.genre}</span>
        {b.bpm && <span>{b.bpm} BPM</span>}
        {b.musicKey && <span>{b.musicKey}</span>}
      </p>
    </div>
    <div className="flex flex-col items-end gap-2">
      <PriceTag b={b} />
      <PlayBtn id={b.id} size="h-10 w-10" />
    </div>
  </Link>
);

export default BeatCard;
