import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../lib/api';
import { useAuth } from './AuthContext';

// Notifications du site, lues depuis le serveur. Le nombre de non lues est actualisé
// toutes les 45 secondes et à chaque retour sur l'onglet.
const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const last = useRef(0);

  const refreshCount = useCallback(async () => {
    if (!localStorage.getItem('token')) return;
    try {
      const { data } = await api.get('/api/notifications/unread-count');
      setUnreadCount(data.count || 0);
      if (data.count > last.current) window.dispatchEvent(new CustomEvent('sonimusic:notification'));
      last.current = data.count || 0;
    } catch { /* hors ligne : on réessaiera */ }
  }, []);

  const load = useCallback(async (more = false) => {
    if (!localStorage.getItem('token')) return;
    setLoading(true);
    try {
      const before = more && notifications.length ? notifications[notifications.length - 1].id : undefined;
      const { data } = await api.get('/api/notifications', { params: { before, limit: 30 } });
      setNotifications((cur) => (more ? [...cur, ...data] : data));
      setHasMore(data.length === 30);
    } catch { /* ignoré */ } finally {
      setLoading(false);
    }
  }, [notifications]);

  useEffect(() => {
    if (!isAuthenticated) { setNotifications([]); setUnreadCount(0); last.current = 0; return undefined; }
    refreshCount();
    const t = setInterval(() => { if (document.visibilityState === 'visible') refreshCount(); }, 45000);
    const onFocus = () => refreshCount();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [isAuthenticated, refreshCount]);

  const markAsRead = useCallback(async (id) => {
    setNotifications((cur) => cur.map((n) => (n.id === id && !n.read ? { ...n, read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - (notifications.find((n) => n.id === id && !n.read) ? 1 : 0)));
    await api.post('/api/notifications/read', { notificationId: id }).catch(() => {});
    refreshCount();
  }, [notifications, refreshCount]);

  const markAllAsRead = useCallback(async () => {
    setNotifications((cur) => cur.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    last.current = 0;
    await api.post('/api/notifications/read', { all: true }).catch(() => {});
  }, []);

  const deleteNotification = useCallback(async (id) => {
    const n = notifications.find((x) => x.id === id);
    setNotifications((cur) => cur.filter((x) => x.id !== id));
    if (n && !n.read) setUnreadCount((c) => Math.max(0, c - 1));
    await api.delete(`/api/notifications/${id}`).catch(() => {});
  }, [notifications]);

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, loading, hasMore, load, refreshCount, markAsRead, markAllAsRead, deleteNotification }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used within a NotificationProvider');
  return ctx;
};
