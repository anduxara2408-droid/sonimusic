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
      <DbBackup />
    </div>
  );
};

// Sauvegarde de la base de données : un export par jour, 14 jours gardés, téléchargeable pour en garder une copie ailleurs.
const DbBackup = () => {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('');
  const load = () => api.get('/api/admin/db-backup').then(({ data }) => setD(data)).catch(() => setD(false));
  useEffect(() => { load(); }, []);
  const run = async () => {
    setMsg('');
    try {
      const { data } = await api.post('/api/admin/db-backup/run');
      setMsg(data.started ? 'Sauvegarde lancée. Reviens voir dans une minute.' : 'Une sauvegarde est déjà en cours.');
      setTimeout(load, 20000);
    } catch { setMsg('Impossible de lancer la sauvegarde.'); }
  };
  const download = async (key) => {
    try { const { data } = await api.get('/api/admin/db-backup/link', { params: { key } }); window.open(data.url, '_blank', 'noopener'); } catch { setMsg('Lien indisponible pour l’instant.'); }
  };
  const last = d?.runs?.find((r) => r.finishedAt);
  return (
    <section className="mt-10">
      <h2 className="mb-1 text-xl font-black text-white">Sauvegarde de la base de données</h2>
      <p className="mb-4 text-sm text-gray-400">Chaque jour, tous les comptes, sorties, ventes et réglages sont exportés dans l'espace privé de sauvegarde. Les 14 derniers jours sont gardés. Ces fichiers contiennent des données privées : télécharge-les seulement sur un appareil à toi.</p>
      {d === null && <Loader className="h-6 w-6 animate-spin text-amber-400" />}
      {d === false && <p className="text-sm text-red-300">Impossible de charger l'état.</p>}
      {d && (
        <>
          <div className="mb-4 rounded-2xl border border-white/10 bg-white/5 p-4">
            {!d.configured ? <p className="text-sm text-red-300">Le stockage n'est pas configuré.</p> : last ? (
              <>
                <p className="font-bold text-white">{last.failed || last.error ? 'Dernière sauvegarde avec problème' : 'Dernière sauvegarde réussie'}</p>
                <p className="text-sm text-gray-300">{fmtDateTime(last.finishedAt)} · {last.tables} tables, {last.rows} lignes ({mb(last.bytes)})</p>
                {last.error && <p className="mt-1 text-xs text-red-300">{last.error}</p>}
              </>
            ) : <p className="text-sm text-gray-300">Aucune sauvegarde pour l'instant. La première part à l'heure pile qui suit.</p>}
          </div>
          <button type="button" onClick={run} disabled={d.running} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-black disabled:opacity-50">{d.running ? 'En cours…' : 'Sauvegarder la base maintenant'}</button>
          {msg && <p className="mt-2 text-sm text-gray-300">{msg}</p>}
          {d.files?.length > 0 && (
            <details className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <summary className="cursor-pointer text-sm font-semibold text-gray-200">Télécharger la sauvegarde du {d.latestDay} ({d.files.length} fichiers)</summary>
              <ul className="mt-2 space-y-1">
                {d.files.map((f) => (
                  <li key={f.key} className="flex items-center justify-between gap-3 text-xs text-gray-300">
                    <span className="truncate">{f.key.split('/').pop()} · {mb(f.size)}</span>
                    <button type="button" onClick={() => download(f.key)} className="flex-shrink-0 rounded-full bg-white/10 px-3 py-1 font-semibold text-white hover:bg-white/15">Télécharger</button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {d.runs.length > 0 && (
            <ul className="mt-4 space-y-1 text-xs text-gray-400">
              {d.runs.map((r) => <li key={r.id}>{fmtDateTime(r.startedAt)} — {r.finishedAt ? `${r.tables} tables, ${r.failed} échecs` : 'en cours'}</li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
};

export default AdminBackup;
