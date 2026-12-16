import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, X } from 'lucide-react';
import api from '../lib/api';
import { GuestTeaser, useGuestCap } from '../components/GuestWall';
import { SectionTitle, SongCard, SongRow } from '../components/SongItems';
import AccountRow from '../components/social/AccountRow';
import AdSlot from '../components/ads/AdSlot';

const TABS = [['tout', 'Tout'], ['titres', 'Titres'], ['comptes', 'Comptes']];
const ROLES = [['', 'Tous'], ['ARTIST', 'Artistes'], ['LABEL', 'Labels'], ['BEATMAKER', 'Beatmakers'], ['LISTENER', 'Auditeurs']];

// Recherche : titres et comptes (artistes, labels, beatmakers, auditeurs).
const Search = () => {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'tout';
  const role = ROLES.some(([k]) => k === params.get('role')) ? params.get('role') : '';
  const [songs, setSongs] = useState(null);
  const [accounts, setAccounts] = useState(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [latest, setLatest] = useState([]);
  const genre = params.get('genre') || '';
  const language = params.get('language') || '';
  const sort = params.get('sort') === 'recent' ? 'recent' : '';
  const [facets, setFacets] = useState({ genres: [], languages: [] });

  const setParam = (patch) => {
    const next = { q: query.trim(), tab, role, genre, language, sort, ...patch };
    setParams(Object.fromEntries(Object.entries(next).filter(([k, v]) => v && !(k === 'tab' && v === 'tout'))), { replace: true });
  };

  // Recherche lancée depuis la barre du haut (?q=…).
  const urlQ = params.get('q') || '';
  useEffect(() => { setQuery((cur) => (cur.trim() === urlQ ? cur : urlQ)); }, [urlQ]);

  useEffect(() => { api.get('/api/search/facets').then(({ data }) => setFacets(data)).catch(() => {}); }, []);
  useEffect(() => { api.get('/api/charts/new').then(({ data }) => setLatest(data || [])).catch(() => {}); }, []);

  const q = query.trim();
  useEffect(() => {
    const filtered = Boolean(genre || language);
    const wantSongs = tab !== 'comptes' && (q.length >= 2 || filtered);
    const wantAccounts = tab === 'comptes' || (q.length >= 2 && !filtered);
    if (!wantSongs) setSongs(null);
    if (!wantAccounts) setAccounts(null);
    if (!wantSongs && !wantAccounts) return undefined;
    setLoading(true);
    const t = setTimeout(() => {
      const jobs = [];
      if (wantSongs) jobs.push(api.get('/api/search', { params: { q: q || undefined, genre: genre || undefined, language: language || undefined, sort: sort || undefined } }).then(({ data }) => setSongs(data.songs || [])).catch(() => setSongs([])));
      if (wantAccounts) {
        jobs.push(api.get('/api/accounts/search', { params: { q: q || undefined, role: role || undefined } })
          .then(({ data }) => { setAccounts(data.accounts); setMore(data.more); })
          .catch(() => { setAccounts([]); setMore(false); }));
      }
      Promise.all(jobs).finally(() => setLoading(false));
      setParam({ q });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tab, role, genre, language, sort]);

  const loadMore = async () => {
    const { data } = await api.get('/api/accounts/search', { params: { q: q || undefined, role: role || undefined, offset: accounts.length } }).catch(() => ({ data: null }));
    if (data) { setAccounts((a) => [...a, ...data.accounts]); setMore(data.more); }
  };

  const roleChips = (
    <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
      {ROLES.map(([k, l]) => (
        <button key={k || 'all'} type="button" onClick={() => setParam({ role: k })}
          className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${role === k ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>{l}</button>
      ))}
    </div>
  );
  const chipRow = (label, items, current, onPick) => (items.length === 0 ? null : (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-14 flex-shrink-0 font-semibold text-gray-500">{label}</span>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {items.map((it) => (
          <button key={it.name} type="button" onClick={() => onPick(current.toLowerCase() === it.name.toLowerCase() ? '' : it.name)}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 font-semibold ${current.toLowerCase() === it.name.toLowerCase() ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>{it.name} <span className="opacity-60">{it.n}</span></button>
        ))}
      </div>
    </div>
  ));
  const accountList = (list, max) => (
    <ul className="divide-y divide-white/5">{list.slice(0, max).map((a) => <AccountRow key={a.id} a={a} showMessage />)}</ul>
  );
  const nothing = songs !== null && !loading && !songs.length && (accounts === null || !accounts.length);

  const { shown: songShown, hidden: songHidden } = useGuestCap(songs, 6);
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <h1 className="text-3xl font-black text-white">Rechercher</h1>
      <div className="relative mt-5">
        <SearchIcon className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} maxLength={100}
          placeholder={tab === 'comptes' ? 'Nom, @identifiant ou ville' : 'Titre, artiste, label, @identifiant…'}
          className="w-full rounded-2xl border border-white/10 bg-white/5 py-4 pl-12 pr-12 text-base text-white placeholder-gray-500 outline-none focus:border-amber-500/60" />
        {query && <button type="button" onClick={() => setQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white" aria-label="Effacer"><X className="h-5 w-5" /></button>}
      </div>

      <div className="mt-4 flex gap-1 border-b border-white/10">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setParam({ tab: k })}
            className={`-mb-px border-b-2 px-4 pb-2.5 text-sm font-bold ${tab === k ? 'border-amber-400 text-white' : 'border-transparent text-gray-400 hover:text-white'}`}>{l}</button>
        ))}
      </div>

      {tab !== 'comptes' && (facets.genres.length > 0 || facets.languages.length > 0) && (
        <div className="mt-4 space-y-2">
          {chipRow('Genre', facets.genres, genre, (v) => setParam({ genre: v }))}
          {chipRow('Langue', facets.languages, language, (v) => setParam({ language: v }))}
          <div className="flex items-center gap-2 text-xs">
            <span className="w-14 flex-shrink-0 font-semibold text-gray-500">Trier</span>
            {[['', 'Plus écoutés'], ['recent', 'Plus récents']].map(([k, l]) => (
              <button key={k || 'plays'} type="button" onClick={() => setParam({ sort: k })}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 font-semibold ${sort === k ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>{l}</button>
            ))}
          </div>
        </div>
      )}

      {tab === 'comptes' ? (
        <section className="mt-2">
          {roleChips}
          {!q && <p className="mt-3 text-xs text-gray-500">Les comptes les plus suivis. Tape un nom pour chercher.</p>}
          {accounts === null || (loading && !accounts.length) ? <p className="mt-6 text-sm text-gray-500">Recherche…</p>
            : accounts.length === 0 ? <p className="mt-10 text-center text-gray-400">Aucun compte trouvé.</p>
              : (
                <>
                  {accountList(accounts, accounts.length)}
                  {more && <button type="button" onClick={loadMore} className="mt-3 w-full rounded-xl bg-white/5 py-2.5 text-sm font-semibold text-white hover:bg-white/10">Voir plus</button>}
                </>
              )}
        </section>
      ) : q.length < 2 && !genre && !language ? (
        <section className="mt-8">
          <SectionTitle title="Derniers titres" subtitle="Tape au moins 2 lettres pour rechercher" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {latest.slice(0, 10).map((s) => <SongCard key={s.id} song={s} list={latest} />)}
          </div>
        </section>
      ) : loading && songs === null ? (
        <p className="mt-8 text-sm text-gray-500">Recherche…</p>
      ) : (tab === 'titres' ? songs && !songs.length : nothing) ? (
        <p className="mt-10 text-center text-gray-400">{q ? `Aucun résultat pour « ${q} ».` : 'Aucun titre avec ces filtres.'}</p>
      ) : (
        <>
          {tab === 'tout' && accounts?.length > 0 && (
            <section className="mt-6">
              <SectionTitle title="Comptes" />
              {accountList(accounts, 5)}
              {accounts.length > 5 && <button type="button" onClick={() => setParam({ tab: 'comptes' })} className="mt-2 text-sm font-semibold text-amber-400 hover:underline">Voir tous les comptes</button>}
            </section>
          )}
          {songs?.length > 0 && (
            <section className="mt-8">
              <SectionTitle title="Titres" />
              {songShown.map((s) => <SongRow key={s.id} song={s} list={songShown} />)}
              <GuestTeaser hidden={songHidden} what="titres" />
            </section>
          )}
        </>
      )}
      <AdSlot placement="SEARCH" className="mt-10" />
    </div>
  );
};

export default Search;
