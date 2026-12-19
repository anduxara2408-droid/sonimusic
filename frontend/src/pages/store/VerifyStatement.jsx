import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BadgeCheck, Loader, ShieldAlert, Search } from 'lucide-react';
import api from '../../lib/api';

const KIND = { purchases: 'Relevé des achats', earnings: 'Relevé des gains' };

// Page publique : confirme qu'un relevé PDF a bien été produit par DANBE MUSIC. Aucune donnée privée n'est montrée.
const VerifyStatement = () => {
  const [params, setParams] = useSearchParams();
  const [code, setCode] = useState((params.get('code') || '').toUpperCase());
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const check = async (c) => {
    const v = String(c || '').trim().toUpperCase();
    if (!v) return;
    setBusy(true); setErr(''); setRes(null);
    try {
      const { data } = await api.get('/api/statements/verify', { params: { code: v } });
      setRes(data); setParams({ code: v }, { replace: true });
    } catch (e) {
      setErr(e.response?.data?.error || (e.response ? 'Vérification impossible pour le moment.' : 'Le serveur se réveille. Réessaie dans quelques secondes.'));
    } finally { setBusy(false); }
  };
  useEffect(() => { if (params.get('code')) check(params.get('code')); /* eslint-disable-next-line */ }, []);

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8">
      <h1 className="flex items-center gap-2 text-2xl font-black text-white"><BadgeCheck className="h-6 w-6 text-amber-400" /> Vérifier un relevé</h1>
      <p className="mt-2 text-sm text-gray-400">Chaque relevé PDF de DANBE MUSIC a un numéro unique, écrit en haut du document (par exemple RLV-20261219-ABCD2345). Saisis-le ici pour confirmer que le relevé est authentique.</p>
      <form onSubmit={(e) => { e.preventDefault(); check(code); }} className="mt-5 flex gap-2">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="RLV-AAAAMMJJ-XXXXXXXX" autoCapitalize="characters" spellCheck="false" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-amber-500" />
        <button disabled={busy || !code.trim()} className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">
          {busy ? <Loader className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Vérifier
        </button>
      </form>
      {err && <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{err}</p>}
      {res?.valid === false && (
        <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-4">
          <p className="flex items-center gap-2 font-bold text-red-200"><ShieldAlert className="h-5 w-5" /> Numéro inconnu</p>
          <p className="mt-1 text-sm text-gray-300">Ce numéro n’existe pas chez DANBE MUSIC. Vérifie que tu l’as bien recopié. S’il est exact, le document n’a pas été produit par notre site : ne lui fais pas confiance.</p>
        </div>
      )}
      {res?.valid && (
        <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <p className="flex items-center gap-2 font-bold text-emerald-200"><BadgeCheck className="h-5 w-5" /> Relevé authentique</p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-gray-400">Type</dt><dd className="text-right text-white">{KIND[res.kind] || res.kind}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-gray-400">Produit le</dt><dd className="text-right text-white">{new Date(res.generatedAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'medium' })}</dd></div>
            {res.holder && <div className="flex justify-between gap-3"><dt className="text-gray-400">Titulaire</dt><dd className="text-right text-white">{res.holder}</dd></div>}
            {(res.figures || []).map(([l, v]) => <div key={l} className="flex justify-between gap-3"><dt className="text-gray-400">{l}</dt><dd className="text-right font-semibold text-white">{v}</dd></div>)}
            {res.lines != null && <div className="flex justify-between gap-3"><dt className="text-gray-400">Lignes</dt><dd className="text-right text-white">{res.lines}</dd></div>}
          </dl>
          <p className="mt-3 text-xs text-gray-400">Compare ces chiffres et cette empreinte avec ceux écrits dans le PDF (les totaux et la dernière page). S’ils sont identiques, le document est celui que notre serveur a produit.</p>
          <p className="mt-1 break-all rounded-lg bg-black/40 p-2 font-mono text-[11px] text-gray-200">{res.hash}</p>
        </div>
      )}
      <p className="mt-6 text-xs text-gray-500">Un relevé montre les opérations enregistrées sur DANBE MUSIC à la date indiquée. Il ne remplace ni un contrat ni une facture légale.</p>
    </div>
  );
};

export default VerifyStatement;
