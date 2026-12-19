import React, { useEffect, useState } from 'react';
import { CreditCard, Search } from 'lucide-react';
import api from '../../lib/api';
import { GuestTeaser, useGuestCap } from '../../components/GuestWall';
import CoverTile, { ageLabel } from '../../components/CoverTile';
import { conversions, formatMRU, useRates } from '../../lib/money';

const KINDS = [
  { id: '', label: 'Tout' },
  { id: 'SINGLE', label: 'Singles' },
  { id: 'EP', label: 'EP' },
  { id: 'MIXTAPE', label: 'Mixtapes' },
  { id: 'ALBUM', label: 'Albums' },
];
const KIND = { SINGLE: 'Single', EP: 'EP', MIXTAPE: 'Mixtape', ALBUM: 'Album' };

const Store = () => {
  const rates = useRates();
  const [kind, setKind] = useState('');
  const [sort, setSort] = useState('new');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    setItems(null);
    api.get('/api/store/releases', { params: { kind: kind || undefined, sort, q: query || undefined } })
      .then(({ data }) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]));
  }, [kind, sort, query]);

  const { shown: capped, hidden: hiddenItems } = useGuestCap(items, 8);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15"><CreditCard className="h-6 w-6 text-amber-400" /></span>
        <div>
          <h1 className="text-3xl font-black text-white">Boutique</h1>
          <p className="text-sm text-gray-400">Singles, EP et albums à acheter. Écoute l'extrait quand l'artiste en propose un, achète, télécharge.</p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Titre ou artiste" maxLength={60}
            className="w-full rounded-full bg-white/[0.06] py-2.5 pl-9 pr-4 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {KINDS.map((k) => (
            <button key={k.id} onClick={() => setKind(k.id)} aria-pressed={kind === k.id}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${kind === k.id ? 'bg-amber-500 text-black' : 'bg-white/[0.06] text-gray-300 hover:bg-white/10'}`}>{k.label}</button>
          ))}
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-full bg-white/[0.06] px-4 py-2.5 text-sm text-white focus:outline-none">
          <option value="new">Plus récents</option>
          <option value="price">Prix croissant</option>
          <option value="price-desc">Prix décroissant</option>
        </select>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {items === null && Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-white/5" />)}
        {capped?.map((r) => (
          <CoverTile key={r.id} to={`/release/${r.id}`} cover={r.coverUrl} title={r.title}
            subtitle={r.primaryArtist || r.artistName} subtitleTo={r.artistId ? `/artist/${r.artistId}` : undefined}
            age={ageLabel(r.reviewedAt || r.createdAt)} type={KIND[r.kind]}>
            {r.status === 'PREORDER' && <p className="mt-1 text-[11px] font-bold uppercase text-sky-300">Précommande · sortie le {new Date(r.releaseDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</p>}
            <p className="mt-1 text-sm font-black text-amber-400">{formatMRU(r.price)} <span className="text-[11px] font-medium text-gray-500">· {r.tracks} titre{r.tracks > 1 ? 's' : ''}</span></p>
            <p className="truncate text-[11px] text-gray-500">≈ {conversions(r.price, rates).slice(0, 2).join(' · ')}</p>
          </CoverTile>
        ))}
      </div>
      <GuestTeaser hidden={hiddenItems} what="projets" />
      {items?.length === 0 && (
        <p className="py-16 text-center text-gray-500">{query || kind ? 'Aucun projet ne correspond à ta recherche.' : 'Aucun projet en vente pour le moment. Les artistes peuvent mettre leurs titres en vente depuis « Publier ».'}</p>
      )}
    </div>
  );
};

export default Store;
