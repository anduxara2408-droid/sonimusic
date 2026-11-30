import React from 'react';
import { BadgeCheck, Bell, CreditCard, Disc3, Headset, Heart, MessageCircle, Shield, ShieldAlert, Building2, UserPlus, Sparkles, Music } from 'lucide-react';
import Avatar from '../Avatar';

const ICONS = {
  follow: [UserPlus, 'text-sky-300 bg-sky-500/15'],
  comment: [MessageCircle, 'text-amber-300 bg-amber-500/15'],
  reaction: [Sparkles, 'text-pink-300 bg-pink-500/15'],
  like: [Heart, 'text-red-300 bg-red-500/15'],
  release: [Disc3, 'text-amber-300 bg-amber-500/15'],
  song: [Music, 'text-amber-300 bg-amber-500/15'],
  label: [Building2, 'text-violet-300 bg-violet-500/15'],
  payment: [CreditCard, 'text-emerald-300 bg-emerald-500/15'],
  payout: [CreditCard, 'text-emerald-300 bg-emerald-500/15'],
  ticket: [Headset, 'text-blue-300 bg-blue-500/15'],
  security: [ShieldAlert, 'text-red-300 bg-red-500/15'],
  admin: [Shield, 'text-amber-300 bg-amber-500/15'],
  verified: [BadgeCheck, 'text-emerald-300 bg-emerald-500/15'],
};

export const timeAgo = (d) => {
  const s = Math.max(1, Math.floor((Date.now() - new Date(d)) / 1000));
  if (s < 60) return 'à l’instant';
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `il y a ${Math.floor(s / 86400)} j`;
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

// Une ligne de notification : photo de la personne (ou icône), texte, date, point si non lue.
const NotifItem = ({ n, compact }) => {
  const [Icon, tone] = ICONS[n.type] || [Bell, 'text-gray-300 bg-white/10'];
  return (
    <div className={`flex items-start gap-3 ${compact ? 'px-3 py-2.5' : 'p-4'}`}>
      <div className="relative flex-shrink-0">
        {n.actorId ? <Avatar src={n.actorPic} name={n.actorName} size={compact ? 36 : 42} />
          : <span className={`flex items-center justify-center rounded-full ${tone} ${compact ? 'h-9 w-9' : 'h-11 w-11'}`}><Icon className="h-4 w-4" /></span>}
        {n.actorId && <span className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-[#161616] ${tone}`}><Icon className="h-3 w-3" /></span>}
      </div>
      <div className="min-w-0 flex-1">
        <p className={`text-sm ${n.read ? 'text-gray-300' : 'font-semibold text-white'}`}>{n.title}</p>
        {n.message && <p className={`text-xs text-gray-400 ${compact ? 'line-clamp-2' : ''}`}>{n.message}</p>}
        <p className={`mt-0.5 text-[11px] ${n.read ? 'text-gray-500' : 'text-amber-400'}`}>{timeAgo(n.createdAt)}</p>
      </div>
      {!n.read && <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-amber-400" />}
    </div>
  );
};

export default NotifItem;
