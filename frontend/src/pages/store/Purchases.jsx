import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Album, ChevronRight, Clock, Loader, Music, Pause, Play, Upload } from 'lucide-react';
import api, { formatDuration } from '../../lib/api';
import { Cover } from '../../components/SongItems';
import StatementButton from '../../components/StatementButton';

const STATUS = {
  PENDING: ['En attente de paiement', 'text-amber-300'],
  SUBMITTED: ['En vérification', 'text-blue-300'],
  PAID: ['Payé', 'text-emerald-300'],
  REJECTED: ['Non confirmé', 'text-red-300'],
  EXPIRED: ['Expiré', 'text-gray-500'],
};
const fmt = (n, cur) => `${Number(n || 0).toLocaleString('fr-FR')} ${cur === 'XOF' ? 'FCFA' : 'MRU'}`;

// Un beat acheté : fichiers (liens privés de 15 minutes) et contrat de licence.
const OwnedBeat = ({ p }) => {
  const [files, setFiles] = useState(null);
  const [err, setErr] = useState('');
  const load = () => { setErr(''); api.get(`/api/me/beats/${p.id}/files`).then(({ data }) => setFiles(data.files)).catch((e) => setErr(e.response?.data?.error || 'Indisponible')); };
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-600/40 to-fuchsia-700/40"><Music className="h-6 w-6 text-white" /></span>
        <div className="min-w-0 flex-1">
          <Link to={p.beatId ? `/beat/${p.beatId}` : '#'} className="block truncate font-semibold text-white hover:underline">{p.snapshot.beat.title}</Link>
          <p className="truncate text-xs text-gray-400">{p.tier === 'FREE' ? 'Téléchargement gratuit (YouTube seulement)' : `Licence ${p.snapshot.tierName}`} · Prod. {p.snapshot.beatmaker.name} · N° {p.number}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={load} className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-black hover:bg-amber-400"><Upload className="h-3.5 w-3.5 rotate-180" /> {p.tier === 'FREE' ? 'Télécharger le fichier' : 'Obtenir mes fichiers'}</button>
        <Link to={`/licence/${p.number}`} className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"><Album className="h-3.5 w-3.5" /> Contrat de licence</Link>
      </div>
      {files && <div className="mt-3 flex flex-wrap gap-2">{files.map((f) => <a key={f.label} href={f.url} className="rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25">{f.label}</a>)}<span className="self-center text-[11px] text-gray-500">Liens valables 15 minutes.</span></div>}
      {err && <p className="mt-2 text-xs text-red-300">{err}</p>}
    </div>
  );
};

