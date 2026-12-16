import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Share2 } from 'lucide-react';
import api from '../lib/api';

const Referral = () => {
  const [d, setD] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { api.get('/api/referral/me').then(({ data }) => setD(data)).catch(() => setD({ error: true })); }, []);

  if (!d) return <div className="mx-auto max-w-2xl px-4 py-10"><div className="h-64 animate-pulse rounded-3xl bg-white/5" /></div>;
  if (d.error || !d.eligible) {
    return <div className="mx-auto max-w-2xl px-4 py-10 text-center text-gray-300">Le parrainage est réservé aux artistes, labels et beatmakers. <Link to="/settings" className="font-semibold text-amber-400">Mon profil</Link></div>;
  }
  const msg = `Rejoins-moi sur DANBE MUSIC pour publier ta musique gratuitement : ${d.link}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(d.link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt('Copie ce lien :', d.link); }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <div className="text-center">
        <Share2 className="mx-auto h-12 w-12 text-amber-400" />
        <h1 className="mt-3 text-3xl font-black text-white">Parrainage</h1>
        <p className="mt-2 text-sm text-gray-300">Invite un artiste. Quand il publie sa première sortie, tu gagnes <b className="text-white">{d.daysPerReward} jours de certification</b> gratuits.</p>
      </div>

      <section className="mt-8 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-5">
        <p className="text-sm font-semibold text-white">Ton lien personnel</p>
        <p className="mt-2 break-all rounded-xl bg-black/40 p-3 text-sm text-amber-200">{d.link}</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button onClick={copy} className="flex-1 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400">{copied ? 'Lien copié ✓' : 'Copier le lien'}</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="flex-1 rounded-full bg-emerald-500 px-5 py-2.5 text-center text-sm font-bold text-black hover:bg-emerald-400">Envoyer sur WhatsApp</a>
        </div>
      </section>

      <section className="mt-4 grid grid-cols-3 gap-3 text-center">
        {[[d.invited, 'Inscrits'], [d.rewarded, 'Récompenses'], [d.daysEarned, 'Jours gagnés']].map(([n, l]) => (
          <div key={l} className="rounded-2xl border border-white/10 bg-white/5 p-4"><p className="text-2xl font-black text-white">{n}</p><p className="text-xs text-gray-400">{l}</p></div>
        ))}
      </section>

      <section className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-5">
        <h2 className="font-bold text-white">Comment ça marche</h2>
        <ul className="mt-3 space-y-2 text-sm text-gray-300">
          {['Ton ami s’inscrit avec ton lien (compte artiste, label ou beatmaker).', 'Il publie sa première sortie et elle est validée.', `Tu reçois automatiquement ${d.daysPerReward} jours de certification, ajoutés à la suite des tiens.`, `Maximum ${d.cap} récompenses par personne. Une seule récompense par invité.`].map((t) => (
            <li key={t} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-400" />{t}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-gray-500">Le badge bleu s’affiche seulement si ton identité est validée. <Link to="/certification" className="text-amber-400">Voir ma certification</Link></p>
      </section>
    </div>
  );
};

export default Referral;
