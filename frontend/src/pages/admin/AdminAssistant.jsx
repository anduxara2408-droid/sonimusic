import React, { useEffect, useState } from 'react';
import { Loader } from 'lucide-react';
import api from '../../lib/api';
import { Tabs, fmtDateTime } from './ui';

// Résumé de l'assistant : ce que les gens demandent le plus (questions sans nom, nettoyées).
const AdminAssistant = () => {
  const [days, setDays] = useState('30');
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); api.get('/api/admin/assistant/stats', { params: { days } }).then(({ data }) => setD(data)).catch(() => setD(false)); }, [days]);
  const maxCat = Math.max(1, ...(d?.categories || []).map((c) => c.n));
  const maxDay = Math.max(1, ...(d?.perDay || []).map((c) => c.n));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-black text-white">Assistant IA</h1>
      <p className="mb-4 text-sm text-gray-400">Ce que les utilisateurs demandent le plus. Les questions sont enregistrées sans nom, sans e-mail ni numéro, et effacées après 90 jours.</p>
      <Tabs items={[['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours']]} value={days} onChange={setDays} />
      {d === null && <Loader className="h-6 w-6 animate-spin text-amber-400" />}
      {d === false && <p className="text-sm text-red-300">Impossible de charger les statistiques.</p>}
      {d && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[[d.questions, 'Questions'], [d.users, 'Personnes'], [`${(d.avgMs / 1000).toFixed(1)} s`, 'Temps moyen'], [`${d.up} 👍 · ${d.down} 👎`, 'Avis']].map(([n, l]) => (
              <div key={l} className="rounded-2xl border border-white/10 bg-white/5 p-4"><p className="text-xl font-black text-white">{n}</p><p className="text-xs text-gray-400">{l}</p></div>
            ))}
          </div>

          <section className="mb-6">
            <h2 className="mb-2 font-bold text-white">Sujets les plus demandés</h2>
            {d.categories.length === 0 ? <p className="text-sm text-gray-500">Pas encore de questions.</p> : (
              <ul className="space-y-2">
                {d.categories.map((c) => (
                  <li key={c.category}>
                    <div className="flex justify-between text-sm text-gray-300"><span>{c.category}</span><span>{c.n}{c.down ? ` · ${c.down} 👎` : ''}</span></div>
                    <div className="mt-1 h-2 rounded-full bg-white/10"><div className="h-2 rounded-full bg-amber-500" style={{ width: `${(c.n / maxCat) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {d.words.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 font-bold text-white">Mots qui reviennent</h2>
              <div className="flex flex-wrap gap-2">{d.words.map((w) => <span key={w.word} className="rounded-full bg-white/10 px-3 py-1 text-sm text-gray-200">{w.word} <b className="text-amber-300">{w.n}</b></span>)}</div>
            </section>
          )}

          {d.perDay.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 font-bold text-white">Par jour</h2>
              <div className="flex h-24 items-end gap-1">
                {d.perDay.map((p) => <div key={p.day} title={`${p.day} : ${p.n}`} className="min-w-[4px] flex-1 rounded-t bg-amber-500/80" style={{ height: `${Math.max(6, (p.n / maxDay) * 100)}%` }} />)}
              </div>
            </section>
          )}

          {d.disliked.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 font-bold text-white">Réponses jugées à améliorer 👎</h2>
              <ul className="space-y-1.5 text-sm text-gray-300">{d.disliked.map((r) => <li key={r.id} className="rounded-xl bg-red-500/10 p-2.5">{r.question} <span className="text-xs text-gray-500">· {r.category}</span></li>)}</ul>
            </section>
          )}

          <section>
            <h2 className="mb-2 font-bold text-white">Dernières questions</h2>
            <ul className="space-y-1.5 text-sm text-gray-300">
              {d.recent.map((r) => <li key={r.id} className="rounded-xl bg-white/[0.04] p-2.5">{r.question}<span className="block text-xs text-gray-500">{r.category} · {r.role || '—'} · {fmtDateTime(r.createdAt)}</span></li>)}
            </ul>
          </section>
        </>
      )}
    </div>
  );
};

export default AdminAssistant;
