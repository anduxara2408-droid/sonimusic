import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Cover } from './Cover';

// « Nouveau », « 3j », « 2sem », « 4mois »… à partir d'une date.
export const ageLabel = (date) => {
  if (!date) return null;
  const t = new Date(date).getTime();
  if (Number.isNaN(t)) return null;
  const days = Math.floor((Date.now() - t) / 86_400_000);
  if (days < 2) return 'Nouveau';
  if (days < 7) return `${days}j`;
  if (days < 30) return `${Math.floor(days / 7)}sem`;
  if (days < 365) return `${Math.floor(days / 30)}mois`;
  return `${Math.floor(days / 365)}an${days >= 730 ? 's' : ''}`;
};

export const mruText = (n) => `${Number(n || 0).toLocaleString('fr-FR')} MRU`;

// Ligne de prix sous une carte : Gratuit, prix, ou « dès … » (beats).
export const PriceLine = ({ price, free, from }) => {
  if (free) return <p className="mt-1 text-xs font-bold text-emerald-400">Gratuit</p>;
  if (price == null) return null;
  return <p className="mt-1 text-xs font-bold text-amber-400">{from ? 'dès ' : ''}{mruText(price)}</p>;
};

const Pill = ({ children, className = '' }) => (
  <span className={`rounded-lg bg-black/65 px-2.5 py-1 text-[11px] font-bold backdrop-blur-sm ${className}`}>{children}</span>
);

// Carte couverture : grande pochette arrondie, pastille d'âge en haut à gauche, type en haut à droite,
// titre puis nom de l'artiste dessous. Utilisée pour les titres, projets et beats, gratuits ou en vente.
export default function CoverTile({ to, cover, title, subtitle, subtitleTo, age, type, overlay, active, children, className = '' }) {
  const fresh = age === 'Nouveau';
  return (
    <div className={`group min-w-0 ${className}`}>
      <div className="relative">
        <Link to={to} className="block" aria-label={title}>
          <Cover src={cover} alt={title} className="aspect-square w-full rounded-2xl shadow-lg ring-1 ring-white/5 transition group-hover:brightness-110" />
        </Link>
        {age && <Pill className={`pointer-events-none absolute left-2.5 top-2.5 ${fresh ? 'text-emerald-300' : 'text-gray-100'}`}>{age}</Pill>}
        {type && <Pill className="pointer-events-none absolute right-2.5 top-2.5 uppercase tracking-wide text-white">{type}</Pill>}
        {overlay}
      </div>
      <Link to={to} className={`mt-2.5 block truncate text-[15px] font-semibold hover:underline ${active ? 'text-amber-400' : 'text-white'}`}>{title}</Link>
      {subtitle && (subtitleTo
        ? <Link to={subtitleTo} className="block truncate text-xs font-medium uppercase tracking-wide text-gray-400 hover:text-white">{subtitle}</Link>
        : <p className="truncate text-xs font-medium uppercase tracking-wide text-gray-400">{subtitle}</p>)}
      {children}
    </div>
  );
}

// Rangée horizontale à faire défiler, avec titre de section et bouton « tout voir ».
export function CoverRail({ title, subtitle, to, children }) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-white sm:text-2xl"><span className="h-2 w-2 flex-shrink-0 rounded-full bg-amber-400" /><span className="truncate">{title}</span></h2>
          {subtitle && <p className="mt-0.5 text-sm text-gray-400">{subtitle}</p>}
        </div>
        {to && <Link to={to} aria-label={`Voir tout : ${title}`} className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-white/10 text-gray-200 hover:bg-white/20"><ChevronRight className="h-5 w-5" /></Link>}
      </div>
      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 scroll-pl-4 sm:-mx-6 sm:px-6 sm:scroll-pl-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {React.Children.map(children, (c) => <div className="w-[44%] flex-shrink-0 snap-start sm:w-[30%] md:w-[23%] lg:w-[18%]">{c}</div>)}
      </div>
    </section>
  );
}
