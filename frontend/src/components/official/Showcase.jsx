import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, BellRing, CalendarDays, Heart, Image as ImageIcon, Pause, Play, Radio as RadioIcon, Sparkles, Info, AlertTriangle, CheckCircle2 } from 'lucide-react';
import api, { artistNameOf, mediaUrl } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { usePlayer } from '../../context/PlayerContext';
import { Cover } from '../Cover';
import Avatar from '../Avatar';
import { shareCard } from '../../lib/shareCard';

const Title = ({ icon: Icon, children, tone = 'text-amber-400' }) => (
  <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-gray-300"><Icon className={`h-4 w-4 ${tone}`} />{children}</h2>
);

// Bandeau d'état du site (maintenance, panne, information).
export const StatusBanner = ({ status }) => {
  if (!status) return null;
  const s = { info: ['border-sky-500/40 bg-sky-500/10 text-sky-100', Info], warn: ['border-orange-500/50 bg-orange-500/10 text-orange-100', AlertTriangle], ok: ['border-emerald-500/40 bg-emerald-500/10 text-emerald-100', CheckCircle2] }[status.level] || [];
  const Icon = s[1] || Info;
  return (
    <div role="status" className={`mb-4 flex items-start gap-3 rounded-2xl border p-3.5 text-sm ${s[0]}`}>
      <Icon className="mt-0.5 h-5 w-5 flex-shrink-0" /><p className="font-medium">{status.text}</p>
    </div>
  );
};

export const RadioButton = () => (
  <Link to="/radio" className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-gradient-to-r from-rose-600/20 to-amber-600/10 p-4 transition hover:border-rose-400/60">
    <span className="flex items-center gap-3">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-500 text-white"><RadioIcon className="h-5 w-5" /></span>
      <span><b className="block text-white">Radio DANBE MUSIC</b><span className="text-xs text-gray-300">Écouter en direct, 24 h sur 24</span></span>
    </span>
    <span className="rounded-full bg-white px-4 py-1.5 text-xs font-extrabold text-black">Écouter</span>
  </Link>
);

