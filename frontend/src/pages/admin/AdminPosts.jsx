import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, ImagePlus, Pin, X } from 'lucide-react';
import api, { mediaUrl } from '../../lib/api';
import { KINDS } from '../../components/official/OfficialFeed';
import { PageTitle, fmtDateTime, inputCls } from './ui';

const EMPTY = { title: '', body: '', kind: 'news', imageUrl: '', linkUrl: '', linkLabel: '', pinned: false, commentsOn: true, notify: 'all' };

// Réduit une affiche à 1600 px de large au plus (JPEG) avant l'envoi, pour qu'elle charge vite sur téléphone.
const shrink = (file) => new Promise((resolve, reject) => {
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    const scale = Math.min(1, 1600 / img.width);
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('conversion'))), 'image/jpeg', 0.86);
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('lecture')); };
  img.src = url;
});

// Publications du compte officiel DANBE MUSIC : affichées sur son profil, avec notification choisie.
const AdminPosts = () => {
  const [list, setList] = useState(null);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');
  const fileRef = useRef(null);

  const load = useCallback(() => {
    api.get('/api/official/posts', { params: { limit: 30 } }).then(({ data }) => setList(data.posts || [])).catch(() => setList([]));
  }, []);
  useEffect(() => { load(); }, [load]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const tick = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.checked }));

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true); setMsg('');
    try {
      const blob = await shrink(file);
      const { data } = await api.post('/api/admin/official/image', blob, { headers: { 'Content-Type': 'image/jpeg' }, timeout: 60000 });
      setF((x) => ({ ...x, imageUrl: data.url }));
    } catch (x) { setMsg(x.response?.data?.error || 'Image refusée. Utilise une image JPG, PNG ou WebP.'); }
    setUploading(false);
  };

  const publish = async () => {
    setBusy(true); setMsg(''); setOk('');
    try {
      await api.post('/api/admin/official/posts', f);
      setF(EMPTY);
      setOk(f.notify === 'all' ? 'Publié. Tout le monde est prévenu.' : f.notify === 'followers' ? 'Publié. Les abonnés sont prévenus.' : 'Publié sur le profil, sans notification.');
      load();
    } catch (e) { setMsg(e.response?.data?.error || 'Publication impossible'); }
    setBusy(false);
  };
  const remove = async (p) => {
    if (!window.confirm(`Supprimer « ${p.title} » ? Les commentaires et réactions seront aussi supprimés.`)) return;
    await api.delete(`/api/admin/official/posts/${p.id}`).catch(() => {});
    load();
  };
  const patch = async (p, body) => { await api.patch(`/api/admin/official/posts/${p.id}`, body).catch(() => {}); load(); };

  return (
    <div>
      <PageTitle icon={Bell} title="Publications officielles">
        Partage une affiche, une nouveauté ou une information au nom de DANBE MUSIC. Elle s’affiche sur le profil officiel. Tu choisis qui est prévenu.
      </PageTitle>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-wrap gap-2">
          {Object.entries(KINDS).map(([id, k]) => (
            <button key={id} type="button" onClick={() => setF((x) => ({ ...x, kind: id }))}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${f.kind === id ? 'bg-amber-500 text-black' : 'bg-white/10 text-gray-200 hover:bg-white/20'}`}>{k.label}</button>
          ))}
        </div>
        <input value={f.title} onChange={set('title')} maxLength={100} placeholder="Titre (ex. Maintenance ce soir à 23 h)" className={`${inputCls} mt-3 w-full`} />
        <textarea value={f.body} onChange={set('body')} maxLength={2000} rows={5} placeholder="Texte (2000 caractères maximum)" className={`${inputCls} mt-2 w-full`} />

        <div className="mt-2">
          {f.imageUrl ? (
            <div className="relative inline-block">
              <img src={mediaUrl(f.imageUrl)} alt="Affiche" className="max-h-56 rounded-xl border border-white/10" />
              <button type="button" onClick={() => setF((x) => ({ ...x, imageUrl: '' }))} aria-label="Retirer l’image" className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white"><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="hidden" />
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="inline-flex items-center gap-2 rounded-lg border border-dashed border-white/25 px-4 py-2.5 text-sm text-gray-200 hover:bg-white/5 disabled:opacity-50">
                <ImagePlus className="h-4 w-4" /> {uploading ? 'Envoi de l’image…' : 'Ajouter une affiche ou une image (facultatif)'}
              </button>
            </>
          )}
        </div>

        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input value={f.linkUrl} onChange={set('linkUrl')} placeholder="Lien (facultatif) : /song/12 ou https://…" autoCapitalize="none" className={inputCls} />
          <input value={f.linkLabel} onChange={set('linkLabel')} maxLength={40} placeholder="Texte du bouton (ex. Écouter)" className={inputCls} />
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 text-sm text-gray-300 sm:grid-cols-2">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.pinned} onChange={tick('pinned')} className="h-4 w-4 accent-amber-500" /> Épingler en haut du profil</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.commentsOn} onChange={tick('commentsOn')} className="h-4 w-4 accent-amber-500" /> Autoriser les commentaires</label>
        </div>
        <label className="mt-3 block text-sm text-gray-300">Qui reçoit une notification ?
          <select value={f.notify} onChange={set('notify')} className={`${inputCls} mt-1 w-full`}>
            <option value="all">Tout le monde (tous les comptes du site)</option>
            <option value="followers">Seulement les abonnés du compte officiel</option>
            <option value="none">Personne (publication sur le profil seulement)</option>
          </select>
        </label>

        {msg && <p className="mt-2 text-sm text-red-300">{msg}</p>}
        {ok && <p className="mt-2 text-sm text-emerald-300">{ok}</p>}
        <button type="button" onClick={publish} disabled={busy || uploading || f.title.trim().length < 3 || f.body.trim().length < 5}
          className="mt-3 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40">{busy ? 'Publication…' : 'Publier'}</button>
      </div>

      <h2 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wider text-gray-400">Déjà publiées</h2>
      {list === null ? <p className="text-sm text-gray-500">Chargement…</p> : !list.length ? <p className="text-sm text-gray-500">Aucune publication.</p> : (
        <ul className="space-y-2">
          {list.map((p) => (
            <li key={p.id} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              {p.imageUrl && <img src={mediaUrl(p.imageUrl)} alt="" className="h-16 w-16 flex-shrink-0 rounded-lg object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{p.pinned && <Pin className="mr-1 inline h-3.5 w-3.5 text-amber-400" />}{p.title}</p>
                <p className="line-clamp-2 text-xs text-gray-400">{p.body}</p>
                <p className="mt-1 text-[11px] text-gray-500">{(KINDS[p.kind] || KINDS.news).label} · {fmtDateTime(p.createdAt)} · {p.commentCount} commentaire(s) · {Object.values(p.reactions || {}).reduce((n, v) => n + v, 0)} réaction(s)</p>
              </div>
              <div className="flex flex-shrink-0 flex-col gap-1.5">
                <button type="button" onClick={() => patch(p, { pinned: !p.pinned })} className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-white/10">{p.pinned ? 'Désépingler' : 'Épingler'}</button>
                <button type="button" onClick={() => patch(p, { commentsOn: !p.commentsOn })} className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-white/10">{p.commentsOn ? 'Fermer commentaires' : 'Ouvrir commentaires'}</button>
                <button type="button" onClick={() => remove(p)} className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/10">Supprimer</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AdminPosts;
