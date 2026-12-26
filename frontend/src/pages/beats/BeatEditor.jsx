import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, ChevronDown, Loader, Upload } from 'lucide-react';
import api from '../../lib/api';
import { uploadFile, errorMessage } from '../../lib/upload';
import { AUDIO_ACCEPT } from '../../lib/autoFix';
import { decodeFile, makePreview } from '../../lib/mediaChecks';
import { TIER_NAME } from '../../components/beats/BeatCard';

const TIERS = ['FREE', 'BASIC', 'PREMIUM', 'UNLIMITED', 'EXCLUSIVE'];
const HINT = {
  BASIC: 'Fichier MP3 sans tag', PREMIUM: 'Fichier WAV ou MP3 sans tag', UNLIMITED: 'Écoutes et clips illimités, stems inclus (si fournis)', EXCLUSIVE: 'Vendu une seule fois, beat retiré après',
};
const input = 'w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-violet-400';

const ALL = { streaming: true, monetize: true, live: true, radio: true, tv: true, streams: null, clips: null };
const DEFAULT_RIGHTS = {
  FREE: { streaming: false },
  BASIC: { streaming: true, monetize: true, live: false, radio: false, tv: false, streams: 10000, clips: 1 },
  PREMIUM: { streaming: true, monetize: true, live: true, radio: true, tv: false, streams: 100000, clips: 3 },
  UNLIMITED: { ...ALL },
  EXCLUSIVE: { ...ALL },
};
const STREAM_OPTS = [[10000, '10 000'], [50000, '50 000'], [100000, '100 000'], [500000, '500 000'], [1000000, '1 000 000'], [null, 'Sans limite']];
const CLIP_OPTS = [[1, '1 clip'], [3, '3 clips'], [10, '10 clips'], [null, 'Clips illimités']];

// Cases à cocher : le beatmaker décide ce que l'acheteur a le droit de faire. L'acheteur voit ces droits avant de payer.
const RightsEditor = ({ tier, value, onChange }) => {
  const r = value || DEFAULT_RIGHTS[tier];
  const set = (patch) => onChange({ ...r, ...patch });
  const Box = ({ k, label, hint }) => (
    <label className="flex items-start gap-2.5 text-sm text-gray-200">
      <input type="checkbox" className="mt-0.5 h-4 w-4 flex-shrink-0 accent-violet-400" checked={Boolean(r[k])} onChange={(e) => set({ [k]: e.target.checked })} />
      <span className="min-w-0">{label}{hint && <span className="block text-xs text-gray-500">{hint}</span>}</span>
    </label>
  );
  const pick = (opts, v) => String(opts.findIndex(([x]) => x === v) < 0 ? 0 : opts.findIndex(([x]) => x === v));
  return (
    <div className="mt-2 w-full space-y-2.5 rounded-xl border border-white/10 bg-black/20 p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Ce que l’acheteur a le droit de faire</p>
      <p className="text-xs text-gray-500">YouTube et réseaux sociaux : toujours permis.</p>
      <Box k="monetize" label="Gagner de l’argent avec les vidéos YouTube" />
      <Box k="streaming" label="Distribuer sur Spotify, Apple Music et autres plateformes" />
      {r.streaming && tier !== 'UNLIMITED' && (
        <label className="ml-6 block text-xs text-gray-400">Nombre d’écoutes maximum
          <select className={`${input} mt-1`} value={pick(STREAM_OPTS, r.streams)} onChange={(e) => set({ streams: STREAM_OPTS[Number(e.target.value)][0] })}>
            {STREAM_OPTS.map(([v, l], i) => <option key={l} value={i}>{l}</option>)}
          </select>
        </label>
      )}
      <Box k="live" label="Concerts et spectacles" />
      <Box k="radio" label="Radio" />
      {tier !== 'BASIC' && <Box k="tv" label="Télévision" />}
      {tier !== 'UNLIMITED' && (
        <label className="block text-xs text-gray-400">Clips vidéo
          <select className={`${input} mt-1`} value={pick(CLIP_OPTS, r.clips)} onChange={(e) => set({ clips: CLIP_OPTS[Number(e.target.value)][0] })}>
            {CLIP_OPTS.map(([v, l], i) => <option key={l} value={i}>{l}</option>)}
          </select>
        </label>
      )}
    </div>
  );
};

