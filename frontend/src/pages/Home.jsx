import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ChevronRight, Crown, Flame, Play, Radio as RadioIcon, Sparkles, TrendingUp, Upload } from 'lucide-react';
import api, { mediaUrl } from '../lib/api';
import { usePlayer } from '../context/PlayerContext';
import { useAuth } from '../context/AuthContext';
import { ArtistCard, Cover, SectionTitle, SongCard, SongRow } from '../components/SongItems';
import Hero from '../components/home/Hero';
import AdSlot from '../components/ads/AdSlot';
import FollowOfficial from '../components/home/FollowOfficial';
import WhatsAppChannel from '../components/home/WhatsAppChannel';
import { CoverRail } from '../components/CoverTile';
import { PARTNERS } from '../components/home/Partners';

const slides = [
  { title: 'Ce qui nous lie prend voix', text: 'Découvre les nouveaux sons de Mauritanie et d\'Afrique de l\'Ouest, de toutes nos communautés.', cta: { to: '/discover', label: 'Voir tous les titres' } },
  { title: 'Artistes, faites-vous entendre', text: 'Publiez vos titres, suivez vos statistiques et vendez vos albums, EP et mixtapes.', cta: { to: '/artistes-labels', label: 'Espace artistes & labels' } },
  { title: 'Financez et accompagnez DANBE MUSIC', text: 'Investisseurs, mécènes, marques, opérateurs, médias : construisons ensemble la maison des musiques qui nous réunissent.', cta: { to: '/soutenir', label: 'Soutenir / devenir partenaire' } },
  { title: 'La radio DANBE MUSIC, 24h/24', text: 'Une radio gratuite en continu, sans inscription.', cta: { to: '/radio', label: 'Écouter la radio' } },
];

const Skeleton = ({ className }) => <div className={`animate-pulse rounded-xl bg-white/5 ${className}`} />;

const Highlight = ({ label, artist, icon: Icon }) => (
  <Link to={artist ? `/artist/${artist.id}` : '/artists'} className="group flex items-center gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-4 transition hover:border-amber-500/50">
    <Cover src={artist?.profilePic} alt={artist?.artistName || ''} className="h-16 w-16 flex-shrink-0 rounded-full" />
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400"><Icon className="h-3.5 w-3.5" /> {label}</p>
      <p className="mt-1 truncate text-base font-bold text-white">{artist ? artist.artistName || artist.name : 'À désigner'}</p>
      <p className="truncate text-xs text-gray-400">{artist ? `${artist.plays} écoutes · ${artist.likes} j'aime` : 'Calculé automatiquement selon les écoutes'}</p>
    </div>
  </Link>
);

