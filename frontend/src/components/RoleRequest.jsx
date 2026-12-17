import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic2, Music, Building2, Clock, CheckCircle2, XCircle } from 'lucide-react';
import api from '../lib/api';
import CommunitySelect from './CommunitySelect';

const KINDS = {
  ARTIST: { label: 'Artiste', icon: Mic2, text: 'Publier tes titres, les vendre et suivre tes revenus.', name: 'Ton nom d’artiste', terms: <>Je publierai uniquement de la musique dont j’ai les droits et j’accepte la <Link to="/artistes-labels" className="text-amber-400 underline">charte des artistes</Link>.</> },
  BEATMAKER: { label: 'Beatmaker', icon: Music, text: 'Vendre tes instrumentaux avec des licences.', name: 'Ton nom de beatmaker', terms: <>Je vendrai uniquement des beats dont je suis l’auteur et dont j’ai les droits (samples compris).</> },
  LABEL: { label: 'Label', icon: Building2, text: 'Présenter ton label et tes artistes.', name: 'Nom du label', terms: <>Je représente ce label et j’ai le droit de publier les œuvres de ses artistes.</> },
};
const field = 'w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none';

// Un auditeur ne change jamais de type de compte d'un clic : il envoie une demande, validée par l'équipe.
const RoleRequest = () => {
  const [last, setLast] = useState(undefined);
  const [kind, setKind] = useState(null);
  const [f, setF] = useState({ artistName: '', community: '', country: '', note: '', accept: false });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api.get('/api/account/role-request').then(({ data }) => setLast(data.request)).catch(() => setLast(null));
  useEffect(() => { load(); }, []);
  if (last === undefined) return null;

  const send = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      await api.post('/api/account/role-request', { role: kind, ...f });
      setKind(null);
      await load();
    } catch (e2) { setErr(e2.response?.data?.error || 'Impossible pour le moment.'); } finally { setBusy(false); }
  };
  const cancel = async () => {
    if (!window.confirm('Annuler ta demande ?')) return;
    await api.delete('/api/account/role-request').catch(() => {});
    load();
  };

  const pending = last?.status === 'PENDING';
  return (
    <section className="mt-10 rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
      <p className="font-bold text-white">Tu crées de la musique ?</p>
      <p className="mt-1 text-sm text-gray-300">Tu peux demander un compte artiste, beatmaker ou label. Ta demande est lue par notre équipe : rien ne change sur ton compte avant sa réponse.</p>

      {pending && (
        <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-amber-200"><Clock className="h-4 w-4" /> Demande en cours</p>
          <p className="mt-1 text-sm text-gray-200">Compte {KINDS[last.role]?.label.toLowerCase()} « {last.artistName} ». Nous te répondons très vite, tu seras prévenu ici et par notification.</p>
          <button onClick={cancel} className="mt-3 text-xs font-bold text-gray-300 underline hover:text-white">Annuler ma demande</button>
        </div>
      )}
      {last?.status === 'REJECTED' && !kind && (
        <p className="mt-4 flex items-start gap-2 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-gray-200">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
          <span>Ta dernière demande n’a pas été acceptée{last.reason ? ` : ${last.reason}` : '.'} Tu peux en faire une nouvelle ou écrire au <Link to="/contact" className="text-amber-400 underline">service client</Link>.</span>
        </p>
      )}
      {last?.status === 'APPROVED' && (
        <p className="mt-4 flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Ta dernière demande a été acceptée.</p>
      )}

      {!pending && !kind && (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {Object.entries(KINDS).map(([k, v]) => (
            <button key={k} onClick={() => { setKind(k); setErr(''); }} className="rounded-2xl border border-white/10 bg-black/20 p-4 text-left transition hover:border-amber-500/50">
              <v.icon className="h-6 w-6 text-amber-400" />
              <p className="mt-2 font-bold text-white">{v.label}</p>
              <p className="text-xs text-gray-400">{v.text}</p>
              <p className="mt-3 text-xs font-bold text-amber-400">Faire une demande</p>
            </button>
          ))}
        </div>
      )}

      {!pending && kind && (
        <form onSubmit={send} className="mt-4 max-w-md space-y-2">
          <p className="text-sm font-bold text-white">Demande de compte {KINDS[kind].label.toLowerCase()}</p>
          <input value={f.artistName} onChange={(e) => setF({ ...f, artistName: e.target.value })} required minLength={2} maxLength={100} placeholder={KINDS[kind].name} className={field} />
          {kind === 'LABEL'
            ? <input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} required maxLength={60} placeholder="Pays du label" className={field} />
            : <CommunitySelect value={f.community} onChange={(v) => setF({ ...f, community: v })} className={field} />}
          <textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={500} rows={2} placeholder="Un mot pour nous (facultatif) : un lien vers ta musique, tes réseaux…" className={field} />
          <label className="flex items-start gap-2 text-xs text-gray-300">
            <input type="checkbox" checked={f.accept} onChange={(e) => setF({ ...f, accept: e.target.checked })} className="mt-0.5 accent-amber-500" />
            <span>{KINDS[kind].terms}</span>
          </label>
          {err && <p className="text-xs text-red-300">{err}</p>}
          <div className="flex gap-2">
            <button disabled={busy || !f.accept} className="flex-1 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy ? '…' : 'Envoyer ma demande'}</button>
            <button type="button" onClick={() => setKind(null)} className="rounded-full border border-white/20 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10">Retour</button>
          </div>
          <p className="text-xs text-gray-500">Ton compte reste un compte auditeur jusqu’à la réponse de l’équipe.</p>
        </form>
      )}
    </section>
  );
};

export default RoleRequest;
