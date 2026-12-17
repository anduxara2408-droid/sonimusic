import React, { useEffect, useState } from 'react';
import { profilePath } from '../lib/profile';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Clock, CreditCard, Headphones, Heart, ListMusic, Mic2, Settings, Sparkles, Users,
} from 'lucide-react';
import api, { formatCount } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import { SectionTitle, SongCard, SongRow } from '../components/SongItems';
import CommunitySelect from '../components/CommunitySelect';

const Stat = ({ icon: Icon, value, label, accent = 'text-amber-400' }) => (
  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
    <Icon className={`h-5 w-5 ${accent}`} />
    <p className="mt-2 text-2xl font-black text-white">{value}</p>
    <p className="text-xs text-gray-400">{label}</p>
  </div>
);

const BecomeArtist = () => {
  const { setSessionToken, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [artistName, setArtistName] = useState('');
  const [community, setCommunity] = useState('');
  const [accept, setAccept] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)} className="rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400">Devenir artiste</button>;
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const { data } = await api.post('/api/account/become-artist', { artistName, accept, community });
      setSessionToken(data.token);
      await refreshUser();
      navigate('/artist-dashboard');
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Impossible pour le moment.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="w-full space-y-2 sm:max-w-sm">
      <input value={artistName} onChange={(e) => setArtistName(e.target.value)} required minLength={2} maxLength={100} placeholder="Ton nom d'artiste"
        className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none" />
      <CommunitySelect value={community} onChange={setCommunity} className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none" />
      <label className="flex items-start gap-2 text-xs text-gray-300">
        <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 accent-amber-500" />
        <span>Je publierai uniquement de la musique dont j'ai les droits et j'accepte la <Link to="/artistes-labels" className="text-amber-400 underline">charte des artistes</Link>.</span>
      </label>
      {err && <p className="text-xs text-red-300">{err}</p>}
      <button disabled={busy || !accept} className="w-full rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy ? '…' : 'Passer en compte artiste'}</button>
    </form>
  );
};

const BecomeBeatmaker = () => {
  const { setSessionToken, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [artistName, setArtistName] = useState('');
  const [community, setCommunity] = useState('');
  const [accept, setAccept] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)} className="rounded-full border border-white/25 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10">Devenir beatmaker</button>;
  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const { data } = await api.post('/api/account/become-beatmaker', { artistName, accept, community });
      setSessionToken(data.token);
      await refreshUser();
      navigate('/beatmaker');
    } catch (e2) { setErr(e2.response?.data?.error || 'Impossible pour le moment.'); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="w-full space-y-2 sm:max-w-sm">
      <input value={artistName} onChange={(e) => setArtistName(e.target.value)} required minLength={2} maxLength={100} placeholder="Ton nom de beatmaker"
        className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none" />
      <CommunitySelect value={community} onChange={setCommunity} className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none" />
      <label className="flex items-start gap-2 text-xs text-gray-300">
        <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 accent-amber-500" />
        <span>Je vendrai uniquement des beats dont je suis l'auteur et dont j'ai les droits (samples compris).</span>
      </label>
      {err && <p className="text-xs text-red-300">{err}</p>}
      <button disabled={busy || !accept} className="w-full rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy ? '…' : 'Passer en compte beatmaker'}</button>
    </form>
  );
};

