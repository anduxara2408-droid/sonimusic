import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { e2eSupported, ensureDeviceKey } from '../../lib/e2e';

// Icône Messages dans l'en-tête, avec le nombre de messages non lus.
const ChatIcon = () => {
  const [n, setN] = useState(0);
  const { user } = useAuth();
  // Dès la connexion, cet appareil reçoit sa clé de chiffrement : on peut ainsi recevoir
  // des messages même sans avoir encore ouvert la messagerie.
  useEffect(() => {
    if (user?.id && user.role !== 'ADMIN' && e2eSupported()) ensureDeviceKey(user.id).catch(() => {});
  }, [user?.id, user?.role]);
  const load = useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    api.get('/api/chat/unread').then(({ data }) => setN(data.count || 0)).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    window.addEventListener('sonimusic:chat', load);
    window.addEventListener('focus', load);
    return () => { clearInterval(t); window.removeEventListener('sonimusic:chat', load); window.removeEventListener('focus', load); };
  }, [load]);
  return (
    <Link to="/messages" className="relative rounded-full p-1.5 text-gray-300 transition hover:bg-white/10 hover:text-white" aria-label={`Messages${n ? ` (${n} non lus)` : ''}`}>
      <MessageCircle className="h-5 w-5" />
      {n > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-black ring-2 ring-[#0b0b0b]">{n > 99 ? '99+' : n}</span>}
    </Link>
  );
};

export default ChatIcon;
