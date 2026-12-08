import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3, Clock, Headphones, Heart, MessageCircle, Music2, Plus, RefreshCw, Share2, Users, CheckCircle2, XCircle,
} from 'lucide-react';
import api, { formatCount } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Cover } from '../components/SongItems';
import { Audience, MyReleases, ProfileCompleteness, QuickActions, RevenueCard } from '../components/studio/StudioWidgets';

const statusLabel = {
  ACCEPTED: { text: 'En ligne', cls: 'bg-emerald-500/15 text-emerald-400', icon: CheckCircle2 },
  PENDING: { text: 'En vérification', cls: 'bg-amber-500/15 text-amber-400', icon: Clock },
  REJECTED: { text: 'Refusé', cls: 'bg-red-500/15 text-red-400', icon: XCircle },
};

// Invitations des labels et label actuel.
const MyLabel = () => {
  const [d, setD] = useState(null);
  const load = () => api.get('/api/me/labels').then(({ data }) => setD(data)).catch(() => setD(null));
  useEffect(() => { load(); }, []);
  if (!d || (!d.current && d.invitations.length === 0)) return null;
  const act = async (id, action) => {
    if (action === 'leave' && !window.confirm('Quitter ce label ?')) return;
    try { await api.post(`/api/me/labels/${id}/${action}`); } catch (e) { window.alert(e.response?.data?.error || 'Action impossible'); }
    load();
  };
  return (
    <section className="mt-8 rounded-2xl border border-sky-500/25 bg-sky-500/5 p-5">
      <h2 className="font-bold text-white">Label</h2>
      {d.current && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-300">Tu fais partie du label <Link to={`/label/${d.current.labelId}`} className="font-semibold text-sky-300 hover:underline">{d.current.labelName}</Link>.</p>
          <button onClick={() => act(d.current.id, 'leave')} className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-gray-300 hover:bg-white/5">Quitter le label</button>
        </div>
      )}
      {d.invitations.map((i) => (
        <div key={i.id} className="mt-3 rounded-xl bg-black/20 p-3">
          <p className="text-sm text-gray-200"><Link to={`/label/${i.labelId}`} className="font-semibold text-sky-300 hover:underline">{i.labelName}</Link>{i.labelVerified ? ' (vérifié)' : ''} t'invite à rejoindre son label.</p>
          {i.message && <p className="mt-1 text-xs italic text-gray-400">« {i.message} »</p>}
          <p className="mt-1 text-xs text-gray-500">Le label pourra voir tes statistiques. Il ne pourra pas modifier ton compte ni tes titres. Avant d’accepter, demande un contrat écrit et lis <Link to="/artistes-labels" className="text-sky-300 underline">la charte des labels</Link> : ce que ton label te doit.</p>
          <div className="mt-2 flex gap-2">
            <button onClick={() => act(i.id, 'accept')} className="rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-amber-400">Accepter</button>
            <button onClick={() => act(i.id, 'decline')} className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-gray-300 hover:bg-white/5">Refuser</button>
          </div>
        </div>
      ))}
    </section>
  );
};

const Kpi = ({ icon: Icon, label, value, hint }) => (
  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
    <div className="flex items-center gap-2 text-xs font-medium text-gray-400"><Icon className="h-4 w-4 text-amber-400" /> {label}</div>
    <p className="mt-2 text-2xl font-extrabold text-white">{formatCount(value)}</p>
    {hint && <p className="mt-0.5 text-[11px] text-gray-500">{hint}</p>}
  </div>
);

