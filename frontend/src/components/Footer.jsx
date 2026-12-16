import React, { useState } from 'react';
import InstallApp from './InstallApp';
import { Link } from 'react-router-dom';
import { MapPin, Mail, Monitor, Smartphone } from 'lucide-react';
import { ADDRESS, CONTACT_EMAIL, PHONES, telHref, WHATSAPP_CHANNEL } from '../lib/brand';
import SocialIcon from './social/SocialIcon';
import { openCookieSettings } from './CookieConsent';
import { isDesktopMode, setDesktopMode } from '../lib/desktopMode';
import DataSaverToggle from './DataSaverToggle';
import BrandSocials from './BrandSocials';

const columns = [
  {
    title: 'Découvrir',
    links: [
      { to: '/top', label: 'Classements' },
      { to: '/discover', label: 'Tous les titres' },
      { to: '/artists', label: 'Artistes' },
      { to: '/radio', label: 'Radio 24h/24' },
    ],
  },
  {
    title: 'DANBE MUSIC',
    links: [
      { to: '/about', label: 'À propos' },
      { to: '/actualites', label: 'Actualités' },
      { to: '/outils', label: 'Outils et intégrations' },
      { to: '/bienvenue', label: 'Revoir la présentation' },
      { to: '/artistes-labels', label: 'Artistes & labels' },
      { to: '/xara-motion-label', label: 'Xara-Motion-Label (partenaire)' },
      { to: '/contact', label: 'Service client & réclamations' },
    ],
  },
  {
    title: 'Informations légales',
    links: [
      { to: '/cgu', label: "Conditions d'utilisation" },
      { to: '/conditions-de-vente', label: 'Conditions de vente et remboursement' },
      { to: '/mentions', label: 'Mentions légales' },
      { to: '/confidentialite', label: 'Confidentialité' },
      { to: '/cookies', label: 'Politique cookies' },
    ],
  },
];

const Footer = () => {
  const [desktop, setDesktop] = useState(isDesktopMode());
  const toggleDesktop = () => {
    setDesktopMode(!desktop);
    setDesktop(!desktop);
  };

  return (
    <footer className="mt-16 border-t border-white/10 px-4 pb-8 pt-10 sm:px-6">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-1">
          <Link to="/" className="text-xl font-black tracking-tight text-white">DANBE <span className="text-amber-400">MUSIC</span></Link>
          <p className="mt-3 text-sm text-gray-400">Les prochaines tendances de la musique africaine sont d'abord sur DANBE MUSIC.</p>
          <address className="mt-4 space-y-1.5 text-sm not-italic text-gray-400">
            <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-400" /><span>{ADDRESS.line1}<br />{ADDRESS.line2}</span></p>
            <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-2 hover:text-white"><Mail className="h-4 w-4 flex-shrink-0 text-amber-400" /> {CONTACT_EMAIL}</a>
            {PHONES.map((g) => (
              <p key={g.country} className="pl-6 text-[13px]"><span className="text-gray-500">{g.country} : </span>{g.numbers.map((n, i) => (<React.Fragment key={n}>{i > 0 && ' · '}<a href={telHref(n)} className="hover:text-white">{n}</a></React.Fragment>))}</p>
            ))}
          </address>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <BrandSocials />
            <a href={WHATSAPP_CHANNEL} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-2 rounded-full bg-[#25d366] px-3.5 text-xs font-bold text-black hover:brightness-110">
              <SocialIcon name="whatsapp" className="h-4 w-4" /> Chaîne WhatsApp
            </a>
          </div>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">{col.title}</h3>
            <ul className="mt-3 space-y-2">
              {col.links.map((l) => (
                <li key={l.to}><Link to={l.to} className="text-sm text-gray-300 hover:text-white">{l.label}</Link></li>
              ))}
              {col.title === 'Informations légales' && (
                <li><button onClick={openCookieSettings} className="text-left text-sm text-gray-300 hover:text-white">Gestionnaire de cookies</button></li>
              )}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-10 max-w-6xl border-t border-white/10 pt-6">
        <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-between">
          <InstallApp />
          <DataSaverToggle />
          <button onClick={toggleDesktop} className="flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs text-gray-300 hover:bg-white/10">
            {desktop ? <Smartphone className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
            {desktop ? 'Revenir à la version mobile' : 'Version ordinateur'}
          </button>
        </div>
        <div className="mt-6 space-y-1 text-center text-xs text-gray-500">
          <p>© {new Date().getFullYear()} DANBE MUSIC. Tous droits réservés.</p>
          <p>Création DANBE MUSIC · {ADDRESS.line2} · Langue : Français</p>
          <p>DANBE MUSIC est une plateforme indépendante de musique soninké et mauritanienne. Elle est indépendante et n’appartient à aucune maison de disques.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
