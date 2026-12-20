import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Loader, Upload } from 'lucide-react';
import api from '../../lib/api';
import { uploadFile, errorMessage } from '../../lib/upload';
import { AUDIO_ACCEPT } from '../../lib/autoFix';
import { TIER_NAME } from '../../components/beats/BeatCard';

const TIERS = ['BASIC', 'PREMIUM', 'UNLIMITED', 'EXCLUSIVE'];
const HINT = {
  BASIC: 'MP3, 10 000 écoutes, 1 clip', PREMIUM: 'WAV/MP3, 100 000 écoutes, 3 clips', UNLIMITED: 'Tout illimité, stems inclus (si fournis)', EXCLUSIVE: 'Vendu une seule fois, beat retiré après',
};
const input = 'w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-violet-400';

// Zone d'envoi d'un fichier (vérifié par le serveur).
const FileSlot = ({ label, hint, kind, accept, value, onChange, optional }) => {
  const [state, setState] = useState({ busy: false, pct: 0, err: '', name: '' });
  const ref = useRef(null);
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setState({ busy: true, pct: 0, err: '', name: f.name, note: '' });
    try {
      const r = await uploadFile(f, kind, {
        onNotice: () => setState((s) => ({ ...s, note: 'Conversion en cours : ce fichier n’est pas conforme, DANBE MUSIC le convertit automatiquement.' })),
        onProgress: (p) => setState((s) => ({ ...s, pct: p })),
      });
      if (!r.ok) setState({ busy: false, pct: 0, err: r.errors?.[0] || 'Fichier refusé.', name: '' });
      else { setState({ busy: false, pct: 1, err: '', name: f.name }); onChange(r.uploadId); }
    } catch (err) { setState({ busy: false, pct: 0, err: errorMessage(err, 'Envoi impossible.'), name: '' }); }
  };
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">{label}{optional && <span className="ml-1 font-normal text-gray-500">(facultatif)</span>}</p>
          <p className="truncate text-xs text-gray-500">{state.busy ? (state.note && state.pct === 0 ? state.note : `Envoi… ${Math.round(state.pct * 100)} %`) : value ? <span className="text-emerald-400">✓ {state.name || 'Fichier enregistré'}</span> : hint}</p>
        </div>
        <div className="flex flex-shrink-0 gap-2">
          {value && optional && !state.busy && <button type="button" onClick={() => { onChange(null); setState({ busy: false, pct: 0, err: '', name: '' }); }} className="text-xs text-gray-400 hover:text-red-300">Retirer</button>}
          <button type="button" disabled={state.busy} onClick={() => ref.current?.click()} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15 disabled:opacity-50">
            {state.busy ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}{value ? 'Remplacer' : 'Choisir'}
          </button>
        </div>
      </div>
      {state.err && <p className="mt-2 text-xs text-red-300">{state.err}</p>}
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={pick} />
    </div>
  );
};

