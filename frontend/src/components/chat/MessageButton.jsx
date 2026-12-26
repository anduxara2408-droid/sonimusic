import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

// Bouton « Message » sur un profil : ouvre (ou crée) la conversation chiffrée.
const MessageButton = ({ userId, role, className = '', label = 'Message' }) => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!userId || role === 'ADMIN' || user?.id === userId || user?.role === 'ADMIN') return null;
  const open = async () => {
    if (!isAuthenticated) { navigate('/login', { state: { from: window.location.pathname } }); return; }
    setBusy(true); setErr('');
    try {
      const { data } = await api.post('/api/chat/conversations', { userId });
      navigate(`/messages/${data.id}`);
    } catch (e) {
      setErr(e.response?.data?.error || 'Impossible pour le moment');
    } finally { setBusy(false); }
  };
  return (
    <span className="inline-flex flex-col">
      <button onClick={open} disabled={busy} className={className || 'flex items-center gap-2 rounded-full border border-white/30 px-6 py-3 text-sm font-bold text-white hover:bg-white/10'}>
        <MessageCircle className="h-4 w-4" /> {label}
      </button>
      {err && <span className="mt-1 text-xs text-red-300">{err}</span>}
    </span>
  );
};

export default MessageButton;
