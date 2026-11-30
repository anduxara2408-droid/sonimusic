import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ListMusic, Loader, Play, Trash2, X } from 'lucide-react';
import api from '../lib/api';
import { usePlayer } from '../context/PlayerContext';
import { SongRow } from '../components/SongItems';

function PlaylistDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { playSong } = usePlayer();
  const [p, setP] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get(`/api/playlists/${id}`).then(({ data }) => setP(data)).catch((e) => setError(e.response?.data?.error || 'Playlist introuvable')); }, [id]);

  const remove = async (songId) => {
    await api.delete(`/api/playlists/${id}/songs/${songId}`).catch(() => {});
    setP((x) => ({ ...x, songs: x.songs.filter((s) => s.id !== songId) }));
  };
  const destroy = async () => {
    if (!window.confirm('Supprimer cette playlist ?')) return;
    await api.delete(`/api/playlists/${id}`).catch(() => {});
    navigate('/library');
  };

  if (error) return <div className="px-4 py-16 text-center text-gray-300">{error}<br /><Link to="/library" className="mt-3 inline-block text-amber-400">Ma bibliothèque</Link></div>;
  if (!p) return <div className="flex justify-center py-20"><Loader className="h-8 w-8 animate-spin text-amber-400" /></div>;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <div className="mb-6 flex items-end gap-4">
        <div className="flex h-24 w-24 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500/40 to-fuchsia-700/40 sm:h-32 sm:w-32"><ListMusic className="h-10 w-10 text-white" /></div>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-gray-400">Playlist {p.isPublic ? 'publique' : 'privée'}</p>
          <h1 className="truncate text-3xl font-black text-white sm:text-4xl">{p.name}</h1>
          {p.description && <p className="mt-1 text-sm text-gray-400">{p.description}</p>}
          <p className="mt-1 text-xs text-gray-500">{p.ownerName} · {p.songs.length} titre{p.songs.length > 1 ? 's' : ''}</p>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {p.songs.length > 0 && <button onClick={() => playSong(p.songs[0], p.songs)} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-black hover:bg-amber-400"><Play className="h-4 w-4" fill="currentColor" /> Écouter</button>}
        {p.isOwner && <button onClick={destroy} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-3 text-sm text-gray-300 hover:text-red-300"><Trash2 className="h-4 w-4" /> Supprimer la playlist</button>}
      </div>
      {p.songs.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center text-gray-400">
          Aucun titre dans cette playlist.<br /><Link to="/discover" className="mt-2 inline-block text-amber-400">Découvrir des titres</Link>
        </div>
      ) : (
        <div className="space-y-0.5">
          {p.songs.map((s, i) => (
            <div key={s.id} className="flex items-center gap-1">
              <div className="min-w-0 flex-1"><SongRow song={s} list={p.songs} rank={i + 1} /></div>
              {p.isOwner && <button onClick={() => remove(s.id)} className="p-2 text-gray-600 hover:text-red-400" aria-label="Retirer de la playlist"><X className="h-4 w-4" /></button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default PlaylistDetail;
