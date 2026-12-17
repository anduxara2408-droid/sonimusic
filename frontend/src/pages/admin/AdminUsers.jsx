import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, Clock, Crown, Loader, MapPin, Search, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import api from '../../lib/api';
import Avatar from '../../components/Avatar';
import { useAuth } from '../../context/AuthContext';
import { Badge, PageTitle, Pager, fmtDate, fmtDateTime, inputCls } from './ui';
import { COMMUNITIES } from '../../lib/communities';

const csvCell = (v) => {
  let t = String(v ?? '');
  if (/^[=@\t\r-]/.test(t)) t = `'${t}`; // évite qu'un tableur exécute un nom piégé comme une formule
  return `"${t.replace(/"/g, '""')}"`;
};
const exportContacts = async () => {
  try {
    const { data } = await api.get('/api/admin/contacts');
    const rows = [['nom', 'nom_artiste', 'type', 'communaute', 'telephone', 'email'], ...data.contacts.map((c) => [c.name, c.artistName, c.role, c.community, c.phone, c.email])];
    const blob = new Blob([`\ufeff${rows.map((r) => r.map(csvCell).join(',')).join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `contacts-danbe-music-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch { window.alert('Export impossible pour le moment.'); }
};

const ROLES = [['', 'Tous'], ['LISTENER', 'Auditeurs'], ['ARTIST', 'Artistes'], ['BEATMAKER', 'Beatmakers'], ['LABEL', 'Labels'], ['ADMIN', 'Admins']];
const ROLE = { LISTENER: ['Auditeur', 'gray'], ARTIST: ['Artiste', 'amber'], BEATMAKER: ['Beatmaker', 'green'], LABEL: ['Label', 'violet'], ADMIN: ['Admin', 'blue'] };
const STATUS = {
  ACTIVE: ['Actif', 'green'], DEACTIVATED: ['Désactivé', 'gray'], PENDING_DELETION: ['Suppression prévue', 'red'], SUSPENDED: ['Suspendu', 'red'],
};
const publicLink = (u) => (u.role === 'ARTIST' ? `/artist/${u.id}` : u.role === 'LABEL' ? `/label/${u.id}` : `/user/${u.id}`);

const EVENT = { new_device: 'Nouvel appareil', login_locked: 'Connexion bloquée', revoke_others: 'Autres appareils déconnectés', '2fa_enabled': 'Double vérification activée', '2fa_disabled': 'Double vérification désactivée', not_me: 'Signalé « pas moi »' };

// D'où le compte s'est inscrit et connecté (adresse IP et ville ; « GPS » = position confirmée par la personne).
const Locations = ({ id }) => {
  const [d, setD] = useState(null);
  useEffect(() => { api.get(`/api/admin/users/${id}/locations`).then(({ data }) => setD(data)).catch(() => setD({ error: true })); }, [id]);
  if (!d) return <p className="mt-4 text-xs text-gray-500">Chargement des lieux…</p>;
  if (d.error) return null;
  const u = d.user;
  return (
    <div className="mt-4 rounded-xl border border-white/10 p-3 text-sm">
      <p className="flex items-center gap-1.5 font-semibold"><MapPin className="h-4 w-4 text-amber-400" /> Lieux de connexion</p>
      <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div><dt className="text-xs text-gray-500">Inscription</dt><dd>{u.signupLocation || 'Lieu inconnu'}<span className="block text-xs text-gray-500">{u.signupIp || 'IP non enregistrée (compte ancien)'}</span></dd></div>
        <div><dt className="text-xs text-gray-500">Dernière activité</dt><dd>{u.lastLocation || 'Lieu inconnu'}<span className="block text-xs text-gray-500">{u.lastIp || '—'}</span></dd></div>
      </dl>
      {d.devices.length > 0 && (
        <>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Appareils</p>
          <ul className="mt-1 divide-y divide-white/5">
            {d.devices.map((v) => (
              <li key={v.id} className="py-1.5">
                <span className="font-medium">{v.label || 'Appareil'}</span>{v.revokedAt && <span className="ml-1 text-xs text-red-300">(déconnecté)</span>}
                <span className="block text-xs text-gray-400">{v.location || 'Lieu inconnu'}{v.locationSource === 'gps' ? ' · GPS' : ''} · {v.ip || '—'} · vu {fmtDateTime(v.lastSeenAt)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {d.events.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-gray-400">Journal de sécurité ({d.events.length})</summary>
          <ul className="mt-1 space-y-1 text-xs text-gray-400">
            {d.events.map((e) => <li key={e.id}>{fmtDateTime(e.createdAt)} · {EVENT[e.type] || e.type} · {e.label || ''} · {e.location || 'lieu inconnu'} · {e.ip || ''}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
};

// Fiche d'un compte : rôle, suspension, vérification de l'e-mail, suppression définitive.
const Features = ({ id }) => {
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); api.get(`/api/admin/users/${id}/features`).then(({ data }) => setD(data)).catch(() => {}); }, [id]);
  if (!d) return null;
  const toggle = async (k) => {
    const disabled = d.disabled.includes(k) ? d.disabled.filter((x) => x !== k) : [...d.disabled, k];
    const { data } = await api.put(`/api/admin/users/${id}/features`, { disabled }).catch(() => ({ data: null }));
    if (data) setD((x) => ({ ...x, disabled: data.disabled }));
  };
  return (
    <div className="mt-4 rounded-xl border border-white/10 p-3">
      <p className="text-sm font-semibold text-white">Fonctions du compte {({ LISTENER: 'auditeur', ARTIST: 'artiste', LABEL: 'label', BEATMAKER: 'beatmaker' })[d.role] ? `(${({ LISTENER: 'auditeur', ARTIST: 'artiste', LABEL: 'label', BEATMAKER: 'beatmaker' })[d.role]})` : ''}</p>
      <p className="text-xs text-gray-500">Seules les fonctions de ce type de compte sont listées. Décoche pour en couper une (sans suspendre le compte).</p>
      <div className="mt-2 space-y-1.5">
        {Object.entries(d.features).map(([k, l]) => (
          <label key={k} className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" className="accent-amber-500" checked={!d.disabled.includes(k)} onChange={() => toggle(k)} /> {l}</label>
        ))}
      </div>
    </div>
  );
};

const UserPanel = ({ u, onClose, onDone }) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [reason, setReason] = useState('');
  const [hours, setHours] = useState(24);
  const [confirm, setConfirm] = useState('');
  const [delDays, setDelDays] = useState('7');
  const run = async (fn, ok) => {
    setBusy(true); setMsg('');
    try { await fn(); setMsg(ok); onDone(); } catch (e) { setMsg(e.response?.data?.error || 'Action impossible'); }
    setBusy(false);
  };
  const isAdmin = u.role === 'ADMIN';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-[#161616] p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <Avatar src={u.profilePic} name={u.artistName || u.name} size={52} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">{u.artistName || u.name}</p>
            <p className="truncate text-sm text-gray-400">{u.email}</p>
            {u.phone && <p className="truncate text-sm text-gray-400">Tél. {u.phone} · {u.phoneContactOk ? <span className="text-emerald-300">accepte d’être contacté</span> : <span className="text-amber-300">ne veut pas être contacté</span>}</p>}
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Badge tone={ROLE[u.role]?.[1]}>{ROLE[u.role]?.[0]}</Badge>
              <Badge tone={STATUS[u.accountStatus]?.[1]}>{STATUS[u.accountStatus]?.[0] || u.accountStatus}</Badge>
              {u.emailVerified ? <Badge tone="green">E-mail vérifié</Badge> : <Badge tone="amber">E-mail non vérifié</Badge>}
              {u.strikes > 0 && <Badge tone="red">{u.strikes} avertissement(s)</Badge>}
            </div>
          </div>
          <button onClick={onClose} aria-label="Fermer" className="text-gray-400 hover:text-white"><X className="h-5 w-5" /></button>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <div><dt className="text-xs text-gray-500">Inscrit le</dt><dd>{fmtDate(u.createdAt)}</dd></div>
          <div><dt className="text-xs text-gray-500">Dernière connexion</dt><dd>{fmtDateTime(u.lastLoginAt)}</dd></div>
          <div><dt className="text-xs text-gray-500">Pays</dt><dd>{u.country || '—'}</dd></div>
          <div><dt className="text-xs text-gray-500">Titres en ligne</dt><dd>{u.songs}</dd></div>
          {u.deleteAt && <div className="col-span-2"><dt className="text-xs text-gray-500">Suppression automatique le</dt><dd className="text-red-300">{fmtDateTime(u.deleteAt)}</dd></div>}
        </dl>
        {u.handle && <p className="mt-2 text-sm text-gray-400">Identifiant : <b className="text-white">@{u.handle}</b></p>}
        <Link to={publicLink(u)} className="mt-3 inline-block text-sm text-amber-400 hover:underline">Voir le profil (dans l’administration)</Link>
        <Locations id={u.id} />
        {u.role !== 'ADMIN' && <Features id={u.id} />}

        {isAdmin ? <p className="mt-5 rounded-lg bg-white/5 p-3 text-sm text-gray-400">Les comptes administrateurs ne se modifient pas depuis le site.</p> : (
          <div className="mt-5 space-y-5">
            <div>
              <p className="mb-2 text-sm font-semibold">Type de compte</p>
              <div className="flex flex-wrap gap-2">
                {['LISTENER', 'ARTIST', 'BEATMAKER', 'LABEL'].map((r) => (
                  <button key={r} disabled={busy || u.role === r}
                    onClick={() => window.confirm(`Passer ce compte en « ${ROLE[r][0]} » ? La personne devra se reconnecter.`) && run(() => api.patch(`/api/admin/users/${u.id}`, { role: r }), 'Type de compte modifié.')}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${u.role === r ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'} disabled:cursor-default`}>
                    {ROLE[r][0]}
                  </button>
                ))}
              </div>
            </div>

            {['ARTIST', 'BEATMAKER'].includes(u.role) && (
              <div>
                <p className="mb-2 text-sm font-semibold">Communauté</p>
                <select value={u.community || ''} disabled={busy}
                  onChange={(e) => run(() => api.patch(`/api/admin/users/${u.id}`, { community: e.target.value }), 'Communauté modifiée.')}
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white">
                  <option value="">Non indiquée</option>
                  {COMMUNITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <p className="mt-1 text-xs text-gray-500">L’artiste la choisit une fois à la création du compte. Après, seul toi peux la changer, s’il écrit au service client.</p>
              </div>
            )}

            {u.role !== 'ADMIN' && (
              <button disabled={busy} onClick={() => run(() => api.patch(`/api/admin/users/${u.id}`, { action: u.verified ? 'uncertify' : 'certify' }), u.verified ? 'Badge certifié retiré.' : 'Badge certifié attribué.')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/10 px-3 py-2 text-sm text-sky-300 hover:bg-sky-500/20"><BadgeCheck className="h-4 w-4" /> {u.verified ? 'Retirer le badge certifié' : 'Certifier ce compte (badge bleu)'}</button>
            )}

            {['ARTIST', 'LABEL', 'BEATMAKER'].includes(u.role) && (
              <button disabled={busy} onClick={() => {
                  let note = '';
                  if (!u.founder) {
                    note = window.prompt('Pourquoi ce badge ? Cette phrase sera lue par tout le monde (facultatif).', 'A rejoint DANBE MUSIC dès le début et a cru au projet.');
                    if (note === null) return;
                  }
                  run(() => api.patch(`/api/admin/users/${u.id}`, { action: u.founder ? 'unfounder' : 'founder', note }), u.founder ? 'Badge fondateur retiré.' : 'Badge fondateur attribué.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400/10 px-3 py-2 text-sm text-amber-300 hover:bg-amber-400/20"><Crown className="h-4 w-4" /> {u.founder ? 'Retirer le badge fondateur' : 'Donner le badge fondateur'}</button>
            )}

            {!u.emailVerified && (
              <button disabled={busy} onClick={() => run(() => api.patch(`/api/admin/users/${u.id}`, { action: 'verify-email' }), 'E-mail marqué comme vérifié.')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-sm hover:bg-white/10"><BadgeCheck className="h-4 w-4" /> Marquer l’e-mail comme vérifié</button>
            )}

            <div className="rounded-2xl border-2 border-red-500/50 bg-red-500/[0.04] p-3">
              <p className="flex items-center gap-1.5 text-base font-black text-red-300"><AlertTriangle className="h-5 w-5" /> Zone de danger</p>
              <p className="mt-1 text-xs text-red-200/70">Actions sensibles : suspension et suppression de ce compte. Lis bien avant de valider.</p>
              <div className="mt-3 space-y-3">
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              {u.accountStatus === 'SUSPENDED' ? (
                <>
                  <p className="text-sm font-semibold">Compte suspendu</p>
                  <p className="text-xs text-gray-400">{u.suspendedUntil ? `Réactivation automatique le ${fmtDateTime(u.suspendedUntil)}` : 'Sans date de fin : à lever manuellement.'}</p>
                  {u.closeReason && <p className="mt-1 text-xs text-gray-500">Raison : {u.closeReason}</p>}
                  <button disabled={busy} onClick={() => run(() => api.patch(`/api/admin/users/${u.id}`, { action: 'unsuspend' }), 'Compte réactivé.')}
                    className="mt-2 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-bold text-black hover:bg-emerald-400">Lever la suspension</button>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold">Suspendre le compte</p>
                  <p className="text-xs text-gray-500">La personne est déconnectée, ses titres sont masqués et elle reçoit un e-mail avec la raison et la date de fin. Le compte se réactive tout seul à la fin de la durée.</p>
                  <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className={`${inputCls} mt-2 w-full`}>
                    <option value={1}>1 heure</option>
                    <option value={24}>24 heures</option>
                    <option value={72}>3 jours</option>
                    <option value={168}>7 jours</option>
                    <option value={720}>30 jours</option>
                    <option value={0}>Sans date de fin (je lèverai moi-même)</option>
                  </select>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Raison (envoyée par e-mail)" autoCapitalize="sentences" className={`${inputCls} mt-2 w-full`} />
                  {reason.trim().length < 5 && <p className="mt-1 text-xs text-amber-300">Écris d’abord une raison (5 lettres minimum) : le bouton s’active ensuite.</p>}
                  <button disabled={busy || reason.trim().length < 5} onClick={() => run(() => api.patch(`/api/admin/users/${u.id}`, { action: 'suspend', reason, hours }), 'Compte suspendu.')}
                    className="mt-2 rounded-lg bg-red-500/80 px-3 py-2 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-40">Suspendre</button>
                </>
              )}
            </div>


                {u.adminDeleteAt ? (
                  <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3">
                    <p className="flex items-center gap-1.5 text-sm font-bold text-red-200"><Clock className="h-4 w-4" /> Suppression programmée</p>
                    <p className="mt-1 text-sm text-red-100">Ce compte sera supprimé définitivement le <b>{fmtDateTime(u.adminDeleteAt)}</b> (dans {Math.max(0, Math.ceil((new Date(u.adminDeleteAt) - Date.now()) / 86400000))} jour(s)).</p>
                    <button disabled={busy} onClick={() => run(() => api.post(`/api/admin/users/${u.id}/cancel-delete`), 'Suppression annulée. Compte réactivé.')}
                      className="mt-2 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-bold text-black hover:bg-emerald-400">Annuler la suppression</button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-red-500/30 bg-black/20 p-3">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-red-300"><Trash2 className="h-4 w-4" /> Supprimer le compte</p>
                    <p className="mt-1 rounded-lg bg-red-500/10 p-2 text-xs font-semibold text-red-200">Attention : la suppression est DÉFINITIVE. Le compte, ses titres, ses fichiers et ses justificatifs sont effacés et ne peuvent pas être récupérés.</p>
                    <label className="mt-2 block text-xs text-gray-400">Quand supprimer ?
                      <select value={delDays} onChange={(e) => setDelDays(e.target.value)} className={`${inputCls} mt-1 w-full`}>
                        <option value="1">Dans 1 jour (compte à rebours, annulable)</option>
                        <option value="3">Dans 3 jours (compte à rebours, annulable)</option>
                        <option value="7">Dans 7 jours (compte à rebours, annulable)</option>
                        <option value="14">Dans 14 jours (compte à rebours, annulable)</option>
                        <option value="30">Dans 30 jours (compte à rebours, annulable)</option>
                        <option value="now">Tout de suite (impossible à annuler)</option>
                      </select>
                    </label>
                    <p className="mt-2 text-xs text-gray-500">{delDays === 'now' ? 'Le compte est effacé immédiatement.' : 'Pendant le compte à rebours, le compte est suspendu et la personne est prévenue par e-mail. Tu peux annuler à tout moment avant la date.'} Recopie l’adresse e-mail pour confirmer.</p>
                    <input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={u.email} className={`${inputCls} mt-2 w-full`} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                    <button type="button" onClick={() => setConfirm(u.email)} className="mt-1 text-xs font-semibold text-amber-400 hover:underline">Remplir l’adresse pour moi</button>
                    {confirm.trim().toLowerCase() !== String(u.email).toLowerCase() && <p className="mt-1 text-xs text-amber-300">Le bouton rouge s’active quand l’adresse est exactement la même.</p>}
                    <button disabled={busy || confirm.trim().toLowerCase() !== String(u.email).toLowerCase()}
                      onClick={() => {
                        if (delDays === 'now') {
                          if (!window.confirm('SUPPRESSION DÉFINITIVE ET IMMÉDIATE. Cette action ne peut PAS être annulée. Continuer ?')) return;
                          run(() => api.delete(`/api/admin/users/${u.id}`, { data: { confirm } }), 'Compte supprimé.').then(onClose);
                        } else {
                          run(() => api.post(`/api/admin/users/${u.id}/schedule-delete`, { confirm, days: Number(delDays) }), `Suppression programmée dans ${delDays} jour(s).`);
                        }
                      }}
                      className="mt-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-40">{delDays === 'now' ? 'Supprimer maintenant (définitif)' : 'Lancer le compte à rebours'}</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        {msg && <p className="mt-4 text-sm text-amber-300">{msg}</p>}
      </div>
    </div>
  );
};

const AdminUsers = () => {
  const { user: me } = useAuth();
  const [params] = useSearchParams();
  const [role, setRole] = useState(['LISTENER', 'ARTIST', 'BEATMAKER', 'LABEL', 'ADMIN'].includes(params.get('role')) ? params.get('role') : '');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);

  const load = useCallback(() => {
    api.get('/api/admin/users', { params: { role: role || undefined, status: status || undefined, q: query || undefined, page } })
      .then(({ data: d }) => {
        setData(d);
        setOpen((o) => (o ? d.users.find((x) => x.id === o.id) || o : o));
      })
      .catch(() => setData({ users: [], total: 0, page: 1, pages: 1 }));
  }, [role, status, query, page]);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <PageTitle icon={Users} title="Comptes">Recherche un compte, change son type, suspends-le ou supprime-le. Chaque action est inscrite au journal.</PageTitle>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button onClick={exportContacts} className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">Télécharger les contacts (accord donné)</button>
        <span className="text-xs text-gray-500">Seulement les personnes qui ont accepté d’être contactées. Chaque export est inscrit au journal.</span>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {ROLES.map(([id, label]) => (
          <button key={id || 'all'} onClick={() => { setRole(id); setPage(1); }}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${role === id ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>{label}</button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); setPage(1); }} className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, nom d’artiste ou e-mail" className={`${inputCls} w-full pl-9`} />
        </div>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={inputCls}>
          <option value="">Tous les statuts</option>
          {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400">Rechercher</button>
      </form>

      {!data ? <Loader className="h-6 w-6 animate-spin text-amber-400" /> : (
        <>
          <p className="mb-2 text-xs text-gray-500">{data.total} compte(s)</p>
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-white/5 text-xs uppercase text-gray-400">
                <tr><th className="p-3">Compte</th><th className="p-3">Type</th><th className="p-3">Statut</th><th className="p-3">Titres</th><th className="p-3">Inscrit</th><th className="p-3">Connexion</th></tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.users.length === 0 && <tr><td colSpan={6} className="p-4 text-gray-500">Aucun compte trouvé.</td></tr>}
                {data.users.map((u) => (
                  <tr key={u.id} onClick={() => setOpen(u)} className="cursor-pointer text-gray-200 hover:bg-white/[0.04]">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <Avatar src={u.profilePic} name={u.artistName || u.name} size={32} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{u.artistName || u.name}{u.id === me?.id && <span className="text-xs text-gray-500"> (toi)</span>}</p>
                          <p className="truncate text-xs text-gray-500">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3"><Badge tone={ROLE[u.role]?.[1]}>{ROLE[u.role]?.[0] || u.role}</Badge>{u.labelVerified && <ShieldCheck className="ml-1 inline h-4 w-4 text-emerald-400" aria-label="Identité vérifiée" title="Identité vérifiée (pas la certification)" />}{u.certified && <BadgeCheck className="ml-1 inline h-4 w-4 text-sky-400" aria-label="Certifié" />}{u.founder && <Crown className="ml-1 inline h-4 w-4 text-amber-300" aria-label="Fondateur" />}</td>
                    <td className="p-3"><Badge tone={STATUS[u.accountStatus]?.[1]}>{STATUS[u.accountStatus]?.[0] || u.accountStatus}</Badge>{u.accountStatus === 'SUSPENDED' && u.suspendedUntil && <p className="mt-1 text-[11px] text-gray-500">jusqu’au {fmtDate(u.suspendedUntil)}</p>}{u.adminDeleteAt && <p className="mt-1 text-[11px] font-semibold text-red-300">supprimé le {fmtDate(u.adminDeleteAt)}</p>}</td>
                    <td className="p-3">{u.songs}</td>
                    <td className="p-3 text-xs">{fmtDate(u.createdAt)}</td>
                    <td className="p-3 text-xs">{fmtDate(u.lastLoginAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} pages={data.pages} onPage={setPage} />
        </>
      )}
      {open && <UserPanel u={open} onClose={() => setOpen(null)} onDone={load} />}
    </div>
  );
};

export default AdminUsers;