// Coup de coeur : un titre choisi par DANBE MUSIC, jouable sans quitter le profil.
const CoupDeCoeur = ({ coup }) => {
  const { current, isPlaying, playSong, toggle } = usePlayer();
  const [msg, setMsg] = useState('');
  const s = coup.song;
  const active = current?.id === s.id;
  const press = () => (active ? toggle() : playSong(s, [s]));
  const share = async () => {
    setMsg('');
    try {
      const r = await shareCard(
        { badge: 'Coup de cœur', title: s.title, text: `de ${artistNameOf(s)}${coup.note ? `\n${coup.note}` : ''}`, imageUrl: mediaUrl(s.coverArt) },
        { fileName: 'coup-de-coeur-sonimusic.png', shareText: `Coup de cœur DANBE MUSIC : ${s.title} de ${artistNameOf(s)}`, shareUrl: `${window.location.origin}/song/${s.id}` },
      );
      if (r === 'downloaded') setMsg('Image enregistrée.');
    } catch { setMsg('Image impossible pour le moment.'); }
  };
  return (
    <section className="overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-600/15 via-transparent to-transparent p-4">
      <Title icon={Heart} tone="text-rose-400">Coup de cœur DANBE MUSIC</Title>
      <div className="flex items-center gap-4">
        <div className="relative h-28 w-28 flex-shrink-0 sm:h-32 sm:w-32">
          <Cover src={s.coverArt || s.artist?.profilePic} alt={s.title} className="h-full w-full rounded-2xl" />
          <button type="button" onClick={press} aria-label={active && isPlaying ? 'Pause' : 'Lecture'}
            className="absolute bottom-2 right-2 flex h-11 w-11 items-center justify-center rounded-full bg-amber-500 text-black shadow-xl transition hover:scale-105">
            {active && isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <Link to={`/song/${s.id}`} className="block truncate text-lg font-extrabold text-white hover:underline">{s.title}</Link>
          {s.artist?.id && <Link to={`/artist/${s.artist.id}`} className="block truncate text-sm text-gray-300 hover:underline">{artistNameOf(s)}</Link>}
          {coup.note && <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-gray-300">{coup.note}</p>}
          <button type="button" onClick={share} className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:border-amber-500 hover:text-amber-300"><ImageIcon className="h-3.5 w-3.5" /> Partager en image</button>
          {msg && <span className="ml-2 text-xs text-gray-400">{msg}</span>}
        </div>
      </div>
    </section>
  );
};

const Pepite = ({ pepite }) => {
  const a = pepite.artist;
  return (
    <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
      <Title icon={Sparkles}>Pépite de la semaine</Title>
      <div className="flex items-center gap-4">
        <Link to={`/artist/${a.id}`}><Avatar src={a.profilePic} name={a.name} size={84} className="ring-2 ring-amber-500/50" /></Link>
        <div className="min-w-0 flex-1">
          <Link to={`/artist/${a.id}`} className="block truncate text-lg font-extrabold text-white hover:underline">{a.name}</Link>
          <p className="text-xs text-gray-400">{[a.city, a.country].filter(Boolean).join(', ')}{a.songs ? `${a.city || a.country ? ' · ' : ''}${a.songs} titre${a.songs > 1 ? 's' : ''}` : ''}</p>
          <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-gray-300">{pepite.note || a.bio}</p>
          <Link to={`/artist/${a.id}`} className="mt-3 inline-block rounded-full bg-amber-500 px-4 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400">Découvrir et s’abonner</Link>
        </div>
      </div>
    </section>
  );
};

const frDay = (d) => new Date(d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' });
const KIND = { SINGLE: 'Single', EP: 'EP', MIXTAPE: 'Mixtape', ALBUM: 'Album' };

// Calendrier des sorties à venir (précommandes) avec rappel.
const Calendar = ({ items, onChange }) => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(0);
  const toggle = async (r) => {
    if (!isAuthenticated) { navigate('/login'); return; }
    setBusy(r.id);
    try {
      const { data } = await api.post(`/api/official/reminders/${r.id}`);
      onChange((list) => list.map((x) => (x.id === r.id ? { ...x, remindMe: data.remindMe, reminders: x.reminders + (data.remindMe ? 1 : -1) } : x)));
    } catch { /* ignoré */ }
    setBusy(0);
  };
  return (
    <section>
      <Title icon={CalendarDays} tone="text-fuchsia-400">Prochaines sorties</Title>
      <ul className="space-y-3">
        {items.map((r) => (
          <li key={r.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
            <Link to={`/release/${r.id}`} className="h-16 w-16 flex-shrink-0"><Cover src={r.coverUrl} alt={r.title} className="h-full w-full rounded-xl" /></Link>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-fuchsia-300">{frDay(r.releaseDate)}</p>
              <Link to={`/release/${r.id}`} className="block truncate font-bold text-white hover:underline">{r.title}</Link>
              <p className="truncate text-xs text-gray-400">{r.artist} · {KIND[r.kind] || 'Sortie'}</p>
            </div>
            <button type="button" onClick={() => toggle(r)} disabled={busy === r.id} aria-pressed={r.remindMe}
              className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition ${r.remindMe ? 'bg-fuchsia-500 text-white' : 'border border-white/20 text-gray-200 hover:border-fuchsia-400'}`}>
              {r.remindMe ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}{r.remindMe ? 'Je suis prévenu' : 'Me prévenir'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

export const Showcase = ({ data, setData }) => {
  if (!data) return null;
  const { coup, pepite, upcoming } = data;
  return (
    <div className="space-y-5">
      {coup && <CoupDeCoeur coup={coup} />}
      {pepite && <Pepite pepite={pepite} />}
      {upcoming?.length > 0 && <Calendar items={upcoming} onChange={(fn) => setData((d) => ({ ...d, upcoming: fn(d.upcoming) }))} />}
      {!coup && !pepite && !(upcoming?.length > 0) && (
        <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 text-center text-sm text-gray-400">Le coup de cœur, la pépite de la semaine et les prochaines sorties apparaîtront ici.</div>
      )}
    </div>
  );
};
