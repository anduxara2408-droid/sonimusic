import React from 'react';
import { Link } from 'react-router-dom';
import {
  Building2, ChevronRight, Disc3, Headphones, Heart, Mic2, Radio, Share2, ShieldCheck, Smartphone, Sparkles, TrendingUp, Trophy, Users,
} from 'lucide-react';

// Soutenir DANBE MUSIC : financement, partenariats et soutien des fans.
const WAYS = [
  {
    icon: TrendingUp, title: 'Financer le projet', tone: 'from-amber-500/25 to-orange-600/10',
    text: 'Investisseurs, mécènes, fondations, programmes d’aide à la culture : aidez-nous à financer les serveurs, le stockage de la musique, le paiement mobile et l’équipe.',
    points: ['Investissement ou prise de participation', 'Mécénat et dons d’entreprise', 'Subventions culturelles et programmes de développement'],
  },
  {
    icon: Building2, title: 'Devenir partenaire', tone: 'from-sky-500/25 to-indigo-600/10',
    text: 'Marques, opérateurs télécom, banques et portefeuilles mobiles, médias, festivals, salles et institutions : construisons ensemble des offres pour le public mauritanien et ouest-africain.',
    points: ['Visibilité et campagnes sur le site et la radio', 'Événements, concerts et concours d’artistes', 'Intégration paiement mobile et forfaits data'],
  },
  {
    icon: Heart, title: 'Soutenir en tant que fan', tone: 'from-rose-500/25 to-fuchsia-600/10',
    text: 'Le meilleur soutien est gratuit : écouter, partager et suivre les artistes. Chaque écoute compte dans les classements.',
    points: ['Partager les titres sur WhatsApp, TikTok et Facebook', 'Acheter les albums et EP des artistes (60 % du net pour l’artiste)', 'S’abonner aux artistes et commenter'],
  },
];

const IMPACT = [
  { icon: Mic2, title: 'Pour les artistes', text: 'Publier gratuitement, suivre ses vraies statistiques, vendre sa musique et toucher 60 % du net.' },
  { icon: Headphones, title: 'Pour le public', text: 'Une écoute gratuite, une radio 24 h/24 et un catalogue de toutes nos communautés réuni au même endroit.' },
  { icon: ShieldCheck, title: 'Pour la culture', text: 'Préserver et protéger le patrimoine musical de nos communautés, avec des règles claires sur les droits d’auteur.' },
];

const Support = () => (
  <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
    <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-amber-600/30 via-orange-800/10 to-sky-800/30 px-6 py-12 sm:px-10">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-300"><Sparkles className="h-4 w-4" /> Soutenir DANBE MUSIC</p>
      <h1 className="mt-3 max-w-3xl text-3xl font-black leading-tight text-white sm:text-5xl">Construisons ensemble la maison de nos musiques</h1>
      <p className="mt-4 max-w-2xl text-base text-gray-200">DANBE MUSIC est une plateforme indépendante, née en Mauritanie, pour faire découvrir, soutenir et protéger les artistes de nos communautés. Pour grandir, nous cherchons des financeurs et des partenaires qui croient en ce projet.</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link to="/contact?type=partenariat" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-black hover:bg-amber-400">Nous contacter <ChevronRight className="h-4 w-4" /></Link>
        <a href="#comment" className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10">Comment aider</a>
      </div>
    </section>

    <section className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
      {IMPACT.map((i) => (
        <div key={i.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <i.icon className="h-7 w-7 text-amber-400" />
          <p className="mt-3 font-bold text-white">{i.title}</p>
          <p className="mt-1 text-sm text-gray-400">{i.text}</p>
        </div>
      ))}
    </section>

    <section id="comment" className="mt-12 scroll-mt-20">
      <h2 className="text-2xl font-black text-white">Trois façons d’aider</h2>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {WAYS.map((w) => (
          <div key={w.title} className={`flex flex-col rounded-3xl border border-white/10 bg-gradient-to-br ${w.tone} p-6`}>
            <w.icon className="h-8 w-8 text-white" />
            <h3 className="mt-4 text-xl font-bold text-white">{w.title}</h3>
            <p className="mt-2 text-sm text-gray-200">{w.text}</p>
            <ul className="mt-4 flex-1 space-y-2 text-sm text-gray-200">
              {w.points.map((p) => <li key={p} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-amber-400" />{p}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>

    <section className="mt-12 rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
      <h2 className="text-xl font-black text-white">Ce que votre soutien finance</h2>
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [Disc3, 'Stockage et diffusion', 'Héberger des milliers de titres en haute qualité.'],
          [Smartphone, 'Paiement mobile', 'Bankily, Masrvi, Wave : acheter en un geste.'],
          [Radio, 'Radio et événements', 'La radio 24 h/24, des concours et des concerts.'],
          [Trophy, 'Accompagnement', 'Aider les jeunes artistes à produire et à se faire connaître.'],
        ].map(([Icon, t, d]) => (
          <div key={t}><Icon className="h-6 w-6 text-amber-400" /><p className="mt-2 font-semibold text-white">{t}</p><p className="text-sm text-gray-400">{d}</p></div>
        ))}
      </div>
    </section>

    <section className="mt-12 flex flex-col items-start justify-between gap-5 rounded-3xl border border-amber-500/30 bg-amber-500/[0.07] p-6 sm:flex-row sm:items-center sm:p-8">
      <div>
        <p className="flex items-center gap-2 text-lg font-black text-white"><Users className="h-5 w-5 text-amber-400" /> Parlons de votre projet</p>
        <p className="mt-1 max-w-xl text-sm text-gray-300">Décrivez qui vous êtes et ce que vous proposez. L’équipe vous répond par e-mail avec un numéro de suivi, sous 72 h ouvrées.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link to="/contact?type=partenariat" className="rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-black hover:bg-amber-400">Proposer un partenariat</Link>
        <button type="button" onClick={async () => {
          const url = window.location.href;
          try { if (navigator.share) await navigator.share({ url, title: 'Soutenir DANBE MUSIC' }); else { await navigator.clipboard.writeText(url); window.alert('Lien copié.'); } } catch { /* annulé */ }
        }} className="inline-flex items-center gap-2 rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"><Share2 className="h-4 w-4" /> Partager</button>
      </div>
    </section>
  </div>
);

export default Support;
