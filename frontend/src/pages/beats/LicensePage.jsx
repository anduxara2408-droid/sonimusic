import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Save } from 'lucide-react';
import api from '../../lib/api';
import { mru } from '../../components/beats/BeatCard';

// Contrat de licence (imprimable / enregistrable en PDF depuis le navigateur).
export default function LicensePage() {
  const { number } = useParams();
  const [l, setL] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get(`/api/beats/licenses/${number}`).then(({ data }) => setL(data)).catch(() => setError('Licence introuvable.')); }, [number]);
  if (error) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-gray-300">{error} <Link to="/achats" className="text-amber-400 hover:underline">Mes achats</Link></div>;
  if (!l) return <div className="mx-auto max-w-3xl px-4 py-10"><div className="h-64 animate-pulse rounded-2xl bg-white/5" /></div>;
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link to="/achats" className="text-sm text-gray-400 hover:text-white">← Mes achats</Link>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400"><Save className="h-4 w-4" /> Imprimer / PDF</button>
      </div>
      <article className="rounded-2xl bg-white p-6 text-gray-900 sm:p-10 print:rounded-none print:p-0">
        <p className="text-xs font-bold uppercase tracking-widest text-gray-500">DANBE MUSIC · Contrat de licence de beat</p>
        <h1 className="mt-1 text-2xl font-black">Licence {l.tierName}</h1>
        <p className="text-sm text-gray-600">N° {l.number} · {new Date(l.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <dl className="mt-6 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-gray-500">Beat</dt><dd className="font-semibold">{l.beat.title}{l.beat.bpm ? ` · ${l.beat.bpm} BPM` : ''}{l.beat.key ? ` · ${l.beat.key}` : ''}</dd></div>
          <div><dt className="text-xs text-gray-500">Prix</dt><dd className="font-semibold">{Number(l.price) ? mru(l.price) : 'Gratuit'}</dd></div>
          <div><dt className="text-xs text-gray-500">Concédant (beatmaker)</dt><dd className="font-semibold">{l.beatmaker.name}</dd></div>
          <div><dt className="text-xs text-gray-500">Licencié (acheteur)</dt><dd className="font-semibold">{l.buyer.name}</dd></div>
          <div><dt className="text-xs text-gray-500">Commande</dt><dd className="font-semibold">{l.orderRef}</dd></div>
          <div><dt className="text-xs text-gray-500">Exclusivité</dt><dd className="font-semibold">{l.exclusive ? 'Exclusive' : 'Non exclusive'}</dd></div>
        </dl>
        <h2 className="mt-6 font-bold">Droits accordés</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{l.terms.map((x) => <li key={x}>{x}</li>)}</ul>
        <h2 className="mt-6 font-bold">Conditions générales</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{l.common.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="mt-8 border-t border-gray-200 pt-4 text-xs text-gray-500">Ce contrat est généré par DANBE MUSIC à la validation du paiement. Il lie le beatmaker et l’acheteur ; DANBE MUSIC fournit la plateforme et conserve la preuve de l’achat.</p>
      </article>
    </div>
  );
}
