import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Loader } from 'lucide-react';
import api from '../../lib/api';
import { Badge, PageTitle, Stat, fmtDateTime, inputCls } from './ui';

const mru = (n) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} MRU`;
const NAMES = { bankily: 'Bankily', masrvi: 'Masrvi', sedad: 'Sedad', click: 'Click', wave: 'Wave' };
const thisMonth = () => new Date().toISOString().slice(0, 7);

const Row = ({ label, value, hint, strong }) => (
  <div className="flex items-baseline justify-between gap-3 border-b border-white/5 py-2 last:border-0">
    <div className="min-w-0"><p className={`text-sm ${strong ? 'font-bold text-white' : 'text-gray-300'}`}>{label}</p>{hint && <p className="text-xs text-gray-500">{hint}</p>}</div>
    <p className={`whitespace-nowrap text-sm ${strong ? 'text-lg font-black text-amber-300' : 'font-semibold text-white'}`}>{value}</p>
  </div>
);

// Tableau de bord de l'argent : estimation à comparer avec les soldes réels Bankily / Masrvi.
export default function AdminFinance() {
  const [month, setMonth] = useState(thisMonth());
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    setD(null); setErr('');
    api.get('/api/admin/finance', { params: { month } }).then(({ data }) => setD(data)).catch((e) => setErr(e.response?.data?.error || 'Chargement impossible'));
  }, [month]);

  const max = Math.max(1, ...(d?.daily || []).map((x) => x.gross));
  const late = d && d.pending.n > 0 && d.pending.oldestHours >= 24;

  return (
    <div>
      <PageTitle icon={CreditCard} title="Argent">Ventes, ce que tu dois aux créateurs et ce qui reste au site. C’est une estimation : compare-la avec les soldes de ton application.</PageTitle>
      <div className="mb-5 flex items-center gap-3">
        <label className="text-sm text-gray-400">Mois</label>
        <input type="month" value={month} max={thisMonth()} onChange={(e) => setMonth(e.target.value || thisMonth())} className={inputCls} />
      </div>
      {err && <p className="text-red-300">{err}</p>}
      {!d && !err && <Loader className="h-6 w-6 animate-spin text-amber-400" />}
      {d && (
        <div className="space-y-6">
          {d.pending.n > 0 && (
            <Link to="/admin/payments" className={`block rounded-2xl border p-4 ${late ? 'border-red-500/40 bg-red-500/10' : 'border-amber-500/30 bg-amber-500/[0.07]'}`}>
              <p className={`text-sm font-bold ${late ? 'text-red-200' : 'text-amber-200'}`}>
                {d.pending.n} paiement{d.pending.n > 1 ? 's' : ''} à vérifier ({mru(d.pending.amount)}){late ? ` · le plus ancien attend depuis ${Math.floor(d.pending.oldestHours)} h` : ''}
              </p>
              <ul className="mt-2 space-y-1 text-xs text-gray-300">
                {d.pendingList.map((o) => <li key={o.ref}>{o.ref} · {o.title} · {mru(o.amount)} · {NAMES[o.method] || o.method} · {fmtDateTime(o.submittedAt)}</li>)}
              </ul>
            </Link>
          )}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Ventes du mois" value={d.sales.orders} hint="commandes payées" />
            <Stat label="Encaissé" value={mru(d.sales.gross)} tone="text-emerald-300" />
            <Stat label="Part du site (40 %)" value={mru(d.sales.platformShare)} tone="text-amber-300" />
            <Stat label="Part des créateurs" value={mru(d.sales.artistShare)} />
          </div>

          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="font-bold text-white">Ventes par jour</h2>
            <div className="mt-3 flex h-28 items-end gap-[3px]">
              {d.daily.map((x) => (
                <div key={x.day} title={`${new Date(x.day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} : ${mru(x.gross)}`}
                  className={`flex-1 rounded-t ${x.gross ? 'bg-emerald-500' : 'bg-white/10'}`} style={{ height: `${Math.max(4, (x.gross / max) * 100)}%` }} />
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 className="font-bold text-white">Où est l’argent (estimation)</h2>
              <Row label="Reçu depuis le début" value={mru(d.estimate.received)} hint="ventes validées + revenus du site notés" />
              <Row label="Déjà versé" value={`− ${mru(d.estimate.out)}`} hint="versements aux créateurs et parts du mois payées" />
              <Row label="Devrait être sur tes portefeuilles" value={mru(d.estimate.onHand)} strong />
              <Row label="À garder pour les créateurs" value={`− ${mru(d.estimate.toKeep)}`} hint={`soldes à verser et parts du mois en attente · ${d.owed.readyCreators} créateur(s) peuvent demander un versement`} />
              <Row label="Reste au site" value={mru(d.estimate.siteOwn)} strong />
            </section>

            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 className="font-bold text-white">Versements aux créateurs</h2>
              <Row label="Versé ce mois" value={mru(d.payouts.paidMonth)} />
              <Row label="Versé depuis le début" value={mru(d.payouts.paidAll)} />
              <Row label="Demandes à traiter" value={`${d.payouts.requestedCount} · ${mru(d.payouts.requestedSum)}`} />
              <Row label="Autres revenus du site ce mois" value={mru(d.extra.month)} hint="sponsors, pubs, mises en avant (onglet Revenus)" />
              {d.payouts.requestedCount > 0 && <Link to="/admin/payments" className="mt-3 inline-block text-sm font-semibold text-amber-400 hover:underline">Traiter les versements</Link>}
            </section>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 className="font-bold text-white">Par moyen de paiement</h2>
              {d.byMethod.length === 0 ? <p className="mt-2 text-sm text-gray-500">Aucune vente ce mois-ci.</p> : d.byMethod.map((m) => (
                <Row key={m.method} label={NAMES[m.method] || m.method} value={mru(m.gross)} hint={`${m.orders} commande${m.orders > 1 ? 's' : ''}`} />
              ))}
            </section>
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 className="font-bold text-white">Meilleures ventes du mois</h2>
              {d.top.length === 0 ? <p className="mt-2 text-sm text-gray-500">Aucune vente ce mois-ci.</p> : d.top.map((t) => (
                <Row key={`${t.releaseId}-${t.title}`} label={t.title} value={mru(t.gross)} hint={`${t.sales} vente${t.sales > 1 ? 's' : ''}`} />
              ))}
            </section>
          </div>
          <p className="text-xs text-gray-500"><Badge tone="gray">Note</Badge> Les chiffres viennent des commandes validées et des versements enregistrés sur le site. Les frais de ton opérateur et les opérations faites hors du site ne sont pas comptés.</p>
        </div>
      )}
    </div>
  );
}
