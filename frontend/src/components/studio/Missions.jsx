import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, Target } from 'lucide-react';
import api from '../../lib/api';

// Missions de l'artiste : des étapes réelles, calculées à partir de son activité sur le site.
const Missions = () => {
  const [list, setList] = useState(null);
  useEffect(() => { api.get('/api/me/missions').then(({ data }) => setList(data.missions || [])).catch(() => setList([])); }, []);
  if (!list || !list.length) return null;
  const done = list.filter((m) => m.done).length;
  const todo = list.filter((m) => !m.done);
  // On met en avant les trois prochaines étapes les plus proches.
  const next = [...todo].sort((a, b) => (b.current / b.target) - (a.current / a.target)).slice(0, 3);
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-bold text-white"><Target className="h-5 w-5 text-amber-400" /> Mes missions</h2>
        <span className="text-xs text-gray-400">{done} sur {list.length} accomplies</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500" style={{ width: `${Math.round((done / list.length) * 100)}%` }} /></div>
      {next.length === 0 ? <p className="mt-4 text-sm text-emerald-300">Toutes les missions sont accomplies. Bravo.</p> : (
        <ul className="mt-4 space-y-2">
          {next.map((m) => (
            <li key={m.id}>
              <Link to={m.link} className="block rounded-xl bg-white/[0.04] p-3 hover:bg-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{m.title}</span>
                  <span className="flex items-center gap-1 text-xs text-gray-400">{m.current} / {m.target} <ChevronRight className="h-4 w-4" /></span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.round((m.current / m.target) * 100)}%` }} /></div>
                <p className="mt-1.5 text-xs text-gray-400">{m.hint}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {done > 0 && (
        <p className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-400">
          {list.filter((m) => m.done).map((m) => <span key={m.id} className="inline-flex items-center gap-1 text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> {m.title}</span>)}
        </p>
      )}
    </section>
  );
};

export default Missions;
