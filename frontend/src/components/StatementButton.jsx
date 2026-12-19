import React, { useState } from 'react';
import { FileDown, Loader } from 'lucide-react';
import { downloadStatement } from '../lib/statement';

// Bouton « Télécharger le relevé (PDF) » : un message clair en cas d'erreur, jamais de blocage.
const StatementButton = ({ path, params, label = 'Télécharger le relevé (PDF)', className = '' }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const go = async () => {
    setBusy(true); setErr(''); setOk('');
    try { const n = await downloadStatement(path, params); setOk(`Relevé téléchargé : ${n}`); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className={className}>
      <button type="button" onClick={go} disabled={busy} className="inline-flex max-w-full items-center justify-center gap-2 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-60">
        {busy ? <Loader className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4 flex-shrink-0" />}<span className="truncate">{busy ? 'Préparation…' : label}</span>
      </button>
      {err && <p className="mt-2 text-xs text-red-300">{err}</p>}
      {ok && <p className="mt-2 break-words text-xs text-emerald-300">{ok}</p>}
    </div>
  );
};

export default StatementButton;
