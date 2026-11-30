import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Loader, Play } from 'lucide-react';
import api from '../lib/api';
import { usePlayer } from '../context/PlayerContext';
import { useLikes } from '../context/LikesContext';
import { SongRow } from '../components/SongItems';

// Titres aimés (cœur).
function LikedSongs() {
  const [songs, setSongs] = useState(null);
  const { playSong } = usePlayer();
  const { liked } = useLikes();
  useEffect(() => { api.get('/api/favorites/my-favorites').then(({ data }) => setSongs(data)).catch(() => setSongs([])); }, []);
  // Un cœur retiré disparaît de la liste.
  const list = (songs || []).filter((s) => !liked || liked.size === 0 || liked.has(s.id));

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <div className="mb-6 flex items-end gap-4">
        <div className="flex h-24 w-24 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-600 to-amber-500 shadow-xl sm:h-32 sm:w-32">
          <Heart className="h-10 w-10 text-white" fill="currentColor" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-gray-400">Playlist</p>
          <h1 className="text-3xl font-black text-white sm:text-4xl">Titres aimés</h1>
          <p className="mt-1 text-sm text-gray-400">{list.length} titre{list.length > 1 ? 's' : ''}</p>
        </div>
      </div>
      {songs === null ? <div className="flex justify-center py-16"><Loader className="h-8 w-8 animate-spin text-amber-400" /></div>
        : list.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
            <p className="text-gray-300">Aucun titre aimé pour l’instant.</p>
            <p className="mt-1 text-sm text-gray-500">Appuie sur le cœur d’un titre pour le retrouver ici.</p>
            <Link to="/discover" className="mt-4 inline-block rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black">Découvrir des titres</Link>
          </div>
        ) : (
          <>
            <button onClick={() => playSong(list[0], list)} className="mb-4 inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-black hover:bg-amber-400">
              <Play className="h-4 w-4" fill="currentColor" /> Tout écouter
            </button>
            <div className="space-y-0.5">{list.map((s, i) => <SongRow key={s.id} song={s} list={list} rank={i + 1} />)}</div>
          </>
        )}
    </div>
  );
}

export default LikedSongs;
