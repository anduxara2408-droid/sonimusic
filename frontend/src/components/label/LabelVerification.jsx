import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Image, Loader, ShieldCheck, Upload, XCircle } from 'lucide-react';
import api from '../../lib/api';
import { shrinkImage } from '../../lib/image';
import LabelCharter from './LabelCharter';

const input = 'w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500';
// Vérification : pièce d'identité d'abord, puis photo du visage (importée ou prise avec le téléphone).
const PhotoSlot = ({ base, kind, done, onUploaded, title, help, both, disabled }) => {
  const ref = useRef(null);
  const camRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState('');
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setErr(''); setBusy(true);
    try {
      const blob = await shrinkImage(f);
      await api.post(`${base}/file?kind=${kind}`, blob, { headers: { 'Content-Type': 'image/jpeg' } });
      setPreview(URL.createObjectURL(blob));
      onUploaded();
    } catch (x) {
      setErr(x.response?.data?.error || x.message || 'Envoi impossible');
    }
    setBusy(false);
  };
  return (
    <div className={`rounded-2xl border p-4 ${done ? 'border-emerald-500/30 bg-emerald-500/[0.05]' : 'border-white/10 bg-black/20'}`}>
      <p className="flex items-center gap-2 font-semibold text-white">{done ? <CheckCircle2 className="h-5 w-5 text-emerald-400" /> : <Image className="h-5 w-5 text-amber-400" />}{title}</p>
      <p className="mt-1 text-sm text-gray-400">{help}</p>
      {preview && <img src={preview} alt="" className="mt-3 max-h-44 rounded-xl object-contain" />}
      <input ref={ref} type="file" accept="image/*" onChange={pick} className="hidden" />
      <input ref={camRef} type="file" accept="image/*" capture="user" onChange={pick} className="hidden" />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy || disabled} onClick={() => ref.current?.click()} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-50">
          {busy ? <Loader className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{done ? 'Remplacer par une autre photo' : 'Importer une photo'}
        </button>
        {both && <button type="button" disabled={busy || disabled} onClick={() => camRef.current?.click()} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-50">
          <Image className="h-4 w-4" /> Prendre une photo
        </button>}
      </div>
      {disabled && <p className="mt-2 text-xs text-gray-500">Ajoute d’abord ta pièce d’identité.</p>}
      {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
    </div>
  );
};

const LabelVerification = ({ onVerified, base = '/api/label/verification', isLabel = true }) => {
  const [d, setD] = useState(null);
  const [f, setF] = useState({ ownerName: '', idType: 'nni', charter: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const load = () => api.get(base).then(({ data }) => { setD(data); if (data.verified) onVerified?.(); }).catch(() => setD(false));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d || d.verified) return null;
  const v = d.verification;

  if (v?.status === 'PENDING') {
    return (
      <div className="mt-6 flex gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 text-sm text-sky-100">
        <Clock className="h-5 w-5 flex-shrink-0 text-sky-300" />
        <div><p className="font-semibold">Vérification en cours</p><p className="text-sky-100/80">Nous examinons tes documents sous 48 h ouvrées. Tu recevras un e-mail avec la décision.</p></div>
      </div>
    );
  }

  const draft = v?.status === 'DRAFT' ? v : null;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try { await api.post(`${base}/submit`, f); load(); } catch (x) { setMsg(x.response?.data?.error || 'Envoi impossible'); }
    setBusy(false);
  };

  return (
    <section className="mt-6 rounded-3xl border border-amber-500/30 bg-amber-500/[0.06] p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold text-white"><ShieldCheck className="h-5 w-5 text-amber-400" /> {isLabel ? 'Faire vérifier mon label' : 'Vérifier mon identité'}</h2>
      <p className="mt-1 text-sm text-gray-300">{isLabel ? 'Pour protéger les artistes, un label doit être vérifié avant de pouvoir les inviter.' : 'Le badge prouve que tu es une vraie personne : il apparaît dès que ton identité est validée.'} Il faut une pièce d’identité, puis une photo de ton visage. Tes documents restent privés : seul l’administrateur peut les consulter, uniquement pour la vérification et pour résoudre d’éventuels problèmes.</p>
      <p className="mt-2 rounded-xl bg-black/20 p-3 text-sm text-amber-100">Important : ton visage et ton nom légal doivent être <b>exactement les mêmes</b> que sur la pièce d’identité. Sinon, la demande sera refusée.</p>
      {v?.status === 'REJECTED' && (
        <p className="mt-3 flex gap-2 rounded-xl bg-red-500/10 p-3 text-sm text-red-200"><XCircle className="h-4 w-4 flex-shrink-0" />Ta demande précédente a été refusée : {v.reason}. Tu peux en envoyer une nouvelle.</p>
      )}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <PhotoSlot base={base} kind="id" done={draft?.hasId} onUploaded={load} title="1. Pièce d’identité"
          help="Recto de la carte d’identité, du passeport ou de la carte de séjour. Tout doit être lisible : photo, nom, numéro." />
        <PhotoSlot base={base} kind="selfie" both disabled={!draft?.hasId} done={draft?.hasSelfie} onUploaded={load} title="2. Photo de ton visage"
          help="Importe une photo de toi ou prends-en une. Le visage doit être bien visible, de face, sans lunettes de soleil, et identique à celui de la pièce d’identité." />
      </div>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <p className="text-xs text-gray-400">Nom légal : écris-le exactement comme sur ta pièce d’identité (même orthographe). Ton nom public (nom de scène ou de label) reste celui de ton profil.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input className={input} required placeholder="Nom légal complet (comme sur la pièce)" value={f.ownerName} onChange={(e) => setF((s) => ({ ...s, ownerName: e.target.value }))} />
          <select className={input} value={f.idType} onChange={(e) => setF((s) => ({ ...s, idType: e.target.value }))}>
            {Object.entries(d.idTypes || {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        {isLabel && <details className="rounded-xl bg-black/20 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-amber-300">Lire la charte des labels</summary>
          <div className="mt-3"><LabelCharter compact title="Ce que tu t’engages à faire" /></div>
        </details>}
        {isLabel && <label className="flex items-start gap-2 text-sm text-gray-300">
          <input type="checkbox" checked={f.charter} onChange={(e) => setF((s) => ({ ...s, charter: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-amber-500" />
          Je certifie être le responsable de ce label et je m’engage à respecter la charte des labels envers mes artistes.
        </label>}
        {msg && <p className="text-sm text-red-300">{msg}</p>}
        <button disabled={busy || !draft?.hasId || !draft?.hasSelfie || (isLabel && !f.charter)} className="rounded-full bg-amber-500 px-6 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40">Envoyer ma demande</button>
      </form>
    </section>
  );
};

export default LabelVerification;
