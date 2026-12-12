import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import useSeo from '../lib/useSeo';
import { trackTool } from '../lib/api';
import { WHATSAPP_CHANNEL } from '../lib/brand';

// Classés par ordre d'importance. Seulement ce qui marche aujourd'hui, ou ce qui est vraiment prévu.
const AVAILABLE = [
  { t: 'Paiements mobiles', d: 'Bankily, Masrvi et Wave pour les achats, précommandes et pourboires. Les artistes demandent leurs versements dès 500 MRU.' },
  { t: 'Chaîne WhatsApp SONIMUSIC', d: 'Reçois les nouveautés directement sur WhatsApp.', action: { label: 'Rejoindre', href: WHATSAPP_CHANNEL, track: 'wa_channel' } },
  { t: 'Partage en un clic', d: 'Chaque titre, sortie et profil a un bouton de partage (WhatsApp, Facebook, X) avec un joli aperçu.' },
  { t: 'Paroles qui défilent', d: 'Les artistes ajoutent leurs paroles et les synchronisent avec la voix. Elles s’affichent dans le lecteur plein écran.' },
  { t: 'Écouter ailleurs', d: 'Les artistes et labels ajoutent leurs liens Spotify, Deezer, Audiomack et Boomplay sur leur profil.', action: { label: 'Mon profil', to: '/settings' } },
  { t: 'Écouter sans connexion', d: 'Garde un titre gratuit sur ton téléphone pour l’écouter sans réseau.' },
  { t: 'Newsletter du vendredi', d: 'Un e-mail chaque vendredi avec les nouveautés. Elle se désactive dans les paramètres.' },
  { t: 'Rappel de sortie', d: 'Sur une précommande, ajoute la date de sortie à Google Calendar ou à ton calendrier.' },
];

const COMING = [
  { t: 'Application Android', d: 'SONIMUSIC dans le Play Store, comme une vraie application.' },
  { t: 'Lives et réunions avec les fans', d: 'Gratuit, avec Jitsi Meet : pas de compte ni de frais.' },
  { t: 'Lien unique de sortie', d: 'Une seule page à partager qui regroupe SONIMUSIC, Spotify, Deezer et WhatsApp pour une sortie.' },
  { t: 'Code QR du profil et des titres', d: 'Pour les affiches, les concerts et les cartes de visite.' },
  { t: 'Billetterie de concerts', d: 'Vendre des billets, payés avec Bankily, Masrvi ou Wave.' },
];

const Row = ({ n, item, soon }) => {
  const a = item.action;
  const btn = 'flex-shrink-0 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-black hover:bg-amber-400';
  return (
    <li className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3">
      <span className={`mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ${soon ? 'bg-sky-500/20 text-sky-300' : 'bg-amber-500/20 text-amber-300'}`}>{n}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-white">{item.t}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-gray-300">{item.d}</p>
      </div>
      {a?.href && <a href={a.href} target="_blank" rel="noopener noreferrer" onClick={() => a.track && trackTool(a.track)} className={btn}>{a.label}</a>}
      {a?.to && <Link to={a.to} className={btn}>{a.label}</Link>}
    </li>
  );
};

const Tools = () => {
  const [tab, setTab] = useState('now');
  useEffect(() => { trackTool('tools_page'); }, []);
  useSeo('Outils et intégrations', 'Les outils SONIMUSIC : paiements mobiles, chaîne WhatsApp, partage, paroles, écoute hors connexion.');
  const list = tab === 'now' ? AVAILABLE : COMING;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <h1 className="flex items-center gap-2 text-2xl font-black text-white"><Wrench className="h-6 w-6 text-amber-400" /> Outils et intégrations</h1>
      <p className="mt-1 text-sm text-gray-400">Du plus important au moins important.</p>

      <div className="mt-4 grid grid-cols-2 rounded-full bg-white/10 p-1 text-sm font-semibold" role="tablist">
        {[['now', `Disponibles (${AVAILABLE.length})`], ['soon', `À venir (${COMING.length})`]].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`rounded-full px-3 py-2 transition ${tab === k ? 'bg-white text-black' : 'text-gray-200'}`}>{l}</button>
        ))}
      </div>

      <ol className="mt-4 space-y-2">
        {list.map((it, i) => <Row key={it.t} n={i + 1} item={it} soon={tab === 'soon'} />)}
      </ol>
      <p className="mt-6 text-center text-sm text-gray-400">Une idée d’outil ? Écris-nous depuis <Link to="/contact" className="text-amber-400 hover:underline">la page contact</Link>.</p>
    </div>
  );
};

export default Tools;
