import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';

// Lien « Signaler » : ouvre le service client, déjà rempli (droits d'auteur / contenu à retirer).
export default function ReportLink({ title, songId, kind = 'titre' }) {
  const sujet = `Signalement ${kind === 'beat' ? 'du beat' : 'du titre'} « ${String(title || '').slice(0, 80)} »`;
  const qs = new URLSearchParams({ type: 'droits', sujet });
  if (songId) qs.set('song', String(songId));
  return (
    <Link to={`/contact?${qs.toString()}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-red-300">
      <ShieldAlert className="h-4 w-4" /> Signaler
    </Link>
  );
}