// Un projet acheté : écoute complète et téléchargement (liens privés valables 30 minutes).
const Owned = ({ p }) => {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [playing, setPlaying] = useState(null);
  const audio = useRef(null);
  const load = () => api.get(`/api/me/purchases/${p.releaseId}`).then(({ data }) => setD({ ...data, at: Date.now() })).catch((e) => setErr(e.response?.data?.error || 'Indisponible'));
  const toggle = () => { setOpen((o) => !o); if (!d && p.status !== 'PREORDER') load(); };
  const soon = p.status === 'PREORDER' ? new Date(p.releaseDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  const fresh = () => (d && Date.now() - d.at > 25 * 60 * 1000 ? load() : Promise.resolve());

  const play = async (t) => {
    await fresh();
    const a = audio.current;
    if (playing === t.position) { a.pause(); setPlaying(null); return; }
    a.src = t.listenUrl;
    a.play().then(() => setPlaying(t.position)).catch(() => setErr('Lecture impossible. Recharge la page.'));
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03]">
      <button onClick={toggle} className="flex w-full items-center gap-4 p-3 text-left">
        <Cover src={p.coverUrl} alt={p.title} className="h-16 w-16 flex-shrink-0 rounded-xl" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold text-white">{p.title}</span>
          <span className="block truncate text-sm text-gray-400">{p.artist}</span>
          <span className="text-xs text-gray-500">{soon ? <b className="text-sky-300">Précommande · disponible le {soon}</b> : 'Acheté le ' + new Date(p.boughtAt).toLocaleDateString('fr-FR')}{p.ref ? ` · ${p.ref}` : ''}</span>
        </span>
        <ChevronRight className={`h-5 w-5 text-gray-500 transition ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-white/10 p-3">
          {err && <p className="text-sm text-red-300">{err}</p>}
          {!d && !err && <Loader className="h-5 w-5 animate-spin text-amber-400" />}
          {d && (
            <ul className="divide-y divide-white/5">
              {d.tracks.map((t) => (
                <li key={t.position} className="flex items-center gap-3 py-2">
                  <button onClick={() => play(t)} disabled={!t.listenUrl} className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black disabled:opacity-40" aria-label="Écouter">
                    {playing === t.position ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
                  </button>
                  <span className="min-w-0 flex-1 truncate text-sm text-white">{t.position}. {t.title}</span>
                  {t.duration ? <span className="hidden items-center gap-1 text-xs text-gray-500 sm:flex"><Clock className="h-3 w-3" />{formatDuration(t.duration)}</span> : null}
                  {t.downloadUrl && (
                    <a href={t.downloadUrl} onClick={(e) => { if (Date.now() - d.at > 25 * 60 * 1000) { e.preventDefault(); load(); } }} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-white/10">
                      <Upload className="h-3.5 w-3.5 rotate-180" /> Télécharger
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
          {d?.downloadLocked && d.release?.downloadAt && (
            <p className="mt-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200">L’artiste a prévu le téléchargement à partir du {new Date(d.release.downloadAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}. D’ici là, tu peux écouter le projet ici autant que tu veux.</p>
          )}
          <audio ref={audio} onEnded={() => setPlaying(null)} className="hidden" controlsList="nodownload" onContextMenu={(e) => e.preventDefault()} />
          <p className="mt-2 text-[11px] text-gray-500">Pour ton usage personnel. Le partage ou la revente des fichiers est interdit.</p>
        </div>
      )}
    </div>
  );
};

const Purchases = () => {
  const [d, setD] = useState(null);
  const [beats, setBeats] = useState([]);
  useEffect(() => { api.get('/api/me/beats').then(({ data }) => setBeats(data)).catch(() => {}); }, []);
  useEffect(() => { api.get('/api/me/purchases').then(({ data }) => setD(data)).catch(() => setD({ owned: [], orders: [] })); }, []);
  if (!d) return <div className="flex justify-center py-20"><Loader className="h-8 w-8 animate-spin text-amber-400" /></div>;
  const open = d.orders.filter((o) => o.status !== 'PAID');
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="flex items-center gap-2 text-2xl font-black text-white"><Album className="h-6 w-6 text-amber-400" /> Mes achats</h1>
      <p className="mt-1 text-sm text-gray-400">Tes singles, EP et albums achetés : écoute complète et téléchargement en haute qualité.</p>

      {beats.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold text-white">Mes beats</h2>
          <div className="mt-3 space-y-3">{beats.map((p) => <OwnedBeat key={p.id} p={p} />)}</div>
        </section>
      )}

      {d.owned.length === 0 && beats.length > 0 ? null : d.owned.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
          <p className="text-gray-300">Tu n’as encore rien acheté.</p>
          <Link to="/boutique" className="mt-4 inline-block rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black">Découvrir la boutique</Link>
        </div>
      ) : (
        <div className="mt-6 space-y-3">{d.owned.map((p) => <Owned key={p.releaseId} p={p} />)}</div>
      )}

      <section className="mt-10 rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-4">
        <h2 className="font-bold text-white">Relevé de mes achats (PDF)</h2>
        <p className="mt-1 text-sm text-gray-300">Un document officiel avec le logo DANBE MUSIC, la date et l’heure du téléchargement, tes informations de compte et la liste de tes achats. Joins-le à ta réclamation si tu as un problème.</p>
        <StatementButton className="mt-3" path="/api/me/statements/purchases" label="Télécharger mon relevé (PDF)" />
        <p className="mt-3 text-xs text-gray-500">Chaque relevé a un numéro unique, vérifiable sur <Link to="/verifier" className="text-amber-300 underline">la page de vérification</Link>.</p>
      </section>

      {open.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-bold text-white">Commandes</h2>
          <div className="mt-3 divide-y divide-white/5 rounded-2xl border border-white/10">
            {open.map((o) => (
              <Link key={o.ref} to={`/paiement/${o.ref}`} className="flex items-center gap-3 p-3 hover:bg-white/5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-white">{o.title}</span>
                  <span className="text-xs text-gray-500">{o.ref} · {new Date(o.createdAt).toLocaleDateString('fr-FR')} · {fmt(o.payAmount || o.amount, o.payCurrency)}</span>
                </span>
                <span className={`text-xs font-semibold ${STATUS[o.status]?.[1] || 'text-gray-400'}`}>{STATUS[o.status]?.[0] || o.status}</span>
                <ChevronRight className="h-4 w-4 text-gray-600" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default Purchases;
