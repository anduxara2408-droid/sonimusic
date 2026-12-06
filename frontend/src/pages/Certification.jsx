import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, Loader } from 'lucide-react';
import api from '../lib/api';
import VerifiedBadge from '../components/VerifiedBadge';
import IdentityForm from '../components/label/LabelVerification';
import { useAuth } from '../context/AuthContext';

const dt = (d) => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const Certification = () => {
  const nav = useNavigate();
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.get('/api/badge/me').then(({ data }) => setS(data)).catch(() => setError('Impossible de charger ta certification.'));
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (kind) => {
    setBusy(kind); setError('');
    try {
      if (kind === 'trial') { await api.post('/api/badge/trial'); load(); }
      else { const { data } = await api.post('/api/badge/order'); nav(`/paiement/${data.ref}`); }
    } catch (e) {
      setError(e.response?.data?.error || 'Une erreur est survenue. Réessaie.');
    } finally { setBusy(''); }
  };

  if (!s) return <div className="mx-auto max-w-2xl px-4 py-10">{error ? <p className="text-center text-gray-400">{error}</p> : <div className="h-64 animate-pulse rounded-3xl bg-white/5" />}</div>;
  const p = s.pricing;
  const active = s.status === 'ACTIVE';
  const pending = s.status === 'PENDING';

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <div className="text-center">
        <VerifiedBadge className="mx-auto h-16 w-16" />
        <h1 className="mt-3 text-3xl font-black text-white">Certification SONIMUSIC</h1>
        <p className="mt-2 text-sm text-gray-400">Le badge bleu et des outils de sécurité et de communication pour les artistes, labels et beatmakers.</p>
      </div>

      {!s.eligible && (
        <p className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-5 text-center text-sm text-gray-300">La certification est réservée aux comptes artiste, label et beatmaker. <Link to="/settings" className="font-semibold text-amber-400">Voir mon profil</Link></p>
      )}

      {s.eligible && s.teamBadge && (
        <div className="mt-8 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-5 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-sky-400" />
          <p className="mt-2 font-bold text-white">Ton compte est certifié par l’équipe SONIMUSIC</p>
          <p className="text-sm text-gray-300">Tu n’as rien à payer. Toutes les fonctions certifiées sont ouvertes.</p>
        </div>
      )}

      {s.eligible && !s.teamBadge && (active || pending) && (
        <div className="mt-8 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-5">
          <p className="flex items-center gap-2 font-bold text-white">
            {active ? <CheckCircle2 className="h-5 w-5 text-sky-400" /> : <Clock className="h-5 w-5 text-sky-300" />}
            {s.identity && !s.identity.ok ? 'En attente de validation d’identité' : pending ? 'Activation en cours' : s.kind === 'TRIAL' ? 'Essai gratuit actif' : 'Certification active'}
          </p>
          {s.identity && !s.identity.ok && <p className="mt-2 text-sm text-amber-200">Ton badge s’affichera dès que ton identité sera validée. Ta période commencera à ce moment-là.</p>}
          {pending && (!s.identity || s.identity.ok) && <p className="mt-2 text-sm text-gray-300">Ton badge et les fonctions s’ouvrent vers <b>{dt(s.activateAt)}</b> (environ {p.activationMinutes} minutes après la demande). Rien d’autre à faire.</p>}
          <p className="mt-2 text-sm text-gray-300">Valable jusqu’au <b>{dt(s.endsAt)}</b> ({s.daysLeft} jour{s.daysLeft > 1 ? 's' : ''}).</p>
          <label className="mt-3 flex items-center gap-2 text-xs text-gray-400">
            <input type="checkbox" checked={!s.remindersOff} onChange={(e) => api.post('/api/badge/reminders', { on: e.target.checked }).then(load)} className="accent-sky-500" />
            Recevoir des rappels par e-mail avant la fin
          </label>
        </div>
      )}

      {s.eligible && !s.teamBadge && s.status === 'EXPIRED' && (
        <p className="mt-8 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-sm text-gray-200">Ta certification a pris fin le <b>{dt(s.endsAt)}</b>. Tu peux la réactiver quand tu veux.</p>
      )}

      {s.eligible && !s.teamBadge && s.identity && !s.identity.ok && (
        <div className="mt-8">
          <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-gray-200">
            <b className="text-white">Étape importante : vérifie ton identité.</b> Le badge n’apparaît qu’après validation par l’équipe (sous 48 h ouvrées). Tu peux déjà lancer l’essai ou payer : ta période de certification ne commence qu’à la validation, aucun jour n’est perdu.
          </p>
          <IdentityForm base="/api/identity/verification" isLabel={user?.role === 'LABEL'} onVerified={load} />
        </div>
      )}

      <section className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-5">
        <h2 className="font-bold text-white">Ce que tu obtiens</h2>
        <ul className="mt-3 space-y-2 text-sm text-gray-300">{s.features.map((f) => <li key={f} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-sky-400" />{f}</li>)}</ul>
        <p className="mt-3 text-xs text-gray-500">Tout s’ouvre {p.activationMinutes} minutes après la confirmation, pour que le système prépare ton compte.</p>
      </section>

      <section className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-5">
        <h2 className="font-bold text-white">Prix</h2>
        <ul className="mt-3 space-y-1.5 text-sm text-gray-300">
          <li>• <b className="text-white">{p.trialDays} jours gratuits</b> pour essayer, une seule fois par compte.</li>
          <li>• <b className="text-white">{p.first} MRU</b> le premier mois.</li>
          <li>• <b className="text-white">{p.next} MRU</b> par mois ensuite, tant que tu le souhaites.</li>
          <li>• Paiement par Bankily ou Masrvi. Pas de prélèvement automatique : tu renouvelles quand tu veux et on te prévient par e-mail avant la fin.</li>
          <li>• Si tu paies avant la fin, les jours restants ne sont pas perdus.</li>
        </ul>
        <p className="mt-3 text-xs text-gray-500">Depuis l’étranger : le paiement par carte bancaire arrive bientôt. En attendant, écris-nous via le <Link to="/contact?type=paiement" className="text-amber-400">service client</Link>.</p>
      </section>

      {error && <p className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}

      {s.eligible && !s.teamBadge && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {s.trialAvailable && s.status === 'NONE' && (
            <button disabled={!!busy} onClick={() => act('trial')} className="flex-1 rounded-full bg-sky-500 px-6 py-3 text-sm font-bold text-black hover:bg-sky-400 disabled:opacity-60">
              {busy === 'trial' ? <Loader className="mx-auto h-5 w-5 animate-spin" /> : `Essayer gratuitement ${p.trialDays} jours`}
            </button>
          )}
          <button disabled={!!busy} onClick={() => act('order')} className={`flex-1 rounded-full px-6 py-3 text-sm font-bold disabled:opacity-60 ${s.trialAvailable && s.status === 'NONE' ? 'border border-white/20 text-white hover:bg-white/10' : 'bg-sky-500 text-black hover:bg-sky-400'}`}>
            {busy === 'order' ? <Loader className="mx-auto h-5 w-5 animate-spin" /> : active || pending ? `Ajouter 1 mois (${s.nextPrice} MRU)` : `S’abonner : ${s.nextPrice} MRU`}
          </button>
        </div>
      )}
      {!s.emailVerified && s.eligible && <p className="mt-3 text-center text-xs text-amber-400">Confirme d’abord ton adresse e-mail pour activer la certification.</p>}
    </div>
  );
};

export default Certification;
