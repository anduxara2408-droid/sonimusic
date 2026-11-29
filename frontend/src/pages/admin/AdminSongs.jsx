import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader, Music, Search } from 'lucide-react';
import api, { formatCount, mediaUrl } from '../../lib/api';
import { Badge, PageTitle, Pager, Tabs, fmtDate, inputCls } from './ui';

const STATUS = {
  ACCEPTED: ['En ligne', 'green'], PENDING: ['En attente', 'amber'], REJECTED: ['Refusé', 'red'],
  TAKEN_DOWN: ['Retiré', 'red'], ACCOUNT_HIDDEN: ['Compte fermé', 'gray'],
};
const TABS = [['', 'Tous'], ['ACCEPTED', 'En ligne'], ['PENDING', 'En attente'], ['TAKEN_DOWN', 'Retirés'], ['REJECTED', 'Refusés'], ['ACCOUNT_HIDDEN', 'Comptes fermés']];

// Tous les titres du site : retirer un titre (avec raison envoyée à l'artiste) ou le rétablir.
const AdminSongs = () => {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    api.get('/api/admin/songs', { params: { status: status || undefined, q: query || undefined, page } })
      .then(({ data: d }) => setData(d)).catch(() => setData({ songs: [], total: 0, page: 1, pages: 1 }));
  }, [status, query, page]);
  useEffect(() => { load(); }, [load]);

  const act = async (s, action) => {
    setMsg('');
    try {
      if (action === 'hide') {
        const reason = window.prompt(`Pourquoi retirer « ${s.title} » ? (la raison est envoyée à l’artiste)`);
        if (!reason) return;
        await api.post(`/api/admin/songs/${s.id}/hide`, { reason });
      } else if (action === 'restore') {
        if (!window.confirm(`Remettre « ${s.title} » en ligne ?`)) return;
        await api.post(`/api/admin/songs/${s.id}/restore`);
      } else if (action === 'approve') {
        await api.post(`/api/admin/songs/${s.id}/approve`);
      } else if (action === 'reject') {
        if (!window.confirm(`Refuser « ${s.title} » ?`)) return;
        await api.post(`/api/admin/songs/${s.id}/reject`);
      }
      load();
    } catch (e) {
      setMsg(e.response?.data?.error || 'Action impossible');
    }
  };

  return (
    <div>
      <PageTitle icon={Music} title="Titres">
        Tous les titres publiés sur le site. Les nouvelles sorties se valident dans « Sorties à vérifier » ; ici tu peux retirer un titre signalé ou le rétablir.
      </PageTitle>
      <Tabs items={TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
      <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); setPage(1); }} className="mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Titre ou artiste" className={`${inputCls} w-full pl-9`} />
        </div>
        <button className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400">Rechercher</button>
      </form>
      {msg && <p className="mb-3 text-sm text-red-300">{msg}</p>}

      {!data ? <Loader className="h-6 w-6 animate-spin text-amber-400" /> : (
        <>
          <p className="mb-2 text-xs text-gray-500">{data.total} titre(s)</p>
          <ul className="space-y-2">
            {data.songs.length === 0 && <li className="text-sm text-gray-500">Aucun titre.</li>}
            {data.songs.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                {s.coverArt ? <img src={mediaUrl(s.coverArt)} alt="" className="h-12 w-12 rounded-lg object-cover" loading="lazy" />
                  : <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/5"><Music className="h-5 w-5 text-gray-500" /></div>}
                <div className="min-w-0 flex-1">
                  <Link to={`/song/${s.id}`} target="_blank" className="block truncate font-semibold hover:text-amber-400">{s.title}</Link>
                  <p className="truncate text-xs text-gray-400">
                    {s.artistId ? <Link to={`/artist/${s.artistId}`} target="_blank" className="hover:text-white">{s.artist}</Link> : s.artist || '—'}
                    {' · '}{formatCount(s.plays || 0)} écoutes · {s.comments} commentaire(s) · {fmtDate(s.createdAt)}
                    {s.isForSale && s.price ? ` · ${s.price} MRU` : ''}
                  </p>
                </div>
                <Badge tone={STATUS[s.status]?.[1]}>{STATUS[s.status]?.[0] || s.status}</Badge>
                <div className="flex gap-2">
                  {s.status === 'ACCEPTED' && <button onClick={() => act(s, 'hide')} className="rounded-lg bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/25">Retirer</button>}
                  {['TAKEN_DOWN', 'REJECTED'].includes(s.status) && <button onClick={() => act(s, 'restore')} className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25">Rétablir</button>}
                  {s.status === 'PENDING' && !s.releaseId && (
                    <>
                      <button onClick={() => act(s, 'approve')} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-emerald-400">Accepter</button>
                      <button onClick={() => act(s, 'reject')} className="rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-gray-300 hover:bg-white/10">Refuser</button>
                    </>
                  )}
                  {s.releaseId && s.status === 'PENDING' && <Link to={`/admin/releases/${s.releaseId}`} className="rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300">Voir la sortie</Link>}
                </div>
              </li>
            ))}
          </ul>
          <Pager page={data.page} pages={data.pages} onPage={setPage} />
        </>
      )}
    </div>
  );
};

export default AdminSongs;
