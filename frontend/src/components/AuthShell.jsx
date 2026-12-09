import React from 'react';
import { Link } from 'react-router-dom';
import { Headphones, ShieldCheck, Sparkles } from 'lucide-react';

// Logo SONIMUSIC (le S) + nom écrit.
export const BrandMark = ({ size = 40, className = '' }) => (
  <Link to="/" className={`inline-flex items-center gap-2.5 ${className}`} aria-label="SONIMUSIC, accueil">
    <img src="/images/logo-mark-96.png" alt="" width={Math.round(size * 0.8)} height={size} style={{ height: size, width: 'auto' }} />
    <span className="text-xl font-black tracking-tight text-white">SONI<span className="text-amber-400">MUSIC</span></span>
  </Link>
);

// Mise en page commune des écrans de connexion / inscription / mot de passe :
// ordinateur = panneau de marque à gauche + formulaire à droite ; téléphone = logo en haut puis formulaire.
export const AuthShell = ({ title, subtitle, children, footer }) => (
  <div className="mx-auto flex min-h-[calc(100vh-8rem)] w-full max-w-5xl items-center px-3 py-6 sm:px-6 sm:py-10">
    <div className="grid w-full overflow-hidden rounded-3xl border border-white/10 bg-[#101010] shadow-2xl lg:grid-cols-[0.9fr_1.1fr]">
      <div className="relative hidden min-h-[560px] flex-col justify-between overflow-hidden bg-[#0a0d0e] p-10 lg:flex">
        <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_0%,rgba(63,169,178,0.28),transparent_60%),radial-gradient(90%_70%_at_100%_100%,rgba(212,175,99,0.20),transparent_60%)]" />
        <BrandMark size={44} className="relative" />
        <div className="relative">
          <img src="/images/logo-mark-192.png" alt="" width="96" height="120" className="mb-6 h-28 w-auto opacity-95" />
          <h2 className="text-3xl font-black leading-tight text-white">La musique d'Afrique de l'Ouest, d'abord ici.</h2>
          <p className="mt-3 max-w-sm text-sm text-gray-300">Écoute, découvre et soutiens les artistes soninké, mauritaniens et africains.</p>
        </div>
        <ul className="relative space-y-3 text-sm text-gray-200">
          <li className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"><Headphones className="h-4 w-4 text-amber-400" /></span> Écoute gratuite, radio 24h/24</li>
          <li className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"><Sparkles className="h-4 w-4 text-amber-400" /></span> Artistes : publie, vends, suis tes statistiques</li>
          <li className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"><ShieldCheck className="h-4 w-4 text-amber-400" /></span> Compte protégé, e-mail vérifié</li>
        </ul>
      </div>

      <div className="px-5 py-7 sm:px-10 sm:py-10">
        <BrandMark size={34} className="mb-6 lg:hidden" />
        <h1 className="text-2xl font-black text-white sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-gray-400">{subtitle}</p>}
        <div className="mt-6">{children}</div>
        {footer && <div className="mt-6 text-center text-sm text-gray-400">{footer}</div>}
      </div>
    </div>
  </div>
);

export const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm font-medium text-gray-300">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
  </label>
);

export const inputClass =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-white placeholder-gray-500 outline-none transition focus:border-amber-500/70 focus:bg-white/[0.06]';

export const Alert = ({ type = 'error', children }) => {
  const styles = {
    error: 'border-red-500/30 bg-red-500/10 text-red-300',
    success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    info: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  };
  return <div role="alert" className={`rounded-xl border px-4 py-3 text-sm ${styles[type]}`}>{children}</div>;
};

export const SubmitButton = ({ loading, children, ...props }) => (
  <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3.5 text-sm font-bold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60" {...props}>
    {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" />}
    {children}
  </button>
);
