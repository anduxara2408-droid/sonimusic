import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, Search, Sparkles, Store } from 'lucide-react';
import api from '../../lib/api';
import { PageTitle, inputCls } from './ui';

// Cherche un titre ou un artiste et le propose à la sélection.
const Picker = ({ type, value, onPick }) => {
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const timer = useRef(null);
  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) { setFound([]); return undefined; }
    timer.current = setTimeout(() => api.get('/api/admin/official/search', { params: { type, q } }).then(({ data }) => setFound(data)).catch(() => setFound([])), 300);
    return () => clearTimeout(timer.current);
  }, [q, type]);
  return (
    <div>
      {value && <p className="mb-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm text-white">Choix actuel : <b>{value}</b></p>}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
        <input aria-label={type === 'artist' ? 'Chercher un artiste' : 'Chercher un titre'} className={`${inputCls} w-full pl-9`} placeholder={type === 'artist' ? 'Nom de l’artiste' : 'Titre ou artiste'} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {found.length > 0 && (
        <ul className="mt-2 divide-y divide-white/5 rounded-xl border border-white/10">
          {found.map((x) => (
            <li key={x.id}><button type="button" onClick={() => { onPick(x); setQ(''); setFound([]); }} className="w-full px-3 py-2 text-left text-sm text-white hover:bg-white/5">
              {type === 'artist' ? x.name : <>{x.title} <span className="text-xs text-gray-400">· {x.artist}</span></>}
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
};

const Card = ({ icon: Icon, title, help, children }) => (
  <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
    <h2 className="flex items-center gap-2 font-bold text-white"><Icon className="h-4 w-4 text-amber-400" />{title}</h2>
    {help && <p className="mt-1 text-xs text-gray-400">{help}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

// Vitrine du compte officiel : coup de coeur, pépite, bandeau d'état, rendez-vous réguliers.
const AdminOfficial = () => {
  const [d, setD] = useState(null);
  const [coup, setCoup] = useState(null); // { id, label }
  const [coupNote, setCoupNote] = useState('');
  const [pep, setPep] = useState(null);
  const [pepNote, setPepNote] = useState('');
  const [status, setStatus] = useState({ on: false, level: 'info', text: '' });
  const [rhythm, setRhythm] = useState({ monday: true, friday: true });
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get('/api/admin/official/showcase').then(({ data }) => {
    setD(data);
    setCoup(data.coup?.songId ? { id: data.coup.songId, label: data.coupSong ? `${data.coupSong.title} · ${data.coupSong.artist}` : `Titre #${data.coup.songId}` } : null);
    setCoupNote(data.coup?.note || '');
    setPep(data.pepite?.artistId ? { id: data.pepite.artistId, label: data.pepiteArtist?.name || `Compte #${data.pepite.artistId}` } : null);
    setPepNote(data.pepite?.note || '');
    setStatus(data.status);
    setRhythm(data.rhythm);
  }).catch(() => setMsg('Chargement impossible.')), []);
  useEffect(() => { load(); }, [load]);

  const save = async (patch, done) => {
    setBusy(true); setMsg(''); setOk('');
    try { await api.put('/api/admin/official/showcase', patch); setOk(done); await load(); } catch (e) { setMsg(e.response?.data?.error || 'Enregistrement impossible.'); }
    setBusy(false);
  };
  const btn = 'rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40';
  const ghost = 'rounded-full border border-white/15 px-5 py-2 text-sm font-semibold text-white hover:border-red-400 disabled:opacity-40';

  if (!d) return <div className="max-w-3xl"><PageTitle icon={Store} title="Vitrine officielle" />{msg ? <p className="text-red-300">{msg}</p> : <div className="h-40 animate-pulse rounded-2xl bg-white/5" />}</div>;
  return (
    <div className="max-w-3xl">
      <PageTitle icon={Store} title="Vitrine officielle">Ce que les visiteurs voient sur l’accueil du profil @sonimusic. Les publications, elles, se gèrent dans « Publications officielles ». Les idées se gèrent directement sur la page publique, onglet Idées.</PageTitle>
      {msg && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{msg}</p>}
      {ok && <p role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{ok}</p>}

      <Card icon={Heart} title="Coup de cœur" help="Un titre en ligne, jouable directement sur le profil. Choisis-en un nouveau chaque semaine.">
        <Picker type="song" value={coup?.label} onPick={(x) => setCoup({ id: x.id, label: `${x.title} · ${x.artist}` })} />
        <textarea aria-label="Pourquoi ce titre" rows={3} maxLength={400} className={`${inputCls} mt-3 w-full resize-y`} placeholder="Pourquoi ce titre ? (facultatif)" value={coupNote} onChange={(e) => setCoupNote(e.target.value)} />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={busy || !coup} onClick={() => save({ coup: { songId: coup.id, note: coupNote } }, 'Coup de cœur enregistré.')}>Enregistrer</button>
          <button type="button" className={ghost} disabled={busy || !d.coup} onClick={() => save({ coup: null }, 'Coup de cœur retiré.')}>Retirer</button>
        </div>
      </Card>

      <Card icon={Sparkles} title="Pépite de la semaine" help="Un artiste à découvrir. Le vendredi, une publication « Découverte de la semaine » est créée toute seule (voir plus bas).">
        <Picker type="artist" value={pep?.label} onPick={(x) => setPep({ id: x.id, label: x.name })} />
        <textarea aria-label="Présentation de l’artiste" rows={3} maxLength={400} className={`${inputCls} mt-3 w-full resize-y`} placeholder="Présente-le en quelques phrases (sinon sa biographie est affichée)" value={pepNote} onChange={(e) => setPepNote(e.target.value)} />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={busy || !pep} onClick={() => save({ pepite: { artistId: pep.id, note: pepNote } }, 'Pépite enregistrée.')}>Enregistrer</button>
          <button type="button" className={ghost} disabled={busy || !d.pepite} onClick={() => save({ pepite: null }, 'Pépite retirée.')}>Retirer</button>
        </div>
      </Card>

      <Card icon={Store} title="Bandeau d’état du site" help="Un message en haut du profil : maintenance prévue, panne, retour à la normale. Il reste affiché tant que tu ne l’éteins pas.">
        <label className="flex items-center gap-2 text-sm text-white"><input type="checkbox" className="accent-amber-500" checked={status.on} onChange={(e) => setStatus((s) => ({ ...s, on: e.target.checked }))} />Afficher le bandeau</label>
        <div className="mt-3 flex flex-wrap gap-2">
          {[['info', 'Information'], ['warn', 'Attention'], ['ok', 'Tout va bien']].map(([id, l]) => (
            <button key={id} type="button" aria-pressed={status.level === id} onClick={() => setStatus((s) => ({ ...s, level: id }))}
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${status.level === id ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-white/10 text-gray-300'}`}>{l}</button>
          ))}
        </div>
        <input aria-label="Texte du bandeau" maxLength={200} className={`${inputCls} mt-3 w-full`} placeholder="Ex. Maintenance ce soir de 23 h à minuit. Le site peut être lent." value={status.text} onChange={(e) => setStatus((s) => ({ ...s, text: e.target.value }))} />
        <button type="button" className={`${btn} mt-3`} disabled={busy} onClick={() => save({ status }, 'Bandeau enregistré.')}>Enregistrer</button>
      </Card>

      <Card icon={Sparkles} title="Rendez-vous réguliers" help="Des publications automatiques, à heure de Nouakchott. Elles ne sont créées que s’il y a du contenu, et préviennent seulement les abonnés du compte officiel.">
        <label className="flex items-start gap-2 text-sm text-white"><input type="checkbox" className="mt-1 accent-amber-500" checked={rhythm.monday} onChange={(e) => setRhythm((r) => ({ ...r, monday: e.target.checked }))} /><span>Lundi, à partir de 9 h : « Les nouveautés de la semaine »<br /><span className="text-xs text-gray-400">La liste des titres mis en ligne les 7 derniers jours (rien n’est publié s’il n’y en a aucun).</span></span></label>
        <label className="mt-3 flex items-start gap-2 text-sm text-white"><input type="checkbox" className="mt-1 accent-amber-500" checked={rhythm.friday} onChange={(e) => setRhythm((r) => ({ ...r, friday: e.target.checked }))} /><span>Vendredi, à partir de 12 h : « Découverte de la semaine »<br /><span className="text-xs text-gray-400">Présente la pépite choisie plus haut (rien n’est publié si aucune pépite n’est choisie).</span></span></label>
        <button type="button" className={`${btn} mt-3`} disabled={busy} onClick={() => save({ rhythm }, 'Rendez-vous enregistrés.')}>Enregistrer</button>
      </Card>

    </div>
  );
};

export default AdminOfficial;
