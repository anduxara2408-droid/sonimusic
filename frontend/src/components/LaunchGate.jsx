import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import api, { trackTool } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { gateView } from '../lib/launchGate';
import { MessageCircle } from 'lucide-react';
import { WHATSAPP_CHANNEL } from '../lib/brand';

const LEGAL = [['/cgu', 'Conditions'], ['/confidentialite', 'Confidentialité'], ['/mentions', 'Mentions légales'], ['/contact', 'Contact']];

// Page unique montrée pendant l'attente : rien d'autre que le bouton WhatsApp, quelques infos et la création de compte.
const Soon = ({ listener, logout }) => (
  <div className="flex min-h-screen flex-col items-center justify-between bg-[#0d0d0e] px-6 py-10 text-center">
    <span />
    <div className="flex max-w-md flex-col items-center">
      <img src="/images/logo-mark-192.png" alt="" width="103" height="80" className="mb-5 h-20 w-auto" />
      <h1 className="text-3xl font-black text-white">DANBE MUSIC ouvre bientôt</h1>
      <p className="mt-3 text-gray-300">Ce qui nous lie prend voix. La plateforme des musiques de Mauritanie et d’Afrique, de toutes nos communautés. Écoute, découvre et soutiens les artistes.</p>
      <ul className="mt-4 space-y-1 text-sm text-gray-400">
        <li>Gratuit pour les auditeurs</li>
        <li>Les artistes gardent la plus grande part de leurs ventes</li>
        <li>Une radio en continu</li>
      </ul>
      <a href={WHATSAPP_CHANNEL} target="_blank" rel="noopener noreferrer" onClick={() => trackTool('wa_channel')}
        className="mt-7 inline-flex items-center gap-2 rounded-full bg-emerald-500 px-7 py-3.5 text-sm font-extrabold text-black hover:bg-emerald-400">
        <MessageCircle className="h-5 w-5" /> S’abonner sur WhatsApp
      </a>
      <p className="mt-2 text-xs text-gray-500">Tu seras prévenu dès l’ouverture.</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {listener ? (
          <button type="button" onClick={logout} className="rounded-full bg-white/10 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/15">Me déconnecter</button>
        ) : (
          <>
            <Link to="/register" className="rounded-full bg-amber-500 px-6 py-2.5 text-sm font-bold text-black hover:bg-amber-400">Créer mon compte</Link>
            <Link to="/login" className="rounded-full bg-white/10 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/15">Me connecter</Link>
          </>
        )}
      </div>
    </div>
    <nav className="mt-10 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-gray-500">
      {LEGAL.map(([to, label]) => <Link key={to} to={to} className="hover:text-gray-300">{label}</Link>)}
    </nav>
  </div>
);

// Barrière avant le lancement (réglée dans l'administration). Passent : l'admin, et les comptes artiste, beatmaker et label sauf si l'admin le refuse.
// Les visiteurs ne voient que la page « ouvre bientôt » (WhatsApp, quelques infos) et peuvent créer un compte.
// Les auditeurs connectés n'ont accès qu'au compte officiel, pour s'y abonner.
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
  const [officialId, setOfficialId] = useState(null);

  useEffect(() => {
    let alive = true;
    api.get('/api/site/gate').then(({ data }) => { if (alive) { setGate(data.enabled === true); setCreators(data.creators !== false); } }).catch(() => { if (alive) setGate(false); });
    return () => { alive = false; };
  }, []);

  // Un compte non créateur ne voit que le compte officiel (pour s'y abonner) : on retrouve son identifiant.
  useEffect(() => {
    if (!gate || !isAuthenticated) return;
    api.get('/api/official').then(({ data }) => setOfficialId(data?.id || null)).catch(() => {});
  }, [gate, isAuthenticated]);

  const view = gateView({ gate, loading, isAuthenticated, role: user?.role, pathname, creators, officialId });
  if (view === 'wait') return <div className="min-h-screen bg-[#0d0d0e]" />;
  if (view === 'open') return children;
  if (isAuthenticated && officialId && user?.hasPassword !== false && !/^\/(choisir-type|verify|confirm-email-change|auth\/callback|reset-password|cgu|confidentialite|mentions|cookies|contact|verifier)/.test(pathname)) return <Navigate to={`/label/${officialId}`} replace />;
  return <Soon listener={isAuthenticated} logout={logout} />;
};

export default LaunchGate;
