import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, ChevronRight, CreditCard, FileText, Loader, TrendingUp } from 'lucide-react';
import ProgramCard from '../../components/studio/ProgramCard';
import StatementButton from '../../components/StatementButton';
import api from '../../lib/api';
import { formatMRU } from '../../lib/money';

const PAYOUT_STATUS = { REQUESTED: ['En cours', 'text-amber-300'], PAID: ['Versé', 'text-emerald-300'], REJECTED: ['Refusé', 'text-red-300'] };
const ENTRY_TYPE = { SALE: 'Vente', PAYOUT: 'Versement', REVERSAL: 'Vente annulée' };
const PERIODS = [['30', '30 jours'], ['90', '90 jours'], ['365', '1 an'], ['all', 'Tout']];
const TABS = [['projets', 'Par projet'], ['releve', 'Relevé'], ['versements', 'Versements']];
const input = 'w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-amber-500';
const when = (x) => new Date(x).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

const Row = ({ k, v }) => (
  <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs"><span className="text-gray-500">{k}</span><span className="min-w-0 break-words text-right text-gray-200">{v}</span></div>
);

// Un projet : on touche la ligne pour voir les ventes une par une.
const ProjectRow = ({ r }) => {
  const [open, setOpen] = useState(false);
  const [sales, setSales] = useState(null);
  const [err, setErr] = useState('');
  const toggle = () => {
    setOpen((o) => !o);
    if (sales || err) return;
    api.get('/api/studio/earnings/sales', { params: r.releaseId ? { releaseId: r.releaseId } : { title: r.title } })
      .then(({ data }) => setSales(data.sales)).catch((e) => setErr(e.response?.data?.error || 'Détail indisponible'));
  };
  return (
    <div>
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left hover:bg-white/5">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-semibold text-white">{r.title}</span>
          <span className="text-xs text-gray-400">{r.sales} vente{r.sales > 1 ? 's' : ''}</span>
        </span>
        <b className="flex-shrink-0 text-sm text-emerald-300">{formatMRU(r.earned)}</b>
        <ChevronRight className={`h-4 w-4 flex-shrink-0 text-gray-500 transition ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-white/5 bg-black/20 px-3 py-2">
          {err && <p className="text-xs text-red-300">{err}</p>}
          {!sales && !err && <Loader className="my-2 h-4 w-4 animate-spin text-amber-400" />}
          {sales && sales.length === 0 && <p className="text-xs text-gray-500">Aucune vente confirmée.</p>}
          {sales && sales.length > 0 && (
            <ul className="divide-y divide-white/5">
              {sales.map((x) => (
                <li key={x.ref} className="py-2">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0 text-xs text-gray-300">{when(x.at)}<span className="block truncate text-gray-500">{x.ref}{x.buyer ? ` · ${x.buyer}` : ''}</span></span>
                    <span className="flex-shrink-0 text-right text-xs"><b className="block text-emerald-300">+{formatMRU(x.share)}</b><span className="text-gray-500">sur {formatMRU(x.amount)}</span></span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

// Une opération du relevé : on touche la ligne pour voir la commande liée.
const EntryRow = ({ e }) => {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start gap-3 p-3 text-left hover:bg-white/5">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm text-gray-200">{e.note || ENTRY_TYPE[e.type] || e.type}</span>
          <span className="text-xs text-gray-500">{when(e.createdAt)}</span>
        </span>
        <span className={`flex-shrink-0 text-sm font-bold ${e.amount >= 0 ? 'text-emerald-300' : 'text-gray-300'}`}>{e.amount >= 0 ? '+' : ''}{formatMRU(e.amount)}</span>
        <ChevronRight className={`mt-0.5 h-4 w-4 flex-shrink-0 text-gray-500 transition ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="space-y-1 border-t border-white/5 bg-black/20 px-3 py-2">
          <Row k="Type" v={ENTRY_TYPE[e.type] || e.type} />
          <Row k="Date et heure" v={when(e.createdAt)} />
          {e.ref && <Row k="Commande" v={e.ref} />}
          {e.title && <Row k="Titre" v={e.title} />}
          {e.gross != null && <Row k="Prix payé par l’acheteur" v={formatMRU(e.gross)} />}
          <Row k="Montant sur ton solde" v={`${e.amount >= 0 ? '+' : ''}${formatMRU(e.amount)}`} />
        </div>
      )}
    </li>
  );
};

