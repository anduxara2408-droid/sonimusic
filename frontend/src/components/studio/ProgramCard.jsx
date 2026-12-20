import React, { useEffect, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import api, { formatCount } from '../../lib/api';

const Bar = ({ label, now, goal, ok }) => (
  <div>
    <div className="flex justify-between text-xs text-gray-300"><span>{label}</span><span className={ok ? 'font-bold text-emerald-300' : ''}>{formatCount(now)} / {formatCount(goal)}</span></div>
    <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${ok ? 'bg-emerald-400' : 'bg-amber-400'}`} style={{ width: `${Math.min(100, (now / goal) * 100)}%` }} /></div>
  </div>
);

// Progression vers les seuils du programme créateurs. Mesure seulement : aucun versement automatique.
export default function ProgramCard() {
  const [p, setP] = useState(null);
  const [shares, setShares] = useState([]);
  useEffect(() => { api.get('/api/studio/program').then(({ data }) => setP(data)).catch(() => {}); }, []);
  useEffect(() => { api.get('/api/studio/shares').then(({ data }) => setShares(data || [])).catch(() => {}); }, []);
  if (!p) return null;
  return (
    <section className="mt-6 rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/10 to-fuchsia-700/10 p-5">
      <h2 className="flex items-center gap-2 font-bold text-white"><Sparkles className="h-4 w-4 text-amber-300" /> Programme créateurs</h2>
      <p className="mt-1 text-sm text-gray-300">
        {p.enabled
          ? `Atteins ${formatCount(p.followers)} abonnés et ${formatCount(p.plays)} écoutes sur ${p.days} jours pour être étudié par l’équipe.`
          : `Programme en préparation. Objectifs prévus : ${formatCount(p.followers)} abonnés et ${formatCount(p.plays)} écoutes sur ${p.days} jours.`}
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Bar label="Abonnés" now={p.followersNow} goal={p.followers} ok={p.followersOk} />
        <Bar label={`Écoutes (${p.days} jours)`} now={p.playsNow} goal={p.plays} ok={p.playsOk} />
      </div>
      {p.eligible && p.enabled && <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Seuils atteints : contacte le service client pour ton dossier.</p>}
      {shares.length > 0 && (
        <div className="mt-4 rounded-xl bg-black/20 p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Tes parts mensuelles</p>
          <ul className="mt-2 space-y-1 text-sm text-gray-200">
            {shares.map((s) => (
              <li key={s.month} className="flex justify-between gap-3"><span>{s.month} · {formatCount(s.plays)} écoutes</span><span className={s.status === 'PAID' ? 'font-bold text-emerald-300' : 'text-amber-300'}>{s.amount} {s.currency} · {s.status === 'PAID' ? 'versée' : 'en attente'}</span></li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-xs text-gray-500">Atteindre les seuils ne garantit aucun montant : le soutien est décidé par l’équipe selon les revenus disponibles et versé manuellement.</p>
    </section>
  );
}
