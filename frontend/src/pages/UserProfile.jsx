import React, { useEffect, useState } from 'react';
import useSeo from '../lib/useSeo';
import AskButton from '../components/assistant/AskButton';
import ShareLink from '../components/ShareLink';
import { CertifiedInfo, FounderInfo } from '../components/BadgeInfo';
import { isOfficialAccount } from '../lib/official';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ListMusic, MapPin, Settings } from 'lucide-react';
import api, { mediaUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import MessageButton from '../components/chat/MessageButton';
import FollowButton from '../components/social/FollowButton';
import { Contacts, SocialStats, useSocial } from '../components/social/ProfileSocial';
import { SectionTitle } from '../components/SongItems';
import BeatmakerShowcase from '../components/artist/BeatmakerShowcase';
import { ROLE_BADGE, ROLE_LABEL } from '../lib/profile';

// Profil public d'un auditeur ou d'un beatmaker (les artistes et labels ont leur propre page).
const UserProfile = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const [p, setP] = useState(null);
  const [error, setError] = useState('');
  const [playlists, setPlaylists] = useState([]);
  const [social, setSocial] = useSocial(id);

  useEffect(() => {
    setP(null); setError('');
    api.get(`/api/users/${id}`).then(({ data }) => setP(data)).catch(() => setError('Ce compte est introuvable.'));
    api.get(`/api/users/${id}/playlists`).then(({ data }) => setPlaylists(data || [])).catch(() => setPlaylists([]));
  }, [id]);

  useSeo(p ? p.artistName || p.name : '', p ? (p.bio || `Profil de ${p.artistName || p.name} sur DANBE MUSIC.`) : '');

  if (error) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-gray-300">{error} <Link to="/search?tab=comptes" className="text-amber-400 hover:underline">Rechercher un compte</Link></div>;
  if (!p) return <div className="mx-auto max-w-4xl px-4 py-10"><div className="h-48 animate-pulse rounded-3xl bg-white/5" /></div>;
  if (p.role === 'ARTIST') return <Navigate to={`/artist/${p.id}`} replace />;
  if (p.role === 'LABEL') return <Navigate to={`/label/${p.id}`} replace />;

  const name = p.artistName || p.name;
  const isMe = user?.id === p.id;
  const place = [p.city, p.country].filter(Boolean).join(', ');

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-fuchsia-700/20 via-transparent to-amber-600/20 p-6 sm:p-8">
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:text-left">
          <Avatar src={p.profilePic} name={name} size={120} className="ring-4 ring-black/40" />
          <div className="min-w-0 flex-1">
            <span className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${ROLE_BADGE[p.role] || ROLE_BADGE.LISTENER}`}>{isOfficialAccount(p) ? 'Compte officiel' : (ROLE_LABEL[p.role] || 'Membre')}</span>
            {p.founder && !isOfficialAccount(p) && <span className="ml-2 inline-block"><FounderInfo name={name} note={p.founderNote} since={p.founderSince} /></span>}
            <h1 className="mt-1 flex items-center justify-center gap-2 break-words text-3xl font-black text-white sm:justify-start sm:text-4xl">
              {name}{p.verified && <CertifiedInfo name={name} teamVerified={p.teamVerified} className="h-7 w-7" />}
            </h1>
            <div className="mt-2 flex justify-center sm:justify-start"><ShareLink kind="account" id={id} title={name} /></div>
            <div className="mt-2 flex justify-center sm:justify-start"><AskButton question={`Présente-moi ${name} sur DANBE MUSIC : son style, ses titres et par où commencer.`} /></div>
            {p.handle && <p className="text-sm text-gray-400">@{p.handle}</p>}
            <p className="mt-1 flex flex-wrap items-center justify-center gap-x-3 text-sm text-gray-400 sm:justify-start">
              {place && <span className="flex items-center gap-1"><MapPin className="h-4 w-4" /> {place}</span>}
              <span>Membre depuis {new Date(p.createdAt).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</span>
            </p>
            {social?.followsYou && !isMe && <p className="mt-1 text-xs font-semibold text-gray-300">Vous suit</p>}
            <div className="flex justify-center sm:justify-start"><Contacts contacts={social?.contacts} name={name} /></div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
          {isMe ? (
            <Link to="/settings" className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400"><Settings className="h-4 w-4" /> Modifier mon profil</Link>
          ) : (
            <>
              <FollowButton userId={p.id} role={p.role} following={social?.isFollowing} followsYou={social?.followsYou}
                onChange={(d) => setSocial((s) => (s ? { ...s, isFollowing: d.following, followers: d.followers } : s))} />
              <MessageButton userId={p.id} role={p.role} />
            </>
          )}
        </div>
      </section>

      <SocialStats userId={p.id} social={social} setSocial={setSocial} creator={Boolean(social?.songs)} />

      {p.bio && (
        <section className="mt-8">
          <SectionTitle title="À propos" />
          <p className="whitespace-pre-line text-sm leading-relaxed text-gray-300">{p.bio}</p>
        </section>
      )}

      {p.role === 'BEATMAKER' && <BeatmakerShowcase userId={p.id} name={p.artistName || p.name} isMe={isMe} role={p.role} />}

      <section className="mt-8">
        <SectionTitle title="Playlists publiques" />
        {playlists.length === 0 ? <p className="text-sm text-gray-500">Aucune playlist publique.</p> : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {playlists.map((pl) => (
              <Link key={pl.id} to={`/playlist/${pl.id}`} className="group rounded-2xl bg-white/[0.03] p-3 hover:bg-white/[0.07]">
                {pl.cover
                  ? <img src={mediaUrl(pl.cover)} alt="" loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
                  : <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-gradient-to-br from-amber-600/30 to-fuchsia-700/30"><ListMusic className="h-10 w-10 text-white/70" /></div>}
                <p className="mt-2 truncate text-sm font-semibold text-white">{pl.name}</p>
                <p className="text-xs text-gray-400">{pl.songs} titre{pl.songs > 1 ? 's' : ''}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default UserProfile;
