import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, Loader, Trash2 } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import NotifItem from '../components/notifications/NotifItem';

// Toutes les notifications : abonnés, commentaires, ventes, sorties, sécurité…
function Notifications() {
  const { notifications, unreadCount, loading, hasMore, load, markAsRead, markAllAsRead, deleteNotification } = useNotifications();
  const navigate = useNavigate();
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (e, n) => {
    e.preventDefault();
    if (!n.read) markAsRead(n.id);
    if (n.link) navigate(n.link);
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-black text-white"><Bell className="h-6 w-6 text-amber-400" /> Notifications</h1>
        {notifications.length > 0 && <button onClick={markAllAsRead} disabled={unreadCount === 0} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-white/10 disabled:opacity-40"><Check className="h-3.5 w-3.5" /> Tout marquer comme lu</button>}
      </div>
      {loading && notifications.length === 0 ? <div className="flex justify-center py-16"><Loader className="h-8 w-8 animate-spin text-amber-400" /></div>
        : notifications.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center">
            <Bell className="mx-auto h-12 w-12 text-gray-600" />
            <p className="mt-3 text-gray-300">Aucune notification</p>
            <p className="mt-1 text-sm text-gray-500">Abonnés, commentaires, ventes, nouvelles sorties : tout arrivera ici.</p>
          </div>
        ) : (
          <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
            {notifications.map((n) => (
              <div key={n.id} className={`group flex items-center ${n.read ? '' : 'bg-amber-500/[0.04]'}`}>
                <a href={n.link || '#'} onClick={(e) => open(e, n)} className="block min-w-0 flex-1 text-left hover:bg-white/5"><NotifItem n={n} /></a>
                <button onClick={() => deleteNotification(n.id)} className="p-3 text-gray-600 hover:text-red-400" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        )}
      {hasMore && notifications.length >= 30 && (
        <button onClick={() => load(true)} disabled={loading} className="mx-auto mt-4 block rounded-full border border-white/15 px-5 py-2 text-sm text-gray-200 hover:bg-white/10">{loading ? 'Chargement…' : 'Voir plus'}</button>
      )}
    </div>
  );
}

export default Notifications;
