import React, { useCallback, useEffect, useState } from 'react';
import { EyeOff, Headphones, Heart, Mail, MessageCircle, Music, Search, Share2, Users, UserCheck, X } from 'lucide-react';
import SocialIcon from './SocialIcon';
import api, { formatCount } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { SOCIAL_NETWORKS, STREAMING_PLATFORMS, whatsappLink } from '../../lib/socials';
import AccountRow from './AccountRow';

// Compteurs publics d'un compte + listes d'abonnés / abonnements.
export const useSocial = (userId) => {
  const [s, setS] = useState(null);
  const load = useCallback(() => {
    if (!userId) return;
    api.get(`/api/users/${userId}/social`).then(({ data }) => setS(data)).catch(() => setS(null));
  }, [userId]);
  useEffect(() => { setS(null); load(); }, [load]);
  return [s, setS, load];
};

// Fenêtre « Abonnés / Abonnements ».
export const FollowListModal = ({ userId, initialTab = 'followers', social, onClose, onCountsChange }) => {
  const { user } = useAuth();
  const isMe = user?.id === Number(userId);
  const [tab, setTab] = useState(initialTab);
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [more, setMore] = useState(false);
  const [state, setState] = useState('loading');

  const fetchPage = useCallback(async (offset) => {
    const { data } = await api.get(`/api/users/${userId}/${tab}`, { params: { offset, q: q.trim() || undefined } });
    return data;
  }, [userId, tab, q]);

  useEffect(() => {
    let alive = true;
    setState('loading');
    const t = setTimeout(() => {
      fetchPage(0)
        .then((d) => { if (alive) { setRows(d.accounts); setMore(d.more); setState('ok'); } })
        .catch((e) => { if (alive) setState(e.response?.data?.hidden ? 'hidden' : 'error'); });
    }, q ? 250 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [fetchPage, q]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const loadMore = async () => {
    const d = await fetchPage(rows.length).catch(() => null);
    if (d) { setRows((r) => [...r, ...d.accounts]); setMore(d.more); }
  };
  const removeFollower = async (id) => {
    if (!window.confirm('Retirer ce compte de tes abonnés ? Il ne sera pas prévenu.')) return;
    const { data } = await api.delete(`/api/me/followers/${id}`).catch(() => ({ data: null }));
    if (data) { setRows((r) => r.filter((x) => x.id !== id)); onCountsChange?.({ followers: data.followers }); }
  };

  const tabs = [['followers', 'Abonnés', social?.followers], ['following', 'Abonnements', social?.following]];
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label="Abonnés et abonnements">
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border border-white/10 bg-[#141414] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-white/10 px-4 pt-4">
          {tabs.map(([k, l, n]) => (
            <button key={k} type="button" onClick={() => { setTab(k); setQ(''); }}
              className={`-mb-px border-b-2 px-3 pb-3 text-sm font-bold ${tab === k ? 'border-amber-400 text-white' : 'border-transparent text-gray-400 hover:text-white'}`}>
              {l}{n != null && <span className="ml-1.5 font-normal text-gray-400">{formatCount(n)}</span>}
            </button>
          ))}
          <button type="button" onClick={onClose} className="ml-auto mb-3 rounded-full p-1.5 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Fermer"><X className="h-5 w-5" /></button>
        </div>
        {state !== 'hidden' && (
          <div className="relative px-4 pt-3">
            <Search className="pointer-events-none absolute left-7 top-1/2 mt-1.5 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher" maxLength={80}
              className="w-full rounded-xl border border-white/10 bg-white/5 py-2 pl-10 pr-3 text-sm text-white placeholder-gray-500 outline-none focus:border-amber-500/60" />
          </div>
        )}
        <div className="min-h-[200px] flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
          {state === 'loading' && <p className="py-10 text-center text-sm text-gray-500">Chargement…</p>}
          {state === 'error' && <p className="py-10 text-center text-sm text-gray-400">Impossible de charger la liste.</p>}
          {state === 'hidden' && (
            <div className="py-12 text-center text-sm text-gray-400">
              <EyeOff className="mx-auto mb-2 h-6 w-6 text-gray-500" /> Ce compte a choisi de masquer ses abonnements.
            </div>
          )}
          {state === 'ok' && rows.length === 0 && (
            <p className="py-10 text-center text-sm text-gray-400">
              {q ? 'Aucun résultat.' : tab === 'followers' ? 'Pas encore d’abonnés.' : 'Ne suit encore personne.'}
            </p>
          )}
          {state === 'ok' && rows.length > 0 && (
            <ul className="divide-y divide-white/5">
              {rows.map((a) => (
                <AccountRow key={a.id} a={a} onClick={onClose}
                  extra={isMe && tab === 'followers' ? (
                    <button type="button" onClick={() => removeFollower(a.id)} className="flex-shrink-0 rounded-full px-2 py-1.5 text-xs font-semibold text-gray-400 hover:text-red-300">Retirer</button>
                  ) : null} />
              ))}
            </ul>
          )}
          {state === 'ok' && more && (
            <button type="button" onClick={loadMore} className="mt-2 w-full rounded-xl bg-white/5 py-2.5 text-sm font-semibold text-white hover:bg-white/10">Voir plus</button>
          )}
        </div>
      </div>
    </div>
  );
};

const Tile = ({ icon: Icon, value, label, onClick, hidden }) => {
  const body = (
    <>
      <Icon className="mx-auto h-4 w-4 text-amber-400" />
      <p className="mt-1 text-lg font-extrabold text-white">{hidden ? <span className="text-sm font-semibold text-gray-400">Masqué</span> : formatCount(value || 0)}</p>
      <p className="text-[11px] text-gray-400">{label}</p>
    </>
  );
  return onClick
    ? <button type="button" onClick={onClick} className="rounded-2xl bg-white/5 px-3 py-3 text-center transition hover:bg-white/10">{body}</button>
    : <div className="rounded-2xl bg-white/5 px-3 py-3 text-center">{body}</div>;
};

// Rangée de compteurs. creator = afficher écoutes et titres.
export const SocialStats = ({ userId, social, setSocial, creator = false }) => {
  const [open, setOpen] = useState(null);
  if (!social) return <div className={`mt-6 grid gap-3 ${creator ? 'grid-cols-3 sm:grid-cols-5' : 'grid-cols-3'}`}>{Array.from({ length: creator ? 5 : 3 }, (_, i) => <div key={i} className="h-[84px] animate-pulse rounded-2xl bg-white/5" />)}</div>;
  return (
    <>
      <div className={`mt-6 grid gap-3 ${creator ? 'grid-cols-3 sm:grid-cols-5' : 'grid-cols-3'}`}>
        <Tile icon={Users} value={social.followers} label="Abonnés" onClick={() => setOpen('followers')} />
        <Tile icon={UserCheck} value={social.following} hidden={social.following == null} label="Abonnements" onClick={() => setOpen('following')} />
        <Tile icon={Heart} value={social.likes} label="J’aime" />
        {creator && <Tile icon={Headphones} value={social.plays} label="Écoutes" />}
        {creator && <Tile icon={Music} value={social.songs} label="Titres" />}
      </div>
      {open && (
        <FollowListModal userId={userId} initialTab={open} social={social} onClose={() => setOpen(null)}
          onCountsChange={(c) => setSocial?.((s) => ({ ...s, ...c }))} />
      )}
    </>
  );
};

// Contacts publics, rangés en 3 lignes courtes : réseaux (logos), écouter ailleurs (petits boutons), contact (e-mail, site).
export const Contacts = ({ contacts, name }) => {
  if (!contacts) return null;
  const socials = SOCIAL_NETWORKS.filter((n) => contacts.socials?.[n.key]);
  const streams = STREAMING_PLATFORMS.filter((n) => contacts.socials?.[n.key]);
  const wa = whatsappLink(contacts.whatsapp, `Bonjour ${name || ''}, je vous contacte depuis DANBE MUSIC.`);
  if (!socials.length && !streams.length && !wa && !contacts.website && !contacts.contactEmail) return null;
  const pill = 'inline-flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/15';
  return (
    <div className="mt-3 w-full space-y-2.5">
      {(wa || socials.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="WhatsApp"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#25d366] text-white transition hover:scale-110">
              <SocialIcon name="whatsapp" className="h-5 w-5" />
            </a>
          )}
          {socials.map((n) => (
            <a key={n.key} href={contacts.socials[n.key]} target="_blank" rel="noopener noreferrer nofollow me" aria-label={n.label} title={n.label}
              className={`flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:scale-110 ${n.color}`}>
              <SocialIcon name={n.key} className="h-[18px] w-[18px]" />
            </a>
          ))}
        </div>
      )}
      {streams.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">Écouter sur</span>
          {streams.map((n) => (
            <a key={n.key} href={contacts.socials[n.key]} target="_blank" rel="noopener noreferrer nofollow me" className={pill}>
              <span className={`h-2 w-2 rounded-full ${n.dot}`} /> {n.label}
            </a>
          ))}
        </div>
      )}
      {(contacts.contactEmail || contacts.website) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {contacts.contactEmail && <a href={`mailto:${contacts.contactEmail}`} className={pill}><Mail className="h-3.5 w-3.5" /> {contacts.contactEmail}</a>}
          {contacts.website && (
            <a href={contacts.website} target="_blank" rel="noopener noreferrer nofollow" className={pill}>
              <Share2 className="h-3.5 w-3.5" /> {contacts.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').slice(0, 28)}
            </a>
          )}
        </div>
      )}
    </div>
  );
};
