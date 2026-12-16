import React from 'react';

// Badge « compte certifié » : sceau bleu avec coche blanche, comme sur Facebook et Instagram.
export default function VerifiedBadge({ className = 'h-5 w-5', title = 'Compte certifié par DANBE MUSIC' }) {
  return (
    <svg viewBox="0 0 24 24" className={`inline-block flex-shrink-0 ${className}`} role="img" aria-label={title}>
      <title>{title}</title>
      <path fill="#1d9bf0" d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
      <path d="m8.5 12.2 2.4 2.4 4.7-4.9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FounderPill({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-300 ${className}`}>
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor" aria-hidden="true"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5L3 7z" /></svg> Artiste fondateur
    </span>
  );
}
