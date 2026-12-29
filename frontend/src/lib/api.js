import axios from 'axios';
import { deviceId } from './device';

export const API_URL = import.meta.env.VITE_API_URL || 'https://sonimusic-1.onrender.com';

// Client HTTP commun : ajoute automatiquement le token de connexion.
const api = axios.create({ baseURL: API_URL, timeout: 30000 });

api.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    config.headers['X-Device-Id'] = deviceId();
  } catch {
    /* stockage indisponible */
  }
  return config;
});

// Session révoquée (appareil déconnecté, mot de passe changé, compte suspendu) : retour à la connexion.
api.interceptors.response.use((r) => r, (error) => {
  try {
    const sent = error.config?.headers?.Authorization;
    if (error.response?.status === 401 && sent && !/\/api\/auth\//.test(error.config?.url || '')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (!/^\/(login|register)/.test(window.location.pathname)) window.location.assign('/login?session=expiree');
    }
  } catch { /* rien */ }
  return Promise.reject(error);
});

export default api;

// Adresse d'un fichier média : les chemins relatifs sont servis par le site lui-même.
export const mediaUrl = (path) => {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  const p = path.startsWith('/') ? path : `/${path}`;
  // Les pochettes de beats viennent de l'API (/api/media/…), pas du site : sans l'adresse de l'API, l'image est cassée.
  return p.startsWith('/api/') ? `${API_URL}${p}` : p;
};

// Adresse à partager : la page de partage donne l'aperçu (pochette, titre) puis ouvre la vraie page.
export const SHARE_BASE = "https://api.sonimusic.online";
export const shareUrl = (kind, id) => `${SHARE_BASE}/share/${kind}/${id}`;

export const artistNameOf = (song) =>
  song?.artist?.artistName || song?.artist?.name || song?.artistName || 'Artiste';

export const formatCount = (n) => {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace('.', ',')} M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(v >= 10_000 ? 0 : 1).replace('.', ',')} k`;
  return String(v);
};

export const formatDuration = (seconds) => {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Mesure d'usage des outils (anonyme, sans effet si ça échoue).
export const trackTool = (name) => { api.post('/api/track/tool', { name }).catch(() => {}); };
