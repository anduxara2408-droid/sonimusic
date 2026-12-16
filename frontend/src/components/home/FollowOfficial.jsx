import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import api, { mediaUrl } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import FollowButton from '../social/FollowButton';

const KEY = 'sm_official_dismissed';

// Invitation à suivre le compte officiel (nouveautés, annonces). Affichée une seule fois, fermable.
const FollowOfficial = () => {
  const { isAuthenticated, user } = useAuth();
  const [o, setO] = useState(null);
  const [hidden, setHidden] = useState(() => { try { return Boolean(localStorage.getItem(KEY)); } catch { return false; } });
  useEffect(() => {
    if (!isAuthenticated || user?.role === 'ADMIN' || hidden) return;
    api.get('/api/official').then(({ data }) => setO(data)).catch(() => {});
  }, [isAuthenticated, user?.role, hidden]);
  if (!o || o.following || hidden || o.id === user?.id) return null;
  const close = () => { setHidden(true); try { localStorage.setItem(KEY, '1'); } catch { /* ignoré */ } };
  return (
    <div className="mb-5 flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3">
      <Link to={`/label/${o.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <img src={o.profilePic ? mediaUrl(o.profilePic) : '/images/logo-mark-96.png'} alt="" className="h-11 w-11 flex-shrink-0 rounded-full bg-black object-contain p-1" />
        <span className="min-w-0"><b className="block truncate text-sm text-white">Suis DANBE MUSIC</b><span className="block truncate text-xs text-gray-300">Nouveautés, annonces et événements</span></span>
      </Link>
      <FollowButton userId={o.id} role="LABEL" onChange={(d) => { if (d.following) close(); }} />
      <button onClick={close} aria-label="Fermer" className="rounded-full p-1 text-gray-400 hover:bg-white/10"><X className="h-4 w-4" /></button>
    </div>
  );
};

export default FollowOfficial;
