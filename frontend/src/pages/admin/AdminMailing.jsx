import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mail, Search, Send } from 'lucide-react';
import api from '../../lib/api';
import { PageTitle, fmtDateTime, inputCls, Badge } from './ui';

const ROLES = [['ARTIST', 'Artistes'], ['LABEL', 'Labels'], ['BEATMAKER', 'Beatmakers'], ['LISTENER', 'Auditeurs']];
const ROLE_ONE = { ARTIST: 'Artiste', LABEL: 'Label', BEATMAKER: 'Beatmaker', LISTENER: 'Auditeur', ADMIN: 'Admin' };
const errMsg = (e) => e?.response?.data?.error || 'Une erreur est survenue. Réessaie.';

// Envoi d'e-mails depuis l'administration : bienvenue personnalisée ou message libre.
const AdminMailing = () => {
  const [params] = useSearchParams();
  const [template, setTemplate] = useState('welcome');
  const [mode, setMode] = useState('user'); // user | roles | all
  const [roles, setRoles] = useState([]);
  const [target, setTarget] = useState(null); // compte choisi
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [f, setF] = useState({ note: '', subject: '', title: '', message: '', ctaLabel: '', ctaUrl: '' });
  const [previewRole, setPreviewRole] = useState('LABEL');
  const [preview, setPreview] = useState(null);
  const [info, setInfo] = useState(null);
  const [logs, setLogs] = useState([]);
  const [again, setAgain] = useState(false);
  const [tick, setTick] = useState(0); // relance le comptage après un envoi
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');
  const timer = useRef(null);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const loadLogs = useCallback(() => api.get('/api/admin/mailing/log').then(({ data }) => setLogs(data.logs || [])).catch(() => {}), []);
  useEffect(() => { loadLogs(); }, [loadLogs]);

  // Ouvrir directement un compte : /admin/mailing?to=40
  useEffect(() => {
    const id = Number(params.get('to'));
    if (!id) return;
    api.get(`/api/admin/mailing/user/${id}`).then(({ data }) => { setTarget(data.user); setMode('user'); setPreviewRole(data.user.role); }).catch(() => {});
  }, [params]);

  // Recherche d'un compte (par nom, pseudo ou e-mail).
  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) { setFound([]); return undefined; }
    timer.current = setTimeout(() => api.get('/api/admin/mailing/find', { params: { q } }).then(({ data }) => setFound(data.users || [])).catch(() => setFound([])), 300);
    return () => clearTimeout(timer.current);
  }, [q]);

  const audience = mode === 'user' ? { mode, userId: target?.id } : mode === 'roles' ? { mode, roles } : { mode };
  const body = { template, ...f, role: mode === 'user' && target ? target.role : previewRole, audience, again };

  // Nombre de destinataires et place restante dans la limite d'envoi du jour.
  useEffect(() => {
    setInfo(null);
    if (mode === 'user' && !target) return;
    if (mode === 'roles' && !roles.length) return;
    if (template === 'custom' && (f.subject.trim().length < 3 || f.message.trim().length < 10)) return;
    const t = setTimeout(() => api.post('/api/admin/mailing/count', { ...body }).then(({ data }) => setInfo(data)).catch(() => setInfo(null)), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, target, roles, template, f.subject, f.message, again, tick]);

  const doPreview = async () => {
    setMsg(''); setOk('');
    try {
      const { data } = await api.post('/api/admin/mailing/preview', { ...body, sampleName: target ? (target.artistName || target.name) : '' });
      setPreview(data);
    } catch (e) { setMsg(errMsg(e)); }
  };
  // L'aperçu se met à jour tout seul quand on change de type, de destinataire ou de texte.
  useEffect(() => {
    if (!preview) return undefined;
    const t = setTimeout(() => { doPreview(); }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewRole, target, template, f.note, f.subject, f.title, f.message, f.ctaLabel, f.ctaUrl]);
  const doTest = async () => {
    setBusy(true); setMsg(''); setOk('');
    try {
      const { data } = await api.post('/api/admin/mailing/send', { ...body, test: true });
      if (data.sent) setOk(`Essai envoyé à ${data.to}. Regarde ta boîte mail.`); else setMsg('L’essai n’a pas pu partir.');
    } catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  };
  const doSend = async () => {
    const who = mode === 'user' ? (target?.artistName || target?.name) : info?.label;
    if (!window.confirm(`Envoyer cet e-mail à : ${who} (${info?.count ?? '?'} personne${(info?.count ?? 0) > 1 ? 's' : ''}) ?`)) return;
    setBusy(true); setMsg(''); setOk('');
    try {
      const { data } = await api.post('/api/admin/mailing/send', body);
      setOk(`Envoi lancé pour ${data.total} personne${data.total > 1 ? 's' : ''}. Le suivi est en bas de la page.`);
      loadLogs();
      setTick((x) => x + 1);
      const poll = setInterval(loadLogs, 5000);
      setTimeout(() => clearInterval(poll), 120000);
    } catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  };

  const ready = (mode === 'user' ? Boolean(target) : mode === 'roles' ? roles.length > 0 : true)
    && (template === 'welcome' || (f.subject.trim().length >= 3 && f.message.trim().length >= 10));
  const tooMany = info && info.count > info.room;

  return (
    <div className="max-w-4xl">
      <PageTitle icon={Mail} title="E-mails">Envoie un e-mail de bienvenue personnalisé ou un message libre à une personne, à un type de compte ou à tout le monde.</PageTitle>

      <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="font-bold text-white">1. Quel e-mail ?</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {[['welcome', 'Bienvenue (selon le type de compte)'], ['custom', 'Message libre']].map(([id, l]) => (
            <button key={id} type="button" onClick={() => setTemplate(id)} aria-pressed={template === id}
              className={`rounded-full border px-4 py-2 text-sm font-semibold ${template === id ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-white/10 text-gray-300 hover:border-white/25'}`}>{l}</button>
          ))}
        </div>
        {template === 'welcome' ? (
          <div className="mt-4">
            <label className="mb-1 block text-xs text-gray-400" htmlFor="m-note">Mot personnel au début (facultatif)</label>
            <textarea id="m-note" rows={3} className={`${inputCls} w-full resize-y`} maxLength={1200} value={f.note} onChange={set('note')} placeholder="Ex. Merci de nous avoir rejoints. Je suis ravi de t’accueillir sur DANBE MUSIC." />
            <p className="mt-1 text-xs text-gray-500">Le texte de bienvenue change tout seul selon le type de compte. Pour un label, il contient la charte, la certification, l’invitation des artistes et la demande de justificatif.</p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3">
            <div><label className="mb-1 block text-xs text-gray-400" htmlFor="m-sub">Objet de l’e-mail</label><input id="m-sub" className={`${inputCls} w-full`} maxLength={150} value={f.subject} onChange={set('subject')} /></div>
            <div><label className="mb-1 block text-xs text-gray-400" htmlFor="m-title">Grand titre dans l’e-mail (facultatif, sinon l’objet)</label><input id="m-title" className={`${inputCls} w-full`} maxLength={120} value={f.title} onChange={set('title')} /></div>
            <div><label className="mb-1 block text-xs text-gray-400" htmlFor="m-msg">Message</label><textarea id="m-msg" rows={7} className={`${inputCls} w-full resize-y`} maxLength={6000} value={f.message} onChange={set('message')} placeholder="Une ligne vide sépare deux paragraphes." /></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className="mb-1 block text-xs text-gray-400" htmlFor="m-cl">Texte du bouton (facultatif)</label><input id="m-cl" className={`${inputCls} w-full`} maxLength={40} value={f.ctaLabel} onChange={set('ctaLabel')} /></div>
              <div><label className="mb-1 block text-xs text-gray-400" htmlFor="m-cu">Lien du bouton (https://…)</label><input id="m-cu" className={`${inputCls} w-full`} maxLength={400} value={f.ctaUrl} onChange={set('ctaUrl')} /></div>
            </div>
          </div>
        )}
      </section>

      <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="font-bold text-white">2. À qui ?</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {[['user', 'Une personne'], ['roles', 'Un type de compte'], ['all', 'Tout le monde']].map(([id, l]) => (
            <button key={id} type="button" onClick={() => setMode(id)} aria-pressed={mode === id}
              className={`rounded-full border px-4 py-2 text-sm font-semibold ${mode === id ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-white/10 text-gray-300 hover:border-white/25'}`}>{l}</button>
          ))}
        </div>

        {mode === 'user' && (
          <div className="mt-4">
            {target ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
                <div>
                  <p className="font-semibold text-white">{target.artistName || target.name} <span className="font-normal text-gray-400">· {ROLE_ONE[target.role] || target.role} · #{target.id}</span></p>
                  <p className="break-words text-xs text-gray-400">{target.email}{target.welcomeSent ? ' · bienvenue déjà envoyée depuis cette page' : ''}</p>
                  {!target.emailVerified && <p className="text-xs text-red-300">Adresse non confirmée : l’envoi sera refusé.</p>}
                </div>
                <button type="button" onClick={() => setTarget(null)} className="text-xs text-gray-400 underline hover:text-white">Changer</button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                  <input aria-label="Chercher un compte" className={`${inputCls} w-full pl-9`} placeholder="Nom, pseudo ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                {found.length > 0 && (
                  <ul className="mt-2 divide-y divide-white/5 rounded-xl border border-white/10">
                    {found.map((u) => (
                      <li key={u.id}>
                        <button type="button" onClick={() => { setTarget(u); setPreviewRole(u.role); setQ(''); setFound([]); }} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-white/5">
                          <span className="break-words text-white">{u.artistName || u.name} <span className="text-xs text-gray-500">#{u.id} · {u.email}</span></span>
                          <Badge tone="gray">{ROLE_ONE[u.role] || u.role}</Badge>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )}

        {mode === 'roles' && (
          <div className="mt-4 flex flex-wrap gap-2">
            {ROLES.map(([id, l]) => (
              <label key={id} className={`flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm ${roles.includes(id) ? 'border-amber-500 bg-amber-500/10 text-white' : 'border-white/10 text-gray-300'}`}>
                <input type="checkbox" className="accent-amber-500" checked={roles.includes(id)} onChange={() => setRoles((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]))} />{l}
              </label>
            ))}
          </div>
        )}

        {mode !== 'user' && (
          <p className="mt-3 text-xs text-gray-500">Les envois groupés n’atteignent que les comptes actifs, avec e-mail confirmé, qui n’ont pas refusé les e-mails. Un lien de désabonnement est ajouté. Le compte officiel et les administrateurs sont exclus.{template === 'welcome' ? ' Une personne qui a déjà reçu la bienvenue depuis cette page ne la reçoit pas deux fois.' : ''}</p>
        )}

        {mode !== 'user' && template === 'welcome' && (
          <label className="mt-3 flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" className="accent-amber-500" checked={again} onChange={(e) => setAgain(e.target.checked)} />Renvoyer à ceux qui ont déjà reçu la bienvenue</label>
        )}
        {info && (
          <div className={`mt-4 rounded-xl border p-3 text-sm ${tooMany ? 'border-red-500/40 bg-red-500/10 text-red-200' : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'}`}>
            <b>{info.count}</b> destinataire{info.count > 1 ? 's' : ''}{info.count === 0 && info.already > 0 ? ` (${info.already} ont déjà reçu la bienvenue)` : ''} · aujourd’hui : {info.used}/{info.limit} e-mails déjà envoyés, {info.room} possible{info.room > 1 ? 's' : ''} pour cet envoi.
            {tooMany && <span className="block">C’est trop pour aujourd’hui. Choisis un seul type de compte, ou réessaie demain.</span>}
          </div>
        )}
      </section>

      <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="font-bold text-white">3. Vérifier et envoyer</h2>
        {mode !== 'user' && template === 'welcome' && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-400">Aperçu pour :
            {ROLES.map(([id, l]) => <button key={id} type="button" onClick={() => setPreviewRole(id)} className={`rounded-full border px-3 py-1 ${previewRole === id ? 'border-amber-500 text-amber-300' : 'border-white/10'}`}>{l}</button>)}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={doPreview} disabled={!ready || busy} className="rounded-full border border-white/15 px-5 py-2 text-sm font-semibold text-white hover:border-amber-500 disabled:opacity-40">Voir l’aperçu</button>
          <button type="button" onClick={doTest} disabled={!ready || busy} className="rounded-full border border-white/15 px-5 py-2 text-sm font-semibold text-white hover:border-amber-500 disabled:opacity-40">M’envoyer un essai</button>
          <button type="button" onClick={doSend} disabled={!ready || busy || !info || info.count === 0 || tooMany || info.running} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40"><Send className="h-4 w-4" />Envoyer</button>
        </div>
        {msg && <p role="alert" className="mt-3 text-sm text-red-300">{msg}</p>}
        {ok && <p role="status" className="mt-3 text-sm text-emerald-300">{ok}</p>}
        {preview && (
          <div className="mt-4">
            <p className="mb-2 text-sm text-gray-300">Objet : <b className="text-white">{preview.subject}</b></p>
            <iframe title="Aperçu de l’e-mail" sandbox="" srcDoc={preview.html} className="h-[640px] w-full rounded-xl border border-white/10 bg-black" />
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="font-bold text-white">Derniers envois</h2>
        {logs.length === 0 ? <p className="mt-2 text-sm text-gray-500">Aucun envoi pour le moment.</p> : (
          <ul className="mt-3 divide-y divide-white/5 text-sm">
            {logs.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b className="text-white">{l.subject}</b><br /><span className="text-xs text-gray-500">{l.audience} · {fmtDateTime(l.createdAt)}{l.adminName ? ` · ${l.adminName}` : ''}</span></span>
                <span className="text-xs text-gray-300">{l.sent}/{l.total} envoyés{l.failed ? ` · ${l.failed} échec${l.failed > 1 ? 's' : ''}` : ''} <Badge tone={l.status === 'DONE' ? 'green' : l.status === 'RUNNING' ? 'amber' : 'gray'}>{l.status === 'DONE' ? 'Terminé' : l.status === 'RUNNING' ? 'En cours' : 'Arrêté'}</Badge></span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default AdminMailing;
