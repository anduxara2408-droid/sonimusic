import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SITE = 'https://sonimusic.online';
const DEFAULT_TITLE = 'DANBE MUSIC - La plateforme qui valorise les artistes africains';
const DEFAULT_DESC = 'DANBE MUSIC est une plateforme musicale dédiée aux artistes africains. Écoutez, découvrez et partagez la musique africaine.';

// Titre et description propres à chaque page publique (Google les affiche dans ses résultats).
const PAGES = {
  '/': [DEFAULT_TITLE, DEFAULT_DESC],
  '/discover': ['Découvrir de nouveaux titres hip-hop et rap africains | DANBE MUSIC', 'Écoute les dernières sorties et les artistes à suivre : rap, hip-hop et musiques d’Afrique de l’Ouest, en Soninké, Hassaniya, Pulaar, Wolof et français.'],
  '/top': ['Classement des titres les plus écoutés | DANBE MUSIC', 'Les titres rap et hip-hop les plus écoutés du moment sur DANBE MUSIC.'],
  '/radio': ['Radio DANBE MUSIC 24h/24 : rap et hip-hop africain en direct', 'Écoute la radio DANBE MUSIC en direct, jour et nuit : les titres gratuits des artistes de la plateforme, sans interruption.'],
  '/beats': ['Beats et instrumentaux à acheter ou à écouter | DANBE MUSIC', 'Trouve des beats et instrumentaux de beatmakers africains pour ton prochain son.'],
  '/boutique': ['Boutique : achète la musique des artistes | DANBE MUSIC', 'Achète directement les titres et projets de tes artistes préférés, payables par Bankily, Masrvi ou Wave.'],
  '/albums': ['Albums, EP et mixtapes | DANBE MUSIC', 'Parcours les albums, EP et mixtapes publiés par les artistes et labels de DANBE MUSIC.'],
  '/artists': ['Artistes et labels de DANBE MUSIC', 'Découvre les artistes, beatmakers et labels de la scène hip-hop et rap d’Afrique de l’Ouest.'],
  '/actualites': ['Actualités DANBE MUSIC', 'Les nouveautés de la plateforme et de la scène musicale africaine.'],
  '/about': ['À propos de DANBE MUSIC', 'DANBE MUSIC valorise les artistes africains : écoute, vente, radio et outils pour les créateurs.'],
  '/artistes-labels': ['Artistes et labels : publier sur DANBE MUSIC', 'Publie ta musique, vends-la et fais-toi connaître. Inscription et publication gratuites.'],
  '/rejoindre': ['Rejoindre DANBE MUSIC : artistes, beatmakers et labels', 'Publie ta musique gratuitement, touche 60 % de chaque vente et passe à la radio DANBE MUSIC.'],
  '/contact': ['Contact et service client | DANBE MUSIC', 'Une question, un paiement ou une réclamation ? Écris au service client de DANBE MUSIC.'],
};
const PRIVATE = /^\/(admin|dashboard|settings|messages|library|paiement|certification|parrainage|studio|login|register|call)(\/|$)/;

const setMeta = (name, content) => {
  let el = document.head.querySelector(`meta[name="${name}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute('name', name); document.head.appendChild(el); }
  el.setAttribute('content', content);
};

// Met à jour titre, description et adresse canonique à chaque changement de page.
const SeoManager = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
    const [title, desc] = PAGES[path] || [DEFAULT_TITLE, DEFAULT_DESC];
    document.title = title;
    setMeta('description', desc);
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.setAttribute('rel', 'canonical'); document.head.appendChild(link); }
    link.setAttribute('href', path === '/' ? SITE : `${SITE}${path}`);
    setMeta('robots', PRIVATE.test(path) ? 'noindex, nofollow' : 'index, follow');
  }, [pathname]);
  return null;
};

export default SeoManager;
