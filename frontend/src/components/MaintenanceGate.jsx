import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';

// Pages qui restent ouvertes pendant la maintenance : l'admin doit pouvoir se connecter.
const OPEN = /^\/(login|forgot-password|reset-password|auth\/callback|cgu|confidentialite|mentions|cookies|contact|verifier)/;

const fmt = (iso) => {
  try { return new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
};

// Mode maintenance réglé dans l'administration. Quand il est actif, tout le monde voit « nous revenons bientôt », sauf l'admin.
// L'écran se rouvre tout seul à la fin de la maintenance. C'est un écran d'affichage : il n'arrête pas le serveur.
export default function MaintenanceGate({ children }) {
  const { pathname } = useLocation();
  const { isAuthenticated, user, loading } = useAuth();
  const [m, setM] = useState(null);

  useEffect(() => {
    let alive = true;
    const load = () => api.get('/api/site/maintenance').then(({ data }) => { if (alive) setM(data); }).catch(() => { if (alive) setM((x) => x || { enabled: false }); });
    load();
    const t = setInterval(load, 60000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  if (!m || !m.enabled) return children;
  const admin = isAuthenticated && user?.role === 'ADMIN';
  if (admin) {
    return (
      <>
        <div className="bg-red-600 px-3 py-1.5 text-center text-xs font-bold text-white">Mode maintenance actif : seuls les admins voient le site. <Link to="/admin" className="underline">Administration</Link></div>
        {children}
      </>
    );
  }
  if (loading) return <div className="min-h-screen bg-[#0d0d0e]" />;
  if (OPEN.test(pathname)) return children;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0d0d0e] px-6 py-10 text-center">
      <img src="/images/logo-mark-192.png" alt="" width="103" height="80" className="mb-5 h-20 w-auto" />
      <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-amber-500/15 px-4 py-1.5 text-sm font-semibold text-amber-400"><Wrench className="h-4 w-4" aria-hidden="true" /> Maintenance en cours</div>
      <h1 className="max-w-md text-3xl font-black text-white">Nous revenons bientôt</h1>
      <p className="mt-3 max-w-md text-gray-300">{m.message || 'DANBE MUSIC est en cours d’amélioration. Merci de ta patience, la musique revient très vite.'}</p>
      {m.until && <p className="mt-3 text-sm text-gray-400">Retour prévu : {fmt(m.until)}</p>}
      <p className="mt-6 text-sm text-gray-500">Ce qui nous lie prend voix.</p>
      <Link to="/login" className="mt-8 text-xs text-gray-600 hover:text-gray-400">Accès équipe</Link>
    </div>
  );
}