export default function BeatEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [meta, setMeta] = useState(null);
  const [f, setF] = useState({ title: '', genre: '', bpm: '', musicKey: '', mood: '', tags: '', description: '', hidden: false });
  const [files, setFiles] = useState({ previewUploadId: null, masterUploadId: null, stemsUploadId: null, coverUploadId: null });
  const [lic, setLic] = useState({ BASIC: { enabled: true, price: '' }, PREMIUM: { enabled: false, price: '' }, UNLIMITED: { enabled: false, price: '' }, EXCLUSIVE: { enabled: false, price: '' } });
  const [loading, setLoading] = useState(Boolean(id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);

  useEffect(() => {
    api.get('/api/beats/meta').then(({ data }) => setMeta(data)).catch(() => {});
    if (!id) return;
    api.get(`/api/beatmaker/beats/${id}`).then(({ data: b }) => {
      setF({ title: b.title, genre: b.genre || '', bpm: b.bpm || '', musicKey: b.musicKey || '', mood: b.mood || '', tags: (b.tags || []).join(', '), description: b.description || '', hidden: b.status === 'HIDDEN' });
      setFiles({ previewUploadId: b.previewUploadId, masterUploadId: b.masterUploadId, stemsUploadId: b.stemsUploadId, coverUploadId: b.coverUploadId });
      setLic((l) => Object.fromEntries(TIERS.map((t) => [t, b.licenses[t]?.enabled ? { enabled: true, price: b.licenses[t].price } : { ...l[t], enabled: false }])));
    }).catch(() => setError('Beat introuvable.')).finally(() => setLoading(false));
  }, [id]);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setFile = (k) => (v) => setFiles((x) => ({ ...x, [k]: v }));
  const setL = (t, patch) => setLic((l) => ({ ...l, [t]: { ...l[t], ...patch } }));

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const body = { ...f, ...files, licenses: lic };
      if (id) await api.put(`/api/beatmaker/beats/${id}`, body); else await api.post('/api/beatmaker/beats', body);
      setOk(true);
      setTimeout(() => navigate('/beatmaker'), 900);
    } catch (err) { setError(errorMessage(err, 'Enregistrement impossible.')); } finally { setBusy(false); }
  };

  if (loading) return <div className="mx-auto max-w-2xl px-4 py-10 text-gray-400">Chargement…</div>;
  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6">
      <div>
        <Link to="/beatmaker" className="text-sm text-gray-400 hover:text-white">← Espace beatmaker</Link>
        <h1 className="mt-1 text-2xl font-black text-white">{id ? 'Modifier le beat' : 'Ajouter un beat'}</h1>
      </div>

      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h2 className="font-bold text-white">Fichiers</h2>
        <FileSlot label="Version d’écoute" hint="MP3 ou WAV, 30 Mo max. Avec ton tag vocal : c’est ce que le public écoute." kind="beatpreview" accept=".mp3,.wav" value={files.previewUploadId} onChange={setFile('previewUploadId')} />
        <FileSlot label="Fichier principal" hint="Ton fichier sans tag, livré à l’acheteur après paiement. Tout format audio accepté, converti si besoin." kind="beat" accept={AUDIO_ACCEPT} value={files.masterUploadId} onChange={setFile('masterUploadId')} />
        <FileSlot label="Stems (pistes séparées)" hint="Un fichier ZIP. Livré avec les licences Illimitée et Exclusive." kind="stems" accept=".zip" value={files.stemsUploadId} onChange={setFile('stemsUploadId')} optional />
        <FileSlot label="Pochette" hint="Ton image : ajustée automatiquement si besoin." kind="cover" accept="image/*" value={files.coverUploadId} onChange={setFile('coverUploadId')} optional />
      </section>

      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h2 className="font-bold text-white">Informations</h2>
        <input className={input} placeholder="Titre du beat *" required minLength={2} maxLength={100} value={f.title} onChange={set('title')} aria-label="Titre" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select className={input} required value={f.genre} onChange={set('genre')} aria-label="Genre"><option value="">Genre *</option>{meta?.genres.map((g) => <option key={g}>{g}</option>)}</select>
          <input className={input} placeholder="BPM" inputMode="numeric" maxLength={3} value={f.bpm} onChange={(e) => setF((x) => ({ ...x, bpm: e.target.value.replace(/\D/g, '') }))} aria-label="BPM" />
          <select className={input} value={f.musicKey} onChange={set('musicKey')} aria-label="Tonalité"><option value="">Tonalité</option>{meta?.keys.map((k) => <option key={k}>{k}</option>)}</select>
        </div>
        <input className={input} placeholder="Ambiance (ex. sombre, festif, mélancolique)" maxLength={40} value={f.mood} onChange={set('mood')} aria-label="Ambiance" />
        <input className={input} placeholder="Mots-clés séparés par des virgules" maxLength={200} value={f.tags} onChange={set('tags')} aria-label="Mots-clés" />
        <textarea className={`${input} resize-y`} rows={3} placeholder="Description (facultatif)" maxLength={1000} value={f.description} onChange={set('description')} aria-label="Description" />
      </section>

      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div>
          <h2 className="font-bold text-white">Licences et prix (MRU)</h2>
          <p className="text-xs text-gray-500">Active les licences que tu proposes. Une licence supérieure ne peut pas coûter moins cher qu’une licence inférieure. Tu reçois 60 % du prix de chaque vente.</p>
        </div>
        {TIERS.map((t) => (
          <div key={t} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${lic[t].enabled ? 'border-violet-400/40 bg-violet-400/5' : 'border-white/10'}`}>
            <label className="flex min-w-[140px] flex-1 items-center gap-2.5">
              <input type="checkbox" className="h-4 w-4 accent-violet-400" checked={lic[t].enabled} onChange={(e) => setL(t, { enabled: e.target.checked })} />
              <span><span className="block text-sm font-bold text-white">{TIER_NAME[t]}</span><span className="block text-xs text-gray-500">{HINT[t]}</span></span>
            </label>
            <input className={`${input} w-32`} inputMode="numeric" placeholder="Prix" disabled={!lic[t].enabled} value={lic[t].price} onChange={(e) => setL(t, { price: e.target.value.replace(/\D/g, '').slice(0, 7) })} aria-label={`Prix ${TIER_NAME[t]}`} />
          </div>
        ))}
      </section>

      <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" className="accent-violet-400" checked={f.hidden} onChange={(e) => setF((x) => ({ ...x, hidden: e.target.checked }))} /> Masquer ce beat du catalogue (brouillon)</label>
      <p className="text-xs text-gray-500">En publiant, tu certifies être l’auteur de ce beat et avoir les droits sur tous les samples utilisés.</p>
      {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
      {ok && <p className="flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Beat enregistré.</p>}
      <button disabled={busy || ok} className="w-full rounded-full bg-violet-400 py-3.5 font-bold text-black hover:bg-violet-300 disabled:opacity-50">{busy ? 'Enregistrement…' : id ? 'Enregistrer les modifications' : 'Publier le beat'}</button>
    </form>
  );
}
