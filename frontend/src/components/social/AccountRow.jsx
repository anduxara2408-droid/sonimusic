import React from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import Avatar from '../Avatar';
import FollowButton from './FollowButton';
import MessageButton from '../chat/MessageButton';
import { formatCount } from '../../lib/api';
import { profilePath, ROLE_BADGE, ROLE_LABEL } from '../../lib/profile';

// Une ligne « compte » : photo, nom, rôle, abonnés, boutons Suivre et Message.
const AccountRow = ({ a, onClick, extra = null, showMessage = false }) => (
  <li className="flex items-center gap-3 py-2.5">
    <Link to={profilePath(a.role, a.id)} onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3">
      <Avatar src={a.profilePic} name={a.name} size={48} />
      <span className="min-w-0">
        <span className="flex items-center gap-1 truncate font-semibold text-white">
          <span className="truncate">{a.name}</span>
          {a.labelVerified && <BadgeCheck className="h-4 w-4 flex-shrink-0 text-sky-400" aria-label="Vérifié" />}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-400">
          {a.handle && <span className="truncate">@{a.handle}</span>}
          <span className={`rounded px-1.5 py-px text-[10px] font-bold uppercase ${ROLE_BADGE[a.role] || ROLE_BADGE.LISTENER}`}>{ROLE_LABEL[a.role] || 'Compte'}</span>
          <span>{formatCount(a.followers || 0)} abonné{a.followers > 1 ? 's' : ''}</span>
          {a.songs > 0 && <span>{a.songs} titre{a.songs > 1 ? 's' : ''}</span>}
          {a.followsYou && <span className="rounded bg-white/10 px-1.5 py-px text-[10px] font-semibold text-gray-200">Vous suit</span>}
        </span>
      </span>
    </Link>
    {showMessage && <span className="hidden sm:block"><MessageButton userId={a.id} role={a.role} className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/10" /></span>}
    <FollowButton small userId={a.id} role={a.role} following={a.isFollowing} followsYou={a.followsYou} />
    {extra}
  </li>
);

export default AccountRow;
