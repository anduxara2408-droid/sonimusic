import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import './welcome.css';
import { isDataSaver } from '../lib/dataSaver';

// Page de bienvenue : l'image de présentation, intacte (aucun texte ajouté, aucun mouvement du texte), puis un bouton séparé.
// Affichée aux nouveaux visiteurs (par-dessus l'accueil), puis de nouveau après 30 jours sans visite ; accessible à /bienvenue.
const KEY = 'sonimusic:welcome-seen';
// Change cette valeur le jour où l'image change : la présentation réapparaît alors pour tout le monde.
const VERSION = 'v1';
const REVIEW_AFTER_DAYS = 30;
// Déjà vue récemment (même version, moins de 30 jours) ? Un visiteur connecté connaît le site : on ne lui impose rien.
const seen = () => {
  try {
    if (localStorage.getItem('token')) return true;
    if (isDataSaver()) return true; // économie de data : pas de grande image d'accueil
    const raw = localStorage.getItem(KEY);
    if (raw === '1') { localStorage.setItem(KEY, `${VERSION}:${Date.now()}`); return true; } // ancienne version du réglage
    const [ver, at] = String(raw || '').split(':');
    const recent = ver === VERSION && Date.now() - Number(at) < REVIEW_AFTER_DAYS * 86_400_000;
    if (recent) localStorage.setItem(KEY, `${VERSION}:${Date.now()}`); // chaque visite repousse le délai : « 30 jours sans visite »
    return recent;
  } catch { return true; }
};
const markSeen = () => { try { localStorage.setItem(KEY, `${VERSION}:${Date.now()}`); } catch { /* stockage indisponible */ } };

const SPARKS = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 37 + 8) % 96}%`, size: 3 + (i % 3) * 2, dur: 9 + (i % 5) * 2.2, delay: (i * 1.3) % 9,
}));

export function WelcomeScreen({ onStart }) {
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(null);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; clearTimeout(timer.current); };
  }, []);
  const go = () => {
    if (leaving) return;
    setLeaving(true);
    timer.current = setTimeout(onStart, 1080);
  };
  return (
    <div
      role="dialog"
      aria-label="Bienvenue sur DANBE MUSIC"
      className={`wl-root fixed inset-0 z-[100] flex flex-col items-center overflow-hidden bg-[#0d0d0e] ${leaving ? 'wl-leaving' : ''}`}
      style={{ height: '100dvh' }}
    >
      <div className="wl-glow" aria-hidden="true">
        {SPARKS.map((s, i) => (
          <span key={i} className="wl-spark" style={{ left: s.left, width: s.size, height: s.size, animationDuration: `${s.dur}s`, animationDelay: `${s.delay}s` }} />
        ))}
      </div>
      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center px-0 pt-0 md:px-6 md:pt-6">
        <picture className="wl-image flex h-full max-h-full min-h-0 w-full justify-center">
          <source srcSet="/images/bienvenue-480.webp 480w, /images/bienvenue-720.webp 720w, /images/bienvenue.webp 941w" sizes="(max-width: 640px) 100vw, 40vw" type="image/webp" />
          <img
            src="/images/bienvenue.jpg"
            alt="LASS KO, artiste de DANBE MUSIC, assis avec sa guitare. La musique africaine mérite sa scène."
            width="941"
            height="1672"
            decoding="async"
            fetchpriority="high"
            className="h-full max-h-full w-auto max-w-full object-contain md:rounded-2xl md:shadow-[0_0_60px_rgba(245,158,11,0.18)]"
          />
        </picture>
      </div>
      <div className="wl-cta relative w-full shrink-0 px-5 pt-4" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
        <button
          type="button"
          onClick={go}
          className="wl-btn mx-auto flex w-full max-w-sm items-center justify-center gap-2 rounded-full bg-amber-400 px-8 py-4 text-base font-extrabold text-black shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-200/60 active:scale-[0.97]"
        >
          Commencer <span className="wl-arrow" aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}

// Première visite : la présentation s'affiche une fois par-dessus l'accueil (le site reste dessous, lisible par Google).
// /bienvenue permet de la revoir à tout moment. À la fin de la transition, le visiteur est sur l'accueil.
export function WelcomeGate() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(() => seen());
  const show = pathname === '/bienvenue' || (!dismissed && pathname === '/');
  if (!show) return null;
  const done = () => {
    markSeen(); setDismissed(true);
    if (pathname === '/bienvenue') navigate('/', { replace: true });
  };
  return <WelcomeScreen onStart={done} />;
}
