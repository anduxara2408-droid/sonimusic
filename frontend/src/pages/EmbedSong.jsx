import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Play, Pause } from 'lucide-react';
import api, { artistNameOf, formatDuration, mediaUrl } from '../lib/api';
import { Cover } from '../components/Cover';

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
    document.body.style.background = 'transparent';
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
  if (song === undefined) return <div className="h-[152px] rounded-2xl bg-[#111]" />;
  if (song === null) return <a href={SITE} target="_blank" rel="noopener noreferrer" className="flex h-[152px] items-center justify-center rounded-2xl bg-[#111] text-sm text-gray-300">Titre introuvable · SONIMUSIC</a>;

  const pct = dur ? (t / dur) * 100 : 0;
  return (
    <div className="flex h-[152px] items-center gap-4 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#1b1208] to-[#0d0d0e] p-3 text-white">
      <Cover src={song.coverArt || song.artist?.profilePic} alt={song.title} className="h-[120px] w-[120px] flex-shrink-0 rounded-xl" />
      <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-1">
        <div className="min-w-0">
          <a href={link} target="_blank" rel="noopener noreferrer" className="block truncate text-base font-extrabold hover:underline">{song.title}</a>
          <p className="truncate text-sm text-gray-300">{artistNameOf(song)}</p>
        </div>
        <div>
          {err && <p className="mb-1 text-xs text-amber-300">{err}</p>}
          <div className="flex items-center gap-3">
            <button type="button" onClick={toggle} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-amber-500 text-black hover:scale-105" aria-label={playing ? 'Pause' : 'Lecture'}>
              {playing ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="h-1 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-amber-500" style={{ width: `${pct}%` }} /></div>
              <div className="mt-1 flex justify-between text-[10px] tabular-nums text-gray-400"><span>{formatDuration(t)}</span><span>{dur ? formatDuration(dur) : ''}</span></div>
            </div>
          </div>
          <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 block text-[11px] font-semibold text-amber-400 hover:underline">Écouter sur SONIMUSIC →</a>
        </div>
      </div>
    </div>
  );
};

export default EmbedSong;
