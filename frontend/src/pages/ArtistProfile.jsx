import React, { useEffect, useState } from 'react';
import useSeo from '../lib/useSeo';
import ShareLink from '../components/ShareLink';
import ShareImageButton from '../components/ShareImageButton';
import AskButton from '../components/assistant/AskButton';
import AdSlot from '../components/ads/AdSlot';
import { Link, Navigate, useParams } from 'react-router-dom';
import { isOfficialAccount } from '../lib/official';
import { MapPin, Play } from 'lucide-react';
import { CertifiedInfo, FounderInfo } from '../components/BadgeInfo';
import api, { formatCount } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { Cover, SectionTitle, SongCard, SongRow } from '../components/SongItems';
import Discography from '../components/artist/Discography';
import BeatmakerShowcase from '../components/artist/BeatmakerShowcase';
import MessageButton from '../components/chat/MessageButton';
import CollabButton from '../components/studio/CollabButton';
import TipButton from '../components/artist/TipButton';
import FollowButton from '../components/social/FollowButton';
import { Contacts, SocialStats, useSocial } from '../components/social/ProfileSocial';

const ArtistProfile = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const { playSong } = usePlayer();
  const [artist, setArtist] = useState(null);
  const [error, setError] = useState('');
  const [label, setLabel] = useState(null);
  const [social, setSocial] = useSocial(id);

  useEffect(() => {
    setArtist(null);
    setError('');
    api.get(`/api/artists/${id}/profile`)
      .then(({ data }) => setArtist(data))
      .catch((e) => setError(e.response?.status === 404 ? 'Artiste introuvable.' : 'Impossible de charger cet artiste.'));
    api.get(`/api/artists/${id}/label`).then(({ data }) => setLabel(data || null)).catch(() => setLabel(null));
  }, [id]);

  useSeo(artist ? artist.artistName || artist.name : '', artist ? (artist.bio || `Écoute ${artist.artistName || artist.name} sur DANBE MUSIC : titres, sorties et profil.`) : '');
  if (error) return <div className="px-4 py-20 text-center text-gray-400">{error} <Link to="/artists" className="text-amber-400">Voir les artistes</Link></div>;
  if (!artist) return <div className="mx-auto max-w-5xl px-4 py-10"><div className="h-56 animate-pulse rounded-3xl bg-white/5" /></div>;

  // Le compte officiel a sa propre page (adresse /label/…) : on y envoie qui arrive par l'ancienne adresse /artist/….
  if (isOfficialAccount(artist)) return <Navigate to={`/label/${artist.id}`} replace />;

  const name = artist.artistName || artist.name;
  const songs = artist.songs || [];
  const popular = [...songs].sort((a, b) => (b.plays || 0) - (a.plays || 0)).slice(0, 5);
  const isMe = user?.id === artist.id;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-amber-600/25 via-transparent to-fuchsia-800/25 p-6 sm:p-8">
        <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:items-end sm:text-left">
          <Cover src={artist.profilePic} alt={name} className="h-36 w-36 flex-shrink-0 rounded-full shadow-2xl ring-4 ring-black/40 sm:h-44 sm:w-44" />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400 sm:justify-start">
              {artist.role === 'LABEL' ? 'Label' : artist.role === 'BEATMAKER' ? 'Beatmaker' : 'Artiste'}{artist.community ? ` · ${artist.community}` : ''}
              {artist.founder && <FounderInfo name={name} note={artist.founderNote} since={artist.founderSince} />}
            </p>
            <h1 className="mt-1 flex items-center justify-center gap-2 break-words text-3xl font-black text-white sm:justify-start sm:text-5xl">
              <span className="min-w-0 break-words">{name}</span>{artist.verified && <CertifiedInfo name={name} teamVerified={artist.teamVerified} className="h-6 w-6 sm:h-9 sm:w-9" />}
            </h1>
            <div className="mt-2 flex justify-center sm:justify-start"><ShareLink kind="account" id={id} title={name} /> <ShareImageButton title={name} subtitle="Artiste sur DANBE MUSIC" cover={artist.profilePic} link={`https://sonimusic.online/artist/${id}`} className="ml-2" /></div>
            <div className="mt-2 flex justify-center sm:justify-start"><AskButton question={`Présente-moi ${name} sur DANBE MUSIC : son style, ses titres et par où commencer.`} /></div>
            {artist.handle && <p className="mt-1 text-sm font-medium text-gray-400">@{artist.handle}</p>}
            {artist.country && <p className="mt-2 flex items-center justify-center gap-1 text-sm text-gray-300 sm:justify-start"><MapPin className="h-4 w-4" /> {artist.country}</p>}
            <p className="mt-1 text-sm text-gray-400">{formatCount(artist.stats?.monthlyListeners)} auditeurs ce mois-ci</p>
            {social?.followsYou && !isMe && <p className="mt-1 text-xs font-semibold text-gray-300">Vous suit</p>}
            {label && <p className="mt-1 text-sm text-gray-300">Label : <Link to={`/label/${label.id}`} className="font-semibold text-sky-300 hover:underline">{label.name}</Link></p>}
            <div className="flex justify-center sm:justify-start"><Contacts contacts={social?.contacts} name={name} /></div>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
          {songs.length > 0 && (
            <button onClick={() => playSong(songs[0], songs)} className="flex items-center gap-2 rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-black hover:bg-amber-400">
              <Play className="h-4 w-4" fill="currentColor" /> Écouter
            </button>
          )}
          {!isMe && (
            <FollowButton userId={artist.id} role={artist.role} following={social ? social.isFollowing : artist.following} followsYou={social?.followsYou}
              onChange={(d) => setSocial((x) => (x ? { ...x, isFollowing: d.following, followers: d.followers } : x))} />
          )}
          {!isMe && <MessageButton userId={Number(id)} role={artist.role} />}
          {!isMe && artist.role === 'ARTIST' && <CollabButton toId={artist.id} name={name} />}
          {!isMe && artist.role === 'ARTIST' && <TipButton artistId={artist.id} name={name} />}
        </div>
      </section>

      <SocialStats userId={artist.id} social={social} setSocial={setSocial} creator />

      {artist.bio && (
        <section className="mt-8">
          <SectionTitle title="À propos" />
          <p className="whitespace-pre-line text-sm leading-relaxed text-gray-300">{artist.bio}</p>
        </section>
      )}

      <section className="mt-8">
        <SectionTitle title="Populaires" />
        {popular.length === 0 ? <p className="text-sm text-gray-500">Aucun titre publié pour l'instant.</p> : popular.map((s, i) => <SongRow key={s.id} song={s} list={popular} rank={i + 1} />)}
      </section>

      {artist.role === 'BEATMAKER' && <BeatmakerShowcase userId={artist.id} name={name} isMe={isMe} />}

      <Discography artistId={id} />

      {songs.length > 0 && (
        <section className="mt-8">
          <SectionTitle title="Tous les titres" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{songs.map((s) => <SongCard key={s.id} song={s} list={songs} />)}</div>
        </section>
      )}
      <AdSlot placement="PROFILE" className="mt-10" />
    </div>
  );
};

export default ArtistProfile;
