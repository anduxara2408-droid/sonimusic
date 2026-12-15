import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HandHeart, Headphones, Music2, Users } from 'lucide-react';
import api, { formatCount } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../Avatar';

const ROLE = { ARTIST: 'Artiste', BEATMAKER: 'Beatmaker', LABEL: 'Label' };
const profile = (u) => (u.role === 'LABEL' ? `/label/${u.id}` : `/artist/${u.id}`);

// Vrais chiffres de la communauté.
export const Stats = () => {
  const [s, setS] = useState(null);
  useEffect(() => { api.get('/api/official/stats').then(({ data }) => setS(data)).catch(() => {}); }, []);
  if (!s) return null;
  const items = [[Users, 'Membres', s.members], [Music2, 'Artistes', s.artists], [Headphones, 'Titres en ligne', s.songs], [Headphones, 'Écoutes (7 jours)', s.plays7]];
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-gray-300"><Users className="h-4 w-4 text-sky-400" />La communauté en chiffres</h2>
      <div className="grid grid-cols-2 gap-3">
        {items.map(([Icon, label, n]) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <Icon className="h-4 w-4 text-amber-400" />
            <p className="mt-1 text-2xl font-black text-white">{formatCount(n)}</p>
            <p className="text-xs text-gray-400">{label}</p>
          </div>
        ))}
      </div>
    </section>
  );
};

// Mur de bienvenue : les derniers créateurs arrivés, avec un « Bienvenue » en un clic.
export const Newcomers = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  useEffect(() => { api.get('/api/official/newcomers').then(({ data }) => setList(data)).catch(() => setList([])); }, []);
  if (!list?.length) return null;
  const cheer = async (u) => {
    if (!isAuthenticated) { navigate('/login'); return; }
    try {
      const { data } = await api.post(`/api/official/cheer/${u.id}`);
      setList((l) => l.map((x) => (x.id === u.id ? { ...x, cheered: data.cheered, cheers: data.cheers } : x)));
    } catch { /* ignoré */ }
  };
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-gray-300"><HandHeart className="h-4 w-4 text-emerald-400" />Ils viennent d’arriver</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {list.map((u) => (
          <li key={u.id} className="flex flex-col items-center rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-center">
            <Link to={profile(u)}><Avatar src={u.profilePic} name={u.name} size={64} /></Link>
            <Link to={profile(u)} className="mt-2 w-full truncate text-sm font-bold text-white hover:underline">{u.name}</Link>
            <p className="text-[11px] text-gray-400">{ROLE[u.role] || 'Créateur'}</p>
            <button type="button" onClick={() => cheer(u)} aria-pressed={u.cheered}
              className={`mt-2 rounded-full px-3 py-1 text-xs font-bold ${u.cheered ? 'bg-emerald-500 text-black' : 'border border-white/20 text-gray-200 hover:border-emerald-400'}`}>
              {u.cheered ? 'Bienvenue envoyé' : 'Bienvenue'}{u.cheers > 0 ? ` · ${u.cheers}` : ''}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
