import React, { useState } from 'react';
import { Image as ImageIcon, Loader } from 'lucide-react';
import api, { API_URL } from '../../lib/api';
import { makeThumb } from '../../lib/image';

// Réduit les anciennes pochettes trop lourdes (une seule fois). Les originaux ne sont pas touchés.
const CoverOptimizer = () => {
  const [state, setState] = useState({ busy: false, msg: '' });
  const run = async () => {
    setState({ busy: true, msg: 'Recherche des pochettes lourdes…' });
    try {
      const { data } = await api.get('/api/admin/covers/missing-thumb');
      const list = data.covers || [];
      if (!list.length) { setState({ busy: false, msg: 'Toutes les pochettes sont déjà légères.' }); return; }
      let done = 0; let failed = 0; let saved = 0;
      for (const c of list) {
        setState({ busy: true, msg: `Pochette ${done + failed + 1} sur ${list.length}…` });
        try {
          // eslint-disable-next-line no-await-in-loop
          const { data: blob } = await api.get(`/api/admin/covers/${c.id}/original`, { responseType: 'blob', timeout: 60000 });
          // eslint-disable-next-line no-await-in-loop
          const thumb = await makeThumb(blob);
          // eslint-disable-next-line no-await-in-loop
          await api.put(`/api/admin/covers/${c.id}/thumb`, thumb, { headers: { 'Content-Type': 'image/jpeg' } });
          done += 1; saved += Math.max(0, c.size - thumb.size);
        } catch { failed += 1; }
      }
      setState({ busy: false, msg: `${done} pochette(s) allégée(s), environ ${(saved / 1048576).toFixed(1)} Mo économisés${failed ? ` · ${failed} échec(s)` : ''}.` });
    } catch (e) {
      setState({ busy: false, msg: e.response?.data?.error || 'Action impossible' });
    }
  };
  return (
    <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="flex items-center gap-2 font-bold text-white"><ImageIcon className="h-5 w-5 text-amber-400" /> Alléger les anciennes pochettes</h2>
      <p className="mt-1 text-sm text-gray-400">Crée une version légère des pochettes lourdes pour que le site s’ouvre plus vite sur téléphone. Les fichiers d’origine restent intacts. Garde cette page ouverte pendant l’opération.</p>
      <button disabled={state.busy} onClick={run} className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-60">
        {state.busy && <Loader className="h-4 w-4 animate-spin" />} Alléger maintenant
      </button>
      {state.msg && <p className="mt-2 text-sm text-amber-200">{state.msg}</p>}
    </section>
  );
};

export default CoverOptimizer;
