import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import useSeo from '../lib/useSeo';
import { useAuth } from '../context/AuthContext';
import { trackTool } from '../lib/api';
import { WHATSAPP_CHANNEL } from '../lib/brand';

const CREATORS = ['ARTIST', 'LABEL', 'BEATMAKER'];

// Chaque outil : prêt à l'emploi (onglet « Disponibles ») ou prévu (onglet « À venir »).
const READY = [
  { t: 'Rédacteur pour artistes (IA)', d: 'Discute pour écrire ta biographie, tes textes de promotion, et trouver des idées de titres.', to: '/outils/redacteur', label: 'Ouvrir', creators: true },
  { t: 'Créateur d’affiches', d: 'Compose l’affiche de ta sortie avec ta pochette, puis partage-la sur WhatsApp, Facebook ou TikTok.', to: '/outils/affiche', label: 'Ouvrir', creators: true },
  { t: 'Assistant DANBE MUSIC (IA)', d: 'Pose tes questions sur la publication, les paiements ou le fonctionnement du site.', ask: true, label: 'Poser une question' },
  { t: 'Chaîne WhatsApp DANBE MUSIC', d: 'Reçois les nouveautés et les annonces directement sur WhatsApp.', href: WHATSAPP_CHANNEL, label: 'S’abonner', track: 'wa_channel' },
];

const SOON = [
  { t: 'Billetterie de concerts', d: 'Vendre des billets payables avec Bankily, Masrvi ou Wave.' },
  { t: 'Application Android et iOS', d: 'DANBE MUSIC sur le Play Store et l’App Store.' },
];

const Row = ({ n, item, soon, role }) => {
  const btn = 'flex-shrink-0 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-black hover:bg-amber-400';
  const locked = item.creators && !CREATORS.includes(role);
  return (
    <li className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3">
      <span className={`mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ${soon ? 'bg-sky-500/20 text-sky-300' : 'bg-amber-500/20 text-amber-300'}`}>{n}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-white">{item.t}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-gray-300">{item.d}</p>
        {locked && <p className="mt-1 text-xs text-amber-300">Réservé aux artistes, beatmakers et labels.</p>}
      </div>
      {!soon && !locked && item.to && <Link to={item.to} className={btn}>{item.label}</Link>}
      {!soon && item.href && <a href={item.href} target="_blank" rel="noopener noreferrer" onClick={() => item.track && trackTool(item.track)} className={btn}>{item.label}</a>}
      {!soon && item.ask && (
        <button type="button" className={btn} onClick={() => window.dispatchEvent(new CustomEvent('assistant:ask', { detail: { text: 'Que peux-tu faire pour moi sur DANBE MUSIC ?' } }))}>{item.label}</button>
      )}
    </li>
  );
};

const Tools = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState('now');
  useEffect(() => { trackTool('tools_page'); }, []);
  useSeo('Outils et intégrations', 'Outils gratuits pour les artistes : rédacteur IA, créateur d’affiches, assistant et chaîne WhatsApp.');
  const list = tab === 'now' ? READY : SOON;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <h1 className="flex items-center gap-2 text-2xl font-black text-white"><Wrench className="h-6 w-6 text-amber-400" /> Outils et intégrations</h1>

      <div className="mt-4 grid grid-cols-2 rounded-full bg-white/10 p-1 text-sm font-semibold" role="tablist">
        {[['now', `Disponibles (${READY.length})`], ['soon', `À venir (${SOON.length})`]].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`rounded-full px-3 py-2 transition ${tab === k ? 'bg-white text-black' : 'text-gray-200'}`}>{l}</button>
        ))}
      </div>

      <ol className="mt-4 space-y-2">
        {list.map((it, i) => <Row key={it.t} n={i + 1} item={it} soon={tab === 'soon'} role={user?.role} />)}
      </ol>
      <p className="mt-6 text-center text-sm text-gray-400">Une idée d’outil ? Écris-nous depuis <Link to="/contact" className="text-amber-400 hover:underline">la page contact</Link>.</p>
    </div>
  );
};

export default Tools;