// Relevé détaillé, 50 lignes à la fois, selon la période choisie.
const StatementList = ({ period }) => {
  const [items, setItems] = useState(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = useCallback((before) => {
    setBusy(true); setErr('');
    return api.get('/api/studio/earnings/entries', { params: { period, ...(before ? { before } : {}) } })
      .then(({ data }) => { setItems((cur) => (before && cur ? [...cur, ...data.entries] : data.entries)); setMore(data.hasMore); })
      .catch((e) => setErr(e.response?.data?.error || 'Relevé indisponible'))
      .finally(() => setBusy(false));
  }, [period]);
  useEffect(() => { setItems(null); load(); }, [load]);
  if (err) return <p className="mt-3 text-sm text-red-300">{err}</p>;
  if (!items) return <div className="flex justify-center py-6"><Loader className="h-5 w-5 animate-spin text-amber-400" /></div>;
  if (items.length === 0) return <p className="mt-3 text-sm text-gray-500">Aucune opération sur cette période.</p>;
  return (
    <>
      <ul className="mt-3 divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10">{items.map((e) => <EntryRow key={e.id} e={e} />)}</ul>
      {more && <button type="button" onClick={() => load(items[items.length - 1].id)} disabled={busy} className="mt-3 w-full rounded-xl border border-white/15 py-2.5 text-sm font-semibold text-gray-200 hover:bg-white/5 disabled:opacity-50">{busy ? 'Chargement…' : 'Voir plus'}</button>}
    </>
  );
};

// Ventes, solde, relevé et demandes de versement (artistes, labels et beatmakers).
const Earnings = () => {
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('projets');
  const [period, setPeriod] = useState('30');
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
  if (d === false) return <p className="px-4 py-16 text-center text-gray-400">Page réservée aux artistes, labels et beatmakers.</p>;
  const pending = d.payouts.some((p) => p.status === 'REQUESTED');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="mx-auto w-full max-w-4xl overflow-x-hidden px-4 py-6">
      <h1 className="flex items-center gap-2 text-2xl font-black text-white"><TrendingUp className="h-6 w-6 flex-shrink-0 text-emerald-400" /> Ventes et revenus</h1>
      <p className="mt-1 text-sm text-gray-400">Tu reçois <b className="text-white">{d.percent} %</b> du prix de chaque vente confirmée. Les versements sont faits à la main par l’équipe DANBE MUSIC, dès {formatMRU(d.min)} de solde.</p>

      <ProgramCard />

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Solde', formatMRU(d.balance), 'text-emerald-300'], ['Disponible', formatMRU(d.available), 'text-white'], ['Ventes', d.sales, 'text-white'], ['30 derniers jours', formatMRU(d.earned30), 'text-white']].map(([l, v, c]) => (
          <div key={l} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs text-gray-400">{l}</p>
            <p className={`mt-1 break-words text-xl font-black ${c}`}>{v}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-gray-500">Total gagné : {formatMRU(d.earned)} · déjà versé : {formatMRU(d.paid)}{d.reserved ? ` · en cours de versement : ${formatMRU(d.reserved)}` : ''}</p>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-5">
          <h2 className="flex items-center gap-2 font-bold text-white"><CreditCard className="h-5 w-5 flex-shrink-0 text-emerald-400" /> Demander un versement</h2>
          {pending ? <p className="mt-2 text-sm text-gray-300">Ta demande est en cours de traitement (en général sous 72 heures ouvrées).</p>
            : d.available < d.min ? <p className="mt-2 text-sm text-gray-300">Il te faut au moins {formatMRU(d.min)} disponibles pour demander un versement.</p>
            : (
              <form onSubmit={ask} className="mt-3 grid grid-cols-1 gap-3">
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
                <div>
                  {err && <p className="mb-2 text-sm text-red-300">{err}</p>}
                  <button disabled={sending} className="rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-bold text-black hover:bg-emerald-400 disabled:opacity-50">{sending ? 'Envoi…' : 'Envoyer la demande'}</button>
                </div>
              </form>
            )}
          {msg && <p className="mt-2 text-sm text-emerald-300">{msg}</p>}
        </section>

        <section className="min-w-0 rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-5">
          <h2 className="flex items-center gap-2 font-bold text-white"><FileText className="h-5 w-5 flex-shrink-0 text-amber-400" /> Relevé officiel (PDF)</h2>
          <p className="mt-2 text-sm text-gray-300">Un document avec le logo DANBE MUSIC, la date et l’heure exactes du téléchargement, tes informations de compte, tes ventes et tes versements. Utile pour appuyer une réclamation.</p>
          <p className="mt-3 text-xs text-gray-400">Période du relevé</p>
          <div className="mt-1 grid grid-cols-4 gap-1.5">
            {PERIODS.map(([v, l]) => (
              <button key={v} type="button" onClick={() => setPeriod(v)} className={`rounded-lg px-1 py-2 text-xs font-semibold ${period === v ? 'bg-amber-500 text-black' : 'border border-white/15 text-gray-300 hover:bg-white/5'}`}>{l}</button>
            ))}
          </div>
          <StatementButton className="mt-4" path="/api/me/statements/earnings" params={{ period }} />
          <p className="mt-3 flex items-start gap-1.5 text-xs text-gray-500"><BadgeCheck className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-400" /><span>Chaque relevé a un numéro unique. Le service client peut le vérifier sur <Link to="/verifier" className="text-amber-300 underline">la page de vérification</Link>.</span></p>
        </section>
      </div>

      <div className="mt-8 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1" role="tablist">
        {TABS.map(([v, l]) => (
          <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={`rounded-lg px-2 py-2.5 text-sm font-semibold ${tab === v ? 'bg-white text-black' : 'text-gray-300 hover:bg-white/5'}`}>{l}</button>
        ))}
      </div>

      {tab === 'projets' && (
        d.byRelease.length === 0 ? <p className="mt-4 text-sm text-gray-500">Aucune vente pour l’instant. Touche un projet ici dès ta première vente pour voir le détail.</p> : (
          <>
            <p className="mt-3 text-xs text-gray-500">Touche un projet pour voir ses ventes une par une.</p>
            <div className="mt-2 divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10">
              {d.byRelease.map((r) => <ProjectRow key={r.releaseId || r.title} r={r} />)}
            </div>
          </>
        )
      )}

      {tab === 'releve' && (
        <>
          <p className="mt-3 text-xs text-gray-500">Toutes tes opérations, de la plus récente à la plus ancienne. Touche une ligne pour voir la commande. La période choisie plus haut s’applique aussi au PDF.</p>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {PERIODS.map(([v, l]) => (
              <button key={v} type="button" onClick={() => setPeriod(v)} className={`rounded-lg px-1 py-2 text-xs font-semibold ${period === v ? 'bg-amber-500 text-black' : 'border border-white/15 text-gray-300 hover:bg-white/5'}`}>{l}</button>
            ))}
          </div>
          <StatementList period={period} />
        </>
      )}

      {tab === 'versements' && (
        d.payouts.length === 0 ? <p className="mt-4 text-sm text-gray-500">Aucun versement demandé.</p> : (
          <ul className="mt-4 divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10">
            {d.payouts.map((p) => (
              <li key={p.id} className="p-3 text-sm">
                <div className="flex justify-between gap-3"><b className="text-white">{formatMRU(p.amount)}</b><span className={PAYOUT_STATUS[p.status]?.[1]}>{PAYOUT_STATUS[p.status]?.[0]}</span></div>
                <p className="mt-0.5 break-words text-xs text-gray-500">{new Date(p.createdAt).toLocaleDateString('fr-FR')} · {p.phone}{p.reference ? ` · réf. ${p.reference}` : ''}</p>
                {p.note && <p className="mt-0.5 break-words text-xs text-red-300">{p.note}</p>}
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
};

export default Earnings;
