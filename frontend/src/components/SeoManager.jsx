import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SITE = 'https://sonimusic.online';
const DEFAULT_TITLE = 'SONIMUSIC - La plateforme qui valorise les artistes africains';
const DEFAULT_DESC = 'SONIMUSIC est une plateforme musicale dédiée aux artistes africains. Écoutez, découvrez et partagez la musique africaine.';

// Titre et description propres à chaque page publique (Google les affiche dans ses résultats).
const PAGES = {
  '/': [DEFAULT_TITLE, DEFAULT_DESC],
  '/discover': ['Découvrir de nouveaux titres hip-hop et rap africains | SONIMUSIC', 'Écoute les dernières sorties et les artistes à suivre : rap, hip-hop et musiques d’Afrique de l’Ouest, en Soninké, Hassaniya, Pulaar, Wolof et français.'],
  '/top': ['Classement des titres les plus écoutés | SONIMUSIC', 'Les titres rap et hip-hop les plus écoutés du moment sur SONIMUSIC.'],
  '/radio': ['Radio SONIMUSIC 24h/24 : rap et hip-hop africain en direct', 'Écoute la radio SONIMUSIC en direct, jour et nuit : les titres gratuits des artistes de la plateforme, sans interruption.'],
  '/beats': ['Beats et instrumentaux à acheter ou à écouter | SONIMUSIC', 'Trouve des beats et instrumentaux de beatmakers africains pour ton prochain son.'],
  '/boutique': ['Boutique : achète la musique des artistes | SONIMUSIC', 'Achète directement les titres et projets de tes artistes préférés, payables par Bankily, Masrvi ou Wave.'],
  '/albums': ['Albums, EP et mixtapes | SONIMUSIC', 'Parcours les albums, EP et mixtapes publiés par les artistes et labels de SONIMUSIC.'],
  '/artists': ['Artistes et labels de SONIMUSIC', 'Découvre les artistes, beatmakers et labels de la scène hip-hop et rap d’Afrique de l’Ouest.'],
  '/actualites': ['Actualités SONIMUSIC', 'Les nouveautés de la plateforme et de la scène musicale africaine.'],
  '/about': ['À propos de SONIMUSIC', 'SONIMUSIC valorise les artistes africains : écoute, vente, radio et outils pour les créateurs.'],
  '/artistes-labels': ['Artistes et labels : publier sur SONIMUSIC', 'Publie ta musique, vends-la et fais-toi connaître. Inscription et publication gratuites.'],
  '/rejoindre': ['Rejoindre SONIMUSIC : artistes, beatmakers et labels', 'Publie ta musique gratuitement, touche 60 % de chaque vente et passe à la radio SONIMUSIC.'],
  '/contact': ['Contact et service client | SONIMUSIC', 'Une question, un paiement ou une réclamation ? Écris au service client de SONIMUSIC.'],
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
