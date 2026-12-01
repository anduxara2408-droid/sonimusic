import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Disc3, Eye, X } from 'lucide-react';
import api, { formatCount } from '../../lib/api';

const KIND = { SINGLE: 'Single', EP: 'EP', MIXTAPE: 'Mixtape', ALBUM: 'Album' };
const ACCESS = { CREDIT: 'Nom seulement', STATS: 'Nom + statistiques', FULL: 'Nom + statistiques + ventes' };

// Sorties où un artiste a crédité ce label. Le label confirme (son nom apparaît) ou refuse.
// Ce qu'il voit dépend de l'accès choisi par l'artiste ; il ne peut rien modifier.
const LabelCredits = () => {
  const [list, setList] = useState(null);
  const load = () => api.get('/api/label/credits').then(({ data }) => setList(data)).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const act = async (id, action) => {
    if (action === 'decline' && !window.confirm('Refuser ce crédit ? Le nom de ton label sera retiré de la sortie.')) return;
    await api.post(`/api/label/credits/${id}/${action}`).catch(() => {});
    load();
  };
  if (!list || list.length === 0) return null;
  const pending = list.filter((r) => r.labelStatus === 'PENDING').length;
  return (
    <section id="credits" className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <h2 className="text-lg font-bold text-white">Sorties qui créditent ton label {pending > 0 && <span className="ml-1 rounded-full bg-amber-500 px-2 py-0.5 text-xs text-black">{pending} à confirmer</span>}</h2>
      <p className="mt-1 text-sm text-gray-400">L’artiste choisit ce que tu peux voir. Tu ne peux ni modifier ni retirer sa musique.</p>
      <ul className="mt-4 space-y-3">
        {list.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-3">
            {r.coverUrl ? <img src={r.coverUrl} alt="" className="h-14 w-14 rounded-lg object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-white/5"><Disc3 className="h-6 w-6 text-gray-500" /></span>}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-white">
                <span className="mr-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-400">{KIND[r.kind] || r.kind}</span>
                {r.status === 'PUBLISHED' ? <Link to={`/release/${r.id}`} className="hover:underline">{r.title}</Link> : r.title}
              </p>
              <p className="text-xs text-gray-400"><Link to={`/artist/${r.artistId}`} className="hover:text-white">{r.artistName}</Link> · {r.status === 'PUBLISHED' ? 'En ligne' : 'En vérification'} · <Eye className="inline h-3 w-3" /> {ACCESS[r.labelAccess] || ACCESS.STATS}</p>
              {r.labelStatus === 'CONFIRMED' && (r.plays != null || r.sales != null) && (
                <p className="mt-1 text-xs text-gray-300">
                  {r.plays != null && <>{formatCount(r.plays)} écoutes · {formatCount(r.likes)} j’aime</>}
                  {r.sales != null && <> · {r.sales} vente{r.sales > 1 ? 's' : ''} · {Number(r.revenue).toLocaleString('fr-FR')} MRU</>}
                </p>
              )}
            </div>
            {r.labelStatus === 'PENDING' ? (
              <div className="flex gap-2">
                <button type="button" onClick={() => act(r.id, 'confirm')} className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-emerald-400"><Check className="h-3.5 w-3.5" /> Confirmer</button>
                <button type="button" onClick={() => act(r.id, 'decline')} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-gray-300 hover:text-red-300"><X className="h-3.5 w-3.5" /> Refuser</button>
              </div>
            ) : <span className="text-xs font-semibold text-emerald-400">Confirmé</span>}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default LabelCredits;
