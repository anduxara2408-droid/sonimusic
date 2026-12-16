import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, Loader, ShieldCheck, Smartphone, XCircle } from 'lucide-react';
import api from '../../lib/api';

const fmt = (n, cur) => `${Number(n || 0).toLocaleString('fr-FR')} ${cur === 'XOF' ? 'FCFA' : 'MRU'}`;

const Countdown = ({ until, onEnd }) => {
  const [left, setLeft] = useState(() => new Date(until) - Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      const l = new Date(until) - Date.now();
      setLeft(l);
      if (l <= 0) { clearInterval(t); onEnd?.(); }
    }, 1000);
    return () => clearInterval(t);
  }, [until, onEnd]);
  const s = Math.max(0, Math.floor(left / 1000));
  return <span className="tabular-nums">{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>;
};

const CopyBtn = ({ text }) => {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => {}); }}
      className="rounded-md border border-white/15 px-2 py-1 text-[11px] font-semibold text-gray-200 hover:bg-white/10">
      {done ? 'Copié' : 'Copier'}
    </button>
  );
};

// Page de paiement : le fan paie sur notre numéro, puis déclare l'identifiant de transaction.
// La commande devient « payée » uniquement après vérification (équipe ou SMS de l'opérateur).
const Checkout = () => {
  const { ref } = useParams();
  const [o, setO] = useState(null);
  const [error, setError] = useState('');
  const [method, setMethod] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [txRef, setTxRef] = useState('');
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(() => {
    api.get(`/api/orders/${ref}`).then(({ data }) => {
      setO(data);
      setMethod((m) => m || data.methods?.[0]?.id || '');
    }).catch((e) => setError(e.response?.data?.error || 'Commande introuvable'));
  }, [ref]);
  useEffect(() => { load(); }, [load]);
  // Pendant la vérification, on actualise toutes les 20 secondes.
  useEffect(() => {
    if (o?.status !== 'SUBMITTED') return undefined;
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [o?.status, load]);

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSending(true);
    try {
      await api.post(`/api/orders/${ref}/submit`, { method, payerPhone, txRef });
      load();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Envoi impossible');
    } finally {
      setSending(false);
    }
  };
  const cancel = async () => {
    if (!window.confirm('Annuler cette commande ?')) return;
    await api.post(`/api/orders/${ref}/cancel`).catch(() => {});
    load();
  };

  if (error) return <div className="mx-auto max-w-lg px-4 py-16 text-center text-gray-300">{error}<br /><Link to="/achats" className="mt-4 inline-block text-amber-400">Mes achats</Link></div>;
  if (!o) return <div className="flex justify-center py-20"><Loader className="h-8 w-8 animate-spin text-amber-400" /></div>;

  const m = o.methods?.find((x) => x.id === method);

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6">
      <p className="text-xs font-bold uppercase tracking-widest text-amber-400">Commande {o.ref}</p>
      <h1 className="mt-1 text-2xl font-black text-white">{o.title}</h1>
      <p className="mt-1 text-sm text-gray-400">Prix : <b className="text-white">{fmt(o.amount)}</b></p>

      {o.status === 'PAID' && (
        <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
          <p className="mt-2 text-lg font-bold text-white">Paiement confirmé</p>
          {o.kind === 'TIP' ? (
            <>
              <p className="text-sm text-gray-300">Merci pour ton soutien ! Ton reçu a été envoyé par e-mail et l’artiste a été prévenu.</p>
              <Link to="/" className="mt-4 inline-block rounded-full bg-emerald-500 px-6 py-3 text-sm font-bold text-black">Retour à DANBE MUSIC</Link>
            </>
          ) : o.kind === 'BADGE' ? (
            <>
              <p className="text-sm text-gray-300">Ton reçu a été envoyé par e-mail. Ton badge et les fonctions certifiées s’ouvrent dans environ 30 minutes.</p>
              <Link to="/certification" className="mt-4 inline-block rounded-full bg-sky-500 px-6 py-3 text-sm font-bold text-black">Voir ma certification</Link>
            </>
          ) : (
            <>
              <p className="text-sm text-gray-300">Ton reçu a été envoyé par e-mail. Le projet est disponible en écoute complète et en téléchargement.</p>
              <Link to="/achats" className="mt-4 inline-block rounded-full bg-emerald-500 px-6 py-3 text-sm font-bold text-black">Ouvrir Mes achats</Link>
            </>
          )}
        </div>
      )}
      {o.status === 'SUBMITTED' && (
        <div className="mt-6 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-5">
          <p className="flex items-center gap-2 font-bold text-white"><Loader className="h-5 w-5 animate-spin text-blue-300" /> Paiement en cours de vérification</p>
          <p className="mt-2 text-sm text-gray-300">Nous vérifions la réception de <b>{fmt(o.payAmount, o.payCurrency)}</b> (transaction {o.txRef}). Tu recevras un e-mail dès la confirmation, en général rapidement et au plus tard sous 24 heures. Tu peux fermer cette page.</p>
        </div>
      )}
      {o.status === 'REJECTED' && (
        <div className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-5">
          <p className="flex items-center gap-2 font-bold text-white"><XCircle className="h-5 w-5 text-red-400" /> Paiement non confirmé</p>
          <p className="mt-2 text-sm text-gray-300">{o.rejectReason}</p>
          <Link to="/contact?type=paiement" className="mt-3 inline-block text-sm font-semibold text-amber-400">Contacter le service client</Link>
        </div>
      )}
      {['EXPIRED', 'CANCELLED'].includes(o.status) && (
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-gray-300">
          Cette commande n’est plus active{o.status === 'EXPIRED' ? ' (délai de 30 minutes dépassé)' : ''}.
          {o.beatId && <Link to={`/beat/${o.beatId}`} className="ml-1 font-semibold text-amber-400">Relancer l’achat</Link>}
          {o.kind === 'TIP' && <Link to="/artists" className="ml-1 font-semibold text-amber-400">Retrouver les artistes</Link>}
          {o.releaseId && <Link to={`/release/${o.releaseId}`} className="ml-1 font-semibold text-amber-400">Relancer l’achat</Link>}
          <p className="mt-2 text-xs text-gray-500">Si tu as déjà payé, contacte le service client avec l’identifiant de transaction : nous retrouverons ton paiement.</p>
        </div>
      )}

      {o.status === 'PENDING' && (
        <>
          <p className="mt-4 flex items-center gap-2 text-sm text-amber-300"><Clock className="h-4 w-4" /> Commande réservée encore <Countdown until={o.expiresAt} onEnd={load} /></p>

          <h2 className="mt-6 text-sm font-bold uppercase tracking-wide text-gray-400">1. Choisis ton moyen de paiement</h2>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {o.methods.map((x) => (
              <button key={x.id} type="button" onClick={() => setMethod(x.id)}
                className={`rounded-xl border p-3 text-left transition ${method === x.id ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'}`}>
                <p className="font-bold text-white">{x.name}</p>
                <p className="text-[11px] text-gray-400">{x.country}</p>
              </button>
            ))}
          </div>

          {m && (
            <>
              <h2 className="mt-6 text-sm font-bold uppercase tracking-wide text-gray-400">2. Envoie le montant exact</h2>
              <div className="mt-2 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-transparent p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-gray-400">Montant à envoyer</p>
                    <p className="text-3xl font-black text-white">{fmt(m.payAmount, m.currency)}</p>
                    {m.currency === 'XOF' && <p className="text-xs text-gray-400">soit {fmt(o.amount)} au taux du jour</p>}
                  </div>
                  <CopyBtn text={String(m.payAmount)} />
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <div>
                    <p className="text-xs text-gray-400">Numéro {m.name} de DANBE MUSIC</p>
                    <p className="text-xl font-bold tracking-wide text-white">{m.number}</p>
                    {m.holder && <p className="text-xs text-gray-400">Titulaire : {m.holder}</p>}
                  </div>
                  <CopyBtn text={m.number} />
                </div>
              </div>
              <p className="mt-2 text-xs text-gray-500">Ouvre ton application {m.name}, fais un transfert vers ce numéro, puis garde le SMS de confirmation.</p>

              <h2 className="mt-6 text-sm font-bold uppercase tracking-wide text-gray-400">3. Confirme ton paiement</h2>
              <form onSubmit={submit} className="mt-2 space-y-3">
                <label className="block">
                  <span className="text-sm text-gray-300">Numéro qui a payé</span>
                  <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/10 bg-black/40 px-3">
                    <Smartphone className="h-4 w-4 text-gray-500" />
                    <input value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} inputMode="tel" placeholder={m.currency === 'XOF' ? '+221 …' : '+222 …'} className="w-full bg-transparent py-3 text-white placeholder-gray-600 focus:outline-none" required />
                  </div>
                </label>
                <label className="block">
                  <span className="text-sm text-gray-300">Identifiant de la transaction (dans le SMS)</span>
                  <input value={txRef} onChange={(e) => setTxRef(e.target.value)} placeholder="Ex. : TRX12345678" autoCapitalize="characters" className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 uppercase text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-amber-500" required />
                </label>
                {formError && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-200">{formError}</p>}
                <button disabled={sending} className="w-full rounded-full bg-amber-500 py-3.5 font-extrabold text-black hover:bg-amber-400 disabled:opacity-50">
                  {sending ? 'Envoi…' : 'J’ai payé, confirmer'}
                </button>
              </form>
            </>
          )}
          <ul className="mt-6 space-y-2 text-xs text-gray-400">
            <li className="flex gap-2"><ShieldCheck className="h-4 w-4 flex-shrink-0 text-emerald-400" /> Ne paie qu’aux numéros affichés sur cette page. DANBE MUSIC ne te demandera jamais ton code secret.</li>
            <li className="flex gap-2"><ShieldCheck className="h-4 w-4 flex-shrink-0 text-emerald-400" /> L’accès est ouvert dès que la réception de l’argent est confirmée. Un identifiant de transaction ne peut servir qu’une fois.</li>
          </ul>
          <button onClick={cancel} className="mt-6 text-xs text-gray-500 hover:text-gray-300">Annuler la commande</button>
        </>
      )}
    </div>
  );
};

export default Checkout;
