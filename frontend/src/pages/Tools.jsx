import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import useSeo from '../lib/useSeo';
import { trackTool } from '../lib/api';

const SITE = 'https://sonimusic.online';
const STATUS = { ok: ['Disponible', 'bg-emerald-500/15 text-emerald-300'], soon: ['Bientôt', 'bg-amber-500/15 text-amber-300'], no: ['Non prévu', 'bg-white/10 text-gray-400'], beta: ['En test', 'bg-sky-500/15 text-sky-300'] };

const Card = ({ title, status, children }) => (
  <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
    <div className="flex items-start justify-between gap-3">
      <h2 className="text-lg font-bold text-white">{title}</h2>
      <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[status][1]}`}>{STATUS[status][0]}</span>
    </div>
    <div className="mt-2 text-sm leading-relaxed text-gray-300">{children}</div>
  </section>
);

// Lecteur à intégrer : l'artiste colle le lien d'un titre, copie le code.
const EmbedBuilder = () => {
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const id = (/\/song\/(\d+)/.exec(link) || /^(\d+)$/.exec(link.trim()) || [])[1];
  const src = id ? `${SITE}/embed/song/${id}` : '';
  const code = src ? `<iframe src="${src}" width="100%" height="152" style="border:0;border-radius:16px;max-width:560px" allow="autoplay" loading="lazy" title="SONIMUSIC"></iframe>` : '';
  const copy = async () => { trackTool('embed_copy'); try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignoré */ } };
  return (
    <div className="mt-3">
      <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Colle le lien du titre (ex. https://sonimusic.online/song/12)" autoCapitalize="none" autoCorrect="off"
        className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none" />
      {link && !id && <p className="mt-2 text-xs text-amber-300">Lien non reconnu. Ouvre le titre sur SONIMUSIC puis copie l’adresse de la page.</p>}
      {id && (
        <>
          <a href={`/embed/song/${id}`} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-amber-400 hover:underline">Voir l’aperçu du lecteur →</a>
          <textarea readOnly value={code} rows={3} onFocus={(e) => e.target.select()} className="mt-3 w-full rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs text-gray-200" />
          <button type="button" onClick={copy} className="mt-2 rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400">{copied ? 'Copié !' : 'Copier le code'}</button>
          <p className="mt-2 text-xs text-gray-500">Colle ce code dans ton site ou ton blog (bloc « HTML personnalisé »). Facebook et Instagram n’acceptent pas ce type de code : partage plutôt le lien du titre.</p>
        </>
      )}
    </div>
  );
};

const Tools = () => {
  useEffect(() => { trackTool('tools_page'); }, []);
  useSeo('Outils et intégrations', 'Les outils SONIMUSIC pour les artistes : lecteur à intégrer, rappel de sortie, partage, paiements mobiles.');
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <h1 className="flex items-center gap-2 text-3xl font-black text-white"><Wrench className="h-7 w-7 text-amber-400" /> Outils et intégrations</h1>
      <p className="mt-2 text-sm text-gray-400">Ce qui marche vraiment aujourd’hui, et ce qui arrive. Rien d’autre : pas de fausses intégrations.</p>

      <div className="mt-6 space-y-4">
        <Card title="Lecteur à intégrer" status="beta">
          Mets un mini-lecteur SONIMUSIC sur ton site ou ton blog. Les écoutes comptent comme sur SONIMUSIC et le lecteur renvoie vers ton titre. Fonction en test : certains sites peuvent encore l’afficher mal.
          <EmbedBuilder />
        </Card>
        <Card title="Rappel de sortie dans ton calendrier" status="ok">
          Sur la page d’une précommande, le bouton <b>Google Calendar</b> ou <b>Apple / autre</b> ajoute la date de sortie à ton calendrier. Tu peux le partager à tes fans.
        </Card>
        <Card title="Partage (WhatsApp, Facebook, X…)" status="ok">
          Chaque titre, sortie et profil a un bouton de partage avec un joli aperçu. Un clic suffit pour l’envoyer sur WhatsApp ou Facebook.
        </Card>
        <Card title="Paiements mobiles : Bankily, Masrvi, Wave" status="ok">
          Achats, précommandes et pourboires se paient avec ces moyens. Les artistes demandent ensuite leurs versements (minimum 500 MRU).
        </Card>
        <Card title="Chaîne WhatsApp SONIMUSIC" status="soon">Un lien pour suivre les nouveautés directement sur WhatsApp.</Card>
        <Card title="Liens YouTube, Audiomack, Boomplay" status="soon">Pour dire aux fans où te retrouver ailleurs. Les logos X, Facebook, Instagram, TikTok et YouTube existent déjà sur les profils.</Card>
        <Card title="Lives (Zoom, Meet)" status="no">Pas utile pour l’instant. Les artistes peuvent déjà échanger avec leurs fans par message.</Card>
        <Card title="Outils d’e-mailing externes (Mailchimp, Brevo…)" status="no">SONIMUSIC a sa propre newsletter du vendredi. Il n’y a rien à connecter.</Card>
      </div>
      <p className="mt-6 text-sm text-gray-400">Une idée d’outil ? Écris-nous depuis <Link to="/contact" className="text-amber-400 hover:underline">la page contact</Link>.</p>
    </div>
  );
};

export default Tools;
