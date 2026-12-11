import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic2 } from 'lucide-react';
import api from '../../lib/api';
import { Badge, PageTitle, Tabs, fmtDate } from './ui';

const TABS = [['PENDING', 'À vérifier'], ['APPROVED', 'En ligne'], ['REJECTED', 'Refusées']];
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// Une ligne compacte par titre ; le texte s'ouvre seulement si on le demande.
const Row = ({ it, status, busy, onApprove, onReject, onDelete }) => {
  const [open, setOpen] = useState(false);
  const text = it.lines ? it.lines.map((l) => `${mmss(l.t)}  ${l.text}`).join('\n') : (it.lyrics || '');
  const count = text ? text.split('\n').length : 0;
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
        <div className="min-w-0 flex-1 basis-48">
          <Link to={`/song/${it.songId}`} className="block truncate text-sm font-bold text-white hover:underline">{it.title}</Link>
          <p className="truncate text-xs text-gray-400">{it.artistName} · {fmtDate(it.submittedAt)}</p>
        </div>
        {it.lines && <Badge tone="blue">Synchro</Badge>}
        <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-lg bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-gray-200 hover:bg-white/10">
          {open ? 'Masquer' : `Lire (${count})`}
        </button>
        {status === 'PENDING' && (
          <>
            <button type="button" disabled={busy} onClick={() => onApprove(it)} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-emerald-400 disabled:opacity-50">Accepter</button>
            <button type="button" disabled={busy} onClick={() => onReject(it)} className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-50">Refuser</button>
          </>
        )}
        {status !== 'PENDING' && (
          <button type="button" disabled={busy} onClick={() => onDelete(it)} className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-50">Supprimer</button>
        )}
      </div>
      {status === 'REJECTED' && <p className="px-3 pb-2 text-xs text-red-300">Raison : {it.reason}</p>}
      {open && <pre className="mx-3 mb-3 max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/40 p-3 font-sans text-[13px] leading-relaxed text-gray-200">{text}</pre>}
    </div>
  );
};

// Paroles proposées par les artistes : accepter, refuser ou supprimer (l'artiste est prévenu).
const AdminLyrics = () => {
  const [status, setStatus] = useState('PENDING');
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get('/api/admin/lyrics', { params: { status } }).then(({ data: d }) => setData(d)).catch(() => setData({ items: [], pending: 0 }));
  }, [status]);
  useEffect(() => { setData(null); load(); }, [load]);

  const run = async (fn) => {
    setMsg(''); setBusy(true);
    try { await fn(); load(); } catch (e) { setMsg(e.response?.data?.error || 'Action impossible'); }
    setBusy(false);
  };
  const approve = (it) => run(() => api.post(`/api/admin/lyrics/${it.songId}/approve`));
  const reject = (it) => {
    const reason = window.prompt(`Pourquoi refuser les paroles de « ${it.title} » ? (envoyé à l’artiste)`);
    if (reason) run(() => api.post(`/api/admin/lyrics/${it.songId}/reject`, { reason }));
  };
  const del = (it) => {
    if (window.confirm(`Supprimer les paroles de « ${it.title} » ? L’artiste sera prévenu.`)) run(() => api.delete(`/api/songs/${it.songId}/lyrics`));
  };

  const tabs = TABS.map(([k, l]) => [k, k === 'PENDING' && data?.pending ? `${l} (${data.pending})` : l]);
  return (
    <div>
      <PageTitle icon={Mic2} title="Paroles">
        Les artistes ajoutent leurs paroles. Elles n’apparaissent dans le lecteur qu’après ton accord. Tu peux aussi supprimer des paroles déjà en ligne.
      </PageTitle>
      <Tabs items={tabs} value={status} onChange={setStatus} />
      {msg && <p className="mb-3 text-sm text-red-300">{msg}</p>}
      {data === null ? <p className="text-sm text-gray-500">Chargement…</p> : !data.items.length ? (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center text-sm text-gray-400">
          {status === 'PENDING' ? 'Aucune parole à vérifier.' : status === 'APPROVED' ? 'Aucune parole en ligne.' : 'Aucune parole refusée.'}
        </p>
      ) : (
        <div className="space-y-2">
          {data.items.map((it) => <Row key={it.songId} it={it} status={status} busy={busy} onApprove={approve} onReject={reject} onDelete={del} />)}
        </div>
      )}
    </div>
  );
};

export default AdminLyrics;
