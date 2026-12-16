import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';

// Charte des labels : ce qu'un label doit faire pour ses artistes, et ce qui est interdit.
// Affichée dans l'espace label, à la vérification, aux artistes invités et dans les règles.
export const LABEL_DUTIES = [
  ['Un contrat écrit et clair', 'Avant toute collaboration, l’artiste reçoit un contrat écrit qui précise la durée, les titres concernés et le partage des revenus. Il a le temps de le lire et de demander conseil.'],
  ['Un partage des revenus transparent', 'Le label indique à l’artiste le pourcentage qu’il garde. Sur DANBE MUSIC, la part artiste de chaque vente est de 60 % du net : un label ne peut pas la réduire sans l’accord écrit de l’artiste.'],
  ['Payer à temps et rendre des comptes', 'Le label reverse à l’artiste sa part dans les délais prévus au contrat et lui montre ses chiffres (écoutes, ventes) quand il le demande. Les statistiques de l’espace label sont faites pour ça.'],
  ['Publier seulement avec l’accord de l’artiste', 'Aucun titre n’est publié, modifié, mis en vente ou retiré sans l’accord de l’artiste. Les droits d’auteur restent ceux de l’artiste et des auteurs.'],
  ['Accompagner vraiment', 'Production, mixage, visuels, promotion, concerts, réseaux sociaux : le label aide l’artiste à progresser, et ne se contente pas d’encaisser.'],
  ['Respecter et protéger', 'Pas de pression, de menace ou d’humiliation. Le label protège l’image de l’artiste et ses données personnelles.'],
  ['Laisser partir', 'L’artiste peut quitter le label sur DANBE MUSIC à tout moment depuis son espace. Les engagements signés hors du site restent régis par le contrat.'],
];

export const LABEL_FORBIDDEN = [
  'Confisquer les comptes, mots de passe ou droits d’un artiste',
  'Publier la musique d’un artiste sans son accord ou sous un autre nom',
  'Gonfler les écoutes ou les ventes (faux comptes, robots)',
  'Demander de l’argent à un artiste pour être publié sur DANBE MUSIC (la publication est gratuite)',
  'Signer un mineur sans l’accord écrit de ses parents',
];

const LabelCharter = ({ compact = false, title = 'Charte des labels DANBE MUSIC' }) => (
  <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
    <h2 className="text-lg font-bold text-white">{title}</h2>
    <p className="mt-1 text-sm text-gray-400">Ce qu’un label doit faire pour ses artistes. Un label qui ne respecte pas cette charte perd son badge vérifié, et son compte peut être suspendu.</p>
    <ul className="mt-4 space-y-3">
      {LABEL_DUTIES.map(([t, d]) => (
        <li key={t} className="flex gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-400" />
          <div><p className="text-sm font-semibold text-white">{t}</p>{!compact && <p className="text-sm text-gray-400">{d}</p>}</div>
        </li>
      ))}
    </ul>
    <p className="mt-5 text-sm font-semibold text-white">Interdit</p>
    <ul className="mt-2 space-y-2">
      {LABEL_FORBIDDEN.map((t) => (
        <li key={t} className="flex gap-3 text-sm text-gray-300"><XCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" />{t}</li>
      ))}
    </ul>
    <p className="mt-4 text-xs text-gray-500">Un artiste qui rencontre un problème avec son label peut le signaler au service client (catégorie « Compte »). Chaque signalement est examiné.</p>
  </section>
);

export default LabelCharter;
