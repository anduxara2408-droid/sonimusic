import React, { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Plus, Search, X } from 'lucide-react';
import api from '../../lib/api';
import Avatar from '../Avatar';

// Recherche d'artistes ou de labels inscrits. Si la personne n'est pas sur SONIMUSIC,
// on peut quand même ajouter son nom (sans lien vers un profil).
const useSearch = (q, role) => {
  const [res, setRes] = useState([]);
  useEffect(() => {
    const s = q.trim();
    if (!s) { setRes([]); return undefined; }
    const t = setTimeout(() => {
      api.get('/api/people/search', { params: { q: s, role } }).then(({ data }) => setRes(data)).catch(() => setRes([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, role]);
  return res;
};

const Suggestions = ({ results, onPick, freeText, onFree, exclude = [] }) => (
  <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-white/10 bg-[#1a1a1a] p-1 shadow-2xl">
    {results.filter((r) => !exclude.includes(r.id)).map((r) => (
      <button key={r.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(r)}
        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-white/5">
        <Avatar src={r.profilePic} name={r.name} size={32} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate text-sm font-semibold text-white">{r.name}{r.labelVerified && <BadgeCheck className="h-3.5 w-3.5 text-sky-400" />}</span>
          <span className="block truncate text-xs text-gray-400">@{r.handle} · {r.role === 'LABEL' ? 'Label' : r.role === 'BEATMAKER' ? 'Beatmaker' : 'Artiste'} · {r.followers} abonné{r.followers > 1 ? 's' : ''}</span>
        </span>
      </button>
    ))}
    {freeText && (
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onFree} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-gray-300 hover:bg-white/5">
        <Plus className="h-4 w-4 text-amber-400" /> Ajouter « {freeText} » (pas encore sur SONIMUSIC)
      </button>
    )}
  </div>
);

const inputCls = 'w-full rounded-xl border border-white/10 bg-white/[0.04] py-3 pl-10 pr-4 text-sm text-white placeholder-gray-500 outline-none focus:border-amber-500';

// Plusieurs personnes (featurings), 10 maximum.
export const FeaturingPicker = ({ value = [], onChange, max = 10, selfId, id }) => {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const results = useSearch(q, 'ARTIST,BEATMAKER,LABEL');
  const full = value.length >= max;
  const add = (p) => {
    if (full) return;
    const k = p.id ? `#${p.id}` : p.name.toLowerCase();
    if (value.some((v) => (v.id ? `#${v.id}` : v.name.toLowerCase()) === k)) { setQ(''); return; }
    onChange([...value, p]);
    setQ('');
  };
  const free = q.trim().slice(0, 80);
  return (
    <div>
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((v, i) => (
            <span key={v.id || v.name} className={`inline-flex items-center gap-1.5 rounded-full py-1 pl-3 pr-1.5 text-xs font-semibold ${v.id ? 'bg-amber-500/15 text-amber-200' : 'bg-white/10 text-gray-200'}`}>
              {v.name}{v.handle && <span className="font-normal opacity-70">@{v.handle}</span>}
              <button type="button" onClick={() => onChange(value.filter((_, k) => k !== i))} className="rounded-full p-0.5 hover:bg-black/30" aria-label={`Retirer ${v.name}`}><X className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
        <input id={id} className={inputCls} value={q} disabled={full} maxLength={80}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (results[0] && results[0].name.toLowerCase() === free.toLowerCase()) add(results[0]); else if (free) add({ id: null, name: free }); } }}
          placeholder={full ? `${max} featurings au maximum` : 'Nom ou @identifiant de l’artiste'} />
        {open && q.trim() && <Suggestions results={results} exclude={[selfId, ...value.map((v) => v.id)]} onPick={(r) => add({ id: r.id, name: r.name, handle: r.handle })} freeText={free} onFree={() => add({ id: null, name: free })} />}
      </div>
      <p className="mt-1 text-xs text-gray-500">{value.length}/{max} · Les artistes inscrits sont prévenus et la sortie apparaît sur leur profil.</p>
    </div>
  );
};

// Un seul label (facultatif). Seuls les labels inscrits peuvent être choisis.
export const LabelPicker = ({ value, onChange, id }) => {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const results = useSearch(q, 'LABEL');
  const ref = useRef(null);
  if (value?.id) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2.5">
        <span className="min-w-0 text-sm"><b className="text-white">{value.name}</b>{value.handle && <span className="ml-1 text-gray-400">@{value.handle}</span>}</span>
        <button type="button" onClick={() => onChange(null)} className="text-xs font-semibold text-gray-400 hover:text-red-300">Retirer</button>
      </div>
    );
  }
  return (
    <div className="relative" ref={ref}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
      <input id={id} className={inputCls} value={q} maxLength={80} placeholder="Écris le nom de ton label (facultatif)"
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {open && q.trim() && (
        results.length
          ? <Suggestions results={results} onPick={(r) => { onChange({ id: r.id, name: r.name, handle: r.handle }); setQ(''); }} />
          : <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-xl border border-white/10 bg-[#1a1a1a] p-3 text-xs text-gray-400">Aucun label inscrit à ce nom. Tu peux continuer sans label.</div>
      )}
    </div>
  );
};
