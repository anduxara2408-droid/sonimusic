import React, { useEffect, useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import Avatar from '../../components/Avatar';
import { CertifiedInfo } from '../../components/BadgeInfo';
import MessageButton from '../../components/chat/MessageButton';
import FollowButton from '../../components/social/FollowButton';
import ShareLink from '../../components/ShareLink';
import { Contacts } from '../../components/social/ProfileSocial';
import OfficialFeed from '../../components/official/OfficialFeed';
import { RadioButton, Showcase, StatusBanner } from '../../components/official/Showcase';
import { Newcomers, Stats } from '../../components/official/Community';
import IdeasBoard from '../../components/official/IdeasBoard';
import About from '../../components/official/About';
import api, { formatCount } from '../../lib/api';

const TABS = [['home', 'Accueil'], ['posts', 'Publications'], ['news', 'Quoi de neuf'], ['ideas', 'Idées'], ['about', 'Notre histoire']];
const tabFromHash = () => {
  const h = typeof window !== 'undefined' ? window.location.hash : '';
  if (/^#post-\d+$/.test(h)) return 'posts';
  const t = h.replace('#', '');
  return TABS.some(([id]) => id === t) ? t : 'home';
};

// Profil du compte officiel DANBE MUSIC : en-tête réduit, bandeau d'état, puis onglets
// (accueil avec vitrine, publications, nouveautés du site, boîte à idées, histoire).
const OfficialProfile = ({ label, social, setSocial, isMe }) => {
  const [tab, setTab] = useState(tabFromHash);
  const [show, setShow] = useState(null);
  useEffect(() => { api.get('/api/official/showcase').then(({ data }) => setShow(data)).catch(() => setShow({})); }, []);
  const go = (id) => { setTab(id); try { window.history.replaceState(null, '', id === 'home' ? window.location.pathname : `#${id}`); } catch { /* ignoré */ } };

  return (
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

      <div className="mt-4"><StatusBanner status={show?.status} /></div>

      <nav aria-label="Sections du profil" className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4">
        {TABS.map(([id, l]) => (
          <button key={id} type="button" onClick={() => go(id)} aria-current={tab === id ? 'page' : undefined}
            className={`flex-shrink-0 rounded-full border px-4 py-2 text-sm font-bold transition ${tab === id ? 'border-amber-500 bg-amber-500 text-black' : 'border-white/10 text-gray-300 hover:border-white/30'}`}>{l}</button>
        ))}
      </nav>

      {tab === 'home' && (
        <div className="space-y-6">
          <RadioButton />
          <Showcase data={show} setData={setShow} />
          <Newcomers />
          <Stats />
        </div>
      )}
      {tab === 'posts' && <OfficialFeed officialId={label.id} profilePic={label.profilePic} name={label.name} />}
      {tab === 'news' && (
        <div>
          <p className="mb-4 text-sm text-gray-400">Les changements et nouvelles fonctions du site, du plus récent au plus ancien.</p>
          <OfficialFeed officialId={label.id} profilePic={label.profilePic} name={label.name} kind="update" />
        </div>
      )}
      {tab === 'ideas' && <IdeasBoard />}
      {tab === 'about' && <div className="space-y-6"><About /><Stats /></div>}
    </div>
  );
};

export default OfficialProfile;