const Home = () => {
  const { playSong } = usePlayer();
  const { isAuthenticated, user } = useAuth();
  const [top, setTop] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [artists, setArtists] = useState(null);
  const [highlights, setHighlights] = useState({});
  const [forSale, setForSale] = useState([]);
  const [founders, setFounders] = useState([]);

  useEffect(() => {
    api.get('/api/charts/top-songs', { params: { period: 'week', limit: 10 } }).then(({ data }) => setTop(data.songs || [])).catch(() => setTop([]));
    api.get('/api/charts/new').then(({ data }) => setFresh(data || [])).catch(() => setFresh([]));
    api.get('/api/artists').then(({ data }) => setArtists(data || [])).catch(() => setArtists([]));
    api.get('/api/store/songs', { params: { limit: 12 } }).then(({ data }) => setForSale(Array.isArray(data) ? data : [])).catch(() => {});
    api.get('/api/artists/founders').then(({ data }) => setFounders(Array.isArray(data) ? data : [])).catch(() => {});
    api.get('/api/charts/highlights').then(({ data }) => setHighlights(data || {})).catch(() => {});
  }, []);

  const heroImages = (artists || []).filter((a) => a.profilePic).slice(0, 8);
  const marqueeItems = [
    ...forSale.slice(0, 8).map((s) => ({ key: `s${s.id}`, to: s.releaseId ? `/release/${s.releaseId}` : `/song/${s.id}`, img: s.coverArt, label: s.title, sub: `À vendre · ${Number(s.price || 0).toLocaleString('fr-FR')} MRU` })),
    ...heroImages.map((a) => ({ key: `a${a.id}`, to: `/artist/${a.id}`, img: a.profilePic, label: a.artistName || a.name })),
  ];
  // Appel aux financeurs et partenaires, glissé régulièrement dans le défilé.
  const supportChip = (k) => ({ key: `support${k}`, to: '/soutenir', support: true, label: 'Financer le projet · Devenir partenaire' });
  const withSupport = [];
  marqueeItems.forEach((m, i) => { if (i % 5 === 0) withSupport.push(supportChip(i)); withSupport.push(m); });
  if (!withSupport.length) withSupport.push(supportChip(0), supportChip(1), supportChip(2));
  // Les partenaires défilent aussi, avec leur logo.
  PARTNERS.forEach((p, k) => withSupport.splice(Math.min(withSupport.length, 2 + k * 4), 0, { key: `p-${p.id}`, partner: p }));
  const marquee = [...withSupport, ...withSupport];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <WhatsAppChannel space="pb-3" />
      <FollowOfficial />

      {/* Bannière : messages DANBE MUSIC + affiches des partenaires */}
      <Hero slides={slides} heroImages={heroImages} />

      {/* Défilé d'artistes */}
      {marquee.length > 0 && (
        <div className="marquee mt-6 overflow-hidden">
          <div className="marquee-track flex w-max gap-6">
            {marquee.map((m, i) => (
              m.partner ? (
                m.partner.internal
                  ? <Link key={`${m.key}-${i}`} to={m.partner.href} className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-4 text-black hover:bg-amber-200"><img src={`/partners/${m.partner.id}-logo.webp`} alt="" className="h-8 w-8 rounded-full bg-white object-contain" /><span className="whitespace-nowrap text-sm font-bold">{m.partner.name}</span><span className="whitespace-nowrap text-[10px] font-bold uppercase text-gray-700">Partenaire</span></Link>
                  : <a key={`${m.key}-${i}`} href={m.partner.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-4 text-black hover:bg-amber-200"><img src={`/partners/${m.partner.id}-logo.webp`} alt="" className="h-8 w-8 rounded-full bg-white object-contain" /><span className="whitespace-nowrap text-sm font-bold">{m.partner.name}</span><span className="whitespace-nowrap text-[10px] font-bold uppercase text-gray-700">Partenaire</span></a>
              ) : m.support ? (
                <Link key={`${m.key}-${i}`} to={m.to} className="flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 py-1 pl-1 pr-4 text-white shadow-lg shadow-sky-900/30 hover:from-sky-400 hover:to-indigo-400">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20"><TrendingUp className="h-4 w-4" /></span>
                  <span className="whitespace-nowrap text-sm font-bold">{m.label}</span>
                </Link>
              ) : (
              <Link key={`${m.key}-${i}`} to={m.to} className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-4 ${m.sub ? 'bg-amber-500/15 ring-1 ring-amber-500/40 hover:bg-amber-500/25' : 'bg-white/5 hover:bg-white/10'}`}>
                {m.img ? <img src={mediaUrl(m.img)} alt="" className={`h-8 w-8 object-cover ${m.sub ? 'rounded-md' : 'rounded-full'}`} /> : <span className="h-8 w-8 rounded-md bg-white/10" />}
                <span className="whitespace-nowrap text-sm font-medium text-gray-200">{m.label}</span>
                {m.sub && <span className="whitespace-nowrap text-xs font-bold text-amber-400">{m.sub}</span>}
              </Link>
              )
            ))}
          </div>
        </div>
      )}

      <AdSlot placement="HOME" className="mt-8" />

      {/* En vente */}
      {forSale.length > 0 && (
        <CoverRail title="En vente" subtitle="Écoute l'extrait quand il existe, puis achète le titre complet pour soutenir l'artiste" to="/boutique">
          {forSale.slice(0, 12).map((s) => <SongCard key={s.id} song={s} list={forSale} />)}
        </CoverRail>
      )}

      {/* Artistes du moment */}
      <section className="mt-10">
        <SectionTitle title="Artistes du moment" subtitle="Désignés automatiquement selon les écoutes, j'aime, partages et abonnés" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Highlight label="Artiste du jour" artist={highlights.day} icon={Flame} />
          <Highlight label="Artiste de la semaine" artist={highlights.week} icon={Sparkles} />
          <Highlight label="Artiste du mois" artist={highlights.month} icon={Crown} />
        </div>
      </section>

      {/* Artistes fondateurs */}
      {founders.length > 0 && (
        <section className="mt-10">
          <SectionTitle title="Artistes fondateurs" subtitle="Les premiers artistes qui ont cru à DANBE MUSIC avant son lancement" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {founders.map((a) => <ArtistCard key={a.id} artist={a} badge="Fondateur" />)}
          </div>
        </section>
      )}

      {/* Top de la semaine */}
      <section className="mt-10">
        <SectionTitle
          title="Les plus écoutés"
          subtitle="Cette semaine sur DANBE MUSIC"
          action={<Link to="/top" className="flex-shrink-0 text-sm font-semibold text-gray-400 hover:text-white">Classements</Link>}
        />
        {top === null ? (
          <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : top.length === 0 ? (
          <p className="text-sm text-gray-500">Aucun titre pour l'instant.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
              {top.map((s, i) => <SongRow key={s.id} song={s} list={top} rank={i + 1} />)}
            </div>
            <button onClick={() => playSong(top[0], top)} className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400">
              <Play className="h-4 w-4" fill="currentColor" /> Tout écouter
            </button>
          </>
        )}
      </section>

      {/* Nouveautés */}
      <CoverRail title="Nouveautés" subtitle="Les derniers titres publiés" to="/discover">
        {fresh === null
          ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="aspect-square" />)
          : fresh.slice(0, 12).map((s) => <SongCard key={s.id} song={s} list={fresh} />)}
      </CoverRail>

      {/* Artistes */}
      <section className="mt-10">
        <SectionTitle title="Artistes" action={<Link to="/artists" className="flex-shrink-0 text-sm font-semibold text-gray-400 hover:text-white">Tous les artistes</Link>} />
        <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
          {artists === null
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-square rounded-full" />)
            : artists.slice(0, 12).map((a) => <ArtistCard key={a.id} artist={a} />)}
        </div>
      </section>

      {/* Appels à l'action */}
      <section className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link to="/radio" className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-6 hover:border-amber-500/50">
          <RadioIcon className="h-10 w-10 flex-shrink-0 text-amber-400" />
          <div><p className="font-bold text-white">Radio DANBE MUSIC 24h/24</p><p className="text-sm text-gray-400">Gratuite, en continu, sans inscription.</p></div>
        </Link>
        <Link to={isAuthenticated ? (user?.role === 'ARTIST' ? '/studio/publish' : '/artistes-labels') : '/register'} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-6 hover:border-amber-500/50">
          <Upload className="h-10 w-10 flex-shrink-0 text-amber-400" />
          <div><p className="font-bold text-white">Tu es artiste ou label ?</p><p className="text-sm text-gray-400">Publie ta musique et vends tes projets sur DANBE MUSIC.</p></div>
        </Link>
        <Link to="/soutenir" className="flex items-center gap-4 rounded-2xl border border-sky-500/30 bg-sky-500/[0.06] p-6 hover:border-sky-400/60">
          <Building2 className="h-10 w-10 flex-shrink-0 text-sky-400" />
          <div><p className="font-bold text-white">Financer ou devenir partenaire</p><p className="text-sm text-gray-400">Investisseurs, marques, médias : aidez DANBE MUSIC à grandir.</p></div>
        </Link>
      </section>
    </div>
  );
};

export default Home;
