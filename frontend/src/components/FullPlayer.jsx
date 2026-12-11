import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { artistNameOf, formatDuration, mediaUrl } from '../lib/api';
import { Cover } from './Cover';
import { LikeButton, ShareButton } from './SongActions';
import { SleepButton } from './PlayerBar';
import LyricsPanel from './lyrics/LyricsPanel';

const Icon = ({ d, className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

// Lecteur plein écran : grande pochette, commandes, paroles qui défilent avec la voix.
// Téléphone : deux onglets (Écoute / Paroles). Grand écran : pochette à gauche, paroles à droite.
const FullPlayer = ({ onClose }) => {
  const { current, isPlaying, progress, duration, shuffle, repeat, toggle, next, prev, seek, toggleShuffle, cycleRepeat, sleepEnd, setSleepTimer } = usePlayer();
  const [tab, setTab] = useState('play');

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prevOverflow; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  if (!current) return null;
  const pct = duration ? (progress / duration) * 100 : 0;
  const cover = current.coverArt || current.artist?.profilePic;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[#0b0b0d] text-white" role="dialog" aria-label="Lecteur">
      {cover && <img src={mediaUrl(cover)} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-30 blur-3xl" />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-black/50 to-black/90" />

      <div className="relative flex items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Fermer le lecteur"><Icon d="m6 9 6 6 6-6" /></button>
        <div className="flex rounded-full bg-white/10 p-1 text-sm font-semibold md:hidden">
          {[['play', 'Écoute'], ['lyrics', 'Paroles']].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 transition ${tab === k ? 'bg-white text-black' : 'text-gray-200'}`}>{l}</button>
          ))}
        </div>
        <p className="hidden text-sm font-semibold text-gray-300 md:block">En lecture</p>
        <div className="flex h-10 items-center gap-4 pr-1"><LikeButton songId={current.id} /><ShareButton song={current} /></div>
      </div>

      <div className="relative mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col md:flex-row md:items-center md:gap-10 md:px-8">
        <div className={`${tab === 'play' ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col justify-center px-6 md:flex md:max-w-md md:flex-none md:basis-[420px]`}>
          <Cover src={cover} alt={current.title} className="mx-auto aspect-square w-full max-w-[340px] rounded-3xl shadow-2xl shadow-black/60 ring-1 ring-white/10 md:max-w-none" />
          <div className="mt-6">
            <Link to={`/song/${current.id}`} onClick={onClose} className="block truncate text-2xl font-extrabold hover:underline">{current.title}</Link>
            <p className="truncate text-base text-gray-300">{artistNameOf(current)}</p>
          </div>
          <div className="mt-4">
            <input type="range" min={0} max={duration || 0} step={0.5} value={progress} onChange={(e) => seek(Number(e.target.value))}
              className="player-range w-full" style={{ '--pct': `${pct}%` }} aria-label="Progression" />
            <div className="mt-1 flex justify-between text-xs tabular-nums text-gray-400"><span>{formatDuration(progress)}</span><span>{formatDuration(duration)}</span></div>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <button type="button" onClick={toggleShuffle} className={shuffle ? 'text-green-400' : 'text-gray-400 hover:text-white'} aria-label="Lecture aléatoire" aria-pressed={shuffle}><Icon d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" /></button>
            <button type="button" onClick={prev} className="text-white" aria-label="Précédent"><SkipBack className="h-8 w-8" fill="currentColor" /></button>
            <button type="button" onClick={toggle} className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-lg hover:scale-105" aria-label={isPlaying ? 'Pause' : 'Lecture'}>
              {isPlaying ? <Pause className="h-8 w-8" fill="currentColor" /> : <Play className="ml-1 h-8 w-8" fill="currentColor" />}
            </button>
            <button type="button" onClick={next} className="text-white" aria-label="Suivant"><SkipForward className="h-8 w-8" fill="currentColor" /></button>
            <button type="button" onClick={cycleRepeat} className={`relative ${repeat !== 'off' ? 'text-green-400' : 'text-gray-400 hover:text-white'}`} aria-label="Répéter"><Icon d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3" />{repeat === 'one' && <span className="absolute -right-1 -top-1 text-[9px] font-bold">1</span>}</button>
          </div>
          <div className="mt-4 flex items-center justify-center gap-6 pb-2 text-gray-400">
            <SleepButton sheet sleepEnd={sleepEnd} setSleepTimer={setSleepTimer} />
            <button type="button" onClick={() => setTab('lyrics')} className="text-sm font-semibold text-amber-400 md:hidden">Voir les paroles</button>
          </div>
        </div>

        <div className={`${tab === 'lyrics' ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:flex md:h-[78vh] md:px-0`}>
          <LyricsPanel song={current} fill big />
          {tab === 'lyrics' && (
            <div className="mt-3 flex items-center justify-center gap-5 md:hidden">
              <button type="button" onClick={prev} className="text-white" aria-label="Précédent"><SkipBack className="h-6 w-6" fill="currentColor" /></button>
              <button type="button" onClick={toggle} className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black" aria-label={isPlaying ? 'Pause' : 'Lecture'}>
                {isPlaying ? <Pause className="h-6 w-6" fill="currentColor" /> : <Play className="ml-0.5 h-6 w-6" fill="currentColor" />}
              </button>
              <button type="button" onClick={next} className="text-white" aria-label="Suivant"><SkipForward className="h-6 w-6" fill="currentColor" /></button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default FullPlayer;
