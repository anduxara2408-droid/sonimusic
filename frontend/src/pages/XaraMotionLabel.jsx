import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BadgeCheck, BarChart3, CheckCircle2, ChevronRight, Headphones, Mail, MessageCircle, Mic2, Music, Share2, ShieldCheck, TrendingUp, Users,
} from 'lucide-react';
import { PARTNERS, poster, XML_CONTACT } from '../components/home/Partners';

// Espace de Xara-Motion-Label sur DANBE MUSIC (le label n'a pas encore son propre site) :
// services, monétisation, conditions, adhésion et contact.
const P = PARTNERS.find((x) => x.id === 'xara-motion-label');
const wa = (text) => `https://wa.me/${XML_CONTACT.whatsapp}?text=${encodeURIComponent(text)}`;
const mail = (subject, body = '') => `mailto:${XML_CONTACT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

const SERVICES = [
  { icon: Share2, title: 'Distribution', text: 'Tes sorties sur Spotify, Apple Music, YouTube Music, Deezer, Boomplay, Audiomack, TikTok et les autres plateformes.' },
  { icon: TrendingUp, title: 'Monétisation', text: 'Mise en place et suivi de la monétisation de tes titres et de ta chaîne YouTube, pour que tes écoutes rapportent.' },
  { icon: BadgeCheck, title: 'Certification YouTube', text: 'Accompagnement pour obtenir la chaîne officielle d’artiste (note de musique) et regrouper ton public.' },
  { icon: Mic2, title: 'Accompagnement', text: 'Conseils de carrière, planning de sorties, image et présence en ligne.' },
  { icon: Users, title: 'Communication', text: 'Promotion de tes sorties auprès du public soninké, pular et wolof, en Mauritanie et dans la diaspora.' },
  { icon: BarChart3, title: 'Suivi des revenus', text: 'Relevés réguliers de tes écoutes et de tes revenus, expliqués simplement.' },
];

const STEPS = [
  ['Prends contact', 'Envoie ta demande par le formulaire ci-dessous, sur WhatsApp ou par e-mail.'],
  ['Écoute et échange', 'Le label écoute ta musique et t’explique ce qu’il peut faire pour toi.'],
  ['Contrat clair', 'Les conditions (part des revenus, durée, paiements) sont écrites dans un contrat que tu lis avant de signer.'],
  ['Sortie et suivi', 'Distribution, monétisation et promotion, avec un suivi de tes résultats.'],
];

const CONDITIONS = [
  'Être l’auteur de la musique ou en détenir les droits (paroles, instrumental, voix des invités).',
  'Ne pas utiliser d’échantillon ou de beat sans autorisation écrite de son propriétaire.',
  'Fournir une pièce d’identité valide et un moyen de paiement à ton nom pour recevoir tes revenus.',
  'Les revenus dépendent des écoutes réelles sur chaque plateforme : aucun montant n’est garanti à l’avance.',
  'Les versements se font selon le calendrier prévu au contrat, après réception des relevés des plateformes ; ils ne sont pas automatiques.',
  'Les écoutes artificielles (achat de vues, robots) sont interdites et peuvent entraîner la suppression des revenus par les plateformes.',
  'Le détail de la répartition des revenus et de la durée d’engagement figure dans le contrat signé avec chaque artiste.',
];

const FAQ = [
  ['Faut-il payer pour rejoindre le label ?', 'Demande directement au label : les conditions sont expliquées avant toute signature et figurent dans le contrat.'],
  ['Je suis déjà sur DANBE MUSIC, ça change quelque chose ?', 'Non. Ton compte DANBE MUSIC reste à toi. Tu peux aussi créditer Xara-Motion-Label sur tes sorties si le label a un compte sur DANBE MUSIC et confirme.'],
  ['Quels styles sont acceptés ?', 'Le label accompagne surtout des artistes soninkés, pular et wolof, mais tu peux présenter ton projet quel que soit ton style.'],
  ['Comment suis-je payé ?', 'Selon le moyen de paiement choisi au contrat (mobile money ou autre). Les versements se font après réception des revenus des plateformes.'],
];

const ApplyForm = () => {
  const [f, setF] = useState({ name: '', artist: '', phone: '', city: '', service: 'Distribution et monétisation', links: '', message: '' });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const text = [
    'Bonjour Xara-Motion-Label, je souhaite rejoindre le label (demande envoyée depuis DANBE MUSIC).',
    '',
    `Nom : ${f.name}`,
    `Nom d’artiste : ${f.artist}`,
    f.phone && `Téléphone : ${f.phone}`,
    f.city && `Ville / pays : ${f.city}`,
    `Service souhaité : ${f.service}`,
    f.links && `Liens de ma musique : ${f.links}`,
    f.message && `Message : ${f.message}`,
  ].filter((x) => x !== false && x !== '').join('\n');
  const ready = f.name.trim().length >= 2 && f.artist.trim().length >= 2;
  const input = 'w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-rose-400';
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ready) window.open(wa(text), '_blank', 'noopener'); }} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <input className={input} placeholder="Ton nom *" value={f.name} onChange={set('name')} maxLength={80} required aria-label="Nom" />
      <input className={input} placeholder="Nom d’artiste *" value={f.artist} onChange={set('artist')} maxLength={80} required aria-label="Nom d’artiste" />
      <input className={input} placeholder="Téléphone / WhatsApp" value={f.phone} onChange={set('phone')} maxLength={25} inputMode="tel" aria-label="Téléphone" />
      <input className={input} placeholder="Ville, pays" value={f.city} onChange={set('city')} maxLength={80} aria-label="Ville" />
      <select className={`${input} sm:col-span-2`} value={f.service} onChange={set('service')} aria-label="Service souhaité">
        {['Distribution et monétisation', 'Monétisation de ma chaîne YouTube', 'Certification YouTube', 'Accompagnement complet', 'Autre demande'].map((x) => <option key={x}>{x}</option>)}
      </select>
      <input className={`${input} sm:col-span-2`} placeholder="Liens de ta musique (DANBE MUSIC, YouTube, TikTok…)" value={f.links} onChange={set('links')} maxLength={400} aria-label="Liens" />
      <textarea className={`${input} resize-y sm:col-span-2`} rows={3} placeholder="Parle-nous de toi et de tes projets" value={f.message} onChange={set('message')} maxLength={1000} aria-label="Message" />
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" disabled={!ready} className="inline-flex items-center gap-2 rounded-full bg-[#25d366] px-5 py-3 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40">
          <MessageCircle className="h-4 w-4" /> Envoyer sur WhatsApp
        </button>
        <a href={ready ? mail('Adhésion Xara-Motion-Label', text) : undefined} aria-disabled={!ready}
          className={`inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-semibold text-white hover:bg-white/5 ${ready ? '' : 'pointer-events-none opacity-40'}`}>
          <Mail className="h-4 w-4" /> Envoyer par e-mail
        </a>
      </div>
      <p className="text-xs text-gray-500 sm:col-span-2">Ta demande s’ouvre dans WhatsApp ou ta messagerie : rien n’est envoyé tant que tu ne valides pas. DANBE MUSIC ne conserve pas ces informations.</p>
    </form>
  );
};

export default function XaraMotionLabel() {
  const { hash } = useLocation();
  useEffect(() => {
    document.title = 'Xara-Motion-Label · DANBE MUSIC';
    if (hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 100);
    return () => { document.title = 'DANBE MUSIC'; };
  }, [hash]);
  const img = poster(P.id);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0d0d0d]">
        <div className={`partner-glow pointer-events-none absolute -inset-24 bg-gradient-to-br ${P.accent} blur-3xl`} />
        <div className="relative grid grid-cols-1 md:grid-cols-[2fr_3fr]">
          <div className="relative h-72 overflow-hidden md:h-auto md:min-h-[420px]">
            <img src={`/partners/${P.id}-800.webp`} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
            <picture>
              <source type="image/webp" srcSet={img.srcSet} sizes="(min-width: 768px) 40vw, 100vw" />
              <img src={img.fallback} alt="Affiche Xara-Motion-Label" className="partner-kenburns relative h-full w-full object-contain" />
            </picture>
          </div>
          <div className="flex flex-col justify-center gap-4 p-6 sm:p-10">
            <div className="flex items-center gap-3">
              <img src={`/partners/${P.id}-logo.webp`} alt="" className={`h-14 w-14 rounded-2xl bg-white object-contain p-1 ring-2 ${P.ring}`} />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{P.kind}</p>
                <h1 className="text-2xl font-black tracking-wide text-white sm:text-4xl">{P.name}</h1>
              </div>
            </div>
            <p className={`bg-gradient-to-r ${P.accent} bg-clip-text text-xl font-bold italic text-transparent sm:text-2xl`}>{P.slogan}</p>
            <p className="text-sm leading-relaxed text-gray-300">{P.text}</p>
            <div className="grid grid-cols-3 gap-2">
              {P.stats.map(([n, l]) => (
                <div key={l} className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-center">
                  <p className="text-xl font-black text-white">{n}</p>
                  <p className="text-[10px] leading-tight text-gray-400">{l}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <a href="#adherer" className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-black hover:bg-amber-300">Adhérer au label <ChevronRight className="h-4 w-4" /></a>
              <a href={wa('Bonjour Xara-Motion-Label, je vous contacte depuis DANBE MUSIC.')} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#25d366] px-5 py-3 text-sm font-bold text-black hover:brightness-110"><MessageCircle className="h-4 w-4" /> WhatsApp</a>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-black text-white">Ce que fait le label</h2>
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-700 to-amber-500"><Icon className="h-5 w-5 text-white" /></span>
              <h3 className="mt-3 font-bold text-white">{title}</h3>
              <p className="mt-1 text-sm text-gray-400">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12 rounded-3xl border border-white/10 bg-gradient-to-br from-rose-900/20 to-amber-700/10 p-6 sm:p-8">
        <h2 className="flex items-center gap-2 text-2xl font-black text-white"><TrendingUp className="h-6 w-6 text-amber-300" /> La monétisation, comment ça marche</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 text-sm text-gray-300 md:grid-cols-3">
          <p><b className="text-white">Les plateformes paient à l’écoute.</b> Spotify, YouTube, Deezer, Boomplay, Audiomack et les autres reversent une petite somme pour chaque écoute ou vue monétisée.</p>
          <p><b className="text-white">Le label collecte pour toi.</b> Il distribue tes titres, réclame tes revenus (y compris ceux des vidéos qui utilisent ta musique) et te les reverse selon le contrat.</p>
          <p><b className="text-white">Plus tu es écouté, plus tu gagnes.</b> Sorties régulières, clips et partages sur les réseaux font grandir tes revenus dans le temps.</p>
        </div>
        <div className="mt-6 flex flex-wrap gap-2 text-xs">
          {['Spotify', 'Apple Music', 'YouTube Music', 'Deezer', 'Boomplay', 'Audiomack', 'TikTok', 'Instagram', 'DANBE MUSIC'].map((x) => (
            <span key={x} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 font-semibold text-gray-200"><Music className="h-3 w-3" /> {x}</span>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-black text-white">Les étapes</h2>
        <ol className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <span className="text-3xl font-black text-rose-400/80">{i + 1}</span>
              <h3 className="mt-1 font-bold text-white">{t}</h3>
              <p className="mt-1 text-sm text-gray-400">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="conditions" className="mt-12 scroll-mt-24">
        <h2 className="flex items-center gap-2 text-2xl font-black text-white"><ShieldCheck className="h-6 w-6 text-emerald-400" /> Conditions</h2>
        <ul className="mt-4 space-y-2.5">
          {CONDITIONS.map((c) => <li key={c} className="flex gap-2.5 text-sm text-gray-300"><CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-400" /> {c}</li>)}
        </ul>
        <p className="mt-4 text-xs text-gray-500">Xara-Motion-Label est un partenaire indépendant de DANBE MUSIC. Le contrat est conclu directement entre l’artiste et le label ; DANBE MUSIC n’intervient pas dans les versements du label.</p>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-black text-white">Questions fréquentes</h2>
        <div className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-white">{q}<ChevronRight className="h-4 w-4 flex-shrink-0 transition group-open:rotate-90" /></summary>
              <p className="mt-2 text-sm text-gray-400">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="adherer" className="mt-12 scroll-mt-24 grid grid-cols-1 gap-6 rounded-3xl border border-rose-500/20 bg-[#121212] p-6 sm:p-8 lg:grid-cols-[3fr_2fr]">
        <div>
          <h2 className="text-2xl font-black text-white">Adhérer au label</h2>
          <p className="mt-1 text-sm text-gray-400">Remplis ces quelques lignes : ta demande part directement vers le label.</p>
          <div className="mt-5"><ApplyForm /></div>
        </div>
        <aside className="space-y-3 rounded-2xl bg-white/[0.03] p-5">
          <h3 className="font-bold text-white">Contacter le label</h3>
          <a href={wa('Bonjour Xara-Motion-Label, je vous contacte depuis DANBE MUSIC.')} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl bg-[#25d366]/10 p-3 hover:bg-[#25d366]/20">
            <MessageCircle className="h-5 w-5 text-[#25d366]" />
            <span><span className="block text-xs text-gray-400">WhatsApp</span><span className="font-semibold text-white">{XML_CONTACT.whatsappDisplay}</span></span>
          </a>
          <a href={mail('Contact Xara-Motion-Label depuis DANBE MUSIC')} className="flex items-center gap-3 rounded-xl bg-white/5 p-3 hover:bg-white/10">
            <Mail className="h-5 w-5 text-amber-300" />
            <span className="min-w-0"><span className="block text-xs text-gray-400">E-mail</span><span className="block break-all font-semibold text-white">{XML_CONTACT.email}</span></span>
          </a>
          <Link to="/contact?type=question&sujet=Xara-Motion-Label" className="flex items-center gap-3 rounded-xl bg-white/5 p-3 hover:bg-white/10">
            <Headphones className="h-5 w-5 text-sky-300" />
            <span><span className="block text-xs text-gray-400">Par DANBE MUSIC</span><span className="font-semibold text-white">Formulaire de contact</span></span>
          </Link>
        </aside>
      </section>
    </div>
  );
}
