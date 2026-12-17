import React, { useEffect, useState } from 'react';
import api, { API_URL } from '../lib/api';

const GoogleG = () => (
  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/>
    <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/>
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
  </svg>
);
const FacebookF = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true"><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z"/></svg>
);

let cache = null;

// Boutons « Continuer avec Google / Facebook ». Un bouton dont les clés ne sont pas encore réglées reste grisé.
const SocialButtons = ({ refCode = '', verb = 'Continuer', signup = null }) => {
  const [on, setOn] = useState(cache);
  useEffect(() => {
    if (cache) return;
    api.get('/api/auth/oauth/providers').then(({ data }) => { cache = data; setOn(data); }).catch(() => setOn({}));
  }, []);
  const items = [
    { id: 'google', label: 'Google', icon: <GoogleG /> },
    { id: 'facebook', label: 'Facebook', icon: <FacebookF /> },
  ];
  // Inscription : le type de compte choisi sur la page suit la personne chez Google.
  const qs = new URLSearchParams();
  if (refCode) qs.set('ref', refCode);
  if (signup?.role) {
    qs.set('role', signup.role);
    if (signup.artistName) qs.set('artistName', signup.artistName);
    if (signup.country) qs.set('country', signup.country);
    if (signup.community && (signup.role === 'ARTIST' || signup.role === 'BEATMAKER')) qs.set('community', signup.community);
  }
  const query = qs.toString() ? `?${qs}` : '';
  const missing = signup && (signup.role === 'ARTIST' || signup.role === 'BEATMAKER' || signup.role === 'LABEL')
    && (String(signup.artistName || '').trim().length < 2 || (signup.role === 'LABEL' && !String(signup.country || '').trim()));
  const cls = 'flex w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-white transition';
  return (
    <div>
      <div className="my-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
        <span className="h-px flex-1 bg-white/10" />ou<span className="h-px flex-1 bg-white/10" />
      </div>
      <div className="space-y-2.5">
        {items.map((it) => (on?.[it.id] && missing ? (
          <button key={it.id} type="button" disabled className={`${cls} cursor-not-allowed opacity-50`}>
            {it.icon}{verb} avec {it.label}
          </button>
        ) : on?.[it.id] ? (
          <a key={it.id} href={`${API_URL}/api/auth/oauth/${it.id}/start${query}`} className={`${cls} hover:bg-white/10`}>
            {it.icon}{verb} avec {it.label}
          </a>
        ) : (
          <button key={it.id} type="button" disabled className={`${cls} cursor-not-allowed opacity-50`} title="Bientôt disponible">
            {it.icon}{verb} avec {it.label}<span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-gray-300">Bientôt</span>
          </button>
        )))}
      </div>
      {missing && <p className="mt-2 text-center text-xs text-amber-300">Remplis d’abord {signup.role === 'LABEL' ? 'le nom et le pays du label' : signup.role === 'BEATMAKER' ? 'ton nom de beatmaker' : 'ton nom d’artiste'} ci-dessus.</p>}
    </div>
  );
};

export default SocialButtons;
