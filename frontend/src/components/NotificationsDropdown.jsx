import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Check, Loader } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import NotifItem from './notifications/NotifItem';

// Cloche en haut du site : pastille du nombre de non lues et 10 dernières notifications.
const NotificationsDropdown = () => {
  const { isAuthenticated } = useAuth();
  const { notifications, unreadCount, loading, load, markAsRead, markAllAsRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const navigate = useNavigate();

  useEffect(() => { if (open) load(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (!isAuthenticated) return null;

  // Le clic marque la notification comme lue (elle reste dans la liste) et ouvre la page concernée.
  const go = (e, n) => {
    e.preventDefault();
    e.stopPropagation();
    if (!n.read) markAsRead(n.id);
    setOpen(false);
    navigate(n.link || '/notifications');
  };

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen((o) => !o)} className="relative rounded-full p-1.5 text-gray-300 transition hover:bg-white/10 hover:text-white" aria-label={`Notifications${unreadCount ? ` (${unreadCount} non lues)` : ''}`}>
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-[#0b0b0b]">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-2 top-14 z-50 overflow-hidden rounded-2xl border border-white/10 bg-[#161616] shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="font-bold text-white">Notifications</span>
            <button onClick={markAllAsRead} disabled={unreadCount === 0} className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300 disabled:text-gray-600"><Check className="h-3.5 w-3.5" /> Tout marquer comme lu</button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {loading && notifications.length === 0 ? <div className="flex justify-center p-8"><Loader className="h-6 w-6 animate-spin text-amber-400" /></div>
              : notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-gray-400">
                  <Bell className="mx-auto mb-3 h-10 w-10 text-gray-600" />
                  <p>Aucune notification pour l’instant</p>
                </div>
              ) : notifications.slice(0, 10).map((n) => (
                <a key={n.id} href={n.link || '/notifications'} onClick={(e) => go(e, n)} className={`block w-full border-b border-white/5 text-left transition hover:bg-white/5 ${n.read ? '' : 'bg-amber-500/[0.04]'}`}>
                  <NotifItem n={n} compact />
                </a>
              ))}
          </div>
          <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-white/10 py-2.5 text-center text-sm font-semibold text-amber-400 hover:bg-white/5">Voir toutes les notifications</Link>
        </div>
      )}
    </div>
  );
};

export default NotificationsDropdown;
