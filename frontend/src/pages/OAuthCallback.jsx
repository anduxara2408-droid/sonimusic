import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Alert, AuthShell } from '../components/AuthShell';

const homeOf = (role) => ({ ARTIST: '/artist-dashboard', LABEL: '/label-dashboard', ADMIN: '/admin' }[role] || '/dashboard');

// Arrivée après Google / Facebook : le code à usage unique est échangé contre la session.
const OAuthCallback = () => {
  const [params] = useSearchParams();
  const { openSession } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const key = params.get('k');
    if (!key) { setError('Lien invalide. Recommence la connexion.'); return; }
    api.post('/api/auth/oauth/exchange', { key })
      .then(({ data }) => { const r = openSession(data); navigate(data.chooseType ? `/choisir-type${data.chooseType === 'password' ? '?etape=mot-de-passe' : ''}` : homeOf(r.user?.role), { replace: true, state: r.restored ? { restored: true } : undefined }); })
      .catch((e) => setError(e.response?.data?.error || 'Connexion impossible. Réessaie.'));
  }, [params, openSession, navigate]);

  return (
    <AuthShell title="Connexion en cours…" subtitle="Un instant, on t'ouvre la porte.">
      {error ? <Alert>{error} <a href="/login" className="font-semibold underline">Retour à la connexion</a></Alert> : (
        <div className="flex justify-center py-6"><div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" /></div>
      )}
    </AuthShell>
  );
};

export default OAuthCallback;
