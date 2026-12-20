import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic2, Music, Building2, Clock, XCircle, Copy, CheckCircle2, AlertCircle, ImagePlus, Loader, X } from 'lucide-react';
import api from '../lib/api';
import { shrinkImage } from '../lib/image';
import CommunitySelect from './CommunitySelect';

const KINDS = {
  ARTIST: {
    label: 'Artiste', icon: Mic2, text: 'Publier tes titres, les vendre et suivre tes revenus.',
    name: 'Ton nom d’artiste', link: 'Lien de ta chaîne YouTube', linkHint: 'https://youtube.com/@tonnom',
    pageName: 'Nom affiché sur ta chaîne YouTube', where: 'dans la description (rubrique « À propos ») de ta chaîne YouTube',
    nameRule: 'Ton nom d’artiste doit être exactement le nom de ta chaîne YouTube. Sinon, ta demande sera refusée.',
    terms: <>Je publierai uniquement de la musique dont j’ai les droits et j’accepte la <Link to="/artistes-labels" className="text-amber-400 underline">charte des artistes</Link>.</>,
  },
  BEATMAKER: {
    label: 'Beatmaker', icon: Music, text: 'Vendre tes instrumentaux avec des licences.',
    name: 'Ton nom de beatmaker', link: 'Lien de ta chaîne YouTube, BeatStars, SoundCloud, Instagram, TikTok ou Facebook', linkHint: 'https://www.beatstars.com/tonnom',
    pageName: 'Nom affiché sur cette page', where: 'dans la description de ta chaîne ou de ta page (« À propos », bio)',
    nameRule: 'Ton nom de beatmaker doit être exactement le nom affiché sur ta chaîne ou ta page. Sinon, ta demande sera refusée.',
    terms: <>Je vendrai uniquement des beats dont je suis l’auteur et dont j’ai les droits (samples compris).</>,
  },
  LABEL: {
    label: 'Label', icon: Building2, text: 'Présenter ton label et tes artistes.',
    name: 'Nom du label', link: 'Lien de la page officielle du label (Instagram, Facebook, YouTube, TikTok, X ou site)', linkHint: 'https://instagram.com/tonlabel',
    pageName: 'Nom affiché sur cette page', where: 'dans la bio ou la description de la page officielle du label',
    nameRule: 'Le nom du label doit être exactement le nom affiché sur sa page officielle. Un site internet n’est pas obligatoire : une page de réseau social suffit.',
    terms: <>Je représente ce label et j’ai le droit de publier les œuvres de ses artistes.</>,
  },
};
const field = 'w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none';
const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const EMPTY = { artistName: '', community: '', country: '', note: '', channelUrl: '', channelName: '', partnerName: '', partnerUrl: '', accept: false };

