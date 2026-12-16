import React, { useState } from 'react';
import { Share2 } from 'lucide-react';
import { shareUrl } from '../lib/api';

// Bouton « Partager » pour un projet, un beat ou un profil : menu du téléphone, sinon copie du lien.
export default function ShareLink({ kind, id, title }) {
  const [copied, setCopied] = useState(false);
  const url = shareUrl(kind, id);
  const click = async () => {
    if (navigator.share) {
      try { await navigator.share({ title, text: `${title} sur DANBE MUSIC`, url }); } catch { /* annulé */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignoré */ }
  };
  return (
    <button type="button" onClick={click} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-gray-100 hover:bg-white/20">
      <Share2 className="h-4 w-4" /> {copied ? 'Lien copié ✓' : 'Partager'}
    </button>
  );
}
