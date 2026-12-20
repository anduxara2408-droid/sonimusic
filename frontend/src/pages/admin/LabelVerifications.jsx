import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Loader, ShieldCheck, XCircle } from 'lucide-react';
import api from '../../lib/api';
import { Tabs, fmtDateTime, inputCls } from './ui';

// File de vérification : pièce d'identité + photo du visage.
// Les liens vers les photos expirent après 5 minutes ; les fichiers sont conservés (consultation et téléchargement) pour corriger d'éventuels problèmes.
const LabelVerifications = () => {
  const [status, setStatus] = useState('PENDING');
  const [rows, setRows] = useState(null);
  const [reason, setReason] = useState({});
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    setRows(null);
    api.get('/api/admin/label-verifications', { params: { status } }).then(({ data }) => setRows(data)).catch(() => setRows([]));
  }, [status]);
  useEffect(() => { load(); }, [load]);

  const decide = async (v, approve) => {
    setMsg('');
    if (approve && !window.confirm(`Valider « ${v.labelName} » ? Vérifie que le visage et le nom sont identiques à la pièce.`)) return;
    try {
      await api.post(`/api/admin/label-verifications/${v.id}/decide`, { approve, reason: reason[v.id] || '' });
      setMsg(approve ? 'Identité validée. Documents conservés.' : 'Demande refusée. La personne a été prévenue.');
      load();
    } catch (e) {
      setMsg(e.response?.data?.error || 'Action impossible');
    }
  };

  return (
    <section className="mb-10">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-white"><ShieldCheck className="h-5 w-5 text-amber-400" /> Demandes de vérification</h2>
      <p className="mb-4 text-sm text-gray-400">
        À vérifier : le nom légal est identique à celui de la pièce, et le visage de la photo est le même que sur la pièce d’identité. Sinon, refuse avec un motif.
        Les documents sont conservés dans un espace privé. Les liens s’ouvrent pendant 5 minutes : recharge la page si besoin. Tu peux les télécharger pour les garder.
      </p>
      <Tabs items={[['PENDING', 'À traiter'], ['APPROVED', 'Validées'], ['REJECTED', 'Refusées']]} value={status} onChange={setStatus} />
      {msg && <p className="mb-3 text-sm text-amber-300">{msg}</p>}
      {!rows ? <Loader className="h-6 w-6 animate-spin text-amber-400" /> : rows.length === 0 ? <p className="text-sm text-gray-500">Aucune demande.</p> : (
        <div className="space-y-4">
          {rows.map((v) => (
            <div key={v.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 max-w-full">
                  <p className="font-bold text-white">{v.labelName} <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-gray-300">{v.role || 'LABEL'}</span></p>
                  <p className="break-words text-xs text-gray-400">{v.email} · {v.country || 'pays non indiqué'} · compte créé le {fmtDateTime(v.accountCreatedAt)}</p>
                  <p className="mt-1 text-sm text-gray-300">Responsable : <b>{v.ownerName}</b> · {v.idType}</p>
                  <p className="text-xs text-gray-500">Envoyé le {fmtDateTime(v.submittedAt)}{v.decidedAt ? ` · décidé le ${fmtDateTime(v.decidedAt)}` : ''}</p>
                  {v.reason && <p className="mt-1 text-xs text-red-300">Motif : {v.reason}</p>}
                </div>
              </div>
              {(v.idUrl || v.selfieUrl) && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[['Pièce d’identité', v.idUrl, v.idDownloadUrl], ['Photo du visage', v.selfieUrl, v.selfieDownloadUrl]].map(([t, url, dl]) => (
                    <figure key={t}>
                      <figcaption className="mb-1 text-xs text-gray-400">{t}</figcaption>
                      {url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={t} className="max-h-80 w-full rounded-xl bg-black object-contain" referrerPolicy="no-referrer" /></a>
                        : <p className="rounded-xl bg-black/40 p-6 text-center text-xs text-gray-500">Indisponible</p>}
                      {dl && <a href={dl} className="mt-1 inline-block text-xs font-semibold text-amber-400 hover:underline">Télécharger</a>}
                    </figure>
                  ))}
                </div>
              )}
              {v.status === 'PENDING' && (
                <>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button onClick={() => decide(v, true)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-black hover:bg-emerald-400"><BadgeCheck className="h-4 w-4" /> {v.role && v.role !== 'LABEL' ? 'Valider l’identité' : 'Valider le label'}</button>
                    <input value={reason[v.id] || ''} onChange={(e) => setReason((r) => ({ ...r, [v.id]: e.target.value }))} placeholder="Motif du refus (envoyé au label)" className={`${inputCls} min-w-[220px] flex-1`} />
                    <button disabled={(reason[v.id] || '').trim().length < 5} onClick={() => decide(v, false)} className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/80 px-4 py-2 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-40"><XCircle className="h-4 w-4" /> Refuser</button>
                  </div>
                </>
              )}
              {v.status !== 'PENDING' && v.filesDeleted && <p className="mt-2 text-xs text-gray-500">Documents effacés (ancienne règle).</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default LabelVerifications;
