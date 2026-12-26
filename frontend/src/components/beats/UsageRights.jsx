import React from 'react';
import { Check, X } from 'lucide-react';

const ROWS = [
  ['youtube', 'YouTube et réseaux sociaux'],
  ['monetize', 'Gagner de l’argent avec les vidéos YouTube'],
  ['streaming', 'Spotify, Apple Music et autres plateformes'],
  ['live', 'Concerts et spectacles'],
  ['radio', 'Radio'],
  ['tv', 'Télévision'],
];

// Affiche clairement ce que l'acheteur a le droit de faire avec le beat.
const UsageRights = ({ use, compact = false, title = 'Ce que tu peux faire avec ce beat' }) => {
  if (!use) return null;
  const rows = ROWS.filter(([k]) => k !== 'tv' || use.tv);
  const list = compact ? rows.filter(([k]) => k === 'youtube' || k === 'streaming') : rows;
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      {!compact && <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-400">{title}</p>}
      <ul className="space-y-1.5">
        {list.map(([k, label]) => {
          const ok = k === 'youtube' ? (use.youtube || use.social) : !!use[k];
          return (
            <li key={k} className="flex items-start gap-2 text-sm">
              {ok ? <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" /> : <X className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />}
              <span className={`min-w-0 ${ok ? 'text-gray-200' : 'text-gray-500'}`}>{label}{!ok && ' : interdit'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default UsageRights;
