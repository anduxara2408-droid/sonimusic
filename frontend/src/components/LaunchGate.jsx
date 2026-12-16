import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Layout from './Layout';
import { gateView } from '../lib/launchGate';

const Soon = ({ listener, logout }) => (
  <Layout>
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <img src="/images/logo-mark-192.png" alt="" width="64" height="80" className="mb-6 h-20 w-auto" />
      <h1 className="text-3xl font-black text-white">SONIMUSIC ouvre bientôt</h1>
      {listener ? (
        <p className="mt-4 text-gray-300">Ton compte est créé. Merci ! Le site ouvre très bientôt : reviens dans quelques jours, tout sera prêt pour toi.</p>
      ) : (
        <p className="mt-4 text-gray-300">Le site n’est pas encore ouvert. Crée ton compte dès maintenant, puis reviens : tout sera prêt très bientôt.</p>
      )}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {listener ? (
          <button type="button" onClick={logout} className="rounded-full bg-white/10 px-6 py-3 text-sm font-semibold text-white hover:bg-white/15">Me déconnecter</button>
        ) : (
          <>
            <Link to="/register" className="rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-black hover:bg-amber-400">Créer mon compte</Link>
            <Link to="/login" className="rounded-full bg-white/10 px-6 py-3 text-sm font-semibold text-white hover:bg-white/15">Me connecter</Link>
          </>
        )}
      </div>
      <Link to="/" className="mt-6 text-sm text-gray-400 hover:text-amber-400">Retour à l’accueil</Link>
    </div>
  </Layout>
);

// Barrière avant le lancement (réglée dans l'administration). Passent : l'admin, et les comptes artiste, beatmaker et label sauf si l'admin le refuse.
// Les visiteurs et les auditeurs voient l'accueil, peuvent créer un compte, et le reste affiche « ouvre bientôt ».
// Un compte Google / Facebook tout neuf doit d'abord créer son mot de passe.
export const NeedPassword = ({ children }) => {
  const { pathname } = useLocation();
  const { isAuthenticated, user } = useAuth();
  const free = /^\/(choisir-type|auth\/callback|cgu|confidentialite|mentions|cookies)/.test(pathname);
  if (isAuthenticated && user?.hasPassword === false && !free) return <Navigate to="/choisir-type?etape=mot-de-passe" replace />;
  return children;
};

const LaunchGate = ({ children }) => {
  const { pathname } = useLocation();
  const { isAuthenticated, loading, user, logout } = useAuth();
  const [gate, setGate] = useState(null);
  const [creators, setCreators] = useState(true);

  useEffect(() => {
    let alive = true;
    api.get('/api/site/gate').then(({ data }) => { if (alive) { setGate(data.enabled === true); setCreators(data.creators !== false); } }).catch(() => { if (alive) setGate(false); });
    return () => { alive = false; };
  }, []);

  const view = gateView({ gate, loading, isAuthenticated, role: user?.role, pathname, creators });
  if (view === 'wait') return <div className="min-h-screen bg-[#0d0d0e]" />;
  if (view === 'open') return children;
  return <Soon listener={isAuthenticated} logout={logout} />;
};

export default LaunchGate;
