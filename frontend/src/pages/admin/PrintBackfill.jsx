import React, { useState } from 'react';
import { Fingerprint, Loader } from 'lucide-react';
import api from '../../lib/api';
import { decodeFile } from '../../lib/mediaChecks';
import { computeLandmarks, packLandmarks } from '../../lib/fingerprint';

// Calcule l'empreinte fine des anciens titres (une seule fois), pour que le site puisse les retrouver dans un nouveau son.
const PrintBackfill = () => {
  const [state, setState] = useState({ busy: false, msg: '', found: [] });
  const run = async () => {
    setState({ busy: true, msg: 'Recherche des titres à analyser…', found: [] });
    try {
      const { data } = await api.get('/api/admin/prints/missing');
      const list = data.tracks || [];
      if (!list.length) { setState({ busy: false, msg: 'Tous les titres ont déjà leur empreinte.', found: [] }); return; }
      let done = 0; let failed = 0; const found = [];
      for (const t of list) {
        setState({ busy: true, msg: `Titre ${done + failed + 1} sur ${list.length} : ${t.title}…`, found });
        try {
          // eslint-disable-next-line no-await-in-loop
          const { data: blob } = await api.get(`/api/admin/prints/${t.id}/file`, { responseType: 'blob', timeout: 120000 });
          // eslint-disable-next-line no-await-in-loop
          const audio = await decodeFile(blob);
          const chans = [];
          for (let c = 0; c < Math.min(2, audio.numberOfChannels); c += 1) chans.push(audio.getChannelData(c));
          const landmarks = packLandmarks(computeLandmarks(chans, audio.sampleRate));
          // eslint-disable-next-line no-await-in-loop
          const { data: res } = await api.post(`/api/admin/prints/${t.id}`, { landmarks }, { timeout: 60000 });
          (res.passages || []).forEach((p) => found.push(`« ${t.title} » a un passage commun avec « ${p.title} »${p.sameOwner ? ' (même compte)' : ' (autre compte)'}, environ ${p.span} s.`));
          done += 1;
        } catch { failed += 1; }
      }
      setState({ busy: false, msg: `${done} titre(s) analysé(s)${failed ? ` · ${failed} échec(s) (relance pour réessayer)` : ''}.`, found });
    } catch (e) {
      setState({ busy: false, msg: e.response?.data?.error || 'Action impossible', found: [] });
    }
  };
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={run} disabled={state.busy} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20 disabled:opacity-50">
          {state.busy ? <Loader className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4" />} Calculer les empreintes des anciens titres
        </button>
        {state.msg && <span className="text-sm text-gray-300">{state.msg}</span>}
      </div>
      {state.found.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-amber-200">{state.found.map((f) => <li key={f}>{f}</li>)}</ul>
      )}
      {!state.busy && state.msg && state.found.length === 0 && state.msg.includes('analysé') && <p className="mt-2 text-sm text-gray-400">Aucun passage commun trouvé entre les titres du site.</p>}
    </div>
  );
};

export default PrintBackfill;
