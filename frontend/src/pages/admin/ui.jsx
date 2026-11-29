import React from 'react';
import { ChevronRight } from 'lucide-react';

// Petits éléments partagés par les pages de l'administration.
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export const PageTitle = ({ icon: Icon, title, children }) => (
  <div className="mb-6">
    <h1 className="flex items-center gap-2 text-2xl font-black text-white">{Icon && <Icon className="h-6 w-6 text-amber-400" />}{title}</h1>
    {children && <p className="mt-1 max-w-3xl text-sm text-gray-400">{children}</p>}
  </div>
);

export const Stat = ({ label, value, hint, tone = 'text-white', to }) => {
  const body = (
    <>
      <p className="text-xs uppercase tracking-wide text-gray-400">{label}</p>
      <p className={`mt-1 text-2xl font-black ${tone}`}>{value ?? '—'}</p>
      {hint && <p className="mt-0.5 text-xs text-gray-500">{hint}</p>}
    </>
  );
  const cls = 'block rounded-2xl border border-white/10 bg-white/[0.03] p-4';
  return to ? <a href={to} className={`${cls} hover:border-amber-500/40`}>{body}</a> : <div className={cls}>{body}</div>;
};

const TONES = {
  green: 'bg-emerald-500/15 text-emerald-300',
  amber: 'bg-amber-500/15 text-amber-300',
  red: 'bg-red-500/15 text-red-300',
  blue: 'bg-sky-500/15 text-sky-300',
  gray: 'bg-white/10 text-gray-300',
  violet: 'bg-violet-500/15 text-violet-300',
};
export const Badge = ({ tone = 'gray', children }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[tone] || TONES.gray}`}>{children}</span>
);

export const Tabs = ({ items, value, onChange }) => (
  <div className="mb-4 flex flex-wrap gap-2">
    {items.map(([id, label, n]) => (
      <button key={id || 'all'} onClick={() => onChange(id)}
        className={`rounded-full px-4 py-2 text-sm font-semibold transition ${value === id ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>
        {label}{n ? ` (${n})` : ''}
      </button>
    ))}
  </div>
);

export const Pager = ({ page, pages, onPage }) => (pages > 1 ? (
  <div className="mt-4 flex items-center justify-center gap-3 text-sm text-gray-300">
    <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-lg bg-white/5 px-3 py-1.5 hover:bg-white/10 disabled:opacity-40">Précédent</button>
    <span>Page {page} / {pages}</span>
    <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 hover:bg-white/10 disabled:opacity-40">Suivant <ChevronRight className="h-4 w-4" /></button>
  </div>
) : null);

export const inputCls = 'rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-amber-500';

// Petit graphique en barres (sans bibliothèque), lisible en clair comme en sombre.
export const MiniBars = ({ data, valueKey, color = 'bg-amber-500', label }) => {
  const max = Math.max(1, ...data.map((d) => d[valueKey] || 0));
  const total = data.reduce((n, d) => n + (d[valueKey] || 0), 0);
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold text-white">{label}</p>
        <p className="text-xs text-gray-400">{total} sur 30 jours</p>
      </div>
      <div className="mt-3 flex h-28 items-end gap-[3px]">
        {data.map((d) => (
          <div key={d.day} title={`${new Date(d.day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} : ${d[valueKey]}`}
            className={`flex-1 rounded-t ${d[valueKey] ? color : 'bg-white/10'}`} style={{ height: `${Math.max(4, (d[valueKey] / max) * 100)}%` }} />
        ))}
      </div>
    </div>
  );
};
