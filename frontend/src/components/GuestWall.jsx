import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Aperçu pour les visiteurs sans compte : on montre le début des listes, le reste invite à créer un compte.
// Les pages d'un titre, d'un artiste ou d'une sortie restent visibles (partage, Google), seules les grandes listes sont limitées.
export const useGuestCap = (items, cap = 6) => {
  const { isAuthenticated, loading } = useAuth();
  const guest = !isAuthenticated && !loading && Array.isArray(items) && items.length > cap;
  return { shown: guest ? items.slice(0, cap) : items, hidden: guest ? items.length - cap : 0 };
};

const Prompt = ({ onClose, what }) => (
  <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Créer un compte" onClick={onClose}>
    <div className="relative w-full max-w-sm rounded-3xl border border-white/10 bg-[#141416] p-6 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-full p-1.5 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Fermer"><X className="h-5 w-5" /></button>
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-400"><Lock className="h-6 w-6" /></span>
      <h2 className="mt-4 text-xl font-black text-white">Rejoins DANBE MUSIC</h2>
      <p className="mt-2 text-sm text-gray-300">Pour voir {what}, crée ton compte gratuit. C’est rapide et sans carte bancaire.</p>
      <div className="mt-5 flex flex-col gap-2">
        <Link to="/register" className="rounded-full bg-amber-500 py-3 text-sm font-extrabold text-black hover:bg-amber-400">Créer mon compte</Link>
        <Link to="/login" className="rounded-full bg-white/10 py-3 text-sm font-semibold text-white hover:bg-white/15">J’ai déjà un compte</Link>
      </div>
    </div>
  </div>
);

// Bloc affiché à la fin de l'aperçu : des lignes floues (sans vraies données) et l'invitation à se connecter.
export const GuestTeaser = ({ hidden, what = 'titres', className = '' }) => {
  const [open, setOpen] = useState(false);
  if (!hidden) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`relative mt-3 block w-full overflow-hidden rounded-2xl border border-amber-500/30 bg-white/[0.03] text-left ${className}`} aria-label={`Voir les ${hidden} autres ${what}`}>
        <div aria-hidden="true" className="space-y-2 p-3 opacity-40 blur-[3px]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-lg bg-white/15" />
              <div className="flex-1 space-y-1.5"><div className="h-3 w-2/3 rounded bg-white/20" /><div className="h-2.5 w-1/3 rounded bg-white/10" /></div>
            </div>
          ))}
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-t from-[#0d0d0e]/90 to-[#0d0d0e]/40 px-4 text-center">
          <p className="flex items-center gap-2 text-sm font-extrabold text-white"><Lock className="h-4 w-4 text-amber-400" />Encore {hidden} {what}</p>
          <p className="mt-0.5 text-xs text-gray-300">Crée ton compte gratuit pour tout voir</p>
        </div>
      </button>
      {open && <Prompt what={`les ${hidden} autres ${what}`} onClose={() => setOpen(false)} />}
    </>
  );
};