// Espace auditeur : son écoute, ses goûts, ses abonnements. Pas de publication.
const Dashboard = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api.get('/api/me/listener').then(({ data }) => setD(data)).catch(() => setErr('Impossible de charger ton espace.'));
  }, []);

  const name = user?.artistName || user?.name || '';
  const maxDay = d ? Math.max(1, ...d.daily.map((x) => x.plays)) : 1;
  const maxGenre = d?.genres?.[0]?.plays || 1;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      {location.state?.restored && (
        <div className="mb-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">Bon retour ! Ton compte est réactivé et la suppression prévue est annulée.</div>
      )}

      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-emerald-600/25 via-[#151210] to-[#0b0b0b] p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Avatar src={user?.profilePic} name={name} size={88} className="ring-4 ring-white/10" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">Mon espace</p>
            <h1 className="truncate text-3xl font-black text-white sm:text-4xl">Salut {name.split(' ')[0]}</h1>
            <p className="mt-1 text-sm text-gray-300">
              {d ? `${formatCount(d.totals.minutes30)} minutes d'écoute ces 30 derniers jours.` : 'Ton écoute, tes artistes, tes playlists.'}
            </p>
          </div>
          <div className="flex gap-2">
            <Link to={`/user/${user?.id}`} className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5">Mon profil</Link>
            <Link to="/settings" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15"><Settings className="h-4 w-4" /> Paramètres</Link>
          </div>
        </div>
      </section>

      {err && <p className="mt-6 text-center text-gray-400">{err}</p>}
      {!d && !err && <div className="flex justify-center py-16"><div className="h-10 w-10 animate-spin rounded-full border-t-2 border-emerald-500" /></div>}

      {d && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { to: '/favorites', icon: Heart, title: 'Titres aimés', sub: `${d.totals.favorites} titre${d.totals.favorites > 1 ? 's' : ''}` },
              { to: '/playlists', icon: ListMusic, title: 'Playlists', sub: `${d.totals.playlists} playlist${d.totals.playlists > 1 ? 's' : ''}` },
              { to: '/achats', icon: CreditCard, title: 'Mes achats', sub: 'Projets et téléchargements' },
              { to: '/radio', icon: Sparkles, title: 'Radio 24h/24', sub: 'Laisse-toi surprendre' },
            ].map((t) => (
              <Link key={t.to} to={t.to} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-emerald-500/40 hover:bg-white/[0.05]">
                <t.icon className="h-5 w-5 text-emerald-400" />
                <p className="mt-2 text-sm font-semibold text-white">{t.title}</p>
                <p className="text-xs text-gray-400">{t.sub}</p>
              </Link>
            ))}
          </div>

          {d.topArtists.length > 0 && (
            <section className="mt-10">
              <SectionTitle title="Mes artistes du moment" subtitle="Ceux que tu as le plus écoutés ces 3 derniers mois" />
              <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
                {d.topArtists.map((a, i) => (
                  <Link key={a.id} to={`/artist/${a.id}`} className="group text-center">
                    <div className="relative mx-auto w-fit">
                      <Avatar src={a.profilePic} name={a.name} size={88} className="ring-2 ring-transparent transition group-hover:ring-emerald-500" />
                      <span className="absolute -left-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-xs font-black text-black">{i + 1}</span>
                    </div>
                    <p className="mt-2 truncate text-sm font-semibold text-white">{a.name}</p>
                    <p className="text-xs text-gray-500">{a.plays} écoute{a.plays > 1 ? 's' : ''}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {d.fromFollowing.length > 0 && (
            <section className="mt-10">
              <SectionTitle title="Nouveautés de mes abonnements" />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {d.fromFollowing.map((s) => <SongCard key={s.id} song={s} list={d.fromFollowing} />)}
              </div>
            </section>
          )}

          <div className="mt-10 grid gap-8 lg:grid-cols-2">
            <section>
              <SectionTitle title="Mes titres les plus écoutés" />
              {d.topSongs.length ? d.topSongs.map((s, i) => <SongRow key={s.id} song={s} list={d.topSongs} rank={i + 1} />) : <p className="text-sm text-gray-500">Rien pour l'instant.</p>}
            </section>
            <section>
              <SectionTitle title="Écoutés récemment" />
              {d.recent.length ? d.recent.slice(0, 10).map((s) => <SongRow key={s.id} song={s} list={d.recent} />) : <p className="text-sm text-gray-500">Ton historique est vide.</p>}
            </section>
          </div>

          <details className="mt-10 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <summary className="cursor-pointer text-sm font-semibold text-gray-300">Mes statistiques d'écoute (30 jours)</summary>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat icon={Headphones} value={formatCount(d.totals.plays30)} label="Écoutes (30 jours)" />
            <Stat icon={Clock} value={formatCount(d.totals.minutes30)} label="Minutes écoutées" accent="text-sky-400" />
            <Stat icon={Users} value={d.totals.artists30} label="Artistes écoutés" accent="text-emerald-400" />
            <Stat icon={Heart} value={d.totals.favorites} label="Titres aimés" accent="text-rose-400" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <h2 className="font-bold text-white">Mon écoute sur 30 jours</h2>
              <div className="mt-4 flex h-28 items-end gap-[3px]">
                {d.daily.map((x) => (
                  <div key={x.day} title={`${new Date(x.day).toLocaleDateString('fr-FR')} : ${x.plays} écoute(s)`} className="flex-1 rounded-t bg-emerald-500/80 hover:bg-emerald-400" style={{ height: `${Math.max(3, (x.plays / maxDay) * 100)}%` }} />
                ))}
              </div>
              {d.totals.playsAll === 0 && <p className="mt-3 text-sm text-gray-400">Lance un titre : tes statistiques apparaîtront ici.</p>}
            </section>
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <h2 className="font-bold text-white">Mes genres</h2>
              {d.genres.length === 0 ? <p className="mt-3 text-sm text-gray-500">Pas encore assez d'écoutes.</p> : (
                <div className="mt-4 space-y-3">
                  {d.genres.map((g) => (
                    <div key={g.genre}>
                      <div className="flex justify-between text-xs text-gray-300"><span>{g.genre}</span><span>{g.plays}</span></div>
                      <div className="mt-1 h-2 rounded-full bg-white/10"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${(g.plays / maxGenre) * 100}%` }} /></div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          </details>

          <section className="mt-10">
            <SectionTitle title={`Mes abonnements (${d.totals.following})`} action={<Link to="/artists" className="text-sm font-semibold text-gray-400 hover:text-white">Découvrir des artistes</Link>} />
            {d.following.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-sm text-gray-400">Tu ne suis encore personne. Abonne-toi à tes artistes pour ne rater aucune sortie.</p>
            ) : (
              <div className="flex gap-4 overflow-x-auto pb-2">
                {d.following.map((a) => (
                  <Link key={a.id} to={profilePath(a.role, a.id)} className="w-20 flex-shrink-0 text-center">
                    <Avatar src={a.profilePic} name={a.name} size={72} className="mx-auto" />
                    <p className="mt-1 truncate text-xs text-gray-300">{a.name}</p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {user?.role === 'LISTENER' && (
            <section className="mt-10 flex flex-col items-start gap-4 rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <Mic2 className="h-8 w-8 text-amber-400" />
                <div>
                  <p className="font-bold text-white">Tu fais de la musique ?</p>
                  <p className="text-sm text-gray-300">Crée un compte artiste pour publier tes titres, les vendre et suivre tes revenus.</p>
                </div>
              </div>
              <BecomeArtist />
            </section>
          )}
          {user?.role === 'LISTENER' && (
            <section className="mt-4 flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="font-bold text-white">Tu produis des beats ?</p><p className="text-sm text-gray-300">Vends tes instrumentaux avec des licences, propose tes services et invite des artistes.</p></div>
              <BecomeBeatmaker />
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default Dashboard;
