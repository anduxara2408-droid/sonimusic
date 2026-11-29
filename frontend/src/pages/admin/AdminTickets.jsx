import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Headset, Loader, Mail, X } from 'lucide-react';
import api from '../../lib/api';
import { Badge, PageTitle, Tabs, fmtDateTime, inputCls } from './ui';

const STATUS = { OPEN: ['Nouvelle', 'amber'], IN_PROGRESS: ['En cours', 'blue'], RESOLVED: ['Résolue', 'green'], CLOSED: ['Fermée', 'gray'] };

const TicketPanel = ({ id, onClose, onDone }) => {
  const [d, setD] = useState(null);
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api.get(`/api/admin/tickets/${id}`).then(({ data }) => { setD(data); setStatus(''); }).catch(() => setMsg('Demande introuvable')), [id]);
  useEffect(() => { load(); }, [load]);

  const send = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      await api.post(`/api/admin/tickets/${id}/reply`, { message: message.trim(), status: status || undefined });
      setMessage('');
      setMsg(message.trim() ? 'Réponse envoyée par e-mail.' : 'Statut mis à jour.');
      load(); onDone();
    } catch (err) {
      setMsg(err.response?.data?.error || 'Envoi impossible');
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-white/10 bg-[#161616] p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        {!d ? <Loader className="h-6 w-6 animate-spin text-amber-400" /> : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-gray-500">{d.ticket.ref} · {d.ticket.categoryLabel}</p>
                <h2 className="text-lg font-bold">{d.ticket.subject}</h2>
                <p className="text-sm text-gray-400">{d.ticket.name} · <a href={`mailto:${d.ticket.email}`} className="text-amber-400 hover:underline">{d.ticket.email}</a></p>
                {(d.ticket.orderRef || d.ticket.songId) && <p className="text-xs text-gray-500">{d.ticket.orderRef && `Commande ${d.ticket.orderRef}`} {d.ticket.songId && `· Titre n° ${d.ticket.songId}`}</p>}
              </div>
              <button onClick={onClose} aria-label="Fermer" className="text-gray-400 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="rounded-xl bg-white/5 p-3">
                <p className="mb-1 text-xs text-gray-500">{fmtDateTime(d.ticket.createdAt)}</p>
                <p className="whitespace-pre-wrap text-sm text-gray-200">{d.ticket.message}</p>
              </div>
              {d.replies.map((r) => (
                <div key={r.id} className="ml-6 rounded-xl border border-sky-500/20 bg-sky-500/[0.06] p-3">
                  <p className="mb-1 text-xs text-sky-300">Réponse de l’équipe · {fmtDateTime(r.createdAt)}</p>
                  <p className="whitespace-pre-wrap text-sm text-gray-200">{r.message}</p>
                </div>
              ))}
            </div>
            <form onSubmit={send} className="mt-5 space-y-2">
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} maxLength={5000}
                placeholder="Ta réponse (envoyée par e-mail à la personne)" className={`${inputCls} w-full`} />
              <div className="flex flex-wrap items-center gap-2">
                <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
                  <option value="">Statut : {STATUS[d.ticket.status]?.[0]} (auto)</option>
                  {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>Passer en « {l} »</option>)}
                </select>
                <button disabled={busy || (!message.trim() && !status)} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40">
                  <Mail className="h-4 w-4" /> {message.trim() ? 'Envoyer la réponse' : 'Mettre à jour'}
                </button>
              </div>
            </form>
          </>
        )}
        {msg && <p className="mt-3 text-sm text-amber-300">{msg}</p>}
      </div>
    </div>
  );
};

const AdminTickets = () => {
  const [status, setStatus] = useState('');
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const load = useCallback(() => {
    api.get('/api/admin/tickets', { params: { status: status || undefined } }).then(({ data: d }) => setData(d)).catch(() => setData({ tickets: [], counts: [] }));
  }, [status]);
  useEffect(() => { load(); }, [load]);
  const count = (s) => data?.counts?.find((c) => c.status === s)?.n;

  return (
    <div>
      <PageTitle icon={Headset} title="Service client">Questions, réclamations et demandes de droits envoyées depuis la page Contact. Ta réponse part par e-mail avec le numéro de suivi.</PageTitle>
      <Tabs items={[['', 'Toutes'], ['OPEN', 'Nouvelles', count('OPEN')], ['IN_PROGRESS', 'En cours', count('IN_PROGRESS')], ['RESOLVED', 'Résolues'], ['CLOSED', 'Fermées']]} value={status} onChange={setStatus} />
      {!data ? <Loader className="h-6 w-6 animate-spin text-amber-400" /> : (
        <ul className="space-y-2">
          {data.tickets.length === 0 && <li className="text-sm text-gray-500">Aucune demande.</li>}
          {data.tickets.map((t) => (
            <li key={t.id}>
              <button onClick={() => setOpen(t.id)} className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left hover:border-amber-500/40">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{t.subject}</p>
                  <p className="truncate text-xs text-gray-400">{t.ref} · {t.categoryLabel} · {t.name} · {fmtDateTime(t.createdAt)}{t.replies ? ` · ${t.replies} réponse(s)` : ''}</p>
                </div>
                <Badge tone={STATUS[t.status]?.[1]}>{STATUS[t.status]?.[0] || t.status}</Badge>
                <ChevronRight className="h-4 w-4 text-gray-500" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <TicketPanel id={open} onClose={() => setOpen(null)} onDone={load} />}
    </div>
  );
};

export default AdminTickets;
