import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Clock, Headphones, Music2, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { CertifiedInfo } from '../../components/BadgeInfo';
import api, { formatCount } from '../../lib/api';
import Avatar from '../../components/Avatar';
import { SongRow } from '../../components/SongItems';
import { useAuth } from '../../context/AuthContext';
import { isOfficialAccount } from '../../lib/official';
import LabelVerification from '../../components/label/LabelVerification';
import LabelCharter from '../../components/label/LabelCharter';
import LabelCredits from '../../components/label/LabelCredits';
import { Audience, MyReleases, ProfileCompleteness, QuickActions, RevenueCard } from '../../components/studio/StudioWidgets';

const Stat = ({ icon: Icon, label, value }) => (
  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
    <Icon className="h-5 w-5 text-amber-400" />
    <p className="mt-2 text-2xl font-black text-white">{value}</p>
    <p className="text-xs text-gray-400">{label}</p>
  </div>
);

const LabelDashboard = () => {
  const { user } = useAuth();
  const official = isOfficialAccount(user);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [msg, setMsg] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => api.get('/api/label/overview').then(({ data }) => setD(data)).catch((e) => setErr(e.response?.data?.error || 'Impossible de charger l’espace label'));
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return undefined; }
    const t = setTimeout(() => {
      api.get('/api/label/search-artists', { params: { q: q.trim() } }).then(({ data }) => setResults(data || [])).catch(() => setResults([]));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const invite = async (artist) => {
    setNotice('');
    try {
      await api.post('/api/label/invite', { artistId: artist.id, message: msg });
      setNotice(`Invitation envoyée à ${artist.name}.`);
      setQ('');
      load();
    } catch (e) {
      setNotice(e.response?.data?.error || 'Invitation impossible');
    }
  };

  const remove = async (a) => {
    if (!window.confirm(a.status === 'PENDING' ? `Annuler l'invitation de ${a.name} ?` : `Retirer ${a.name} de ton label ?`)) return;
    await api.delete(`/api/label/artists/${a.id}`).catch(() => {});
    load();
  };

  if (err) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-gray-300">{err}</div>;
  if (!d) return <div className="flex justify-center py-20"><div className="h-10 w-10 animate-spin rounded-full border-t-2 border-amber-500" /></div>;

  const maxDay = Math.max(1, ...d.daily.map((x) => x.plays));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Avatar src={d.label.profilePic} name={d.label.name} size={56} />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-sky-400">{official ? 'Espace officiel' : 'Espace label'}</p>
            <h1 className="flex items-center gap-2 text-2xl font-black text-white sm:text-3xl">{d.label.name}{d.label.certified && <CertifiedInfo name={d.label.name} className="h-6 w-6" />}</h1>
          </div>
        </div>
        <div className="flex gap-2">
          <Link to={`/label/${d.label.id}`} className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5">Page publique</Link>
          {!official && <Link to="/studio/publish" className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400">Publier une sortie</Link>}
        </div>
      </div>

      {!official && !d.label.verified && <LabelVerification />}

      <div className="mt-6"><QuickActions publicUrl={`/label/${d.label.id}`} official={official} /></div>

      {official && <div className="mt-6"><ProfileCompleteness user={user} kind="label" /></div>}

      {!official && (
        <>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={Users} label="Artistes" value={d.totals.artists} />
        <Stat icon={Music2} label="Titres en ligne" value={d.totals.songs} />
        <Stat icon={Headphones} label="Écoutes totales" value={formatCount(d.totals.plays)} />
        <Stat icon={UserPlus} label="Abonnés cumulés" value={formatCount(d.totals.followers)} />
      </div>

      {d.daily.length > 0 && (
        <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="font-bold text-white">Écoutes des 30 derniers jours</h2>
          <div className="mt-4 flex h-32 items-end gap-[3px]">
            {d.daily.map((x) => (
              <div key={x.day} title={`${new Date(x.day).toLocaleDateString('fr-FR')} : ${x.plays} écoute(s)`} className="flex-1 rounded-t bg-amber-500/80 hover:bg-amber-400" style={{ height: `${Math.max(2, (x.plays / maxDay) * 100)}%` }} />
            ))}
          </div>
        </section>
      )}

      <div className="mt-8"><Audience scope="label" /></div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ProfileCompleteness user={user} kind="label" />
        <RevenueCard />
      </div>

      <div className="mt-8"><LabelCredits /></div>

      <div className="mt-8 space-y-8"><MyReleases title="Sorties publiées par le label" /></div>

      <div className="mt-8"><LabelCharter /></div>
        </>
      )}


      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <section>
          <h2 className="text-lg font-bold text-white">Mes artistes</h2>
          {d.roster.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-dashed border-white/15 p-6 text-center text-sm text-gray-400">Aucun artiste pour l'instant. Invite des artistes avec le formulaire.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {d.roster.map((a) => (
                <div key={a.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                  <Avatar src={a.profilePic} name={a.name} size={44} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/artist/${a.id}`} className="truncate font-semibold text-white hover:text-amber-400">{a.name}</Link>
                    {a.status === 'PENDING'
                      ? <p className="flex items-center gap-1 text-xs text-amber-400"><Clock className="h-3 w-3" /> Invitation en attente</p>
                      : <p className="text-xs text-gray-400">{a.songs} titre{a.songs > 1 ? 's' : ''} · {formatCount(a.plays)} écoutes · {formatCount(a.followers)} abonnés</p>}
                  </div>
                  <button onClick={() => remove(a)} className="rounded-full p-2 text-gray-500 hover:bg-white/5 hover:text-red-400" aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          )}

          {d.top.length > 0 && (
            <>
              <h2 className="mt-8 text-lg font-bold text-white">Titres les plus écoutés</h2>
              <div className="mt-3">{d.top.map((s, i) => <SongRow key={s.id} song={s} list={d.top} rank={i + 1} />)}</div>
            </>
          )}
        </section>

        <aside className="h-fit rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="flex items-center gap-2 font-bold text-white"><UserPlus className="h-5 w-5 text-amber-400" /> Inviter un artiste</h2>
          <p className="mt-1 text-xs text-gray-400">L'artiste reçoit une notification et un e-mail. Il rejoint ton label seulement s'il accepte.</p>
          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom de l'artiste" maxLength={60}
              className="w-full rounded-xl bg-black/30 py-2.5 pl-9 pr-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500" />
          </div>
          <textarea value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={500} rows={2} placeholder="Message (facultatif)"
            className="mt-2 w-full resize-none rounded-xl bg-black/30 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500" />
          {notice && <p className="mt-2 text-xs text-amber-300">{notice}</p>}
          <div className="mt-2 space-y-1">
            {results.map((a) => {
              const blocked = a.currentLabel && a.currentLabel !== d.label.id;
              const already = a.linkStatus === 'ACCEPTED' || a.linkStatus === 'PENDING';
              return (
                <div key={a.id} className="flex items-center gap-2 rounded-xl p-2 hover:bg-white/5">
                  <Avatar src={a.profilePic} name={a.name} size={32} />
                  <span className="min-w-0 flex-1 truncate text-sm text-white">{a.name}</span>
                  {blocked ? <span className="text-[11px] text-gray-500">Déjà dans un label</span>
                    : already ? <span className="text-[11px] text-gray-500">{a.linkStatus === 'PENDING' ? 'Invité' : 'Dans ton label'}</span>
                      : <button onClick={() => invite(a)} className="rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-black hover:bg-amber-400">Inviter</button>}
                </div>
              );
            })}
          </div>
          {!official && (
          <div className="mt-5 border-t border-white/10 pt-4 text-xs leading-relaxed text-gray-400">
            <p className="flex items-center gap-1 font-semibold text-gray-300"><Building2 className="h-3.5 w-3.5" /> Ce que tu peux faire</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              <li>Suivre les écoutes et abonnés de tes artistes</li>
              <li>Publier des sorties au nom du label</li>
              <li>Afficher ton catalogue sur ta page publique</li>
            </ul>
            <p className="mt-2">Tu ne peux pas modifier le compte ni les titres d'un artiste.</p>
          </div>
          )}
        </aside>
      </div>
    </div>
  );
};

export default LabelDashboard;
