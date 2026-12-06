import { API_URL } from './api';

// Écoute hors connexion : les titres gratuits sont gardés dans le téléphone (stockage du navigateur), jamais exportés.
const CACHE = 'sonimusic-offline-v1';
const META = 'sonimusic:offline';
const MAX_SONGS = 50;
const MAX_BYTES = 300 * 1024 * 1024;
const keyOf = (id) => `/offline/song/${id}`;

export const offlineSupported = () => typeof caches !== 'undefined' && typeof Response !== 'undefined';
export const offlineList = () => { try { return JSON.parse(localStorage.getItem(META) || '[]'); } catch { return []; } };
const saveList = (l) => { try { localStorage.setItem(META, JSON.stringify(l)); } catch { /* stockage indisponible */ } window.dispatchEvent(new Event('sonimusic:offline')); };
export const isOffline = (id) => offlineList().some((s) => s.id === Number(id));

export const saveOffline = async (song, onProgress) => {
  if (!offlineSupported()) throw new Error('Ton navigateur ne permet pas l’écoute hors connexion.');
  const list = offlineList();
  if (list.length >= MAX_SONGS) throw new Error(`Tu peux garder ${MAX_SONGS} titres au maximum. Supprime-en un d’abord.`);
  if (list.reduce((n, s) => n + (s.size || 0), 0) > MAX_BYTES) throw new Error('Espace plein (300 Mo). Supprime des titres pour en ajouter.');
  const res = await fetch(`${API_URL}/api/songs/${song.id}/offline`);
  if (!res.ok) {
    let msg = 'Ce titre ne peut pas être enregistré.';
    try { msg = (await res.json()).error || msg; } catch { /* pas de message */ }
    throw new Error(msg);
  }
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body?.getReader?.();
  const chunks = []; let got = 0;
  if (reader) {
    for (;;) {
      // eslint-disable-next-line no-await-in-loop
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      if (total) onProgress?.(got / total);
    }
  } else { chunks.push(new Uint8Array(await res.arrayBuffer())); got = chunks[0].length; }
  const blob = new Blob(chunks, { type: res.headers.get('content-type') || 'audio/mpeg' });
  const cache = await caches.open(CACHE);
  await cache.put(keyOf(song.id), new Response(blob, { headers: { 'Content-Type': blob.type } }));
  const artist = song.artist?.artistName || song.artist?.name || song.artistName || '';
  saveList([...list.filter((s) => s.id !== song.id), { id: song.id, title: song.title, artist, cover: song.coverArt || null, size: blob.size, at: Date.now(), duration: song.duration || null, audioFile: song.audioFile || null }]);
};

export const removeOffline = async (id) => {
  try { const c = await caches.open(CACHE); await c.delete(keyOf(id)); } catch { /* ignore */ }
  saveList(offlineList().filter((s) => s.id !== Number(id)));
};

// Adresse locale (blob) du titre gardé, ou null.
export const offlineUrl = async (id) => {
  if (!offlineSupported() || !isOffline(id)) return null;
  const c = await caches.open(CACHE);
  const r = await c.match(keyOf(id));
  return r ? URL.createObjectURL(await r.blob()) : null;
};
