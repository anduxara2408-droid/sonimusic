import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import api from '../../lib/api';
import Avatar from '../Avatar';

// Inscription : vérifie si le nom d'artiste ou de label existe déjà.
// On montre les comptes existants, on propose d'autres noms, et on laisse continuer :
// l'identifiant unique @nom distingue les homonymes partout sur le site.
const NameCheck = ({ name, country, onPick }) => {
  const [d, setD] = useState(null);
  useEffect(() => {
    const n = String(name || '').trim();
    if (n.length < 2) { setD(null); return undefined; }
    const t = setTimeout(() => {
      api.get('/api/identity/name-check', { params: { name: n, country } }).then(({ data }) => setD({ ...data, for: n })).catch(() => setD(null));
    }, 450);
    return () => clearTimeout(t);
  }, [name, country]);

  if (!d || d.for !== String(name || '').trim()) return null;
  if (!d.taken) {
    return d.handle ? <p className="mt-1.5 flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 className="h-3.5 w-3.5" /> Nom disponible. Ton identifiant sera <b>@{d.handle}</b>.</p> : null;
  }
  return (
    <div className="mt-2 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-gray-200">
      <p className="flex items-center gap-1.5 font-semibold text-amber-300"><AlertCircle className="h-4 w-4" /> Ce nom est déjà utilisé sur SONIMUSIC</p>
      <ul className="mt-2 space-y-1.5">
        {d.matches.map((m) => (
          <li key={m.id}>
            <a href={m.role === 'LABEL' ? `/label/${m.id}` : `/artist/${m.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl bg-black/20 p-2 hover:bg-black/30">
              <Avatar src={m.profilePic} name={m.name} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-white">{m.name} <span className="font-normal text-gray-400">@{m.handle}</span></span>
                <span className="block text-gray-400">{m.role === 'LABEL' ? 'Label' : 'Artiste'}{m.country ? ` · ${m.country}` : ''} · {m.songs} titre{m.songs > 1 ? 's' : ''} · {m.followers} abonné{m.followers > 1 ? 's' : ''}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {d.suggestions.length > 0 && (
        <>
          <p className="mt-3 text-gray-300">Pour qu’on ne vous confonde pas, tu peux choisir :</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {d.suggestions.map((s) => (
              <button key={s.name} type="button" onClick={() => onPick(s.name)} className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-semibold text-white hover:border-amber-500/60">{s.name}</button>
            ))}
          </div>
        </>
      )}
      <p className="mt-3 text-gray-400">Tu peux aussi <b className="text-gray-200">garder ce nom</b> : ton identifiant unique sera <b className="text-white">@{d.handle}</b>, affiché sur ton profil pour te distinguer.</p>
    </div>
  );
};

export default NameCheck;
