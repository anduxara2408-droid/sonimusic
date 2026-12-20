import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';
import PasswordInput from '../components/PasswordInput';
import { loginWithPasskey, passkeysSupported } from '../lib/passkeys';
import SocialButtons from '../components/SocialButtons';
import { Alert, AuthShell, Field, inputClass, SubmitButton } from '../components/AuthShell';

const homeOf = (role) => ({ ARTIST: '/artist-dashboard', LABEL: '/label-dashboard', ADMIN: '/admin' }[role] || '/dashboard');

const Login = () => {
  const { login, verifyTwoFactor, openSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const OAUTH_ERRORS = {
    annule: 'Connexion annulée.', etat: 'La connexion a expiré. Réessaie.', echec: 'La connexion avec ce service a échoué. Réessaie ou utilise ton mot de passe.',
    email: "Ce service ne nous a pas donné d'adresse e-mail vérifiée. Utilise l'inscription par e-mail.",
    deuxetapes: 'Ce compte est protégé par la double vérification : connecte-toi avec ton e-mail et ton mot de passe.',
    bloque: 'Ce compte est suspendu. Contacte le service client.', indisponible: "Cette connexion n'est pas encore disponible.",
  };
  const [error, setError] = useState(OAUTH_ERRORS[params.get('oauth_error')] || '');
  const [info, setInfo] = useState(params.get('session') === 'expiree' ? 'Ta session a été fermée (appareil déconnecté ou mot de passe changé). Reconnecte-toi.' : '');
  const [loading, setLoading] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(true);

  const done = (result) => navigate(location.state?.from || homeOf(result.user?.role), { state: result.restored ? { restored: true } : undefined });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setInfo('');
    setLoading(true);
    const result = await login(email.trim(), password);
    setLoading(false);
    if (result.success) done(result);
    else if (result.twoFactor) { setChallenge(result.twoFactor); setCode(''); }
    else if (result.error?.includes('vérifier votre email')) setInfo("Ton adresse e-mail n'est pas encore vérifiée. Nous venons de t'envoyer un nouveau lien : ouvre-le puis reconnecte-toi.");
    else setError(result.error || 'E-mail ou mot de passe incorrect');
  };

  const submitCode = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    const result = await verifyTwoFactor(challenge.token, code.trim(), trust);
    setLoading(false);
    if (result.success) done(result);
    else if (result.expired) { setChallenge(null); setPassword(''); setError(result.error); }
    else setError(result.error);
  };

  const withPasskey = async () => {
    setError(''); setInfo(''); setLoading(true);
    const r = await loginWithPasskey(email.trim());
    setLoading(false);
    if (r.success) done(openSession(r.data));
    else setError(r.error);
  };

  const resend = async () => {
    setError(''); setInfo('');
    try { await api.post('/api/auth/2fa/resend', { token: challenge.token }); setInfo('Un nouveau code vient d’être envoyé.'); } catch (err) { setError(err.response?.data?.error || 'Envoi impossible'); }
  };

  if (challenge) {
    return (
      <AuthShell title="Vérification en deux étapes" subtitle="Une sécurité en plus pour protéger ton compte.">
        <form onSubmit={submitCode} className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-100">
            <ShieldCheck className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-400" />
            <p>{challenge.method === 'email'
              ? <>Nous avons envoyé un code à 6 chiffres à <b className="break-all">{challenge.email}</b>. Il est valable 10 minutes.</>
              : <>Ouvre ton appli d’authentification (Google Authenticator, Microsoft Authenticator…) et saisis le code à 6 chiffres DANBE MUSIC.</>}</p>
          </div>
          {error && <Alert>{error}</Alert>}
          {info && <Alert type="info">{info}</Alert>}
          <Field label="Code" hint="Tu peux aussi utiliser un code de secours (format XXXXX-XXXXX).">
            <input autoFocus inputMode="text" autoComplete="one-time-code" required maxLength={11} value={code} onChange={(e) => setCode(e.target.value)}
              className={`${inputClass} text-center text-2xl tracking-[0.4em]`} placeholder="000000" />
          </Field>
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} className="h-4 w-4 accent-amber-500" />
            Faire confiance à cet appareil pendant 30 jours
          </label>
          <SubmitButton loading={loading}>Valider</SubmitButton>
          <div className="flex justify-between text-sm">
            <button type="button" onClick={() => { setChallenge(null); setError(''); }} className="text-gray-400 hover:text-white">Retour</button>
            {challenge.method === 'email' && <button type="button" onClick={resend} className="text-amber-400 hover:underline">Renvoyer le code</button>}
          </div>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Connexion"
      subtitle="Content de te revoir sur DANBE MUSIC."
      footer={<>Pas encore de compte ? <Link to="/register" className="font-semibold text-amber-400 hover:underline">Créer un compte</Link></>}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        {info && <Alert type="info">{info}</Alert>}
        <Field label="Adresse e-mail">
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="toi@exemple.com" />
        </Field>
        <Field label="Mot de passe">
          <PasswordInput autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} placeholder="Ton mot de passe" />
        </Field>
        <div className="text-right">
          <Link to="/forgot-password" className="text-sm text-gray-400 hover:text-amber-400">Mot de passe oublié ?</Link>
        </div>
        <SubmitButton loading={loading}>Se connecter</SubmitButton>
      </form>
      <SocialButtons />
      {passkeysSupported() && (
        <div className="mt-4 border-t border-white/10 pt-4 text-center">
          <button type="button" onClick={withPasskey} disabled={loading} className="w-full rounded-full border border-sky-500/40 px-5 py-2.5 text-sm font-semibold text-sky-300 hover:bg-sky-500/10 disabled:opacity-60">
            Se connecter avec empreinte, visage ou clé
          </button>
          <p className="mt-2 text-xs text-gray-500">Réservé aux comptes certifiés qui ont enregistré une clé dans leurs paramètres.</p>
        </div>
      )}
    </AuthShell>
  );
};

export default Login;
