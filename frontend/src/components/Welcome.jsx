import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// Page de bienvenue : l'image de présentation, intacte (aucun texte ajouté par-dessus), puis un bouton séparé.
// Affichée une seule fois aux nouveaux visiteurs (par-dessus l'accueil), puis accessible à /bienvenue.
const KEY = 'sonimusic:welcome-seen';
// Un visiteur déjà connecté connaît le site : on ne lui impose pas la présentation.
const seen = () => { try { return localStorage.getItem(KEY) === '1' || Boolean(localStorage.getItem('token')); } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(KEY, '1'); } catch { /* stockage indisponible */ } };

export function WelcomeScreen({ onStart }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div
      role="dialog"
      aria-label="Bienvenue sur SONIMUSIC"
      className="fixed inset-0 z-[100] flex flex-col items-center bg-[#0d0d0e]"
      style={{ height: '100dvh' }}
    >
      <div className="flex min-h-0 w-full flex-1 items-center justify-center px-0 pt-0 md:px-6 md:pt-6">
        <picture className="flex h-full max-h-full min-h-0 w-full justify-center">
          <source srcSet="/images/bienvenue.webp" type="image/webp" />
          <img
            src="/images/bienvenue.jpg"
            alt="LASS KO, artiste de SONIMUSIC, assis avec sa guitare. La musique africaine mérite sa scène."
            width="941"
            height="1672"
            decoding="async"
            fetchpriority="high"
            className="h-full max-h-full w-auto max-w-full object-contain md:rounded-2xl md:shadow-[0_0_60px_rgba(245,158,11,0.15)]"
          />
        </picture>
      </div>
      <div className="w-full shrink-0 px-5 pt-4" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
        <button
          type="button"
          onClick={onStart}
          className="mx-auto block w-full max-w-sm rounded-full bg-amber-400 px-8 py-4 text-base font-extrabold text-black shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-200/60 active:scale-[0.98]"
        >
          Commencer
        </button>
      </div>
    </div>
  );
}

// Première visite : la présentation s'affiche une fois par-dessus l'accueil (le site reste dessous, lisible par Google).
export function WelcomeGate() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(() => !seen());
  if (!open || pathname !== '/') return null;
  return <WelcomeScreen onStart={() => { markSeen(); setOpen(false); }} />;
}

// Page /bienvenue : revoir la présentation à tout moment.
export function WelcomePage() {
  const navigate = useNavigate();
  return <WelcomeScreen onStart={() => { markSeen(); navigate('/'); }} />;
}