// Zone d'envoi d'un fichier (vérifié par le serveur).
const FileSlot = ({ label, hint, kind, accept, value, onChange, onFile, optional }) => {
  const [state, setState] = useState({ busy: false, pct: 0, err: '', name: '' });
  const ref = useRef(null);
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setState({ busy: true, pct: 0, err: '', name: f.name, note: '' });
    onFile?.(f);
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
          <p className="break-words text-xs text-gray-500">{state.busy ? (state.note && state.pct === 0 ? state.note : `Envoi… ${Math.round(state.pct * 100)} %`) : value ? <span className="text-emerald-400">✓ {state.name || 'Fichier enregistré'}</span> : hint}</p>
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
  const [files, setFiles] = useState({ previewUploadId: null, masterUploadId: null, stemsUploadId: null, coverUploadId: null, freeUploadId: null });
  const [lic, setLic] = useState(Object.fromEntries(TIERS.map((t) => [t, { enabled: t === 'BASIC', price: '', rights: DEFAULT_RIGHTS[t] }])));
  const [loading, setLoading] = useState(Boolean(id));
  const [advanced, setAdvanced] = useState(false);
  const [mode, setMode] = useState('PAID');
  const bufferRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [busyText, setBusyText] = useState('');
  const [ok, setOk] = useState(false);

  useEffect(() => {
    api.get('/api/beats/meta').then(({ data }) => setMeta(data)).catch(() => {});
    if (!id) return;
    api.get(`/api/beatmaker/beats/${id}`).then(({ data: b }) => {
      setF({ title: b.title, genre: b.genre || '', bpm: b.bpm || '', musicKey: b.musicKey || '', mood: b.mood || '', tags: (b.tags || []).join(', '), description: b.description || '', hidden: b.status === 'HIDDEN' });
      setFiles({ previewUploadId: b.previewUploadId, masterUploadId: b.masterUploadId, stemsUploadId: b.stemsUploadId, coverUploadId: b.coverUploadId, freeUploadId: b.freeUploadId || null });
      setMode(b.licenses.FREE?.enabled && !b.licenses.BASIC?.enabled && !b.licenses.PREMIUM?.enabled && !b.licenses.UNLIMITED?.enabled && !b.licenses.EXCLUSIVE?.enabled ? 'FREE' : 'PAID');
      setLic((l) => Object.fromEntries(TIERS.map((t) => [t, b.licenses[t]?.enabled ? { enabled: true, price: b.licenses[t].price } : { ...l[t], enabled: false }])));
      
      if (b.musicKey || b.mood || (b.tags || []).length || b.description || b.stemsUploadId || b.licenses?.PREMIUM?.enabled || b.licenses?.UNLIMITED?.enabled) setAdvanced(true);
    }).catch(() => setError('Beat introuvable.')).finally(() => setLoading(false));
  }, [id]);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setFile = (k) => (v) => setFiles((x) => ({ ...x, [k]: v }));
  const setL = (t, patch) => setLic((l) => ({ ...l, [t]: { ...l[t], ...patch } }));

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const freeOnly = mode === 'FREE';
      const price = Number(lic.BASIC.price);
      if (!freeOnly && (!lic.BASIC.enabled || !price)) { setError('Indique le prix de ton beat.'); setBusy(false); return; }
      if ((freeOnly || lic.FREE.enabled) && !files.freeUploadId) { setError('Ajoute le fichier gratuit (avec ton tag vocal) : c’est lui que les gens téléchargent.'); setBusy(false); return; }
      if (!files.masterUploadId) { setError('Choisis le fichier de ton beat.'); setBusy(false); return; }
      let previewUploadId = files.previewUploadId;
      if (!previewUploadId) {
        // Extrait d'écoute de 30 secondes, fabriqué ici à partir du beat : le public n'entend jamais le fichier complet.
        let buf = bufferRef.current;
        if (!buf && bufferRef.current !== false) { setBusyText('Préparation de l’extrait d’écoute…'); }
        if (!buf) { setError('Impossible de fabriquer l’extrait d’écoute à partir de ce fichier. Ouvre « Options avancées » et ajoute ta propre version d’écoute (MP3 ou WAV).'); setBusy(false); setBusyText(''); return; }
        setBusyText('Préparation de l’extrait d’écoute…');
        const clip = await makePreview(buf, Math.max(0, Math.min(buf.duration * 0.15, buf.duration - 30)), 30);
        const up = await uploadFile(clip, 'beatpreview');
        if (!up.ok) { setError(up.errors?.[0] || 'Extrait refusé.'); setBusy(false); setBusyText(''); return; }
        previewUploadId = up.uploadId;
        setFiles((x) => ({ ...x, previewUploadId }));
        setBusyText('');
      }
      const licenses = freeOnly
        ? { FREE: { enabled: true, rights: lic.FREE.rights }, BASIC: { enabled: false }, PREMIUM: { enabled: false }, UNLIMITED: { enabled: false }, EXCLUSIVE: { enabled: false } }
        : lic;
      const body = { ...f, ...files, previewUploadId, licenses, freeUploadId: licenses.FREE.enabled ? files.freeUploadId : null };
      if (id) await api.put(`/api/beatmaker/beats/${id}`, body); else await api.post('/api/beatmaker/beats', body);
      setOk(true);
      setTimeout(() => navigate('/beatmaker'), 900);
    } catch (err) { setError(errorMessage(err, 'Enregistrement impossible.')); } finally { setBusy(false); setBusyText(''); }
  };

  if (loading) return <div className="mx-auto max-w-2xl px-4 py-10 text-gray-400">Chargement…</div>;
  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6">
      <div>
        <Link to="/beatmaker" className="text-sm text-gray-400 hover:text-white">← Espace beatmaker</Link>
        <h1 className="mt-1 text-2xl font-black text-white">{id ? 'Modifier le beat' : 'Ajouter un beat'}</h1>
      </div>

      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h2 className="font-bold text-white">1. Ton beat</h2>
        <FileSlot label="Fichier du beat" hint="Ton beat sans tag. L’acheteur le reçoit après paiement. Le public n’entend qu’un extrait de 30 secondes, fabriqué automatiquement." kind="beat" accept={AUDIO_ACCEPT} value={files.masterUploadId} onChange={setFile('masterUploadId')}
          onFile={(file) => { bufferRef.current = null; decodeFile(file).then((b) => { bufferRef.current = b; }).catch(() => { bufferRef.current = false; }); }} />
        <FileSlot label="Pochette" hint="Une image carrée si possible : elle est ajustée automatiquement." kind="cover" accept="image/*" value={files.coverUploadId} onChange={setFile('coverUploadId')} optional />
      </section>

      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h2 className="font-bold text-white">2. Informations</h2>
        <label className="block text-sm text-gray-300">Titre du beat
          <input className={`${input} mt-1`} required minLength={2} maxLength={100} value={f.title} onChange={set('title')} />
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-sm text-gray-300">Genre
            <select className={`${input} mt-1`} required value={f.genre} onChange={set('genre')}><option value="">Choisir…</option>{meta?.genres.map((g) => <option key={g}>{g}</option>)}</select>
          </label>
          <label className="block text-sm text-gray-300">BPM <span className="text-gray-500">(facultatif)</span>
            <input className={`${input} mt-1`} inputMode="numeric" maxLength={3} value={f.bpm} onChange={(e) => setF((x) => ({ ...x, bpm: e.target.value.replace(/\D/g, '') }))} />
          </label>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h2 className="font-bold text-white">3. Gratuit ou payant ?</h2>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type de beat">
          {[['PAID', 'Payant', 'Les artistes achètent une licence'], ['FREE', 'Gratuit', 'Téléchargement gratuit, YouTube seulement']].map(([k, t, d]) => (
            <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)}
              className={`min-w-0 rounded-xl border p-3 text-left ${mode === k ? (k === 'FREE' ? 'border-emerald-400 bg-emerald-400/10' : 'border-amber-400 bg-amber-400/10') : 'border-white/10 hover:border-white/25'}`}>
              <span className="block font-bold text-white">{t}</span><span className="block text-xs text-gray-400">{d}</span>
            </button>
          ))}
        </div>

        {mode === 'PAID' && (
          <>
            <label className="block text-sm text-gray-300">Prix du beat (MRU)
              <input className={`${input} mt-1`} inputMode="numeric" required placeholder="Ex. 500" value={lic.BASIC.price} onChange={(e) => setLic((l) => ({ ...l, BASIC: { ...l.BASIC, enabled: true, price: e.target.value.replace(/\D/g, '').slice(0, 7) } }))} />
            </label>
            <RightsEditor tier="BASIC" value={lic.BASIC.rights} onChange={(rights) => setL('BASIC', { rights })} />
            <p className="text-xs text-gray-500">L’acheteur voit ces droits sur la page du beat avant de payer. Tu reçois 60 % du prix de chaque vente.</p>
            <label className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${lic.EXCLUSIVE.enabled ? 'border-violet-400/40 bg-violet-400/5' : 'border-white/10'}`}>
              <span className="flex min-w-0 flex-1 items-center gap-2.5">
                <input type="checkbox" className="h-4 w-4 flex-shrink-0 accent-violet-400" checked={lic.EXCLUSIVE.enabled} onChange={(e) => setL('EXCLUSIVE', { enabled: e.target.checked })} />
                <span className="min-w-0"><span className="block text-sm font-bold text-white">Proposer aussi l’exclusivité</span><span className="block text-xs text-gray-500">Vendu une seule fois : le beat est retiré de la vente après l’achat. Tous les droits sont inclus, sans limite.</span></span>
              </span>
              {lic.EXCLUSIVE.enabled && <input className={`${input} w-full sm:w-36`} inputMode="numeric" placeholder="Prix exclusif" value={lic.EXCLUSIVE.price} onChange={(e) => setL('EXCLUSIVE', { price: e.target.value.replace(/\D/g, '').slice(0, 7) })} aria-label="Prix exclusif" />}
            </label>
            <label className={`flex items-center gap-2.5 rounded-xl border p-3 ${lic.FREE.enabled ? 'border-emerald-400/40 bg-emerald-400/5' : 'border-white/10'}`}>
              <input type="checkbox" className="h-4 w-4 flex-shrink-0 accent-emerald-400" checked={lic.FREE.enabled} onChange={(e) => setL('FREE', { enabled: e.target.checked })} />
              <span className="min-w-0"><span className="block text-sm font-bold text-white">Proposer aussi un téléchargement gratuit</span><span className="block text-xs text-gray-500">Pour YouTube seulement. Cela attire les artistes, qui achètent ensuite pour Spotify.</span></span>
            </label>
          </>
        )}

        {(mode === 'FREE' || lic.FREE.enabled) && (
          <div className="space-y-2 rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-3">
            <p className="text-sm font-bold text-emerald-200">Beat gratuit : choisis ce que les gens ont le droit de faire</p>
            {[[false, 'Gratuit, sans argent', 'Ils posent leur voix et publient sur YouTube et les réseaux sociaux. Interdit : Spotify, Apple Music et toutes les plateformes, et gagner de l’argent avec la chanson.'], [true, 'Gratuit avec distribution', 'Ils peuvent aussi sortir la chanson sur Spotify, Apple Music et les autres plateformes, et monétiser YouTube. Tu gardes la composition du beat et ils doivent te citer.']].map(([v, t, d]) => (
              <button key={t} type="button" role="radio" aria-checked={Boolean(lic.FREE.rights?.streaming) === v} onClick={() => setL('FREE', { rights: { streaming: v } })}
                className={`block w-full min-w-0 rounded-xl border p-3 text-left ${Boolean(lic.FREE.rights?.streaming) === v ? 'border-emerald-400 bg-emerald-400/10' : 'border-white/10 hover:border-white/25'}`}>
                <span className="block text-sm font-bold text-white">{t}</span><span className="block text-xs text-gray-400">{d}</span>
              </button>
            ))}
            <FileSlot label="Fichier gratuit (avec ton tag vocal)" hint="MP3 ou WAV, 30 Mo max. Les gens téléchargent ce fichier, pas ton beat original." kind="beatpreview" accept=".mp3,.wav" value={files.freeUploadId} onChange={setFile('freeUploadId')} />
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03]">
        <button type="button" onClick={() => setAdvanced((a) => !a)} aria-expanded={advanced} className="flex w-full items-center justify-between gap-3 p-4 text-left">
          <span><span className="block font-bold text-white">Options avancées</span><span className="block text-xs text-gray-500">Autres licences, stems, ta propre version d’écoute, tonalité, ambiance, mots-clés, description.</span></span>
          <ChevronDown className={`h-5 w-5 flex-shrink-0 text-gray-400 transition ${advanced ? 'rotate-180' : ''}`} />
        </button>
        {advanced && (
          <div className="space-y-4 border-t border-white/10 p-4">
            <FileSlot label="Ta version d’écoute (avec ton tag vocal)" hint="MP3 ou WAV, 30 Mo max. Si tu en ajoutes une, elle remplace l’extrait automatique." kind="beatpreview" accept=".mp3,.wav" value={files.previewUploadId} onChange={setFile('previewUploadId')} optional />
            <FileSlot label="Stems (pistes séparées)" hint="Un fichier ZIP, livré avec les licences Illimitée et Exclusive." kind="stems" accept=".zip" value={files.stemsUploadId} onChange={setFile('stemsUploadId')} optional />
            {mode === 'PAID' && (
            <div>
              <p className="text-sm font-semibold text-white">Autres licences</p>
              <p className="mb-2 text-xs text-gray-500">Une licence supérieure ne peut pas coûter moins cher qu’une licence inférieure.</p>
              <div className="space-y-2">
                {['PREMIUM', 'UNLIMITED'].map((t) => (
                  <div key={t} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${lic[t].enabled ? 'border-violet-400/40 bg-violet-400/5' : 'border-white/10'}`}>
                    <label className="flex min-w-0 flex-1 items-center gap-2.5">
                      <input type="checkbox" className="h-4 w-4 flex-shrink-0 accent-violet-400" checked={lic[t].enabled} onChange={(e) => setL(t, { enabled: e.target.checked })} />
                      <span className="min-w-0"><span className="block text-sm font-bold text-white">{TIER_NAME[t]}</span><span className="block text-xs text-gray-500">{HINT[t]}</span></span>
                    </label>
                    <input className={`${input} w-full sm:w-32`} inputMode="numeric" placeholder="Prix" disabled={!lic[t].enabled} value={lic[t].price} onChange={(e) => setL(t, { price: e.target.value.replace(/\D/g, '').slice(0, 7) })} aria-label={`Prix ${TIER_NAME[t]}`} />
                    {lic[t].enabled && <RightsEditor tier={t} value={lic[t].rights} onChange={(rights) => setL(t, { rights })} />}
                  </div>
                ))}
              </div>
            </div>
            )}
            <label className="block text-sm text-gray-300">Tonalité
              <select className={`${input} mt-1`} value={f.musicKey} onChange={set('musicKey')}><option value="">Non précisée</option>{meta?.keys.map((k) => <option key={k}>{k}</option>)}</select>
            </label>
            <label className="block text-sm text-gray-300">Ambiance
              <input className={`${input} mt-1`} placeholder="Ex. sombre, festif, mélancolique" maxLength={40} value={f.mood} onChange={set('mood')} />
            </label>
            <label className="block text-sm text-gray-300">Mots-clés
              <input className={`${input} mt-1`} placeholder="Séparés par des virgules" maxLength={200} value={f.tags} onChange={set('tags')} />
            </label>
            <label className="block text-sm text-gray-300">Description
              <textarea className={`${input} mt-1 resize-y`} rows={3} maxLength={1000} value={f.description} onChange={set('description')} />
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" className="accent-violet-400" checked={f.hidden} onChange={(e) => setF((x) => ({ ...x, hidden: e.target.checked }))} /> Ne pas publier tout de suite (brouillon)</label>
          </div>
        )}
      </section>

      <p className="text-xs text-gray-500">En publiant, tu certifies être l’auteur de ce beat et avoir les droits sur tous les samples utilisés.</p>
      {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
      {ok && <p className="flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Beat enregistré.</p>}
      <button disabled={busy || ok} className="w-full rounded-full bg-violet-400 py-3.5 font-bold text-black hover:bg-violet-300 disabled:opacity-50">{busy ? (busyText || 'Enregistrement…') : id ? 'Enregistrer les modifications' : 'Publier le beat'}</button>
    </form>
  );
}
