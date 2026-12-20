import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ChevronRight, Loader, RefreshCw } from 'lucide-react';
import api, { formatCount } from '../../lib/api';
import Avatar from '../../components/Avatar';
import AdminProgram from './AdminProgram';
import { Badge, MiniBars, Stat, fmtDate, fmtDateTime } from './ui';

const ROLE = { LISTENER: ['Auditeur', 'gray'], ARTIST: ['Artiste', 'amber'], BEATMAKER: ['Beatmaker', 'green'], LABEL: ['Label', 'violet'], ADMIN: ['Admin', 'blue'] };
const REASONS = {
  pause: 'Faire une pause', notifications: 'Trop de notifications', other_account: 'Autre compte', privacy: 'Vie privée',
  not_useful: 'Ne trouve pas ce qu’il cherche', bugs: 'Le site fonctionne mal', other: 'Autre raison',
};

const trend = (cur, prev) => {
  if (!prev) return cur ? `+${cur} (nouveau)` : 'stable';
  const p = Math.round(((cur - prev) / prev) * 100);
  return `${p >= 0 ? '+' : ''}${p} % vs semaine passée`;
};
const BAR = { green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-red-500' };
const fmtN = (n) => Number(n || 0).toLocaleString('fr-FR');

const Health = () => {
  const [h, setH] = useState(null);
  const [err, setErr] = useState(false);
  const load = () => { setErr(false); api.get('/api/admin/health').then(({ data }) => setH(data)).catch(() => setErr(true)); };
  useEffect(load, []);
  if (err) return <p className="mb-6 text-sm text-red-300">Santé du site indisponible. <button onClick={load} className="underline">Réessayer</button></p>;
  if (!h) return <div className="mb-6 h-24 animate-pulse rounded-2xl bg-white/5" />;
  return (
    <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold">
          {h.ok ? <CheckCircle2 className="h-5 w-5 text-emerald-400" /> : <AlertCircle className="h-5 w-5 text-red-400" />}
          Santé du site
          <Badge tone={h.ok ? 'green' : 'red'}>{h.ok ? 'Tout va bien' : 'Action nécessaire'}</Badge>
        </h2>
        <button onClick={load} className="rounded-lg bg-white/5 p-2 text-gray-300 hover:bg-white/10" aria-label="Actualiser"><RefreshCw className="h-4 w-4" /></button>
      </div>
      {h.alerts.length > 0 && (
        <ul className="mb-3 space-y-1.5">
          {h.alerts.map((a) => <li key={a.key} className={`rounded-lg px-3 py-2 text-sm ${a.level === 'red' ? 'bg-red-500/15 text-red-200' : 'bg-amber-500/15 text-amber-200'}`}>{a.text}</li>)}
        </ul>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {h.meters.map((m) => (
          <div key={m.label} title={m.hint}>
            <div className="flex items-baseline justify-between text-sm"><span className="text-gray-300">{m.label}</span><b>{fmtN(m.used)} / {fmtN(m.limit)} {m.unit}</b></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full ${BAR[m.level]}`} style={{ width: `${Math.min(100, m.pct)}%` }} /></div>
            <p className="mt-0.5 text-[11px] text-gray-500">{m.pct} % · {m.hint}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-gray-500">
        Base : réponse en {h.dbPing} ms · Erreurs serveur : {h.errors.today} aujourd’hui, {h.errors.week} sur 7 jours ·{' '}
        Sauvegarde : {h.backup ? fmtDateTime(h.backup.finishedAt) : 'aucune'} · <Link to="/admin/sauvegarde" className="text-amber-400 hover:underline">détails</Link>
      </p>
    </section>
  );
};

const FakePlays = () => {
  const [f, setF] = useState(null);
  useEffect(() => { api.get('/api/admin/fake-plays').then(({ data }) => setF(data)).catch(() => {}); }, []);
  if (!f) return null;
  return (
    <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="font-bold">Écoutes suspectes</h2>
      <p className="mb-3 text-xs text-gray-500">Écoutes répétées de façon anormale : elles sont refusées automatiquement (jamais comptées dans les écoutes, classements ni revenus). 7 derniers jours.</p>
      {f.total === 0 ? <p className="text-sm text-emerald-300">Aucune écoute suspecte. 👍</p> : (
        <>
          <p className="mb-2 text-sm text-gray-300"><b>{f.total}</b> écoute(s) refusée(s)</p>
          <ul className="space-y-2 text-sm">
            {f.songs.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <Link to={`/song/${s.id}`} className="min-w-0 flex-1 truncate hover:text-amber-400">{s.title} <span className="text-gray-500">· {s.artist}</span></Link>
                <span className="flex items-center gap-2"><Badge tone="amber">{s.reason === 'volume' ? 'Trop d’écoutes' : 'Répétition'}</Badge><b>{s.n}</b></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};

const TOOL_LABELS = { tools_page: 'Visites de la page Outils', wa_channel: 'Clics sur la chaîne WhatsApp', cal_google: 'Clics Google Calendar', cal_ics: 'Clics Apple / autre calendrier' };
const ToolsUsage = () => {
  const [u, setU] = useState(null);
  useEffect(() => { api.get('/api/admin/tools-usage').then(({ data }) => setU(data)).catch(() => {}); }, []);
  if (!u) return null;
  return (
    <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="font-bold">Outils et intégrations : usage réel</h2>
      <p className="mb-3 text-xs text-gray-500">Pour savoir si ça vaut la peine d’aller plus loin. Compteurs anonymes, 30 derniers jours.</p>
      <ul className="space-y-1.5 text-sm">
        {u.items.map((i) => (
          <li key={i.key} className="flex justify-between gap-2"><span className="text-gray-300">{TOOL_LABELS[i.key]}</span><span><b>{i.total}</b> <span className="text-xs text-gray-500">({i.week} cette semaine)</span></span></li>
        ))}
      </ul>
    </section>
  );
};

const Newsletter = () => {
  const [n, setN] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/api/admin/newsletter').then(({ data }) => setN(data)).catch(() => {}); }, []);
  if (!n) return null;
  const test = async () => {
    setBusy(true); setMsg('');
    try { const { data } = await api.post('/api/admin/newsletter/test'); setMsg(data.sent ? 'Essai envoyé sur ton e-mail.' : data.reason); } catch { setMsg('Envoi impossible pour l’instant.'); }
    setBusy(false);
  };
  return (
    <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="font-bold">E-mail « Les nouveautés de la semaine »</h2>
      <p className="mb-3 text-xs text-gray-500">Envoyé automatiquement chaque vendredi aux inscrits, seulement s’il y a des nouvelles sorties. Lien de désinscription dans chaque e-mail.</p>
      <div className="grid grid-cols-3 gap-3 text-center">
        <div><p className="text-2xl font-black">{n.subscribers}</p><p className="text-xs text-gray-400">abonnés</p></div>
        <div><p className="text-2xl font-black text-emerald-300">{n.sentWeek}</p><p className="text-xs text-gray-400">servis cette semaine</p></div>
        <div><p className="text-2xl font-black text-amber-400">{n.items}</p><p className="text-xs text-gray-400">sorties à annoncer</p></div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={test} disabled={busy} className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy ? 'Envoi…' : 'M’envoyer un essai'}</button>
        {msg && <span className="text-sm text-gray-300">{msg}</span>}
        {n.lastSendAt && <span className="text-xs text-gray-500">Dernier envoi : {fmtDateTime(n.lastSendAt)}</span>}
      </div>
    </section>
  );
};

const LaunchGateCard = () => {
  const [on, setOn] = useState(null);
  const [creators, setCreators] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { api.get('/api/admin/site/gate').then(({ data }) => { setOn(data.enabled); setCreators(data.creators !== false); }).catch(() => {}); }, []);
  const toggleCreators = async () => {
    setBusy(true); setMsg('');
    try { const { data } = await api.put('/api/admin/site/gate', { creators: !creators }); setCreators(data.creators); setMsg(data.creators ? 'Les artistes, beatmakers et labels entrent.' : 'Seul l’admin entre.'); } catch { setMsg('Changement impossible.'); }
    setBusy(false);
  };
  if (on === null) return null;
  const toggle = async () => {
    setBusy(true); setMsg('');
    try { const { data } = await api.put('/api/admin/site/gate', { enabled: !on }); setOn(data.enabled); setMsg(data.enabled ? 'Page d’attente activée.' : 'Site ouvert à tout le monde.'); } catch { setMsg('Changement impossible pour l’instant.'); }
    setBusy(false);
  };
  return (
    <section className={`mb-6 rounded-2xl border p-4 ${on ? 'border-amber-500/40 bg-amber-500/10' : 'border-emerald-500/30 bg-emerald-500/[0.06]'}`}>
      <h2 className="font-bold">{on ? 'Page d’attente activée' : 'Site ouvert à tout le monde'}</h2>
      <p className="mt-1 text-xs text-gray-400">
        {on
          ? (creators ? 'Les visiteurs et les auditeurs voient seulement l’accueil, l’inscription et la connexion, puis « ouvre bientôt ». Les artistes, beatmakers, labels et admins entrent normalement.' : 'Seul l’admin entre. Tous les autres comptes, même connectés, voient « ouvre bientôt ». Les visiteurs voient l’accueil, l’inscription et la connexion.')
          : 'Active la page d’attente avant le lancement : les visiteurs ne voient que l’accueil et peuvent créer un compte.'}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={toggle} disabled={busy} className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy ? '…' : on ? 'Ouvrir le site à tout le monde' : 'Activer la page d’attente'}</button>
        {msg && <span className="text-sm text-gray-300">{msg}</span>}
      </div>
      {on && (
        <label className="mt-3 flex items-start gap-2 text-sm text-gray-200">
          <input type="checkbox" className="mt-1 accent-amber-500" checked={creators} disabled={busy} onChange={toggleCreators} />
          <span>Laisser entrer les artistes, beatmakers et labels<br /><span className="text-xs text-gray-400">Décoche pour que seul l’admin voie le site. Les artistes déjà connectés verront « ouvre bientôt ».</span></span>
        </label>
      )}
    </section>
  );
};

const MaintenanceCard = () => {
  const [st, setSt] = useState(null);
  const [message, setMessage] = useState('');
  const [until, setUntil] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  useEffect(() => { api.get('/api/admin/site/maintenance').then(({ data }) => { setSt(data); setMessage(data.message || ''); setUntil(toLocal(data.until)); }).catch(() => {}); }, []);
  if (!st) return null;
  const save = async (enabled) => {
    if (enabled && !window.confirm('Activer la maintenance ? Tous les visiteurs, artistes et auditeurs verront « Nous revenons bientôt ». Seuls les admins verront le site.')) return;
    setBusy(true); setMsg('');
    try {
      const { data } = await api.put('/api/admin/site/maintenance', { enabled, message, until: until ? new Date(until).toISOString() : null });
      setSt(data); setMsg(enabled ? 'Maintenance activée.' : data.enabled ? '' : 'Site rouvert à tout le monde.');
    } catch { setMsg('Changement impossible pour l’instant.'); }
    setBusy(false);
  };
  return (
    <section className={`mb-6 rounded-2xl border p-4 ${st.enabled ? 'border-red-500/50 bg-red-500/10' : 'border-white/10 bg-white/[0.03]'}`}>
      <h2 className="font-bold">{st.enabled ? 'Maintenance activée' : 'Mode maintenance'}</h2>
      <p className="mt-1 text-xs text-gray-400">{st.enabled ? 'Tout le monde voit « Nous revenons bientôt », sauf toi. La page se rouvre toute seule dès que tu désactives.' : 'Utile avant une opération risquée : changement de domaine, de base de données. C’est un écran d’affichage : il n’arrête pas le serveur.'}</p>
      <label className="mt-3 block text-xs text-gray-400" htmlFor="mt-msg">Message affiché (facultatif, 280 caractères)</label>
      <textarea id="mt-msg" rows={2} maxLength={280} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Nous améliorons DANBE MUSIC. Retour très bientôt." className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white" />
      <label className="mt-2 block text-xs text-gray-400" htmlFor="mt-until">Retour prévu (facultatif)</label>
      <input id="mt-until" type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} className="mt-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={() => save(!st.enabled)} disabled={busy} className={`rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50 ${st.enabled ? 'bg-emerald-500 text-black hover:bg-emerald-400' : 'bg-red-600 text-white hover:bg-red-500'}`}>{busy ? '…' : st.enabled ? 'Rouvrir le site' : 'Activer la maintenance'}</button>
        {st.enabled && <button onClick={() => save(true)} disabled={busy} className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-50">Enregistrer le message</button>}
        {msg && <span className="text-sm text-gray-300">{msg}</span>}
      </div>
    </section>
  );
};

const StatsReset = ({ since, onDone }) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async (restore) => {
    const ok = window.confirm(restore
      ? 'Revenir aux chiffres réels depuis le début ?'
      : 'Remettre tous les chiffres à zéro (ventes, écoutes, inscriptions, actifs) ? Rien n’est supprimé : les compteurs repartent simplement d’aujourd’hui.');
    if (!ok) return;
    setBusy(true); setMsg('');
    try { await api.post('/api/admin/stats/reset', { restore }); onDone(); } catch { setMsg('Impossible pour l’instant.'); }
    setBusy(false);
  };
  return (
    <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-xs text-gray-400">{since ? `Les chiffres comptent depuis le ${fmtDateTime(since)}. Rien n’a été supprimé.` : 'Les chiffres comptent depuis le début, tests compris.'}</p>
      <div className="flex items-center gap-2">
        {msg && <span className="text-xs text-red-300">{msg}</span>}
        <button disabled={busy} onClick={() => go(false)} className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">Remettre les chiffres à zéro</button>
        {since && <button disabled={busy} onClick={() => go(true)} className="rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-50">Revenir aux vrais chiffres</button>}
      </div>
    </section>
  );
};

const TwoFactorWarning = () => {
  const [off, setOff] = useState(false);
  useEffect(() => { api.get('/api/security').then(({ data }) => setOff(!data.twoFactorMethod)).catch(() => {}); }, []);
  if (!off) return null;
  return (
    <div className="mb-6 rounded-2xl border border-red-500/40 bg-red-500/10 p-4">
      <p className="font-bold text-red-200">⚠️ Ton compte admin n’a pas la double vérification</p>
      <p className="mt-1 text-sm text-red-100/80">Si quelqu’un devine ton mot de passe, il contrôle tout le site (paiements, comptes). Active-la maintenant : ça prend 2 minutes.</p>
      <Link to="/settings" className="mt-3 inline-block rounded-full bg-red-500 px-5 py-2 text-sm font-bold text-white hover:bg-red-400">Activer la double vérification</Link>
    </div>
  );
};

const AdminOverview = () => {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const load = () => api.get('/api/admin/overview').then(({ data }) => setD(data)).catch((e) => setError(e.response?.data?.error || 'Chargement impossible'));
  useEffect(() => { load(); }, []);

  if (error) return <p className="flex items-center gap-2 text-red-300"><AlertCircle className="h-5 w-5" />{error}</p>;
  if (!d) return <Loader className="h-6 w-6 animate-spin text-amber-400" />;
  const t = d.totals;
  const todo = [
    t.paymentsToVerify && { to: '/admin/payments', label: `${t.paymentsToVerify} paiement(s) à vérifier${t.oldestPaymentHours >= 24 ? ` · le plus ancien attend depuis ${t.oldestPaymentHours} h !` : ''}`, tone: t.oldestPaymentHours >= 24 ? 'red' : 'emerald' },
    t.payoutsToDo && { to: '/admin/payments', label: `${t.payoutsToDo} versement(s) artiste à faire`, tone: 'emerald' },
    t.pendingReleases && { to: '/admin/releases', label: `${t.pendingReleases} sortie(s) à vérifier`, tone: 'amber' },
    t.roleRequests && { to: '/admin/demandes', label: `${t.roleRequests} demande(s) de compte artiste, beatmaker ou label`, tone: 'violet' },
    t.openTickets && { to: '/admin/tickets', label: `${t.openTickets} demande(s) au service client`, tone: 'blue' },
    t.labelsToVerify && { to: '/admin/labels', label: `${t.labelsToVerify} label(s) à vérifier`, tone: 'violet' },
  ].filter(Boolean);

  return (
    <div>
      <div className="mb-6 flex items-center gap-4 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-amber-500/10 via-transparent to-transparent p-4">
        <img src="/images/logo-mark-192.png" alt="" width="72" height="56" className="h-14 w-auto" />
        <div>
          <h1 className="text-2xl font-black text-white">Tableau de bord</h1>
          <p className="text-sm text-gray-400">Tout ce qui se passe sur DANBE MUSIC, et ce qui attend ton action.</p>
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-4">
        <p className="text-sm font-bold text-white">À faire maintenant</p>
        {todo.length === 0 ? <p className="mt-1 text-sm text-gray-400">Rien en attente. Tout est à jour.</p> : (
          <div className="mt-2 flex flex-wrap gap-2">
            {todo.map((x) => (
              <Link key={x.label} to={x.to} className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-black/50 ${x.tone === 'red' ? 'bg-red-500/20 text-red-200' : 'bg-black/30 text-amber-200'}`}>
                {x.label}<ChevronRight className="h-4 w-4" />
              </Link>
            ))}
          </div>
        )}
      </div>

      <TwoFactorWarning />
      <LaunchGateCard />
      <MaintenanceCard />
      <StatsReset since={d.statsSince} onDone={load} />
      <Health />

      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Ventes (30 j)" value={`${fmtN(t.sales30)} MRU`} hint={`${t.orders30} commande(s)`} tone="text-emerald-300" />
        <Stat label="Part DANBE MUSIC (30 j)" value={`${fmtN(t.platform30)} MRU`} hint="ce que garde la plateforme" tone="text-amber-400" />
        <Stat label="Actifs (7 j)" value={formatCount(t.active7)} hint="comptes connectés cette semaine" />
        <Stat label="Écoutes (7 j)" value={formatCount(t.plays7)} hint={trend(t.plays7, t.playsPrev7)} tone="text-emerald-300" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Comptes" value={formatCount(t.users)} hint={`+${t.newUsers7} cette semaine · ${trend(t.newUsers7, t.newUsersPrev7)}`} />
        <Stat label="Auditeurs" value={formatCount(t.listeners)} />
        <Stat label="Artistes" value={formatCount(t.artists)} tone="text-amber-400" />
        <Stat label="Labels" value={formatCount(t.labels)} tone="text-violet-300" />
        <Stat label="Titres en ligne" value={formatCount(t.songs)} hint={`${t.forSale} en vente`} />
        <Stat label="Auditeurs uniques (7 j)" value={formatCount(t.listeners7)} />
        <Stat label="Comptes fermés" value={t.closedAccounts} hint="désactivés, en suppression ou suspendus" />
        <Stat label="Service client" value={t.openTickets} hint="demandes ouvertes" tone={t.openTickets ? 'text-sky-300' : 'text-white'} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MiniBars data={d.daily} valueKey="signups" label="Inscriptions par jour" color="bg-amber-500" />
        <MiniBars data={d.daily} valueKey="plays" label="Écoutes par jour" color="bg-emerald-500" />
        <MiniBars data={d.daily} valueKey="sales" label="Ventes par jour (MRU)" color="bg-sky-500" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 lg:col-span-1">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Derniers inscrits</h2><Link to="/admin/users" className="text-xs text-amber-400 hover:underline">Tous les comptes</Link></div>
          <ul className="space-y-3">
            {d.recentUsers.map((u) => (
              <li key={u.id} className="flex items-center gap-3">
                <Avatar src={u.profilePic} name={u.artistName || u.name} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{u.artistName || u.name}</p>
                  <p className="truncate text-xs text-gray-500">{fmtDate(u.createdAt)}</p>
                </div>
                <Badge tone={ROLE[u.role]?.[1]}>{ROLE[u.role]?.[0] || u.role}</Badge>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Titres les plus écoutés</h2><Link to="/admin/songs" className="text-xs text-amber-400 hover:underline">Tous les titres</Link></div>
          <ol className="space-y-2">
            {d.topSongs.map((s, i) => (
              <li key={s.id} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-right font-bold text-gray-500">{i + 1}</span>
                <Link to={`/song/${s.id}`} className="min-w-0 flex-1 truncate hover:text-amber-400">{s.title} <span className="text-gray-500">· {s.artist}</span></Link>
                <span className="text-xs text-gray-400">{formatCount(s.plays || 0)}</span>
              </li>
            ))}
            {d.topSongs.length === 0 && <li className="text-sm text-gray-500">Aucun titre pour l’instant.</li>}
          </ol>
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="mb-1 font-bold">Pourquoi des comptes partent</h2>
          <p className="mb-3 text-xs text-gray-500">Raisons données à la fermeture, sur 90 jours.</p>
          <ul className="space-y-2 text-sm">
            {d.closures.map((c) => (
              <li key={`${c.reason}-${c.mode}`} className="flex items-center justify-between gap-2">
                <span className="truncate text-gray-300">{REASONS[c.reason] || c.reason}</span>
                <span className="flex items-center gap-2"><Badge tone={c.mode === 'delete' ? 'red' : 'gray'}>{c.mode === 'delete' ? 'Suppression' : 'Pause'}</Badge><b>{c.n}</b></span>
              </li>
            ))}
            {d.closures.length === 0 && <li className="text-gray-500">Aucune fermeture récente.</li>}
          </ul>
        </section>
      </div>
      <FakePlays />
      <ToolsUsage />
      <Newsletter />
      <AdminProgram />
    </div>
  );
};

export default AdminOverview;
