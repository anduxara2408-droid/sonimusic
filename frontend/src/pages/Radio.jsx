import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pause, Play, Radio as RadioIcon, Volume2, VolumeX } from 'lucide-react';
import api, { artistNameOf, formatDuration, mediaUrl } from '../lib/api';
import { usePlayer } from '../context/PlayerContext';
import { Cover } from '../components/SongItems';
import AnimatedCover, { Wave } from '../components/AnimatedCover';
import { LikeButton } from '../components/SongActions';

// Radio DANBE MUSIC : le serveur indique le titre en cours et la seconde exacte,
// tout le monde entend donc la même chose au même moment.
const Radio = () => {
  const audioRef = useRef(null);
  const timerRef = useRef(null);
  const onRef = useRef(false);
  const { pause: pausePlayer } = usePlayer();
  const [state, setState] = useState(null);
  const [on, setOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);

  const sync = useCallback(async (play) => {
    try {
      const { data } = await api.get('/api/radio/now');
      setState(data);
      setError('');
      if (!data.live) return;
      const audio = audioRef.current;
      if (play && onRef.current && audio) {
        const src = mediaUrl(data.current.audioFile);
        const changed = !audio.src.endsWith(src);
        if (changed) audio.src = src;
        // Se recale sur la seconde exacte du direct, sans saccade si on y est déjà.
        const seek = () => {
          try { if (changed || audio.ended || Math.abs(audio.currentTime - data.position) > 2) audio.currentTime = data.position; } catch { /* ignoré */ }
        };
        if (audio.readyState >= 1) seek();
        else audio.addEventListener('loadedmetadata', seek, { once: true });
        // La lecture est lancée tout de suite : avec « preload none », le navigateur ne charge le titre suivant qu'à ce moment.
        // (Avant, on attendait le chargement, qui ne venait jamais : il fallait appuyer sur pause puis sur lecture.)
        audio.play().catch((e) => { if (e?.name === 'NotAllowedError') { onRef.current = false; setOn(false); } });
      }
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => sync(onRef.current), Math.max(1000, data.remaining * 1000 + 300));
    } catch {
      setError('La radio est momentanément indisponible. Nouvel essai…');
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => sync(onRef.current), 8000);
    }
  }, []);

  useEffect(() => {
    sync(false);
    const audio = audioRef.current;
    return () => { clearTimeout(timerRef.current); audio?.pause(); };
  }, [sync]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    const onTime = () => setElapsed(audio.currentTime);
    const onEnd = () => sync(onRef.current);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnd);
    return () => { audio.removeEventListener('timeupdate', onTime); audio.removeEventListener('ended', onEnd); };
  }, [sync]);

  useEffect(() => { if (audioRef.current) audioRef.current.volume = volume; }, [volume]);

  const toggle = () => {
    if (on) {
      onRef.current = false;
      audioRef.current?.pause();
      setOn(false);
      return;
    }
    pausePlayer?.();
    onRef.current = true;
    setOn(true);
    // Lancer la lecture tout de suite (exigé par les téléphones), puis se recaler sur le direct.
    const audio = audioRef.current;
    if (audio && state?.current) {
      const src = mediaUrl(state.current.audioFile);
      if (!audio.src.endsWith(src)) audio.src = src;
      audio.play().catch(() => {});
    }
    sync(true);
  };

  const current = state?.current;
  const position = on ? elapsed : (state?.position || 0);
  const pct = current?.duration ? Math.min(100, (position / current.duration) * 100) : 0;
  const cover = current ? (current.coverArt || current.artist?.profilePic) : '';
  // Heure de départ estimée des titres suivants (en minutes à partir de maintenant).
  let wait = state?.remaining || 0;
  const upcoming = (state?.next || []).map((n) => { const at = Math.max(1, Math.round(wait / 60)); wait += Number(n.duration) || 0; return { ...n, at }; });

  return (
    <div className="relative isolate overflow-hidden">
      <audio ref={audioRef} preload="auto" muted={muted} />
      {cover && <img src={mediaUrl(cover)} alt="" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px] w-full scale-125 object-cover opacity-30 blur-3xl" />}
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[680px] bg-gradient-to-b from-fuchsia-900/20 via-[#0d0d0e]/70 to-[#0d0d0e]" />

      <div className="mx-auto w-full max-w-5xl px-4 pb-4 pt-3 sm:px-6 sm:pb-10 sm:pt-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-rose-500 text-black shadow-lg sm:h-12 sm:w-12 sm:rounded-2xl"><RadioIcon className="h-5 w-5 sm:h-6 sm:w-6" /></span>
            <div>
              <h1 className="text-lg font-black leading-tight text-white sm:text-3xl">Radio DANBE MUSIC</h1>
              <p className="hidden text-sm text-gray-400 sm:block">Gratuite, en continu, sans inscription.</p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider ${state?.live ? 'border-red-500/40 bg-red-500/10 text-red-300' : 'border-white/10 text-gray-400'}`}>
            <span className="relative flex h-2.5 w-2.5">
              <span className={`absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75 ${on ? 'animate-ping' : ''}`} />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
            </span>
            En direct
          </span>
        </header>

        {!state ? (
          <div className="mt-8 h-72 animate-pulse rounded-3xl bg-white/5" />
        ) : !state.live ? (
          <p className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center text-gray-300">La radio démarre dès que des titres sont publiés.</p>
        ) : (
          <section className="mt-3 grid grid-cols-1 items-center gap-3 sm:mt-8 sm:gap-8 md:grid-cols-[minmax(0,420px)_1fr]">
            <div className="mx-auto w-[min(80vw,30dvh)] max-w-[420px] md:w-full"><AnimatedCover src={cover} alt={current.title} playing={on} /></div>

            <div className="min-w-0 text-center md:text-left">
              <p className="hidden text-xs font-bold uppercase tracking-widest text-amber-400 sm:block">En ce moment</p>
              <h2 className="break-words text-xl font-black leading-tight text-white sm:mt-2 sm:text-4xl">{current.title}</h2>
              <div className="flex flex-wrap items-center justify-center gap-3 md:justify-start">
                <Link to={current.artist?.id ? `/artist/${current.artist.id}` : '#'} className="text-base font-semibold text-gray-200 hover:underline sm:text-lg">{artistNameOf(current)}</Link>
                <LikeButton songId={current.id} />
              </div>

              <div className="mt-1 sm:mt-5"><Wave on={on} /></div>

              <div className="mt-1 sm:mt-3">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all" style={{ width: `${pct}%` }} /></div>
                <div className="mt-1 flex justify-between text-xs tabular-nums text-gray-400"><span>{formatDuration(position)}</span><span>{formatDuration(current.duration)}</span></div>
              </div>

              <div className="mt-2 flex items-center justify-center gap-5 sm:mt-5 md:justify-start">
                <button onClick={toggle} className="relative flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-amber-600 text-black shadow-2xl shadow-amber-900/40 transition hover:scale-105 active:scale-95" aria-label={on ? 'Arrêter la radio' : 'Écouter la radio'}>
                  {on && <span className="absolute inset-0 animate-ping rounded-full bg-amber-400/40" aria-hidden="true" />}
                  <span className="relative">{on ? <Pause className="h-9 w-9" fill="currentColor" /> : <Play className="ml-1 h-9 w-9" fill="currentColor" />}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button onClick={() => setMuted((m) => !m)} className="text-gray-300 hover:text-white" aria-label={muted ? 'Remettre le son' : 'Couper le son'}>
                    {muted || volume === 0 ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
                  </button>
                  <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={(e) => { setMuted(false); setVolume(Number(e.target.value)); }}
                    className="player-range w-28" style={{ '--pct': `${(muted ? 0 : volume) * 100}%` }} aria-label="Volume" />
                </div>
              </div>
              <p className="mt-3 hidden text-sm text-gray-400 sm:block">{on ? 'Tu écoutes la radio en direct.' : 'Appuie sur le bouton pour écouter.'} Tout le monde entend la même chose au même moment.</p>
            </div>
          </section>
        )}
        {error && <p className="mt-4 text-center text-sm text-amber-300">{error}</p>}

        {upcoming.length > 0 && (
          <section className="mt-3 sm:mt-10">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 sm:text-lg sm:normal-case sm:tracking-normal sm:text-white">Ensuite sur la radio</h3>
            <ol className="no-scrollbar mt-2 flex snap-x gap-2 overflow-x-auto sm:mt-3 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible">
              {upcoming.map((s, i) => (
                <li key={s.id} className="flex w-[62%] flex-shrink-0 snap-start items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2 sm:w-auto sm:gap-3 sm:rounded-2xl sm:p-3">
                  <span className="relative h-10 w-10 flex-shrink-0 sm:h-14 sm:w-14">
                    <Cover src={s.coverArt || s.artist?.profilePic} alt={s.title} className="h-full w-full rounded-xl" />
                    <span className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-[11px] font-black text-black">{i + 1}</span>
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">{s.title}</p>
                    <p className="truncate text-xs text-gray-400">{artistNameOf(s)}</p>
                    <p className="text-[11px] font-semibold text-amber-400">dans {s.at} min</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
};

export default Radio;
