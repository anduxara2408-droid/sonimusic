import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, Loader, TrendingUp } from 'lucide-react';
import ProgramCard from '../../components/studio/ProgramCard';
import api from '../../lib/api';
import { formatMRU } from '../../lib/money';

const PAYOUT_STATUS = { REQUESTED: ['En cours', 'text-amber-300'], PAID: ['Versé', 'text-emerald-300'], REJECTED: ['Refusé', 'text-red-300'] };
const input = 'w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-amber-500';

// Ventes, solde et demandes de versement (artistes et labels).
const Earnings = () => {
  const [d, setD] = useState(null);
  const [form, setForm] = useState({ amount: '', method: 'bankily', phone: '', holderName: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [sending, setSending] = useState(false);
  const load = useCallback(() => api.get('/api/studio/earnings').then(({ data }) => setD(data)).catch(() => setD(false)), []);
  useEffect(() => { load(); }, [load]);

  const ask = async (e) => {
    e.preventDefault();
    setErr(''); setMsg(''); setSending(true);
    try {
      await api.post('/api/studio/payouts', { ...form, amount: Number(form.amount) });
      setMsg('Demande envoyée. Tu recevras un e-mail avec la référence du transfert.');
      setForm((f) => ({ ...f, amount: '' }));
      load();
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Demande impossible');
    } finally {
      setSending(false);
    }
  };

  if (d === null) return <div className="flex justify-center py-20"><Loader className="h-8 w-8 animate-spin text-amber-400" /></div>;
  if (d === false) return <p className="px-4 py-16 text-center text-gray-400">Page réservée aux artistes et labels.</p>;
  const pending = d.payouts.some((p) => p.status === 'REQUESTED');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <h1 className="flex items-center gap-2 text-2xl font-black text-white"><TrendingUp className="h-6 w-6 text-emerald-400" /> Ventes et revenus</h1>
      <p className="mt-1 text-sm text-gray-400">Tu reçois <b className="text-white">{d.percent} %</b> du prix de chaque vente confirmée. Les versements sont faits à la main par l’équipe DANBE MUSIC, dès {formatMRU(d.min)} de solde.</p>

      <ProgramCard />

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Solde', formatMRU(d.balance), 'text-emerald-300'], ['Disponible', formatMRU(d.available), 'text-white'], ['Ventes', d.sales, 'text-white'], ['30 derniers jours', formatMRU(d.earned30), 'text-white']].map(([l, v, c]) => (
          <div key={l} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs text-gray-400">{l}</p>
            <p className={`mt-1 text-xl font-black ${c}`}>{v}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-gray-500">Total gagné : {formatMRU(d.earned)} · déjà versé : {formatMRU(d.paid)}{d.reserved ? ` · en cours de versement : ${formatMRU(d.reserved)}` : ''}</p>

      <section className="mt-8 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-5">
        <h2 className="flex items-center gap-2 font-bold text-white"><CreditCard className="h-5 w-5 text-emerald-400" /> Demander un versement</h2>
        {pending ? <p className="mt-2 text-sm text-gray-300">Ta demande est en cours de traitement (en général sous 72 heures ouvrées).</p>
          : d.available < d.min ? <p className="mt-2 text-sm text-gray-300">Il te faut au moins {formatMRU(d.min)} disponibles pour demander un versement.</p>
          : (
            <form onSubmit={ask} className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-sm text-gray-300">Montant (MRU)
                <input type="number" min={d.min} max={d.available} value={form.amount} onChange={set('amount')} placeholder={`${d.min} à ${d.available}`} className={`${input} mt-1`} required />
              </label>
              <label className="text-sm text-gray-300">Recevoir par
                <select value={form.method} onChange={set('method')} className={`${input} mt-1`}>
                  {d.methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
              <label className="text-sm text-gray-300">Numéro qui recevra l’argent
                <input value={form.phone} onChange={set('phone')} inputMode="tel" placeholder="+222 …" className={`${input} mt-1`} required />
              </label>
              <label className="text-sm text-gray-300">Nom du titulaire du compte
                <input value={form.holderName} onChange={set('holderName')} className={`${input} mt-1`} required />
              </label>
              <div className="sm:col-span-2">
                {err && <p className="mb-2 text-sm text-red-300">{err}</p>}
                <button disabled={sending} className="rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-bold text-black hover:bg-emerald-400 disabled:opacity-50">{sending ? 'Envoi…' : 'Envoyer la demande'}</button>
              </div>
            </form>
          )}
        {msg && <p className="mt-2 text-sm text-emerald-300">{msg}</p>}
      </section>

      {d.byRelease.length > 0 && (
        <section className="mt-8">
          <h2 className="font-bold text-white">Par projet</h2>
          <div className="mt-2 divide-y divide-white/5 rounded-2xl border border-white/10">
            {d.byRelease.map((r) => (
              <div key={r.releaseId || r.title} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span className="truncate text-white">{r.title}</span>
                <span className="whitespace-nowrap text-gray-400">{r.sales} vente{r.sales > 1 ? 's' : ''} · <b className="text-emerald-300">{formatMRU(r.earned)}</b></span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="font-bold text-white">Relevé</h2>
          {d.entries.length === 0 ? <p className="mt-2 text-sm text-gray-500">Aucune opération pour l’instant.</p> : (
            <ul className="mt-2 divide-y divide-white/5 rounded-2xl border border-white/10">
              {d.entries.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                  <span className="min-w-0"><span className="block truncate text-gray-200">{e.note}</span><span className="text-xs text-gray-500">{new Date(e.createdAt).toLocaleString('fr-FR')}</span></span>
                  <span className={`whitespace-nowrap font-bold ${e.amount >= 0 ? 'text-emerald-300' : 'text-gray-300'}`}>{e.amount >= 0 ? '+' : ''}{formatMRU(e.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h2 className="font-bold text-white">Versements</h2>
          {d.payouts.length === 0 ? <p className="mt-2 text-sm text-gray-500">Aucun versement demandé.</p> : (
            <ul className="mt-2 divide-y divide-white/5 rounded-2xl border border-white/10">
              {d.payouts.map((p) => (
                <li key={p.id} className="p-3 text-sm">
                  <div className="flex justify-between gap-3"><b className="text-white">{formatMRU(p.amount)}</b><span className={PAYOUT_STATUS[p.status]?.[1]}>{PAYOUT_STATUS[p.status]?.[0]}</span></div>
                  <p className="text-xs text-gray-500">{new Date(p.createdAt).toLocaleDateString('fr-FR')} · {p.phone}{p.reference ? ` · réf. ${p.reference}` : ''}</p>
                  {p.note && <p className="text-xs text-red-300">{p.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};

export default Earnings;
