import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MessageCircle, PlayCircle } from 'lucide-react';

// Partenaires affichés dans la bannière d'accueil (voir Hero.jsx) et dans le défilé.

// Contacts publics de Xara-Motion-Label (fournis par le label).
export const XML_CONTACT = {
  whatsapp: '22249037697',
  whatsappDisplay: '+222 49 03 76 97',
  email: 'monetisationsservices2408@gmail.com',
};

export const PARTNERS = [
  {
    id: 'andu-xara',
    name: 'ANDU-XARA',
    kind: 'Marque partenaire · depuis 2020',
    slogan: 'Connais-toi toi-même.',
    text: 'Depuis 2020, Andu-Xara habille celles et ceux qui portent fièrement leur culture. Des pièces fortes, pensées comme un manifeste : savoir d’où l’on vient pour savoir où l’on va. Plus qu’une marque, un état d’esprit.',
    chips: ['Mode', 'Culture', 'Identité', 'Depuis 2020'],
    href: 'https://andu-xara.com',
    accent: 'from-orange-500 to-amber-400',
    ring: 'ring-orange-500/40',
    actions: [
      { label: 'Acheter sur andu-xara.com', href: 'https://andu-xara.com', primary: true },
      { label: 'Découvrir la marque', href: 'https://andu-xara.com' },
    ],
  },
  {
    id: 'micro100filtre',
    name: 'MICRO100FILTRE',
    kind: 'Média partenaire · émission « Sans Filtre »',
    slogan: 'On parle, on échange, on partage… sans filtre !',
    text: 'L’émission qui reçoit artistes, entrepreneurs, personnalités et acteurs du changement pour des conversations vraies, sans détour. Culture, musique, entrepreneuriat et société : les voix qui font bouger l’Afrique de l’Ouest.',
    chips: ['Culture', 'Musique', 'Entrepreneuriat', 'Société'],
    href: 'https://www.youtube.com/@micro100filtre',
    accent: 'from-red-500 to-violet-500',
    ring: 'ring-red-500/40',
    actions: [
      { label: 'S’abonner sur YouTube', href: 'https://www.youtube.com/@micro100filtre?sub_confirmation=1', primary: true, youtube: true },
      { label: 'Regarder les émissions', href: 'https://www.youtube.com/@micro100filtre/videos' },
    ],
  },
  {
    id: 'xara-motion-label',
    name: 'XARA-MOTION-LABEL',
    kind: 'Label partenaire · depuis le 20 juillet 2026',
    slogan: 'Votre musique, notre engagement.',
    text: 'Distribution, monétisation et accompagnement : Xara-Motion-Label fait rayonner plus de 10 artistes soninkés, pular et wolof. Communication, sorties sur Spotify, Apple Music, YouTube Music, Deezer, Boomplay, Audiomack, TikTok et bien d’autres.',
    stats: [['10+', 'artistes soninké, pular et wolof'], ['10+', 'chaînes monétisées en 2026'], ['10+', 'chaînes certifiées sur YouTube']],
    chips: ['Distribution', 'Monétisation', 'Accompagnement'],
    href: '/xara-motion-label',
    internal: true,
    accent: 'from-rose-700 to-amber-200',
    ring: 'ring-rose-600/40',
    actions: [
      { label: 'Adhérer au label', to: '/xara-motion-label#adherer', primary: true },
      { label: 'WhatsApp', href: 'https://wa.me/22249037697?text=' + encodeURIComponent('Bonjour Xara-Motion-Label, je vous contacte depuis DANBE MUSIC.'), whatsapp: true },
    ],
  },
];

export const poster = (id) => ({
  srcSet: `/partners/${id}-800.webp 800w, /partners/${id}-1600.webp 1600w`,
  fallback: `/partners/${id}-1200.jpg`,
});

export const Action = ({ a }) => {
  const cls = a.primary
    ? 'inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black shadow-lg shadow-black/30 transition hover:scale-[1.03] hover:bg-amber-300'
    : 'inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-white/50 hover:bg-white/5';
  const inner = <>{a.youtube && <PlayCircle className="h-4 w-4 text-red-600" />}{a.whatsapp && <MessageCircle className="h-4 w-4 text-[#25d366]" />}{a.label}<ChevronRight className="h-4 w-4" /></>;
  return a.to
    ? <Link to={a.to} className={cls}>{inner}</Link>
    : <a href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>;
};
