import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Album, ChevronRight, Heart, ListMusic, Loader } from 'lucide-react';
import api from '../lib/api';
import { SongRow } from '../components/SongItems';

const TABS = [['playlists', 'Playlists', ListMusic], ['favorites', 'Titres aimés', Heart]];

// Bibliothèque : playlists, titres aimés, achats.
function Library() {
  const [tab, setTab] = useState('playlists');
  const [playlists, setPlaylists] = useState(null);
  const [favorites, setFavorites] = useState(null);
  useEffect(() => {
    api.get('/api/playlists/my').then(({ data }) => setPlaylists(data)).catch(() => setPlaylists([]));
    api.get('/api/favorites/my-favorites').then(({ data }) => setFavorites(data)).catch(() => setFavorites([]));
  }, []);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <h1 className="text-3xl font-black text-white">Bibliothèque</h1>
      <div className="mt-4 flex gap-2 overflow-x-auto">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} onClick={() => setTab(id)} className={`inline-flex flex-shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${tab === id ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>
            <Icon className="h-4 w-4" /> {label}
            {id === 'playlists' && playlists ? ` (${playlists.length})` : ''}{id === 'favorites' && favorites ? ` (${favorites.length})` : ''}
          </button>
        ))}
        <Link to="/achats" className="inline-flex flex-shrink-0 items-center gap-2 rounded-full bg-white/5 px-4 py-2 text-sm font-semibold text-gray-300 hover:bg-white/10"><Album className="h-4 w-4" /> Mes achats</Link>
      </div>

      <div className="mt-6">
        {tab === 'playlists' && (playlists === null ? <Loader className="h-6 w-6 animate-spin text-amber-400" /> : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            <Link to="/favorites" className="group rounded-2xl bg-gradient-to-br from-fuchsia-600/80 to-amber-500/80 p-4 hover:brightness-110">
              <Heart className="h-8 w-8 text-white" fill="currentColor" />
              <p className="mt-8 font-bold text-white">Titres aimés</p>
              <p className="text-xs text-white/80">{favorites?.length ?? '…'} titres</p>
            </Link>
            {playlists.map((p) => (
              <Link key={p.id} to={`/playlist/${p.id}`} className="group rounded-2xl border border-white/10 bg-white/[0.03] p-4 hover:bg-white/[0.06]">
                <ListMusic className="h-8 w-8 text-amber-400" />
                <p className="mt-8 truncate font-bold text-white">{p.name}</p>
                <p className="text-xs text-gray-400">{p.songCount ?? 0} titre{p.songCount > 1 ? 's' : ''} · {p.isPublic ? 'publique' : 'privée'}</p>
              </Link>
            ))}
            <Link to="/playlists" className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 p-4 text-sm text-gray-400 hover:border-amber-500 hover:text-amber-300">
              + Nouvelle playlist
            </Link>
          </div>
        ))}
        {tab === 'favorites' && (favorites === null ? <Loader className="h-6 w-6 animate-spin text-amber-400" />
          : favorites.length === 0 ? <p className="text-sm text-gray-400">Aucun titre aimé pour l’instant.</p>
          : (
            <>
              <div className="space-y-0.5">{favorites.slice(0, 50).map((s, i) => <SongRow key={s.id} song={s} list={favorites} rank={i + 1} />)}</div>
              {favorites.length > 50 && <Link to="/favorites" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-amber-400">Voir tout <ChevronRight className="h-4 w-4" /></Link>}
            </>
          ))}
      </div>
    </div>
  );
}

export default Library;
