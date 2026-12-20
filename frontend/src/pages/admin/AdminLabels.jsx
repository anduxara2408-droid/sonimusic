import React, { useEffect, useState } from 'react';
import { Building2, ShieldCheck } from 'lucide-react';
import api from '../../lib/api';
import LabelVerifications from './LabelVerifications';

// Administration : vérification des labels et taux de conversion indicatifs.
const AdminLabels = () => {
  const [labels, setLabels] = useState(null);
  const [rates, setRates] = useState(null);
  const [msg, setMsg] = useState('');

  const load = () => api.get('/api/admin/labels').then(({ data }) => setLabels(data)).catch(() => setLabels([]));
  useEffect(() => {
    load();
    api.get('/api/settings/currency').then(({ data }) => setRates(Object.fromEntries(Object.entries(data.rates).map(([k, v]) => [k, String(v)])))).catch(() => {});
  }, []);

  const verify = async (l, verified) => {
    if (!window.confirm(verified ? `Marquer le label « ${l.labelName || l.name} » comme vérifié (sans demande de documents) ? Cela ne donne pas la certification.` : `Retirer la vérification de « ${l.labelName || l.name} » ?`)) return;
    await api.post(`/api/admin/labels/${l.id}/verify`, { verified }).catch(() => {});
    load();
  };

  const saveRates = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      const payload = Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, Number(String(v).replace(',', '.'))]));
      await api.put('/api/admin/settings/currency', { rates: payload });
      setMsg('Taux enregistrés.');
    } catch (err) {
      setMsg(err.response?.data?.error || 'Enregistrement impossible');
    }
  };

  return (
    <div className="space-y-8">
      <LabelVerifications />
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white"><Building2 className="h-6 w-6 text-amber-400" /> Labels</h1>
        <p className="mt-1 text-sm text-gray-400">Tous les labels inscrits. Normalement, un label est vérifié via sa demande ci-dessus (pièce d’identité et photo du visage). « Identité vérifiée » n’est pas la certification : le badge bleu de certification se demande à part (essai ou abonnement). Seuls les labels vérifiés peuvent inviter des artistes.</p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase text-gray-400">
              <tr><th className="p-3">Label</th><th className="p-3">Contact</th><th className="p-3">Pays</th><th className="p-3">Artistes</th><th className="p-3">Inscrit</th><th className="p-3">Statut</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {labels === null && <tr><td colSpan={6} className="p-4 text-gray-500">Chargement…</td></tr>}
              {labels?.length === 0 && <tr><td colSpan={6} className="p-4 text-gray-500">Aucun label inscrit.</td></tr>}
              {labels?.map((l) => (
                <tr key={l.id} className="text-gray-200">
                  <td className="p-3 font-semibold"><a href={`/label/${l.id}`} className="hover:text-amber-400">{l.labelName || l.name}</a></td>
                  <td className="p-3 text-xs">{l.name}<br /><span className="break-all text-gray-500">{l.email}</span></td>
                  <td className="p-3">{l.country || '—'}</td>
                  <td className="p-3">{l.artists}</td>
                  <td className="p-3 text-xs">{new Date(l.createdAt).toLocaleDateString('fr-FR')}</td>
                  <td className="p-3">
                    {l.labelVerified ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300"><ShieldCheck className="h-3.5 w-3.5" /> Identité vérifiée</span>
                        <button onClick={() => verify(l, false)} className="text-xs text-gray-500 underline hover:text-red-300">Retirer</button>
                      </div>
                    ) : (
                      <button onClick={() => verify(l, true)} className="rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-black hover:bg-amber-400">Marquer comme vérifié</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={saveRates} className="max-w-xl rounded-xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="text-lg font-bold text-white">Taux de conversion indicatifs</h2>
        <p className="mt-1 text-xs text-gray-400">Les prix sont fixés et payés en MRU. Ces taux servent seulement à afficher un équivalent en euros, dollars et francs CFA. Valeur de 1 MRU :</p>
        {rates ? (
          <div className="mt-4 grid grid-cols-3 gap-3">
            {Object.keys(rates).map((k) => (
              <label key={k} className="text-xs text-gray-400">{k === 'XOF' ? 'FCFA (XOF)' : k}
                <input value={rates[k]} onChange={(e) => setRates((r) => ({ ...r, [k]: e.target.value }))} inputMode="decimal"
                  className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </label>
            ))}
          </div>
        ) : <p className="mt-4 text-sm text-gray-500">Chargement…</p>}
        {msg && <p className="mt-3 text-sm text-amber-300">{msg}</p>}
        <button type="submit" disabled={!rates} className="mt-4 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">Enregistrer</button>
      </form>
    </div>
  );
};

export default AdminLabels;
