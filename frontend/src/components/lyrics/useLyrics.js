import { useCallback, useEffect, useState } from 'react';
import api from '../../lib/api';

// Paroles validées d'un titre : { lyrics: texte, lines: [{ t, text }] | null }. Petit cache pour ne pas redemander.
const cache = new Map();
export const clearLyricsCache = (id) => cache.delete(id);

export default function useLyrics(songId) {
  const [data, setData] = useState(() => cache.get(songId) || null);
  const load = useCallback(() => {
    if (!songId) return;
    api.get(`/api/songs/${songId}/lyrics`)
      .then(({ data: d }) => { const v = { lyrics: d.lyrics || '', lines: Array.isArray(d.lines) ? d.lines : null }; cache.set(songId, v); setData(v); })
      .catch(() => setData({ lyrics: '', lines: null }));
  }, [songId]);
  useEffect(() => { setData(cache.get(songId) || null); load(); }, [songId, load]);
  return [data, load];
}
