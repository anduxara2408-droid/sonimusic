import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import { mru } from '../../components/beats/BeatCard';

const ST = { PUBLISHED: 'En ligne', HIDDEN: 'Masqué', SOLD: 'Vendu', BLOCKED: 'Bloqué' };

// Modération des beats : retirer un beat (droits, contenu) ou le remettre en ligne.
export default function AdminBeats() {
  const [list, setList] = useState(null);
  const load = () => api.get('/api/admin/beats').then(({ data }) => setList(data)).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const act = async (b, action) => {
    const reason = action === 'block' ? window.prompt('Motif du retrait (visible par le beatmaker) :') : null;
    if (action === 'block' && reason === null) return;
    await api.post(`/api/admin/beats/${b.id}/${action}`, { reason }).catch(() => {});
    load();
  };
  return (
    <div>
      <h1 className="text-2xl font-black text-white">Beats</h1>
      <p className="text-sm text-gray-400">Les beats sont publiés directement. Retire ceux qui posent problème (droits, contenu).</p>
      {!list ? <p className="mt-6 text-gray-500">Chargement…</p> : list.length === 0 ? <p className="mt-6 text-gray-400">Aucun beat.</p> : (
        <ul className="mt-4 divide-y divide-white/5 rounded-2xl border border-white/10">
          {list.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
              <span className="min-w-0 flex-1">
                <Link to={`/beat/${b.id}`} className="block truncate font-semibold text-white hover:underline">{b.title}</Link>
                <span className="text-xs text-gray-400">{b.beatmakerName} · {ST[b.status] || b.status} · {b.genre} · {b.sales} vente{b.sales > 1 ? 's' : ''}{b.priceFrom ? ` · dès ${mru(b.priceFrom)}` : ''}</span>
              </span>
              {(b.status === 'PUBLISHED' || b.status === 'HIDDEN') && <button type="button" onClick={() => act(b, 'block')} className="rounded-full bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/25">Retirer</button>}
              {b.status === 'BLOCKED' && <button type="button" onClick={() => act(b, 'unblock')} className="rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25">Remettre en ligne</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
