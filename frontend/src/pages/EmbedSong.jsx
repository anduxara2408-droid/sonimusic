import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Play, Pause } from 'lucide-react';
import api, { artistNameOf, formatDuration, mediaUrl } from '../lib/api';

const SITE = 'https://sonimusic.online';

// Mini-lecteur à intégrer sur un autre site (iframe). Une écoute est comptée après 30 secondes, comme sur le site.
const EmbedSong = () => {
  const { id } = useParams();
  const [song, setSong] = useState(undefined);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [err, setErr] = useState('');
  const audio = useRef(null);
  const counted = useRef(false);

  useEffect(() => {
    const m = document.createElement('meta');
    m.name = 'robots'; m.content = 'noindex';
    document.head.appendChild(m);
    document.body.style.background = window.self === window.top ? '#0b0b0d' : 'transparent';
    return () => { m.remove(); document.body.style.background = ''; };
  }, []);
  useEffect(() => { api.get(`/api/songs/${id}`).then(({ data }) => setSong(data)).catch(() => setSong(null)); }, [id]);
  useEffect(() => () => audio.current?.pause(), []);

  const toggle = () => {
    if (!song) return;
    if (!audio.current) {
      const a = new Audio(mediaUrl(song.audioFile || song.audioUrl));
      a.preload = 'none';
      a.addEventListener('timeupdate', () => {
        setT(a.currentTime);
        if (!counted.current && a.currentTime >= 30) { counted.current = true; api.post(`/api/songs/${song.id}/play`).catch(() => {}); }
      });
      a.addEventListener('loadedmetadata', () => setDur(a.duration || 0));
      a.addEventListener('play', () => setPlaying(true));
      a.addEventListener('pause', () => setPlaying(false));
      a.addEventListener('ended', () => setPlaying(false));
      a.addEventListener('error', () => { setPlaying(false); setErr('Écoute ce titre directement sur SONIMUSIC.'); });
      audio.current = a;
    }
    if (audio.current.paused) audio.current.play().catch(() => setErr('Écoute ce titre directement sur SONIMUSIC.')); else audio.current.pause();
  };

  const link = `${SITE}/song/${id}`;
  const standalone = typeof window !== 'undefined' && window.self === window.top;
  const frame = (inner) => (standalone
    ? <div className="flex min-h-screen flex-col items-center justify-center bg-[#0b0b0d] p-4"><div className="w-full max-w-[560px]">{inner}<p className="mt-4 text-center text-xs text-gray-500">Mini-lecteur SONIMUSIC, prévu pour être intégré dans un autre site.</p></div></div>
    : inner);

  if (song === undefined) return frame(<div className="h-[152px] rounded-2xl bg-[#111]" />);
  if (song === null) return frame(<a href={SITE} target="_blank" rel="noopener noreferrer" className="flex h-[152px] items-center justify-center rounded-2xl bg-[#111] text-sm text-gray-300">Titre introuvable · SONIMUSIC</a>);

  const pct = dur ? (t / dur) * 100 : 0;
  const cover = song.coverArt || song.artist?.profilePic;
  return frame(
    <div className="relative flex h-[152px] items-center gap-4 overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d0e] p-3 text-white shadow-xl">
      {cover && <img src={mediaUrl(cover)} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full scale-150 object-cover opacity-35 blur-2xl" />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/60 via-black/50 to-black/30" />
      <div className="relative h-[120px] w-[120px] flex-shrink-0 overflow-hidden rounded-xl shadow-lg shadow-black/50 ring-1 ring-white/15">
        {cover
          ? <img src={mediaUrl(cover)} alt={song.title} className="h-full w-full object-cover" />
          : <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-amber-500/40 via-orange-700/30 to-fuchsia-800/40"><img src="/images/logo-mark-96.png" alt="" className="h-14 w-auto opacity-90" /></div>}
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <a href={link} target="_blank" rel="noopener noreferrer" className="block truncate text-lg font-black leading-tight hover:underline">{song.title}</a>
            <p className="truncate text-sm text-gray-300">{artistNameOf(song)}</p>
          </div>
          <a href={SITE} target="_blank" rel="noopener noreferrer" aria-label="SONIMUSIC" className="flex-shrink-0 opacity-90 hover:opacity-100"><img src="/images/logo-mark-96.png" alt="" className="h-7 w-auto" /></a>
        </div>
        <div>
          {err && <p className="mb-1 text-xs text-amber-300">{err}</p>}
          <div className="flex items-center gap-3">
            <button type="button" onClick={toggle} className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-black shadow-lg shadow-amber-500/30 transition hover:scale-105 active:scale-95" aria-label={playing ? 'Pause' : 'Lecture'}>
              {playing ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="relative h-1.5 rounded-full bg-white/20">
                <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style={{ width: `${pct}%` }} />
                <div className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" style={{ left: `${pct}%` }} />
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-gray-300"><span>{formatDuration(t)}</span><span>{dur ? formatDuration(dur) : ''}</span></div>
            </div>
          </div>
          <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 block text-[11px] font-semibold text-amber-400 hover:underline">Écouter sur SONIMUSIC →</a>
        </div>
      </div>
    </div>,
  );
};

export default EmbedSong;
