import React, { useEffect, useState } from 'react';
import { Loader } from 'lucide-react';
import api from '../../lib/api';
import { fmtDateTime } from './ui';

const mb = (n) => `${(Number(n || 0) / 1048576).toFixed(1)} Mo`;

// Sauvegarde des fichiers : copie chaque nuit vers un espace séparé, sans jamais rien effacer.
const AdminBackup = () => {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('');
  const load = () => api.get('/api/admin/backup').then(({ data }) => setD(data)).catch(() => setD(false));
  useEffect(() => { load(); }, []);
  const run = async () => {
    setMsg('');
    try {
      const { data } = await api.post('/api/admin/backup/run');
      setMsg(data.started ? 'Sauvegarde lancée. Reviens voir dans une minute.' : 'Une sauvegarde est déjà en cours.');
      setTimeout(load, 15000);
    } catch { setMsg('Impossible de lancer la sauvegarde.'); }
  };
  const last = d?.runs?.find((r) => r.finishedAt);

  return (
    <div>
      <h1 className="mb-1 text-2xl font-black text-white">Sauvegarde des fichiers</h1>
      <p className="mb-4 text-sm text-gray-400">Chaque nuit, les musiques, pochettes et photos sont copiées dans un espace séparé. La copie n'efface jamais rien : si un fichier disparaît du site, il reste dans la sauvegarde.</p>
      {d === null && <Loader className="h-6 w-6 animate-spin text-amber-400" />}
      {d === false && <p className="text-sm text-red-300">Impossible de charger l'état.</p>}
      {d && (
        <>
          <div className="mb-4 rounded-2xl border border-white/10 bg-white/5 p-4">
            {!d.configured ? <p className="text-sm text-red-300">Le stockage n'est pas configuré.</p> : last ? (
              <>
                <p className="font-bold text-white">{last.failed || last.error ? '⚠️ Dernière sauvegarde avec problème' : '✅ Dernière sauvegarde réussie'}</p>
                <p className="text-sm text-gray-300">{fmtDateTime(last.finishedAt)} · {last.copied} copiés ({mb(last.bytes)}) · {last.skipped} déjà à jour{last.remaining ? ` · ${last.remaining} restants (suite à l'heure suivante)` : ''}</p>
                {last.error && <p className="mt-1 text-xs text-red-300">{last.error}</p>}
              </>
            ) : <p className="text-sm text-gray-300">Aucune sauvegarde pour l'instant. La première part à l'heure pile qui suit.</p>}
          </div>
          <button type="button" onClick={run} disabled={d.running} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-black disabled:opacity-50">{d.running ? 'En cours…' : 'Sauvegarder maintenant'}</button>
          {msg && <p className="mt-2 text-sm text-gray-300">{msg}</p>}
          {d.runs.length > 0 && (
            <ul className="mt-6 space-y-1 text-xs text-gray-400">
              {d.runs.map((r) => <li key={r.id}>{fmtDateTime(r.startedAt)} — {r.finishedAt ? `${r.copied} copiés, ${r.failed} échecs` : 'en cours'}</li>)}
            </ul>
          )}
        </>
      )}
    </div>
  );
};

export default AdminBackup;