const ArtistDashboard = () => {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    api.get('/api/studio/stats')
      .then(({ data: d }) => setData(d))
      .catch((e) => setError(e.response?.status === 403
        ? "L'espace artiste est réservé aux comptes artistes et labels."
        : 'Impossible de charger les statistiques. Réessaie dans un instant.'));
  };
  useEffect(load, []);

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-gray-300">{error}</p>
        <button onClick={load} className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold text-white"><RefreshCw className="h-4 w-4" /> Réessayer</button>
      </div>
    );
  }
  if (!data) {
    return <div className="mx-auto max-w-6xl px-4 py-8"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/5" />)}</div></div>;
  }

  const { totals, daily, songs, hours = [] } = data;
  // Évolution par rapport aux 30 jours d'avant.
  const trend = (now, before) => {
    if (!before && !now) return 'Pas encore d’écoutes';
    if (!before) return 'Nouveau : aucune écoute le mois d’avant';
    const pct = Math.round(((now - before) / before) * 100);
    return `${pct >= 0 ? '▲ +' : '▼ '}${pct} % par rapport au mois d’avant`;
  };
  const maxH = Math.max(1, ...hours.map((x) => x.n));
  const bestH = hours.reduce((a, b) => (b.n > a.n ? b : a), { h: 0, n: 0 });
  const topSong = [...songs].sort((a, b) => b.plays30 - a.plays30)[0];
  const max = Math.max(1, ...daily.map((d) => d.plays));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-amber-400">Espace artiste</p>
          <h1 className="mt-1 text-3xl font-black text-white">Bonjour {user?.artistName || user?.name}</h1>
          <p className="mt-1 text-sm text-gray-400">Tes chiffres en temps réel, calculés sur les vraies écoutes.</p>
        </div>
        <Link to="/studio/publish" className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-5 py-3 text-sm font-bold text-black hover:bg-amber-400">
          <Plus className="h-4 w-4" /> Publier une sortie
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Headphones} label="Écoutes totales" value={totals.plays} hint={`${formatCount(totals.plays30)} ces 30 jours · ${trend(totals.plays30, totals.playsPrev30)}`} />
        <Kpi icon={Users} label="Auditeurs (30 j)" value={totals.listeners30} hint={`Personnes différentes · ${trend(totals.listeners30, totals.listenersPrev30)}`} />
        <Kpi icon={Users} label="Abonnés" value={totals.followers} hint={`+${totals.newFollowers30} ce mois-ci`} />
        <Kpi icon={Heart} label="J'aime" value={totals.likes} />
        <Kpi icon={MessageCircle} label="Commentaires" value={totals.comments} />
        <Kpi icon={Share2} label="Partages" value={totals.shares} />
        <Kpi icon={Music2} label="Titres en ligne" value={totals.published} hint={`${totals.songs} au total`} />
        <Kpi icon={Clock} label="En vérification" value={totals.pending} />
      </div>

      <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex items-center gap-2"><BarChart3 className="h-5 w-5 text-amber-400" /><h2 className="text-lg font-bold text-white">Écoutes des 30 derniers jours</h2></div>
        <div className="mt-5 flex h-40 items-end gap-[3px]">
          {daily.map((d) => (
            <div key={d.day} className="group relative flex-1">
              <div className="w-full rounded-t bg-amber-500/80 transition-colors group-hover:bg-amber-400" style={{ height: `${Math.max(2, (d.plays / max) * 150)}px` }} />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-black px-2 py-1 text-[11px] text-white group-hover:block">
                {new Date(d.day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · {d.plays} écoutes
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-gray-500">
          <span>{new Date(daily[0].day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
          <span>Aujourd'hui</span>
        </div>
      </section>

      {hours.some((x) => x.n > 0) && (
        <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center gap-2"><Clock className="h-5 w-5 text-amber-400" /><h2 className="text-lg font-bold text-white">Quand on t’écoute</h2></div>
          <p className="mt-1 text-sm text-gray-400">
            Tes fans écoutent surtout vers <b className="text-white">{bestH.h} h</b> (heure de Mauritanie).
            {topSong && topSong.plays30 > 0 ? <> Titre du mois : <b className="text-white">{topSong.title}</b> ({formatCount(topSong.plays30)} écoutes).</> : null}
            {' '}Publie et partage tes sons à ce moment-là pour être plus écouté.
          </p>
          <div className="mt-4 flex h-24 items-end gap-[3px]">
            {hours.map((x) => (
              <div key={x.h} className="group relative flex-1">
                <div className={`w-full rounded-t ${x.h === bestH.h ? 'bg-amber-400' : 'bg-amber-500/50'}`} style={{ height: `${Math.max(2, (x.n / maxH) * 90)}px` }} />
                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-black px-2 py-1 text-[11px] text-white group-hover:block">{x.h} h · {x.n} écoutes</div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-gray-500"><span>0 h</span><span>12 h</span><span>23 h</span></div>
        </section>
      )}

      <div className="mt-6"><QuickActions publicUrl={`/artist/${user?.id}`} /></div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <ProfileCompleteness user={user} kind="artist" />
        <RevenueCard />
      </div>

      <div className="mt-8"><Audience /></div>

      <MyLabel />
      <div className="mt-8 space-y-8"><MyReleases /></div>

      <section className="mt-8">
        <h2 className="text-lg font-bold text-white">Mes titres</h2>
        {songs.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-white/15 p-8 text-center">
            <p className="text-gray-300">Tu n'as encore publié aucun titre.</p>
            <Link to="/studio/publish" className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black"><Plus className="h-4 w-4" /> Publier mon premier titre</Link>
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-2xl border border-white/10">
            {songs.map((s) => {
              const st = statusLabel[s.status] || statusLabel.PENDING;
              return (
                <div key={s.id} className="flex flex-wrap items-center gap-3 border-b border-white/5 px-4 py-3 last:border-0 sm:flex-nowrap">
                  <Cover src={s.coverArt} alt={s.title} className="h-12 w-12 flex-shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/song/${s.id}`} className="block truncate text-sm font-semibold text-white hover:underline">{s.title}</Link>
                    <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}><st.icon className="h-3 w-3" /> {st.text}</span>
                    {s.status === 'REJECTED' && s.rejectionReason && <p className="mt-1 text-xs text-red-300">Motif : {s.rejectionReason}</p>}
                  </div>
                  <div className="grid w-full grid-cols-4 gap-2 text-center text-xs text-gray-400 sm:w-auto sm:gap-6">
                    <div><p className="font-bold text-white">{formatCount(s.plays)}</p>écoutes</div>
                    <div><p className="font-bold text-white">{formatCount(s.likes)}</p>j'aime</div>
                    <div><p className="font-bold text-white">{formatCount(s.comments)}</p>comm.</div>
                    <div><p className="font-bold text-white">{formatCount(s.shares)}</p>partages</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default ArtistDashboard;
