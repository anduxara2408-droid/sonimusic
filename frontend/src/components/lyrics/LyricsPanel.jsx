import React, { useEffect, useState } from 'react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { usePlayer } from '../../context/PlayerContext';
import SyncedLyrics from './SyncedLyrics';
import SyncEditor from './SyncEditor';
import useLyrics, { clearLyricsCache } from './useLyrics';

// Paroles d'un titre : défilantes si synchronisées. L'artiste du titre peut les ajouter / modifier (validation par l'équipe).
// `fill` = occupe toute la hauteur disponible (lecteur plein écran).
const LyricsPanel = ({ song, fill = false, big = false }) => {
  const { user } = useAuth();
  const { current } = usePlayer();
  const [data, reload] = useLyrics(song.id);
  const artistId = song.artist?.id ?? song.artistId;
  const mine = !!user && !!artistId && (Number(user.id) === Number(artistId) || user.role === 'ADMIN');
  const [state, setState] = useState(null);
  const [edit, setEdit] = useState(false);
  const loadMine = () => { if (mine) api.get(`/api/songs/${song.id}/lyrics/mine`).then(({ data: d }) => setState(d)).catch(() => {}); };
  useEffect(() => { setState(null); loadMine(); }, [song.id, mine]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <p className="py-10 text-center text-sm text-gray-400">Chargement…</p>;
  const has = !!data.lyrics;
  const live = current?.id === song.id;

  return (
    <div className={`flex flex-col ${fill ? 'h-full min-h-0' : ''}`}>
      {mine && state?.status === 'PENDING' && <p className="mb-3 rounded-lg bg-amber-500/10 p-3 text-center text-sm text-amber-200">Tes paroles sont en attente de validation par l’équipe SONIMUSIC.</p>}
      {mine && state?.status === 'REJECTED' && <p className="mb-3 rounded-lg bg-red-500/10 p-3 text-center text-sm text-red-200">Paroles refusées : {state.reason}. Corrige-les puis renvoie-les.</p>}
      {has ? (
        <div className={fill ? 'min-h-0 flex-1' : ''}><SyncedLyrics lines={data.lines} text={data.lyrics} live={live} big={big} /></div>
      ) : (
        <div className={`flex flex-col items-center justify-center text-center ${fill ? 'flex-1' : 'py-6'}`}>
          <p className="text-base font-semibold text-white">Pas encore de paroles</p>
          <p className="mt-1 max-w-xs text-sm text-gray-400">{mine ? 'Ajoute-les toi-même : tu peux même les synchroniser avec la voix.' : 'L’artiste ne les a pas encore ajoutées.'}</p>
        </div>
      )}
      {mine && (
        <div className="mt-3 flex justify-center">
          <button type="button" onClick={() => setEdit(true)} className="rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400">
            {has || state?.pending ? 'Modifier / synchroniser' : 'Ajouter les paroles'}
          </button>
        </div>
      )}
      {edit && (
        <SyncEditor song={song} initial={state?.pending || (has ? data : null)} onClose={() => setEdit(false)}
          onSaved={() => { clearLyricsCache(song.id); reload(); loadMine(); }} />
      )}
    </div>
  );
};

export default LyricsPanel;
