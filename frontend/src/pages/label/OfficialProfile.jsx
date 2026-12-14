import React from 'react';
import { BadgeCheck } from 'lucide-react';
import Avatar from '../../components/Avatar';
import { CertifiedInfo } from '../../components/BadgeInfo';
import MessageButton from '../../components/chat/MessageButton';
import FollowButton from '../../components/social/FollowButton';
import ShareLink from '../../components/ShareLink';
import { Contacts } from '../../components/social/ProfileSocial';
import OfficialFeed from '../../components/official/OfficialFeed';
import { formatCount } from '../../lib/api';

// Profil du compte officiel SONIMUSIC : un en-tête réduit et, dessous, le fil des publications.
const OfficialProfile = ({ label, social, setSocial, isMe }) => (
  <div className="mx-auto w-full max-w-2xl px-4 py-5 sm:px-6">
    <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-sky-600/15 via-transparent to-amber-600/15 p-4">
      <div className="flex items-center gap-3">
        <Avatar src={label.profilePic} name={label.name} size={60} className="ring-2 ring-white/10" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-sky-400"><BadgeCheck className="h-3.5 w-3.5" /> Compte officiel</p>
          <h1 className="flex items-center gap-1.5 truncate text-xl font-black text-white">{label.name}{label.certified && <CertifiedInfo name={label.name} teamVerified={label.teamVerified} className="h-5 w-5" />}</h1>
          <p className="truncate text-xs text-gray-400">@{label.handle}{social ? ` · ${formatCount(social.followers || 0)} abonné${(social.followers || 0) > 1 ? 's' : ''}` : ''}</p>
        </div>
        <ShareLink kind="account" id={label.id} title={label.name} />
      </div>
      {label.bio && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-gray-300">{label.bio}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!isMe && (
          <>
            <FollowButton userId={label.id} role="LABEL" following={social?.isFollowing} followsYou={social?.followsYou}
              onChange={(x) => setSocial((v) => (v ? { ...v, isFollowing: x.following, followers: x.followers } : v))} />
            <MessageButton userId={label.id} role="LABEL" />
          </>
        )}
        <Contacts contacts={social?.contacts} name={label.name} />
      </div>
    </section>

    <div className="mt-6"><OfficialFeed officialId={label.id} profilePic={label.profilePic} name={label.name} /></div>
  </div>
);

export default OfficialProfile;
