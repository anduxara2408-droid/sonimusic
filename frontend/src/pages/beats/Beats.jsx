import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Music, Search, X } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import BeatTile from '../../components/beats/BeatTile';
import AdSlot from '../../components/ads/AdSlot';
import { GuestTeaser, useGuestCap } from '../../components/GuestWall';

// Catalogue de beats : recherche, genre, BPM, tri.
const SORTS = [['new', 'Récents'], ['popular', 'Populaires'], ['price', 'Prix croissant']];

export default function Beats() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const genre = params.get('genre') || '';
  const sort = params.get('sort') || 'new';
  const bpmMin = params.get('bpmMin') || '';
  const bpmMax = params.get('bpmMax') || '';
  const [data, setData] = useState(null);
  const [genres, setGenres] = useState([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(false);

  const setP = (patch) => {
    const next = { q, genre, sort, bpmMin, bpmMax, ...patch };
    setParams(Object.fromEntries(Object.entries(next).filter(([k, v]) => v && !(k === 'sort' && v === 'new'))), { replace: true });
  };
  const query = { q: q.trim() || undefined, genre: genre || undefined, sort, bpmMin: bpmMin || undefined, bpmMax: bpmMax || undefined };

  useEffect(() => {
    setError(false);
    const t = setTimeout(() => {
      api.get('/api/beats', { params: query })
        .then(({ data: d }) => { setData(d.beats); setMore(d.more); setGenres(d.genres || []); })
        .catch(() => { setData([]); setError(true); });
      if (q.trim() !== (params.get('q') || '')) setP({ q: q.trim() });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, genre, sort, bpmMin, bpmMax]);

  const loadMore = async () => {
    const { data: d } = await api.get('/api/beats', { params: { ...query, offset: data.length } }).catch(() => ({ data: null }));
    if (d) { setData((x) => [...x, ...d.beats]); setMore(d.more); }
  };

  const { shown: beatShown, hidden: beatHidden } = useGuestCap(data, 8);
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-black text-white"><Music className="h-7 w-7 text-amber-400" /> Beats</h1>
          <p className="mt-1 text-sm text-gray-400">Écoute des instrumentaux et achète une licence pour enregistrer ton prochain titre.</p>
        </div>
        {user?.role === 'LISTENER' && <Link to="/dashboard" className="text-sm font-semibold text-amber-400 hover:underline">Je produis des beats</Link>}
        {user?.role === 'BEATMAKER' && <Link to="/beatmaker/new" className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400">Ajouter un beat</Link>}
      </div>

      <div className="relative mt-5">
        <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" />
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} placeholder="Titre, beatmaker, ambiance…"
          className="w-full rounded-2xl border border-white/10 bg-white/5 py-3.5 pl-12 pr-12 text-white placeholder-gray-500 outline-none focus:border-amber-500/60" />
        {q && <button type="button" onClick={() => setQ('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white" aria-label="Effacer"><X className="h-5 w-5" /></button>}
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {['', ...genres].map((g) => (
          <button key={g || 'all'} type="button" onClick={() => setP({ genre: g })}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${genre === g ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>{g || 'Tous les genres'}</button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-400">
        <label className="flex items-center gap-1.5">BPM
          <input value={bpmMin} onChange={(e) => setP({ bpmMin: e.target.value.replace(/\D/g, '').slice(0, 3) })} inputMode="numeric" placeholder="min" className="w-16 rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-white" />
          <span>à</span>
          <input value={bpmMax} onChange={(e) => setP({ bpmMax: e.target.value.replace(/\D/g, '').slice(0, 3) })} inputMode="numeric" placeholder="max" className="w-16 rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-white" />
        </label>
        <label className="ml-auto flex items-center gap-1.5">Trier
          <select value={sort} onChange={(e) => setP({ sort: e.target.value })} className="rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-white">
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>

      <div className="mt-5">
        {data === null ? <p className="py-10 text-center text-sm text-gray-500">Chargement…</p>
          : error ? <p className="py-10 text-center text-sm text-gray-400">Impossible de charger les beats. Réessaie dans un instant.</p>
            : data.length === 0 ? <p className="py-10 text-center text-gray-400">Aucun beat ne correspond.</p>
              : (
                <>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{(beatShown || data).map((b) => <BeatTile key={b.id} b={b} />)}</div>
                  <GuestTeaser hidden={beatHidden} what="beats" />
                  <AdSlot placement="BEATS" className="mt-6" />
                  {more && !beatHidden && <button type="button" onClick={loadMore} className="mt-4 w-full rounded-xl bg-white/5 py-2.5 text-sm font-semibold text-white hover:bg-white/10">Voir plus</button>}
                </>
              )}
      </div>
    </div>
  );
}
