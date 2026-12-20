import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Loader, Save, Smartphone, XCircle } from 'lucide-react';
import api from '../../lib/api';
import { PageTitle, Stat, Tabs, fmtDateTime, inputCls } from './ui';

const fmt = (n, cur) => `${Number(n || 0).toLocaleString('fr-FR')} ${cur === 'XOF' ? 'FCFA' : 'MRU'}`;
const NAMES = { bankily: 'Bankily', masrvi: 'Masrvi', sedad: 'Sedad', click: 'Click', wave: 'Wave' };

// File des paiements à vérifier : on valide seulement après avoir vu l'argent arriver.
const Orders = ({ onCounts }) => {
  const [status, setStatus] = useState('SUBMITTED');
  const [d, setD] = useState(null);
  const [reason, setReason] = useState({});
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    setD(null);
    api.get('/api/admin/payments', { params: { status } }).then(({ data }) => { setD(data); onCounts?.(data); }).catch(() => setD({ orders: [], counts: [], sms: [] }));
  }, [status, onCounts]);
  useEffect(() => { load(); }, [load]);
  const count = (s) => d?.counts?.find((c) => c.status === s)?.n || 0;

  const confirm = async (o) => {
    if (!window.confirm(`As-tu bien reçu ${fmt(o.payAmount, o.payCurrency)} sur ${NAMES[o.method]} depuis le ${o.payerPhone} (transaction ${o.txRef}) ?`)) return;
    setMsg('');
    try { await api.post(`/api/admin/payments/${o.ref}/confirm`); setMsg(`Commande ${o.ref} validée : reçu envoyé, accès ouvert.`); load(); } catch (e) { setMsg(e.response?.data?.error || 'Erreur'); }
  };
  const reject = async (o) => {
    setMsg('');
    try { await api.post(`/api/admin/payments/${o.ref}/reject`, { reason: reason[o.ref] }); setMsg(`Commande ${o.ref} refusée.`); load(); } catch (e) { setMsg(e.response?.data?.error || 'Erreur'); }
  };

  return (
    <section>
      <Tabs items={[['SUBMITTED', `À vérifier${d ? ` (${count('SUBMITTED')})` : ''}`], ['PAID', 'Payées'], ['REJECTED', 'Refusées'], ['PENDING', 'En attente'], ['EXPIRED', 'Expirées']]} value={status} onChange={setStatus} />
      {msg && <p className="mb-3 text-sm text-amber-300">{msg}</p>}
      {!d ? <Loader className="h-6 w-6 animate-spin text-amber-400" /> : d.orders.length === 0 ? <p className="text-sm text-gray-500">Aucune commande.</p> : (
        <div className="space-y-3">
          {d.orders.map((o) => (
            <div key={o.ref} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-white">{o.ref} · {o.title}</p>
                  <p className="text-xs text-gray-400">Acheteur : {o.buyerName} ({o.buyerEmail}) · Artiste : {o.artistName}</p>
                  <p className="text-xs text-gray-500">Créée {fmtDateTime(o.createdAt)}{o.submittedAt ? ` · déclarée ${fmtDateTime(o.submittedAt)}` : ''}{o.paidAt ? ` · payée ${fmtDateTime(o.paidAt)}` : ''}{o.smsId ? ' · validée par SMS' : ''}</p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-black text-white">{fmt(o.payAmount || o.amount, o.payCurrency)}</p>
                  {o.method && <p className="text-xs text-gray-400">{NAMES[o.method]}{o.payCurrency === 'XOF' ? ` · prix ${fmt(o.amount)}` : ''}</p>}
                </div>
              </div>
              {o.txRef && (
                <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-black/30 p-3 text-sm sm:grid-cols-2">
                  <p className="text-gray-300">Numéro payeur : <b className="text-white">{o.payerPhone}</b></p>
                  <p className="text-gray-300">Transaction : <b className="font-mono text-white">{o.txRef}</b></p>
                </div>
              )}
              {o.status === 'PAID' && <p className="mt-2 text-xs text-gray-500">Artiste : {fmt(o.artistShare)} · DANBE MUSIC : {fmt(o.platformShare)}</p>}
              {o.rejectReason && <p className="mt-2 text-xs text-red-300">Motif : {o.rejectReason}</p>}
              {o.status === 'SUBMITTED' && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button onClick={() => confirm(o)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-black hover:bg-emerald-400"><CheckCircle2 className="h-4 w-4" /> Argent reçu, valider</button>
                  <input value={reason[o.ref] || ''} onChange={(e) => setReason((r) => ({ ...r, [o.ref]: e.target.value }))} placeholder="Motif du refus (envoyé au client)" className={`${inputCls} min-w-[220px] flex-1`} />
                  <button disabled={(reason[o.ref] || '').trim().length < 5} onClick={() => reject(o)} className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/80 px-4 py-2 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-40"><XCircle className="h-4 w-4" /> Refuser</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {d?.sms?.length > 0 && (
        <details className="mt-6 rounded-2xl border border-white/10 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-gray-300">Derniers SMS reçus du téléphone marchand</summary>
          <ul className="mt-3 space-y-2 text-xs">
            {d.sms.map((s) => (
              <li key={s.id} className="rounded-lg bg-black/30 p-2 text-gray-300">
                <span className="text-gray-500">{fmtDateTime(s.receivedAt)} · {s.sender}</span> {s.orderId ? <b className="text-emerald-300">· rapproché</b> : null}
                <p>{s.body}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
};

const Payouts = () => {
  const [status, setStatus] = useState('REQUESTED');
  const [rows, setRows] = useState(null);
  const [f, setF] = useState({});
  const [msg, setMsg] = useState('');
  const load = useCallback(() => { setRows(null); api.get('/api/admin/payouts', { params: { status } }).then(({ data }) => setRows(data)).catch(() => setRows([])); }, [status]);
  useEffect(() => { load(); }, [load]);
  const decide = async (p, paid) => {
    setMsg('');
    if (paid && !window.confirm(`Confirmer que tu as envoyé ${fmt(p.amount)} au ${p.phone} ?`)) return;
    try { await api.post(`/api/admin/payouts/${p.id}/decide`, { paid, reference: f[p.id]?.reference, note: f[p.id]?.note }); setMsg('Enregistré, l’artiste a été prévenu.'); load(); } catch (e) { setMsg(e.response?.data?.error || 'Erreur'); }
  };
  const set = (id, k) => (e) => setF((x) => ({ ...x, [id]: { ...x[id], [k]: e.target.value } }));
  return (
    <section>
      <Tabs items={[['REQUESTED', 'À verser'], ['PAID', 'Versés'], ['REJECTED', 'Refusés']]} value={status} onChange={setStatus} />
      {msg && <p className="mb-3 text-sm text-amber-300">{msg}</p>}
      {!rows ? <Loader className="h-6 w-6 animate-spin text-amber-400" /> : rows.length === 0 ? <p className="text-sm text-gray-500">Aucune demande.</p> : (
        <div className="space-y-3">
          {rows.map((p) => (
            <div key={p.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="break-words font-bold text-white">{p.artistName} <span className="text-xs font-normal text-gray-400">({p.email})</span></p>
                  <p className="text-sm text-gray-300">{NAMES[p.method]} · <b>{p.phone}</b> · titulaire : {p.holderName}</p>
                  <p className="text-xs text-gray-500">Demandé {fmtDateTime(p.createdAt)} · solde actuel {fmt(p.balance)}{p.reference ? ` · réf. ${p.reference}` : ''}</p>
                  {p.note && <p className="text-xs text-red-300">{p.note}</p>}
                </div>
                <p className="text-xl font-black text-white">{fmt(p.amount)}</p>
              </div>
              {p.status === 'REQUESTED' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <input value={f[p.id]?.reference || ''} onChange={set(p.id, 'reference')} placeholder="Référence du transfert" className={`${inputCls} min-w-[180px]`} />
                  <button onClick={() => decide(p, true)} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-black hover:bg-emerald-400">Versement fait</button>
                  <input value={f[p.id]?.note || ''} onChange={set(p.id, 'note')} placeholder="Motif du refus" className={`${inputCls} min-w-[180px] flex-1`} />
                  <button onClick={() => decide(p, false)} className="rounded-lg bg-red-500/80 px-4 py-2 text-sm font-bold text-white hover:bg-red-500">Refuser</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

const MethodSettings = () => {
  const [d, setD] = useState(null);
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState('');
  useEffect(() => {
    api.get('/api/admin/payments/settings').then(({ data }) => {
      setD(data);
      setForm(Object.fromEntries(data.methods.map((m) => [m.id, { number: m.number, holder: m.holder, enabled: m.enabled }])));
    }).catch(() => setD(false));
  }, []);
  const save = async () => {
    setMsg('');
    try { await api.put('/api/admin/payments/settings', { methods: form }); setMsg('Enregistré.'); } catch (e) { setMsg(e.response?.data?.error || 'Erreur'); }
  };
  if (!d) return d === false ? <p className="text-sm text-red-300">Erreur de chargement.</p> : <Loader className="h-6 w-6 animate-spin text-amber-400" />;
  const set = (id, k, v) => setForm((x) => ({ ...x, [id]: { ...x[id], [k]: v } }));
  return (
    <section>
      <p className="mb-4 text-sm text-gray-400">Les numéros sont enregistrés dans la base de données (jamais dans le code). Ils s’affichent seulement sur la page de paiement d’un client connecté qui a une commande en cours.</p>
      <div className="space-y-3">
        {d.methods.map((m) => (
          <div key={m.id} className="grid grid-cols-1 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:grid-cols-[140px_1fr_1fr_auto]">
            <p className="font-bold text-white">{m.name} <span className="block text-xs font-normal text-gray-500">{m.country} · {m.currency === 'XOF' ? 'FCFA' : 'MRU'}</span></p>
            <input value={form[m.id]?.number || ''} onChange={(e) => set(m.id, 'number', e.target.value)} placeholder="Numéro marchand" className={inputCls} />
            <input value={form[m.id]?.holder || ''} onChange={(e) => set(m.id, 'holder', e.target.value)} placeholder="Nom affiché (facultatif)" className={inputCls} />
            <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={Boolean(form[m.id]?.enabled)} onChange={(e) => set(m.id, 'enabled', e.target.checked)} /> Actif</label>
          </div>
        ))}
      </div>
      <button onClick={save} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black"><Save className="h-4 w-4" /> Enregistrer</button>
      {msg && <span className="ml-3 text-sm text-amber-300">{msg}</span>}
      <div className="mt-6 rounded-xl border border-white/10 p-4 text-sm text-gray-300">
        <p className="flex items-center gap-2 font-semibold text-white"><Smartphone className="h-4 w-4 text-amber-400" /> Validation automatique par SMS : {d.smsEnabled ? <span className="text-emerald-300">active</span> : <span className="text-gray-400">pas encore branchée</span>}</p>
        <p className="mt-1 text-xs text-gray-400">Quand un téléphone Android avec les comptes marchands transférera les SMS reçus, une commande sera validée seule si l’identifiant de transaction ET le montant correspondent exactement. Sinon, elle reste ici pour ta vérification.</p>
      </div>
    </section>
  );
};

const AdminPayments = () => {
  const [tab, setTab] = useState('orders');
  const [totals, setTotals] = useState(null);
  const onCounts = useCallback((data) => setTotals(data.totals), []);
  return (
    <div>
      <PageTitle icon={CreditCard} title="Paiements">Vérifie chaque paiement sur ton téléphone avant de valider. Une commande n’est jamais payée tant qu’elle n’est pas validée ici (ou par le SMS de l’opérateur).</PageTitle>
      {totals && (
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Ventes confirmées" value={totals.sales} />
          <Stat label="Chiffre d’affaires" value={fmt(totals.revenue)} />
          <Stat label="Part des artistes" value={fmt(totals.artists)} />
          <Stat label="Part DANBE MUSIC" value={fmt(totals.platform)} tone="text-amber-300" />
        </div>
      )}
      <Tabs items={[['orders', 'Commandes'], ['payouts', 'Versements aux artistes'], ['settings', 'Numéros de paiement']]} value={tab} onChange={setTab} />
      <div className="mt-2">
        {tab === 'orders' && <Orders onCounts={onCounts} />}
        {tab === 'payouts' && <Payouts />}
        {tab === 'settings' && <MethodSettings />}
      </div>
    </div>
  );
};

export default AdminPayments;
