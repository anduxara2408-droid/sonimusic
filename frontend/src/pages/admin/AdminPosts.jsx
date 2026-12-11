import React, { useCallback, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import api from '../../lib/api';
import { PageTitle, fmtDateTime, inputCls } from './ui';

// Publications du compte officiel SONIMUSIC : affichées sur son profil, avec notification aux abonnés.
const AdminPosts = () => {
  const [list, setList] = useState(null);
  const [f, setF] = useState({ title: '', body: '', linkUrl: '', linkLabel: '', notify: true });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');

  const load = useCallback(() => {
    api.get('/api/official/posts').then(({ data }) => setList(data.posts || [])).catch(() => setList([]));
  }, []);
  useEffect(() => { load(); }, [load]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const publish = async () => {
    setBusy(true); setMsg(''); setOk('');
    try {
      await api.post('/api/admin/official/posts', f);
      setF({ title: '', body: '', linkUrl: '', linkLabel: '', notify: true });
      setOk(f.notify ? 'Publié. Les abonnés sont prévenus.' : 'Publié sur le profil.');
      load();
    } catch (e) { setMsg(e.response?.data?.error || 'Publication impossible'); }
    setBusy(false);
  };
  const remove = async (p) => {
    if (!window.confirm(`Supprimer « ${p.title} » ?`)) return;
    await api.delete(`/api/admin/official/posts/${p.id}`).catch(() => {});
    load();
  };

  return (
    <div>
      <PageTitle icon={Bell} title="Publications officielles">
        Partage une nouveauté au nom de SONIMUSIC : elle s’affiche sur le profil officiel et tes abonnés reçoivent une notification.
      </PageTitle>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <input value={f.title} onChange={set('title')} maxLength={100} placeholder="Titre (ex. Nouvel artiste sur SONIMUSIC)" className={`${inputCls} w-full`} />
        <textarea value={f.body} onChange={set('body')} maxLength={1000} rows={4} placeholder="Texte (1000 caractères maximum)" className={`${inputCls} mt-2 w-full`} />
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <input value={f.linkUrl} onChange={set('linkUrl')} placeholder="Lien (facultatif) : /song/12 ou https://…" autoCapitalize="none" className={inputCls} />
          <input value={f.linkLabel} onChange={set('linkLabel')} maxLength={40} placeholder="Texte du bouton (ex. Écouter)" className={inputCls} />
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-gray-300">
          <input type="checkbox" checked={f.notify} onChange={(e) => setF((x) => ({ ...x, notify: e.target.checked }))} className="h-4 w-4 accent-amber-500" />
          Prévenir les abonnés par notification
        </label>
        {msg && <p className="mt-2 text-sm text-red-300">{msg}</p>}
        {ok && <p className="mt-2 text-sm text-emerald-300">{ok}</p>}
        <button type="button" onClick={publish} disabled={busy || f.title.trim().length < 3 || f.body.trim().length < 5}
          className="mt-3 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40">{busy ? 'Publication…' : 'Publier'}</button>
      </div>

      <h2 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wider text-gray-400">Déjà publiées</h2>
      {list === null ? <p className="text-sm text-gray-500">Chargement…</p> : !list.length ? <p className="text-sm text-gray-500">Aucune publication.</p> : (
        <ul className="space-y-2">
          {list.map((p) => (
            <li key={p.id} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{p.title}</p>
                <p className="line-clamp-2 text-xs text-gray-400">{p.body}</p>
                <p className="mt-1 text-[11px] text-gray-500">{fmtDateTime(p.createdAt)}</p>
              </div>
              <button type="button" onClick={() => remove(p)} className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/10">Supprimer</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AdminPosts;
