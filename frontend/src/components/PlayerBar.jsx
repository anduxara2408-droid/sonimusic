import React, { useState, useEffect } from 'react';
import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { artistNameOf, formatDuration } from '../lib/api';
import { Cover } from './SongItems';
import { LikeButton, ShareButton } from './SongActions';
import FullPlayer from './FullPlayer';

// Minuterie de sommeil : menu qui s'ouvre vers le haut.
export const SleepButton = ({ sleepEnd, setSleepTimer, sheet = false }) => {
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!sleepEnd) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, [sleepEnd]);
  const left = sleepEnd ? Math.max(1, Math.ceil((sleepEnd - Date.now()) / 60000)) : 0;
  const pick = (m) => { setSleepTimer(m); setOpen(false); };
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className={`flex items-center gap-1 ${sleepEnd ? 'text-green-400' : 'text-gray-400 hover:text-white'}`} aria-label="Minuterie de sommeil" title="Minuterie de sommeil">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
        {sleepEnd ? <span className="text-[11px] font-semibold tabular-nums">{left} min</span> : null}
      </button>
      {open && (
        <>
          <div className={`fixed inset-0 ${sheet ? 'z-50 bg-black/50' : 'z-40'}`} onClick={() => setOpen(false)} />
          <div className={sheet
            ? 'fixed inset-x-0 bottom-0 z-50 overflow-hidden rounded-t-2xl border border-white/10 bg-[#1a1a1c] pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 text-base text-white shadow-2xl'
            : 'absolute bottom-full right-0 z-50 mb-3 w-48 overflow-hidden rounded-xl border border-white/10 bg-[#1a1a1c] py-1 text-sm text-white shadow-xl'}>
            <p className="px-4 py-2 text-xs text-gray-400">Arrêter la musique dans</p>
            {[15, 30, 45, 60, 90].map((m) => (
              <button key={m} onClick={() => pick(m)} className="block w-full px-4 py-2 text-left hover:bg-white/10">{m} minutes</button>
            ))}
            {sleepEnd && <button onClick={() => pick(0)} className="block w-full border-t border-white/10 px-4 py-2 text-left text-red-400 hover:bg-white/10">Désactiver</button>}
          </div>
        </>
      )}
    </div>
  );
};

// Lecteur fixe en bas de l'écran (au-dessus des onglets sur téléphone).
const PlayerBar = () => {
  const { current, isPlaying, progress, duration, volume, shuffle, repeat, toggle, next, prev, seek, setVolume, toggleShuffle, cycleRepeat, sleepEnd, setSleepTimer } = usePlayer();
  const [full, setFull] = useState(false);
  if (!current) return null;
  const pct = duration ? (progress / duration) * 100 : 0;

  return (
    <div className="fixed inset-x-0 bottom-[60px] z-40 border-t border-white/10 bg-[#111]/95 backdrop-blur md:bottom-0">
      <input
        type="range"
        min={0}
        max={duration || 0}
        step={0.5}
        value={progress}
        onChange={(e) => seek(Number(e.target.value))}
        className="player-range absolute -top-1.5 left-0 right-0 w-full"
        style={{ '--pct': `${pct}%` }}
        aria-label="Progression"
      />
      <div className="mx-auto flex max-w-screen-2xl items-center gap-3 px-3 py-2 md:px-6">
        <button type="button" onClick={() => setFull(true)} className="flex min-w-0 flex-1 items-center gap-2 text-left sm:gap-3" aria-label="Ouvrir le lecteur et les paroles">
          <Cover src={current.coverArt || current.artist?.profilePic} alt={current.title} className="h-11 w-11 flex-shrink-0 rounded-md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{current.title}</p>
            <p className="truncate text-xs text-gray-400">{artistNameOf(current)}</p>
          </div>
        </button>

        <div className="flex flex-shrink-0 items-center gap-2.5 sm:gap-4">
          <button onClick={toggleShuffle} className={`${shuffle ? 'text-green-400' : 'text-gray-400 hover:text-white'}`} aria-label="Lecture aléatoire" aria-pressed={shuffle} title="Aléatoire"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" /></svg></button>
          <button onClick={prev} className="text-gray-300 hover:text-white" aria-label="Précédent"><SkipBack className="h-5 w-5" fill="currentColor" /></button>
          <button onClick={toggle} className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black hover:scale-105" aria-label={isPlaying ? 'Pause' : 'Lecture'}>
            {isPlaying ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
          </button>
          <button onClick={next} className="text-gray-300 hover:text-white" aria-label="Suivant"><SkipForward className="h-5 w-5" fill="currentColor" /></button>
          <button onClick={cycleRepeat} className={`relative ${repeat !== 'off' ? 'text-green-400' : 'text-gray-400 hover:text-white'}`} aria-label={repeat === 'one' ? 'Répéter ce morceau' : repeat === 'all' ? 'Répéter tout' : 'Répétition désactivée'} title="Répéter"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3" /></svg>{repeat === 'one' && <span className="absolute -right-1 -top-1 text-[9px] font-bold leading-none">1</span>}</button>
        </div>

        <div className="hidden flex-1 items-center justify-end gap-4 md:flex">
          <span className="text-xs tabular-nums text-gray-500">{formatDuration(progress)} / {formatDuration(duration)}</span>
          <button type="button" onClick={() => setFull(true)} className="rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-gray-200 hover:bg-white/10">Paroles</button>
          <SleepButton sleepEnd={sleepEnd} setSleepTimer={setSleepTimer} />
          <LikeButton songId={current.id} />
          <ShareButton song={current} />
          <button onClick={() => setVolume(volume > 0 ? 0 : 0.8)} className="text-gray-400 hover:text-white" aria-label="Volume">
            {volume > 0 ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-24 accent-amber-500" aria-label="Volume" />
        </div>
        <div className="flex items-center gap-2.5 md:hidden"><SleepButton sleepEnd={sleepEnd} setSleepTimer={setSleepTimer} /><LikeButton songId={current.id} /></div>
      </div>
      {full && <FullPlayer onClose={() => setFull(false)} />}
    </div>
  );
};

export default PlayerBar;
