import { useCallback, useEffect, useState } from 'react';
import api from '../../lib/api';

// Un seul lecteur d'extraits pour toute la page : lancer un beat arrête le précédent.
let audio = null;
let listeners = new Set();
let state = { id: null, playing: false };
const emit = (patch) => { state = { ...state, ...patch }; listeners.forEach((l) => l(state)); };
const el = () => {
  if (!audio) {
    audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('ended', () => emit({ playing: false }));
    audio.addEventListener('pause', () => emit({ playing: false }));
    audio.addEventListener('playing', () => emit({ playing: true }));
  }
  return audio;
};

export const useBeatAudio = () => {
  const [s, setS] = useState(state);
  useEffect(() => { listeners.add(setS); return () => { listeners.delete(setS); }; }, []);
  useEffect(() => () => { if (!listeners.size && audio) { audio.pause(); emit({ id: null, playing: false }); } }, []);
  const toggle = useCallback(async (beatId) => {
    const a = el();
    if (state.id === beatId) { if (a.paused) a.play().catch(() => {}); else a.pause(); return; }
    try {
      const { data } = await api.get(`/api/beats/${beatId}/preview`, { params: { count: 1 } });
      a.src = data.url;
      emit({ id: beatId, playing: false });
      await a.play();
    } catch { emit({ id: null, playing: false }); }
  }, []);
  return { playingId: s.playing ? s.id : null, toggle };
};
