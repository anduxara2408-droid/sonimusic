import React, { useEffect, useState } from 'react';
import api from '../../lib/api';

// Réglage du programme créateurs.
export default function AdminProgram() {
  const [c, setC] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { api.get('/api/admin/program').then(({ data }) => setC(data)).catch(() => {}); }, []);
  if (!c) return null;
  const save = async () => {
    try { const { data } = await api.put('/api/admin/program', c); setC(data); setMsg('Enregistré.'); } catch { setMsg('Enregistrement impossible.'); }
  };
  const num = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, '') }));
  const input = 'w-32 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';
  return (
    <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <h2 className="font-bold text-white">Programme créateurs</h2>
      <p className="text-xs text-gray-500">Seuils affichés aux créateurs dans « Ventes et revenus ». Mesure seulement : aucun versement automatique.</p>
      <div className="mt-3 flex flex-wrap items-end gap-4 text-sm text-gray-300">
        <label>Abonnés<input className={`${input} mt-1 block`} value={c.followers} onChange={num('followers')} inputMode="numeric" /></label>
        <label>Écoutes<input className={`${input} mt-1 block`} value={c.plays} onChange={num('plays')} inputMode="numeric" /></label>
        <label>Sur (jours)<input className={`${input} mt-1 block`} value={c.days} onChange={num('days')} inputMode="numeric" /></label>
        <label className="flex items-center gap-2 pb-2"><input type="checkbox" className="accent-amber-500" checked={c.enabled} onChange={(e) => setC((x) => ({ ...x, enabled: e.target.checked }))} /> Programme ouvert</label>
        <button type="button" onClick={save} className="rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400">Enregistrer</button>
        {msg && <span className="pb-2 text-xs">{msg}</span>}
      </div>
    </section>
  );
}
