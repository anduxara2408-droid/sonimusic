import React, { useEffect, useState } from 'react';
import { Share2, Loader, Save } from 'lucide-react';
import api from '../../lib/api';
import { PageTitle, inputCls } from './ui';
import { SOCIAL_NETWORKS } from '../../lib/socials';

const KEYS = ['facebook', 'instagram', 'tiktok', 'youtube', 'x'];
const HINT = { facebook: 'https://facebook.com/… ou identifiant', instagram: '@DanbeMusic', tiktok: '@DanbeMusic', youtube: '@DanbeMusic ou lien de la chaîne', x: '@DanbeMusic' };

// Les vrais liens des comptes officiels, à coller ici quand ils existent. Un champ vide = le réseau n'est pas affiché.
export default function AdminSocial() {
  const [links, setLinks] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/api/admin/social').then(({ data }) => setLinks(data.links)).catch(() => setMsg({ err: true, t: 'Chargement impossible' })); }, []);

  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      const { data } = await api.put('/api/admin/social', { links });
      setLinks(data.links); setMsg({ t: 'Enregistré. Les icônes apparaissent en bas du site.' });
    } catch (e) { setMsg({ err: true, t: e.response?.data?.error || 'Enregistrement impossible' }); }
    setBusy(false);
  };

  return (
    <div>
      <PageTitle icon={Share2} title="Réseaux sociaux">Colle ici l’adresse de chaque compte officiel de DANBE MUSIC (ou son identifiant, par exemple @DanbeMusic). Les réseaux laissés vides ne sont pas affichés sur le site.</PageTitle>
      {!links && !msg && <Loader className="h-6 w-6 animate-spin text-amber-400" />}
      {links && (
        <div className="max-w-xl space-y-4">
          {KEYS.map((k) => {
            const n = SOCIAL_NETWORKS.find((x) => x.key === k);
            return (
              <label key={k} className="block">
                <span className="mb-1 block text-sm font-semibold text-gray-300">{n?.label || k}</span>
                <input value={links[k] || ''} onChange={(e) => setLinks({ ...links, [k]: e.target.value })} placeholder={HINT[k]} className={`${inputCls} w-full`} maxLength={200} />
              </label>
            );
          })}
          <button onClick={save} disabled={busy} className="flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-60">
            {busy ? <Loader className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer
          </button>
        </div>
      )}
      {msg && <p className={`mt-4 text-sm ${msg.err ? 'text-red-300' : 'text-emerald-300'}`}>{msg.t}</p>}
    </div>
  );
}
