import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe2, MapPin, Users, Music2 } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import MAP from '../data/world-paths.json';

const VIEWS = [
  { id: 'ouest', label: 'Afrique de l’Ouest' },
  { id: 'afrique', label: 'Afrique' },
  { id: 'europe', label: 'Europe' },
  { id: 'ameriques', label: 'Amériques' },
  { id: 'asie', label: 'Asie' },
  { id: 'monde', label: 'Monde' },
];

const ROLE_LABEL = { ARTIST: 'Artiste', LABEL: 'Label' };

// Anime le cadre de la carte d'une vue à l'autre.
function useAnimatedBox(target) {
  const [box, setBox] = useState(target);
  const ref = useRef(target);
  useEffect(() => {
    const from = ref.current;
    const reduce = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { ref.current = target; setBox(target); return undefined; }
    let raf;
    const t0 = performance.now();
    const dur = 650;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const cur = from.map((v, i) => v + (target[i] - v) * e);
      ref.current = cur;
      setBox(cur);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return box;
}

export default function Atlas() {
  const { isAuthenticated } = useAuth();
  const [view, setView] = useState('ouest');
  const [stats, setStats] = useState({});
  const [list, setList] = useState([]);
  const [loadErr, setLoadErr] = useState('');
  const [hover, setHover] = useState(null);
  const [sel, setSel] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState('');
  const [genre, setGenre] = useState('');
  const panelRef = useRef(null);

  useEffect(() => { document.title = 'DanbeMap · DANBE MUSIC'; }, []);

  useEffect(() => {
    api.get('/api/atlas').then((r) => {
      const arr = r.data?.countries || [];
      setList(arr);
      setStats(Object.fromEntries(arr.map((c) => [c.code, c])));
    }).catch(() => setLoadErr('Impossible de charger la carte pour le moment.'));
  }, []);

  useEffect(() => {
    if (!sel) { setDetail(null); return undefined; }
    let alive = true;
    setBusy(true);
    const q = new URLSearchParams();
    if (lang) q.set('language', lang);
    if (genre) q.set('genre', genre);
    api.get(`/api/atlas/${sel}?${q.toString()}`).then((r) => { if (alive) setDetail(r.data); })
      .catch(() => { if (alive) setDetail({ artists: [], languages: [], genres: [], total: 0, error: true }); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [sel, lang, genre]);

  const box = useAnimatedBox(MAP.views[view]);
  const max = useMemo(() => Math.max(1, ...list.map((c) => (c.artists || 0) + (c.labels || 0))), [list]);

  const nameOf = (code) => stats[code]?.name || MAP.countries[code]?.n || code;
  const countOf = (code) => (stats[code] ? (stats[code].artists || 0) + (stats[code].labels || 0) : 0);

  const choose = (code) => {
    setLang(''); setGenre('');
    setSel(code);
    setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  };

  const fillFor = (code) => {
    const n = countOf(code);
    if (code === sel) return '#fbbf24';
    if (!n) return '#2a2f3a';
    const a = 0.35 + 0.55 * (n / max);
    return `rgba(245,158,11,${a.toFixed(2)})`;
  };

  const hoverLine = hover
    ? `${nameOf(hover)} : ${countOf(hover) ? `${countOf(hover)} ${countOf(hover) > 1 ? 'créateurs' : 'créateur'}` : 'pas encore d’artiste'}`
    : 'Touche un pays pour découvrir ses artistes.';

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <header className="mb-5">
        <div className="flex items-center gap-2 text-amber-400"><Globe2 className="h-6 w-6" aria-hidden="true" /><h1 className="text-2xl font-extrabold text-white">DanbeMap</h1></div>
        <p className="mt-1 text-sm text-gray-400">La carte musicale de DANBE MUSIC. Choisis un pays et découvre ses artistes, leurs langues et leurs styles.</p>
      </header>

      <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Région de la carte">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${view === v.id ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>
            {v.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d1117]">
        <svg viewBox={box.join(' ')} className="block h-auto w-full" role="img" aria-label="Carte du monde. Chaque pays coloré a des artistes sur DANBE MUSIC." style={{ touchAction: 'manipulation' }}>
          {Object.entries(MAP.countries).map(([code, c]) => (
            <path key={code} d={c.d} fill={fillFor(code)} stroke="#0d1117" strokeWidth="0.8" vectorEffect="non-scaling-stroke"
              className="cursor-pointer transition-colors hover:brightness-125"
              onMouseEnter={() => setHover(code)} onMouseLeave={() => setHover(null)}
              onClick={() => { setHover(code); choose(code); }} tabIndex={0} role="button" aria-label={`${c.n}, ${countOf(code)} créateur(s)`}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(code); } }} />
          ))}
        </svg>
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-2 text-xs text-gray-300" aria-live="polite">
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />{hoverLine}</span>
          <span className="hidden items-center gap-1.5 sm:inline-flex"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: '#2a2f3a' }} />aucun<i className="ml-2 inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" />des artistes</span>
        </div>
      </div>

      {loadErr && <p className="mt-3 text-sm text-red-400">{loadErr}</p>}

      <section className="mt-6" aria-labelledby="atlas-list">
        <h2 id="atlas-list" className="mb-2 text-sm font-bold uppercase tracking-wide text-gray-400">Pays avec des artistes</h2>
        {list.length === 0 && !loadErr ? (
          <p className="text-sm text-gray-500">Pas encore de pays renseigné. Les artistes indiquent leur pays dans leur profil.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {list.map((c) => (
              <button key={c.code} onClick={() => choose(c.code)}
                className={`rounded-full px-3 py-1.5 text-sm transition ${sel === c.code ? 'bg-amber-500 font-bold text-black' : 'bg-white/5 text-gray-200 hover:bg-white/10'}`}>
                {c.name} <span className={sel === c.code ? 'text-black/70' : 'text-amber-400'}>{(c.artists || 0) + (c.labels || 0)}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section ref={panelRef} className="mt-6 scroll-mt-20" aria-live="polite">
        {!sel ? null : (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-white">{nameOf(sel)}</h2>
              <button onClick={() => setSel(null)} className="text-xs text-gray-400 underline hover:text-white">Fermer</button>
            </div>

            {detail && (detail.languages?.length > 0 || detail.genres?.length > 0) && (
              <div className="mb-4 space-y-2">
                {detail.languages?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-gray-400">Langue</span>
                    <Chip on={!lang} onClick={() => setLang('')}>Toutes</Chip>
                    {detail.languages.map((l) => <Chip key={l.name} on={lang === l.name} onClick={() => setLang(lang === l.name ? '' : l.name)}>{l.name}</Chip>)}
                  </div>
                )}
                {detail.genres?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-gray-400">Style</span>
                    <Chip on={!genre} onClick={() => setGenre('')}>Tous</Chip>
                    {detail.genres.map((g) => <Chip key={g.name} on={genre === g.name} onClick={() => setGenre(genre === g.name ? '' : g.name)}>{g.name}</Chip>)}
                  </div>
                )}
              </div>
            )}

            {busy && !detail ? <p className="text-sm text-gray-400">Chargement…</p> : null}
            {detail?.error && <p className="text-sm text-red-400">Impossible de charger ce pays.</p>}
            {detail && !detail.error && detail.artists.length === 0 && (
              <div className="rounded-xl bg-white/5 p-4 text-sm text-gray-300">
                {lang || genre ? 'Aucun artiste ne correspond à ce filtre.' : `Pas encore d’artiste pour ${nameOf(sel)}.`}
                {!lang && !genre && (
                  <p className="mt-1 text-gray-400">Tu fais de la musique là-bas ? {isAuthenticated ? 'Indique ton pays dans ton profil.' : <>Crée ton compte <Link to="/register" className="text-amber-400 underline">ici</Link>.</>}</p>
                )}
              </div>
            )}
            {detail && detail.artists.length > 0 && (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {detail.artists.map((a) => (
                  <li key={a.id}>
                    <Link to={`/artist/${a.id}`} className="block rounded-xl bg-white/5 p-3 text-center transition hover:bg-white/10">
                      {a.profilePic
                        ? <img src={a.profilePic} alt="" loading="lazy" className="mx-auto h-20 w-20 rounded-full object-cover" />
                        : <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-amber-500/20 text-2xl font-bold text-amber-400">{(a.name || '?').slice(0, 1).toUpperCase()}</div>}
                      <p className="mt-2 truncate text-sm font-bold text-white">{a.name}</p>
                      <p className="text-xs text-gray-400">{ROLE_LABEL[a.role] || 'Artiste'}{a.community ? ` · ${a.community}` : ''}</p>
                      <p className="mt-1 flex items-center justify-center gap-1 text-xs text-gray-500"><Music2 className="h-3 w-3" aria-hidden="true" />{a.songs} titre{a.songs > 1 ? 's' : ''}</p>
                      {a.languages?.length > 0 && <p className="mt-0.5 truncate text-[11px] text-gray-500">{a.languages.join(', ')}</p>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {detail && detail.total > detail.artists.length && <p className="mt-3 text-xs text-gray-500">Les {detail.artists.length} premiers sur {detail.total} sont affichés. Utilise les filtres pour affiner.</p>}
          </div>
        )}
      </section>

      <p className="mt-6 flex items-start gap-2 text-xs text-gray-500"><Users className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />La carte se remplit avec les pays que les artistes et les labels indiquent dans leur profil. Elle grandit avec la communauté.</p>
    </div>
  );
}

function Chip({ on, onClick, children }) {
  return (
    <button onClick={onClick} aria-pressed={on}
      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${on ? 'bg-amber-500 text-black' : 'bg-white/10 text-gray-200 hover:bg-white/15'}`}>
      {children}
    </button>
  );
}
