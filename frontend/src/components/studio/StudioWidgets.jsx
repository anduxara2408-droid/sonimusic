import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, CircleHelp, CreditCard, Edit, Eye, Headset, MapPin, Share2, Users } from 'lucide-react';
import api, { formatCount } from '../../lib/api';
import Avatar from '../Avatar';
import { Cover } from '../SongItems';
import FixReleaseButton from './FixReleaseButton';

// Éléments communs à l'espace artiste et à l'espace label.

const releaseStatus = {
  PUBLISHED: ['En ligne', 'bg-emerald-500/15 text-emerald-400'],
  PREORDER: ['Précommande', 'bg-sky-500/15 text-sky-400'],
  PENDING_REVIEW: ['En vérification', 'bg-amber-500/15 text-amber-400'],
  REJECTED: ['Refusée', 'bg-red-500/15 text-red-400'],
  TAKEN_DOWN: ['Retirée', 'bg-red-500/15 text-red-400'],
};

// Profil complet = plus de chances d'être découvert et contacté.
export const ProfileCompleteness = ({ user, kind = 'artist' }) => {
  if (!user) return null;
  const socials = user.socials && typeof user.socials === 'object' ? Object.values(user.socials).filter(Boolean).length : 0;
  const checks = [
    [Boolean(user.profilePic), 'Photo de profil', '/settings?tab=profil'],
    [Boolean(user.artistName), kind === 'label' ? 'Nom du label' : 'Nom d’artiste', '/settings?tab=profil'],
    [String(user.bio || '').length >= 40, 'Biographie (40 caractères ou plus)', '/settings?tab=profil'],
    [Boolean(user.country && user.city), 'Pays et ville', '/settings?tab=profil'],
    [socials > 0 || Boolean(user.website), 'Réseaux sociaux ou site', '/settings?tab=reseaux'],
    [Boolean(user.whatsapp), 'Contact WhatsApp (pros et fans)', '/settings?tab=reseaux'],
    ...(kind === 'artist' ? [[Array.isArray(user.pinnedSongIds) && user.pinnedSongIds.length > 0, 'Titres épinglés sur ta page', '/settings?tab=epingles']] : []),
    [Boolean(user.emailVerified), 'Adresse e-mail confirmée', '/settings?tab=securite'],
  ];
  const done = checks.filter((c) => c[0]).length;
  const pct = Math.round((done / checks.length) * 100);
  if (pct === 100) return null;
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-white">Profil complet à {pct} %</h2>
        <span className="text-xs text-gray-400">{done}/{checks.length}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500" style={{ width: `${pct}%` }} /></div>
      <ul className="mt-4 space-y-1.5">
        {checks.filter((c) => !c[0]).map(([, label, to]) => (
          <li key={label}>
            <Link to={to} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm text-gray-300 hover:bg-white/5">
              <span className="flex items-center gap-2"><span className="h-4 w-4 rounded-full border border-white/25" />{label}</span>
              <ChevronRight className="h-4 w-4 text-gray-500" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

export const QuickActions = ({ publicUrl, official = false }) => {
  const share = async () => {
    const url = `${window.location.origin}${publicUrl}`;
    try {
      if (navigator.share) await navigator.share({ url, title: 'DANBE MUSIC' });
      else { await navigator.clipboard.writeText(url); window.alert('Lien copié.'); }
    } catch { /* partage annulé */ }
  };
  const items = [
    { to: publicUrl, icon: Eye, label: 'Voir ma page publique' },
    { onClick: share, icon: Share2, label: 'Partager ma page' },
    { to: '/settings?tab=profil', icon: Edit, label: 'Modifier mon profil' },
    { to: '/contact?type=artiste', icon: Headset, label: 'Service client' },
    { to: '/artistes-labels', icon: CircleHelp, label: 'Règles artistes et labels' },
  ].filter((i) => !(official && i.label === 'Règles artistes et labels'));
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {items.map((i) => {
        const cls = 'flex flex-shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-gray-200 hover:border-amber-500/40 hover:text-white';
        return i.to
          ? <Link key={i.label} to={i.to} className={cls}><i.icon className="h-4 w-4 text-amber-400" />{i.label}</Link>
          : <button key={i.label} onClick={i.onClick} className={cls}><i.icon className="h-4 w-4 text-amber-400" />{i.label}</button>;
      })}
    </div>
  );
};

// Ventes et revenus du créateur.
export const RevenueCard = () => {
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/api/studio/earnings').then(({ data }) => setD(data)).catch(() => setD(false)); }, []);
  const mru = (n) => `${Number(n || 0).toLocaleString('fr-FR')} MRU`;
  return (
    <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-bold text-white"><CreditCard className="h-5 w-5 text-emerald-400" /> Ventes et revenus</h2>
        <Link to="/revenus" className="text-sm font-semibold text-emerald-300 hover:underline">Détails</Link>
      </div>
      {d ? (
        <div className="mt-3 grid grid-cols-3 gap-3">
          <div><p className="text-xs text-gray-400">Solde</p><p className="text-lg font-black text-emerald-300">{mru(d.balance)}</p></div>
          <div><p className="text-xs text-gray-400">Ventes</p><p className="text-lg font-black text-white">{d.sales}</p></div>
          <div><p className="text-xs text-gray-400">30 jours</p><p className="text-lg font-black text-white">{mru(d.earned30)}</p></div>
        </div>
      ) : <p className="mt-2 text-sm text-gray-300">Sur chaque vente confirmée, tu reçois <b className="text-white">60 %</b> du prix.</p>}
      <p className="mt-3 text-xs text-gray-500">Versements faits par l’équipe DANBE MUSIC dès 500 MRU de solde, sur Bankily, Masrvi ou Wave.</p>
    </section>
  );
};

export const Audience = ({ scope }) => {
  const [d, setD] = useState(null);
  useEffect(() => {
    api.get('/api/studio/audience', { params: scope ? { scope } : {} }).then(({ data }) => setD(data)).catch(() => setD(null));
  }, [scope]);
  if (!d) return null;
  const maxC = Math.max(1, ...d.countries.map((c) => c.listeners));
  const maxH = Math.max(1, ...d.byHour.map((h) => h.plays));
  const peak = d.byHour.reduce((a, b) => (b.plays > a.plays ? b : a), d.byHour[0]);
  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="flex items-center gap-2 font-bold text-white"><MapPin className="h-5 w-5 text-amber-400" /> D’où on t’écoute</h2>
        <p className="text-xs text-gray-500">Auditeurs connectés, 90 derniers jours</p>
        {d.countries.length === 0 ? <p className="mt-4 text-sm text-gray-500">Pas encore assez de données.</p> : (
          <ul className="mt-4 space-y-2">
            {d.countries.map((c) => (
              <li key={c.country} className="text-sm">
                <div className="flex justify-between text-gray-300"><span className="truncate">{c.country}</span><span className="text-gray-400">{c.listeners}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-500" style={{ width: `${(c.listeners / maxC) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        )}
        {d.cities?.length > 0 && (
          <>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-gray-500">Villes</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {d.cities.map((c) => <li key={c.city} className="rounded-full bg-white/10 px-3 py-1 text-xs text-gray-200">{c.city} <b className="text-amber-300">{c.listeners}</b></li>)}
            </ul>
          </>
        )}
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="flex items-center gap-2 font-bold text-white"><Users className="h-5 w-5 text-amber-400" /> Tes fans les plus fidèles</h2>
        <p className="text-xs text-gray-500">Remercie-les, ils font vivre ta musique</p>
        {d.fans.length === 0 ? <p className="mt-4 text-sm text-gray-500">Pas encore de fan connecté.</p> : (
          <ul className="mt-4 space-y-2.5">
            {d.fans.map((f, i) => (
              <li key={f.id} className="flex items-center gap-3 text-sm">
                <span className="w-4 text-right text-xs font-bold text-gray-500">{i + 1}</span>
                <Avatar src={f.profilePic} name={f.name} size={30} />
                <Link to={`/user/${f.id}`} className="min-w-0 flex-1 truncate text-gray-200 hover:text-amber-400">{f.name}</Link>
                <span className="text-xs text-gray-400">{formatCount(f.plays)} écoutes</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="font-bold text-white">À quelle heure on t’écoute</h2>
        <p className="text-xs text-gray-500">{d.total ? `Pic vers ${peak.h} h (heure de Nouakchott) : publie et partage à ce moment-là` : 'Heure de Nouakchott'}</p>
        <div className="mt-4 flex h-28 items-end gap-[2px]">
          {d.byHour.map((h) => (
            <div key={h.h} title={`${h.h} h : ${h.plays} écoute(s)`} className={`flex-1 rounded-t ${h.plays ? 'bg-sky-500' : 'bg-white/10'}`} style={{ height: `${Math.max(4, (h.plays / maxH) * 100)}%` }} />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-gray-500"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>23 h</span></div>
        {d.total > 0 && <p className="mt-3 text-xs text-gray-500">{Math.round((d.logged / d.total) * 100)} % des écoutes viennent d’auditeurs connectés.</p>}
      </div>
    </section>
  );
};

export const MyReleases = ({ title = 'Mes sorties' }) => {
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/api/releases/mine').then(({ data }) => setD(data)).catch(() => setD({ releases: [], strikes: [] })); }, []);
  if (!d) return null;
  return (
    <>
      {d.strikes.length > 0 && (
        <section className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5">
          <h2 className="font-bold text-red-200">Avertissements : {d.strikes.length}/{d.maxStrikes}</h2>
          <p className="mt-1 text-sm text-red-100/80">Chaque avertissement expire après 90 jours. À {d.maxStrikes}, la publication est suspendue.</p>
          <ul className="mt-3 space-y-1 text-sm text-red-100">
            {d.strikes.map((s) => <li key={s.createdAt}>{new Date(s.createdAt).toLocaleDateString('fr-FR')} : {s.reason} (expire le {new Date(s.expiresAt).toLocaleDateString('fr-FR')})</li>)}
          </ul>
        </section>
      )}
      {d.releases.length > 0 && (
        <section>
          <h2 className="text-lg font-bold text-white">{title}</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {d.releases.map((r) => {
              const [text, cls] = releaseStatus[r.status] || releaseStatus.PENDING_REVIEW;
              return (
                <div key={r.id} className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                  <Cover src={r.coverUrl} alt={r.title} className="h-16 w-16 flex-shrink-0 rounded-xl" />
                  <div className="min-w-0">
                    {r.status === 'PUBLISHED' || r.status === 'PREORDER' ? <Link to={`/release/${r.id}`} className="block truncate font-semibold text-white hover:text-amber-400">{r.title}</Link> : <p className="truncate font-semibold text-white">{r.title}</p>}
                    <p className="text-xs text-gray-400">{r.kind === 'SINGLE' ? 'Single' : r.kind === 'EP' ? 'EP' : 'Album'} · {r.tracks} titre{r.tracks > 1 ? 's' : ''} · {r.mode === 'SALE' ? `${Number(r.price).toLocaleString('fr-FR')} MRU` : 'Gratuit'} · {r.ref}</p>
                    <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{r.status === 'PUBLISHED' && <CheckCircle2 className="h-3 w-3" />}{text}</span>
                    {r.rejectionReason && <p className="mt-1 text-xs text-red-300">Motif : {r.rejectionReason}</p>}
                    <FixReleaseButton release={r} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
};