// Un auditeur ne change jamais de type de compte d'un clic : il envoie une demande avec une preuve, validée par l'équipe.
const RoleRequest = () => {
  const [last, setLast] = useState(undefined);
  const [code, setCode] = useState('');
  const [proofs, setProofs] = useState([]);
  const [storage, setStorage] = useState(true);
  const [kind, setKind] = useState(null);
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const fileRef = useRef(null);

  const load = () => api.get('/api/account/role-request').then(({ data }) => {
    setLast(data.request);
    setCode(data.code || '');
    setProofs(data.proofs || []);
    setStorage(data.storage !== false);
    // Brouillon : le choix fait à l'inscription est déjà rempli, il ne reste que la preuve à envoyer.
    if (data.draft && data.request?.status !== 'PENDING') {
      setKind((k) => k || data.draft.role);
      setF((x) => (x.artistName ? x : { ...x, artistName: data.draft.artistName || '', community: data.draft.community || '', country: data.draft.country || '' }));
    }
  }).catch(() => setLast(null));
  useEffect(() => { load(); }, []);
  if (last === undefined) return null;

  const K = kind ? KINDS[kind] : null;
  const both = f.artistName.trim() && f.channelName.trim();
  const same = both && norm(f.artistName) === norm(f.channelName);

  const addProof = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr(''); setUp(true);
    try {
      const blob = await shrinkImage(file);
      const { data } = await api.post('/api/account/role-request/proof', blob, { headers: { 'Content-Type': 'image/jpeg' } });
      setProofs((p) => [...p, data.proof]);
    } catch (x) { setErr(x.response?.data?.error || 'Envoi de la capture impossible.'); }
    setUp(false);
  };
  const removeProof = async (id) => {
    await api.delete(`/api/account/role-request/proof/${id}`).catch(() => {});
    setProofs((p) => p.filter((x) => x.id !== id));
  };

  const send = async (e) => {
    e.preventDefault();
    setErr('');
    if (!same) return setErr(`Le nom de ton compte et le nom affiché sur ${kind === 'ARTIST' ? 'ta chaîne YouTube' : 'ta page'} doivent être identiques.`);
    setBusy(true);
    try {
      await api.post('/api/account/role-request', { role: kind, ...f });
      setKind(null); setF(EMPTY);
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
      <p className="mt-1 text-sm text-gray-300">Un compte artiste, beatmaker ou label s’ouvre après vérification, pour éviter les faux comptes. Tu envoies tes preuves et un code à écrire sur ta page. Rien ne change sur ton compte avant notre réponse.</p>

      {pending && (
        <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-amber-200"><Clock className="h-4 w-4" /> Demande en cours</p>
          <p className="mt-1 text-sm text-gray-200">Compte {KINDS[last.role]?.label.toLowerCase()} « {last.artistName} ». Laisse le code sur ta page jusqu’à notre réponse. Tu seras prévenu par notification.</p>
          <button onClick={cancel} className="mt-3 text-xs font-bold text-gray-300 underline hover:text-white">Annuler ma demande</button>
        </div>
      )}
      {last?.status === 'REJECTED' && !kind && (
        <p className="mt-4 flex items-start gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-gray-100">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
          <span><b>Ta dernière demande n’a pas été acceptée.</b>{last.reason ? ` Motif : ${last.reason}` : ''} Tu peux corriger et faire une nouvelle demande, ou écrire au <Link to="/contact" className="text-amber-400 underline">service client</Link>.</span>
        </p>
      )}

      {!pending && !kind && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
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

      {!pending && K && (
        <form onSubmit={send} className="mt-4 max-w-md space-y-3">
          <p className="text-sm font-bold text-white">Demande de compte {K.label.toLowerCase()}</p>
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">{K.nameRule}</p>

          <div>
            <input value={f.artistName} onChange={(e) => setF({ ...f, artistName: e.target.value })} required minLength={2} maxLength={100} placeholder={K.name} aria-label={K.name} className={field} />
          </div>
          {kind === 'LABEL'
            ? <input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} required maxLength={60} placeholder="Pays du label" aria-label="Pays du label" className={field} />
            : <CommunitySelect value={f.community} onChange={(v) => setF({ ...f, community: v })} className={field} />}

          <div>
            <input type="url" value={f.channelUrl} onChange={(e) => setF({ ...f, channelUrl: e.target.value })} required maxLength={300} placeholder={K.linkHint} aria-label={K.link} className={field} />
            <p className="mt-1 text-xs text-gray-400">{K.link}.</p>
          </div>
          <div>
            <input value={f.channelName} onChange={(e) => setF({ ...f, channelName: e.target.value })} required maxLength={100} placeholder={K.pageName} aria-label={K.pageName} className={field} />
            {both && (same
              ? <p className="mt-1 flex items-center gap-1 text-xs text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Les deux noms sont identiques.</p>
              : <p className="mt-1 flex items-start gap-1 text-xs text-red-300"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Les deux noms ne sont pas identiques. Corrige l’un des deux avant d’envoyer.</p>)}
            {!both && <p className="mt-1 text-xs text-gray-400">{K.pageName}, tel qu’il apparaît.</p>}
          </div>

          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">
            <p className="font-bold">Prouve que c’est bien toi</p>
            <p className="mt-1">Écris ce code {K.where}, puis envoie ta demande. Nous ouvrirons ta page pour le vérifier. Tu pourras l’enlever ensuite.</p>
            <p className="mt-2 flex items-center gap-2">
              <span className="rounded-lg bg-black/40 px-3 py-1.5 font-mono text-base font-black tracking-wider text-white">{code || '…'}</span>
              <button type="button" onClick={() => { try { navigator.clipboard?.writeText(code); } catch { /* copie indisponible */ } }} className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-1 font-bold text-white hover:bg-white/10"><Copy className="h-3 w-3" /> Copier</button>
            </p>
          </div>

          {kind === 'LABEL' && (
            <div className="space-y-2 rounded-2xl border border-white/10 bg-black/20 p-3">
              <p className="text-sm font-bold text-white">Ton activité de label</p>
              <p className="text-xs leading-relaxed text-gray-300">Même si tu viens de commencer, donne-nous au moins un artiste avec qui tu travailles, pour que nous puissions vérifier.</p>
              <input value={f.partnerName} onChange={(e) => setF({ ...f, partnerName: e.target.value })} required maxLength={100} placeholder="Nom d’un artiste avec qui tu travailles" aria-label="Nom de l’artiste partenaire" className={field} />
              <input type="url" value={f.partnerUrl} onChange={(e) => setF({ ...f, partnerUrl: e.target.value })} required maxLength={300} placeholder="Lien de sa chaîne ou de sa page (https://…)" aria-label="Lien de l’artiste partenaire" className={field} />
              <p className="pt-1 text-xs font-bold text-white">Capture d’écran (obligatoire)</p>
              <p className="text-xs leading-relaxed text-gray-300">Une image qui montre que tu travailles avec cet artiste : tableau de bord de ton distributeur, accord ou contrat (cache les informations privées), conversation où l’artiste confirme, ou sortie qui porte le nom de ton label.</p>
              {storage ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    {proofs.map((p) => (
                      <span key={p.id} className="relative h-20 w-20 overflow-hidden rounded-xl border border-white/10">
                        <img src={p.url} alt="Capture envoyée" className="h-full w-full object-cover" />
                        <button type="button" onClick={() => removeProof(p.id)} aria-label="Retirer cette capture" className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"><X className="h-3 w-3" /></button>
                      </span>
                    ))}
                    {proofs.length < 3 && (
                      <button type="button" disabled={up} onClick={() => fileRef.current?.click()} className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/25 text-xs font-bold text-gray-300 hover:bg-white/5 disabled:opacity-50">
                        {up ? <Loader className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}{up ? '' : 'Ajouter'}
                      </button>
                    )}
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" onChange={addProof} className="hidden" />
                  <p className="text-xs text-gray-500">3 images au maximum. Vues seulement par notre équipe, jamais publiques.</p>
                </>
              ) : <p className="text-xs text-red-300">L’envoi de captures est indisponible pour le moment. Réessaie plus tard.</p>}
            </div>
          )}

          <textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={500} rows={2} placeholder="Un mot pour nous (facultatif)" className={field} />
          <label className="flex items-start gap-2 text-xs text-gray-300">
            <input type="checkbox" checked={f.accept} onChange={(e) => setF({ ...f, accept: e.target.checked })} className="mt-0.5 accent-amber-500" />
            <span>{K.terms}</span>
          </label>
          {err && <p className="text-xs text-red-300">{err}</p>}
          <div className="flex gap-2">
            <button disabled={busy || !f.accept || (kind === 'LABEL' && proofs.length === 0)} className="flex-1 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy ? '…' : 'Envoyer ma demande'}</button>
            <button type="button" onClick={() => setKind(null)} className="rounded-full border border-white/20 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10">Retour</button>
          </div>
          <p className="text-xs text-gray-500">Ton compte reste un compte auditeur jusqu’à la réponse de l’équipe.</p>
        </form>
      )}
    </section>
  );
};

export default RoleRequest;
