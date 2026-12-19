import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api, { mediaUrl, artistNameOf } from '../lib/api';
import { useAuth } from './AuthContext';
import { isDataSaver } from '../lib/dataSaver';
import { isOffline, offlineUrl } from '../lib/offline';

const PlayerContext = createContext(null);

// Une écoute est comptée après 30 secondes réellement écoutées (règle des grandes plateformes).
const PLAY_THRESHOLD_SECONDS = 30;

const loadPref = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const savePref = (key, value) => { try { localStorage.setItem(key, value); } catch { /* stockage indisponible */ } };
const absoluteUrl = (u) => { try { return new URL(u, window.location.href).href; } catch { return u; } };

export const PlayerProvider = ({ children }) => {
  const audioRef = useRef(null);
  const [queue, setQueue] = useState([]);
  const [index, setIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [shuffle, setShuffle] = useState(() => loadPref('sonimusic:shuffle', '0') === '1');
  const [repeat, setRepeat] = useState(() => (['off', 'all', 'one'].includes(loadPref('sonimusic:repeat', 'off')) ? loadPref('sonimusic:repeat', 'off') : 'off'));
  const listenedRef = useRef({ songId: null, seconds: 0, lastTime: 0, counted: false });
  const historyRef = useRef([]);   // morceaux déjà écoutés, pour « Précédent »
  const errorsRef = useRef(0);     // erreurs de lecture d'affilée : on s'arrête après 3 pour ne pas boucler
  const posRef = useRef(-1);
  const [sleepEnd, setSleepEnd] = useState(null); // heure d'arrêt (minuterie de sommeil)

  const current = index >= 0 ? queue[index] : null;
  const { isAuthenticated } = useAuth();
  const wasAuth = useRef(isAuthenticated);
  // Toujours la dernière valeur, pour les écouteurs audio qui ne sont posés qu'une fois.
  // true tant que la personne veut de la musique (faux seulement si elle met en pause, minuterie, fin de liste).
  const intentRef = useRef(false);
  const stateRef = useRef({});
  stateRef.current = { queue, index, shuffle, repeat };

  if (!audioRef.current && typeof Audio !== 'undefined') {
    audioRef.current = new Audio();
    audioRef.current.preload = isDataSaver() ? 'none' : 'metadata';
  }

  const countPlay = useCallback((songId) => {
    api.post(`/api/songs/${songId}/play`).catch(() => {});
  }, []);

  const restart = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    listenedRef.current = { ...listenedRef.current, seconds: 0, lastTime: 0, counted: false };
    audio.play().catch(() => {});
  }, []);

  // Prochain morceau : au hasard si « aléatoire », sinon le suivant ; au bout de la liste, retour au début seulement si « répéter tout ».
  const pickNext = useCallback(() => {
    const { queue: q, index: i, shuffle: sh, repeat: rp } = stateRef.current;
    if (!q.length) return null;
    if (sh && q.length > 1) {
      let n;
      do { n = Math.floor(Math.random() * q.length); } while (n === i);
      return n;
    }
    if (i + 1 < q.length) return i + 1;
    return rp === 'all' ? 0 : null;
  }, []);

  const goTo = useCallback((n) => {
    const cur = stateRef.current.index;
    if (n === cur) { restart(); return; }
    if (cur >= 0) historyRef.current = [...historyRef.current.slice(-49), cur];
    setIndex(n);
  }, [restart]);

  // Changement de morceau
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    audio.preload = isDataSaver() ? 'none' : 'metadata';
    listenedRef.current = { songId: current.id, seconds: 0, lastTime: 0, counted: false };
    setProgress(0);
    const start = (src) => {
      audio.src = src;
      audio.preload = 'auto'; // une fois la lecture lancée, on garde de l'avance pour ne pas couper en arrière-plan
      audio.load();
      audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    };
    const remote = mediaUrl(current.audioFile || current.audioUrl);
    if (!isOffline(current.id)) { start(remote); return undefined; }
    // Titre gardé sur le téléphone : on le lit sans réseau (et sans consommer de data).
    let cancelled = false;
    offlineUrl(current.id).then((u) => { if (!cancelled) start(u || remote); }).catch(() => { if (!cancelled) start(remote); });
    return () => { cancelled = true; };
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    const onTime = () => {
      setProgress(audio.currentTime);
      const l = listenedRef.current;
      const delta = audio.currentTime - l.lastTime;
      // On ne compte que l'écoute continue (pas les sauts dans la barre de progression).
      if (delta > 0 && delta < 2) l.seconds += delta;
      l.lastTime = audio.currentTime;
      if (!l.counted && l.songId && l.seconds >= PLAY_THRESHOLD_SECONDS) {
        l.counted = true;
        countPlay(l.songId);
      }
      // Écran verrouillé du téléphone : position de la barre de progression, une fois par seconde.
      const sec = Math.floor(audio.currentTime);
      if (sec !== posRef.current && Number.isFinite(audio.duration) && audio.duration > 0 && 'mediaSession' in navigator) {
        posRef.current = sec;
        try { navigator.mediaSession.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: audio.playbackRate || 1 }); } catch { /* non pris en charge */ }
      }
    };
    const onMeta = () => setDuration(audio.duration || 0);
    const onEnded = () => {
      if (stateRef.current.repeat === 'one') { restart(); return; }
      const n = pickNext();
      if (n === null) { intentRef.current = false; setIsPlaying(false); }
      else goTo(n);
    };
    // Fichier introuvable ou connexion coupée : on passe au suivant (3 essais d'affilée au maximum).
    const onError = () => {
      if (!audio.getAttribute('src')) return;
      errorsRef.current += 1;
      const n = errorsRef.current < 3 ? pickNext() : null;
      if (n === null || n === stateRef.current.index) setIsPlaying(false);
      else goTo(n);
    };
    const onPlaying = () => { errorsRef.current = 0; };
    const onPause = () => setIsPlaying(false);
    const onPlay = () => { intentRef.current = true; setIsPlaying(true); };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
    };
  }, [countPlay, pickNext, goTo, restart]);

  const playSong = useCallback((song, list) => {
    // Titre à vendre sans extrait : pas d'écoute avant l'achat. On le dit à la personne au lieu d'échouer en silence.
    if (song?.isForSale && song.previewSeconds === 0) {
      window.dispatchEvent(new CustomEvent('dm-locked-song', { detail: { id: song.id, title: song.title, releaseId: song.releaseId } }));
      return;
    }
    const newQueue = (Array.isArray(list) && list.length ? list : [song]).filter((x) => !(x?.isForSale && x.previewSeconds === 0));
    const i = Math.max(0, newQueue.findIndex((s) => s.id === song.id));
    if (current && current.id === song.id) {
      const audio = audioRef.current;
      if (audio.paused) audio.play().catch(() => {});
      else { intentRef.current = false; audio.pause(); }
      return;
    }
    historyRef.current = [];
    errorsRef.current = 0;
    setQueue(newQueue);
    setIndex(i);
  }, [current]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    if (audio.paused) audio.play().catch(() => {});
    else { intentRef.current = false; audio.pause(); }
  }, [current]);

  const next = useCallback(() => {
    const n = pickNext();
    if (n !== null) goTo(n);
  }, [pickNext, goTo]);

  const prev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const h = historyRef.current;
    if (h.length) {
      const back = h[h.length - 1];
      historyRef.current = h.slice(0, -1);
      setIndex(back);
      return;
    }
    setIndex((i) => (i > 0 ? i - 1 : i));
  }, []);

  const seek = useCallback((seconds) => {
    const audio = audioRef.current;
    if (audio && Number.isFinite(seconds)) {
      audio.currentTime = seconds;
      listenedRef.current.lastTime = seconds;
    }
  }, []);

  // Position exacte (sans attendre le prochain « timeupdate ») : paroles synchronisées.
  const getTime = useCallback(() => audioRef.current?.currentTime || 0, []);

  const setVolume = useCallback((v) => {
    const value = Math.min(1, Math.max(0, v));
    if (audioRef.current) audioRef.current.volume = value;
    setVolumeState(value);
  }, []);

  const toggleShuffle = useCallback(() => setShuffle((v) => { savePref('sonimusic:shuffle', v ? '0' : '1'); return !v; }), []);
  const cycleRepeat = useCallback(() => setRepeat((r) => { const n = r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'; savePref('sonimusic:repeat', n); return n; }), []);

  // Déconnexion : le son s'arrête et la file d'écoute est vidée.
  useEffect(() => {
    if (wasAuth.current && !isAuthenticated) {
      const audio = audioRef.current;
      intentRef.current = false;
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
      setQueue([]); setIndex(-1); setIsPlaying(false); setProgress(0); setDuration(0);
      historyRef.current = [];
    }
    wasAuth.current = isAuthenticated;
  }, [isAuthenticated]);

  // La radio met le lecteur en pause pour éviter deux sons à la fois.
  const pause = useCallback(() => { intentRef.current = false; audioRef.current?.pause(); }, []);

  // Écran verrouillé et notifications du téléphone (Android, iPhone, ordinateur) : titre, pochette, boutons.
  useEffect(() => {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    if (!current) { navigator.mediaSession.metadata = null; return; }
    const art = current.coverArt || current.artist?.profilePic;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title || 'DANBE MUSIC',
        artist: artistNameOf(current) || 'DANBE MUSIC',
        album: 'DANBE MUSIC',
        artwork: [{ src: art ? absoluteUrl(mediaUrl(art)) : absoluteUrl('/images/logo-danbe.jpg'), sizes: '512x512' }],
      });
    } catch { /* non pris en charge */ }
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = current ? (isPlaying ? 'playing' : 'paused') : 'none';
  }, [isPlaying, current]);

  // Minuterie de sommeil : la musique se met en pause toute seule à l'heure choisie.
  const setSleepTimer = useCallback((minutes) => setSleepEnd(minutes ? Date.now() + minutes * 60000 : null), []);
  useEffect(() => {
    if (!sleepEnd) return undefined;
    const t = setTimeout(() => { intentRef.current = false; audioRef.current?.pause(); setSleepEnd(null); }, Math.max(0, sleepEnd - Date.now()));
    return () => clearTimeout(t);
  }, [sleepEnd]);

  // Retour sur le site : si le téléphone a coupé le son pendant l'absence (sans que la personne ait mis en pause), on le relance.
  useEffect(() => {
    const resume = () => {
      const audio = audioRef.current;
      if (document.visibilityState === 'hidden' || !audio || !intentRef.current) return;
      if (audio.paused && !audio.ended && audio.getAttribute('src')) audio.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('focus', resume);
    return () => { document.removeEventListener('visibilitychange', resume); window.removeEventListener('pageshow', resume); window.removeEventListener('focus', resume); };
  }, []);

  const controlsRef = useRef({});
  controlsRef.current = { next, prev, seek };
  useEffect(() => {
    if (!('mediaSession' in navigator)) return undefined;
    const ms = navigator.mediaSession;
    const audio = audioRef.current;
    const set = (name, fn) => { try { ms.setActionHandler(name, fn); } catch { /* action non prise en charge */ } };
    set('play', () => audio?.play().catch(() => {}));
    set('pause', () => { intentRef.current = false; audio?.pause(); });
    set('previoustrack', () => controlsRef.current.prev());
    set('nexttrack', () => controlsRef.current.next());
    set('seekbackward', (d) => controlsRef.current.seek(Math.max(0, (audio?.currentTime || 0) - (d?.seekOffset || 10))));
    set('seekforward', (d) => controlsRef.current.seek(Math.min(audio?.duration || 0, (audio?.currentTime || 0) + (d?.seekOffset || 10))));
    set('seekto', (d) => { if (Number.isFinite(d?.seekTime)) controlsRef.current.seek(d.seekTime); });
    return () => ['play', 'pause', 'previoustrack', 'nexttrack', 'seekbackward', 'seekforward', 'seekto'].forEach((n) => set(n, null));
  }, []);

  return (
    <PlayerContext.Provider value={{ current, queue, isPlaying, progress, duration, volume, shuffle, repeat, playSong, toggle, next, prev, seek, getTime, setVolume, pause, toggleShuffle, cycleRepeat, sleepEnd, setSleepTimer }}>
      {children}
    </PlayerContext.Provider>
  );
};

export const usePlayer = () => {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer doit être utilisé dans PlayerProvider');
  return ctx;
};
