import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader, ShieldAlert, ShieldCheck } from 'lucide-react';
import api from '../lib/api';
import { AuthShell } from '../components/AuthShell';

// Réponse aux e-mails d'alerte : « C'est moi » ou « Ce n'est pas moi ».
const SecurityAlert = () => {
  const [params] = useSearchParams();
  const a = params.get('a') === 'notme' ? 'notme' : 'me';
  const [state, setState] = useState(a === 'me' ? 'sending' : 'confirm');
  const [error, setError] = useState('');
  const sent = useRef(false);

  const send = async () => {
    setState('sending');
    try {
      await api.post('/api/security/alert', { e: params.get('e'), t: params.get('t'), a });
      setState('done');
    } catch (e) {
      setError(e.response?.data?.error || 'Lien invalide');
      setState('error');
    }
  };
  useEffect(() => {
    if (a === 'me' && !sent.current) { sent.current = true; send(); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AuthShell title={a === 'me' ? 'Merci pour ta confirmation' : 'Sécuriser mon compte'} subtitle="Sécurité du compte DANBE MUSIC">
      {state === 'sending' && <Loader className="mx-auto h-8 w-8 animate-spin text-amber-400" />}
      {state === 'error' && <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}
      {state === 'confirm' && (
        <div className="space-y-4 text-sm text-gray-300">
          <div className="flex gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
            <ShieldAlert className="h-6 w-6 flex-shrink-0 text-red-400" />
            <p>Si tu n’es pas à l’origine de cette connexion, nous allons <b className="text-white">déconnecter tous les appareils</b> de ton compte et t’envoyer un e-mail pour <b className="text-white">choisir un nouveau mot de passe</b>.</p>
          </div>
          <button onClick={send} className="w-full rounded-full bg-red-500 py-3 font-bold text-white hover:bg-red-400">Ce n’était pas moi : sécuriser mon compte</button>
          <p className="text-xs text-gray-500">Conseil : active ensuite la vérification en deux étapes dans Paramètres, onglet Sécurité.</p>
        </div>
      )}
      {state === 'done' && a === 'me' && (
        <div className="space-y-3 text-center text-sm text-gray-300">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
          <p>C’est noté : cette connexion vient bien de toi. Tu n’as rien d’autre à faire.</p>
          <Link to="/" className="inline-block text-amber-400 hover:underline">Retour à l’accueil</Link>
        </div>
      )}
      {state === 'done' && a === 'notme' && (
        <div className="space-y-3 text-center text-sm text-gray-300">
          <ShieldCheck className="mx-auto h-12 w-12 text-emerald-400" />
          <p className="font-semibold text-white">Ton compte est sécurisé.</p>
          <p>Tous les appareils ont été déconnectés. Ouvre l’e-mail que nous venons de t’envoyer pour choisir un nouveau mot de passe, puis active la vérification en deux étapes.</p>
          <Link to="/forgot-password" className="inline-block text-amber-400 hover:underline">Je n’ai pas reçu l’e-mail</Link>
        </div>
      )}
    </AuthShell>
  );
};

export default SecurityAlert;
