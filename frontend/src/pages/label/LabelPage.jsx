import OfficialProfile from './OfficialProfile';
import OfficialPosts from '../../components/home/OfficialPosts';
import React, { useEffect, useState } from 'react';
import ShareLink from '../../components/ShareLink';
import { Link, useParams } from 'react-router-dom';
import { Building2, MapPin } from 'lucide-react';
import api from '../../lib/api';
import { isOfficialAccount } from '../../lib/official';
import Avatar from '../../components/Avatar';
import { SectionTitle, SongCard } from '../../components/SongItems';
import { useAuth } from '../../context/AuthContext';
import { CertifiedInfo } from '../../components/BadgeInfo';
import MessageButton from '../../components/chat/MessageButton';
import FollowButton from '../../components/social/FollowButton';
import { Contacts, SocialStats, useSocial } from '../../components/social/ProfileSocial';

// Page publique d'un label : présentation, artistes, dernières sorties.
const LabelPage = () => {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const { user } = useAuth();
  const [social, setSocial] = useSocial(id);

  useEffect(() => {
    setD(null);
    api.get(`/api/labels/${id}`).then(({ data }) => setD(data)).catch(() => setError('Ce label est introuvable.'));
  }, [id]);

  if (error) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-gray-300">{error}</div>;
  if (!d) return <div className="flex justify-center py-20"><div className="h-10 w-10 animate-spin rounded-full border-t-2 border-amber-500" /></div>;

  const { label, artists, songs } = d;
  if (isOfficialAccount({ role: 'LABEL', handle: label.handle })) return <OfficialProfile label={label} social={social} setSocial={setSocial} isMe={user?.id === label.id} />;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-sky-600/20 via-transparent to-amber-600/20 p-6 sm:p-10">
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
          <Avatar src={label.profilePic} name={label.name} size={112} className="ring-4 ring-white/10" />
          <div className="min-w-0">
            <p className="flex items-center justify-center gap-1 text-xs font-bold uppercase tracking-widest text-sky-400 sm:justify-start"><Building2 className="h-3.5 w-3.5" /> {isOfficialAccount({ role: 'LABEL', handle: label.handle }) ? 'Compte officiel' : 'Label'}</p>
            <h1 className="mt-1 flex items-center justify-center gap-2 break-words text-3xl font-black text-white sm:justify-start sm:text-5xl">
              {label.name}{label.certified && <CertifiedInfo name={label.name} teamVerified={label.teamVerified} className="h-7 w-7" />}
            </h1>
            <div className="mt-2 flex justify-center sm:justify-start"><ShareLink kind="account" id={id} title={label.name} /></div>
            <p className="mt-2 flex items-center justify-center gap-3 text-sm text-gray-300 sm:justify-start">
              {label.country && <span className="flex items-center gap-1"><MapPin className="h-4 w-4" /> {label.country}</span>}
              {artists.length > 0 && <span>{artists.length} artiste{artists.length > 1 ? 's' : ''}</span>}
            </p>
            {label.handle && <p className="text-sm text-gray-400">@{label.handle}</p>}
            {social?.followsYou && user?.id !== label.id && <p className="mt-1 text-xs font-semibold text-gray-300">Vous suit</p>}
            {label.bio && <p className="mt-3 max-w-2xl whitespace-pre-wrap text-sm text-gray-300">{label.bio}</p>}
            <div className="flex justify-center sm:justify-start"><Contacts contacts={social?.contacts} name={label.name} /></div>
          </div>
        </div>
        {user?.id !== label.id && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
            <FollowButton userId={label.id} role="LABEL" following={social?.isFollowing} followsYou={social?.followsYou}
              onChange={(x) => setSocial((v) => (v ? { ...v, isFollowing: x.following, followers: x.followers } : v))} />
            <MessageButton userId={label.id} role="LABEL" />
          </div>
        )}
      </section>

      <SocialStats userId={label.id} social={social} setSocial={setSocial} />

      {artists.length > 0 && (
      <section className="mt-10">
        <SectionTitle title="Artistes du label" />
        {(
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {artists.map((a) => (
              <Link key={a.id} to={`/artist/${a.id}`} className="group flex flex-col items-center text-center">
                <Avatar src={a.profilePic} name={a.name} size={96} className="ring-2 ring-transparent transition group-hover:ring-amber-500" />
                <p className="mt-2 w-full truncate text-sm font-semibold text-white">{a.name}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
      )}

      <OfficialPosts labelId={label.id} />

      {songs.length > 0 && (
        <section className="mt-10">
          <SectionTitle title="Dernières sorties" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {songs.map((s) => <SongCard key={s.id} song={s} list={songs} />)}
          </div>
        </section>
      )}
    </div>
  );
};

export default LabelPage;
