import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserCheck, UserPlus } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

// Bouton S'abonner / Abonné pour n'importe quel compte (artiste, label, beatmaker, auditeur).
// Un clic sur « Abonné » demande confirmation avant de se désabonner.
const FollowButton = ({ userId, role, following: initial = false, followsYou = false, onChange, small = false, className = '' }) => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [following, setFollowing] = useState(Boolean(initial));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setFollowing(Boolean(initial)); }, [initial, userId]);
  if (!userId || role === 'ADMIN' || user?.role === 'ADMIN' || user?.id === userId) return null;

  const toggle = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) { navigate('/login', { state: { from: window.location.pathname } }); return; }
    if (busy) return;
    if (following && !window.confirm('Ne plus suivre ce compte ?')) return;
    setBusy(true);
    try {
      const { data } = following ? await api.delete(`/api/users/${userId}/follow`) : await api.post(`/api/users/${userId}/follow`);
      setFollowing(data.following);
      onChange?.(data);
    } catch { /* ignoré */ } finally { setBusy(false); }
  };

  const label = following ? 'Abonné' : followsYou ? 'Suivre en retour' : 'S’abonner';
  const size = small ? 'px-3 py-1.5 text-xs' : 'px-6 py-3 text-sm';
  const look = following ? 'border border-white/25 text-white hover:border-red-400/60 hover:text-red-200' : 'bg-white text-black hover:bg-amber-400';
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={following}
      className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-full font-bold transition disabled:opacity-60 ${size} ${look} ${className}`}>
      {following ? <UserCheck className={small ? 'h-3.5 w-3.5' : 'h-4 w-4'} /> : <UserPlus className={small ? 'h-3.5 w-3.5' : 'h-4 w-4'} />}
      {label}
    </button>
  );
};

export default FollowButton;
