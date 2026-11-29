import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { AuthShell } from '../components/AuthShell';

// Confirmation de la nouvelle adresse e-mail (lien reçu par e-mail).
const ConfirmEmailChange = () => {
  const [params] = useSearchParams();
  const { logout } = useAuth();
  const [state, setState] = useState({ status: 'loading', message: '' });
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const token = params.get('token');
    if (!token) { setState({ status: 'error', message: 'Lien invalide.' }); return; }
    api.post('/api/auth/confirm-email-change', { token })
      .then(({ data }) => { logout(); setState({ status: 'ok', message: data.message }); })
      .catch((e) => setState({ status: 'error', message: e.response?.data?.error || 'Lien invalide ou expiré.' }));
  }, [params, logout]);

  return (
    <AuthShell title="Changement d'adresse e-mail" subtitle="Confirmation de ta nouvelle adresse">
      <div className="py-4 text-center">
        {state.status === 'loading' && <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />}
        {state.status === 'ok' && <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" />}
        {state.status === 'error' && <XCircle className="mx-auto h-14 w-14 text-red-400" />}
        <p className="mt-4 text-gray-200">{state.status === 'loading' ? 'Vérification en cours…' : state.message}</p>
        {state.status !== 'loading' && <Link to="/login" className="mt-6 inline-block rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-black hover:bg-amber-400">Se connecter</Link>}
      </div>
    </AuthShell>
  );
};

export default ConfirmEmailChange;
