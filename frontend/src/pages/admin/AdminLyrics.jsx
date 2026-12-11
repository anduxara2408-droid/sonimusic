import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic2 } from 'lucide-react';
import api from '../../lib/api';
import { Badge, PageTitle, Tabs, fmtDateTime } from './ui';

const TABS = [['PENDING', 'À vérifier'], ['REJECTED', 'Refusées']];
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// Paroles proposées par les artistes : accepter ou refuser (la raison est envoyée à l'artiste).
const AdminLyrics = () => {
  const [status, setStatus] = useState('PENDING');
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(0);

  const load = useCallback(() => {
    api.get('/api/admin/lyrics', { params: { status } }).then(({ data: d }) => setData(d)).catch(() => setData({ items: [], pending: 0 }));
  }, [status]);
  useEffect(() => { setData(null); load(); }, [load]);

  const approve = async (it) => {
    setMsg(''); setBusy(it.songId);
    try { await api.post(`/api/admin/lyrics/${it.songId}/approve`); load(); } catch (e) { setMsg(e.response?.data?.error || 'Action impossible'); }
    setBusy(0);
  };
  const reject = async (it) => {
    const reason = window.prompt(`Pourquoi refuser les paroles de « ${it.title} » ? (envoyé à l’artiste)`);
    if (!reason) return;
    setMsg(''); setBusy(it.songId);
    try { await api.post(`/api/admin/lyrics/${it.songId}/reject`, { reason }); load(); } catch (e) { setMsg(e.response?.data?.error || 'Action impossible'); }
    setBusy(0);
  };

  return (
    <div>
      <PageTitle icon={Mic2} title="Paroles">
        Les artistes ajoutent eux-mêmes les paroles de leurs titres. Elles n’apparaissent dans le lecteur qu’après ton accord.
      </PageTitle>
      <Tabs items={TABS} value={status} onChange={setStatus} />
      {msg && <p className="mb-3 text-sm text-red-300">{msg}</p>}
      {data === null ? <p className="text-sm text-gray-500">Chargement…</p> : !data.items.length ? (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center text-sm text-gray-400">{status === 'PENDING' ? 'Aucune parole à vérifier.' : 'Aucune parole refusée.'}</p>
      ) : (
        <div className="space-y-4">
          {data.items.map((it) => (
            <div key={it.songId} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Link to={`/song/${it.songId}`} className="font-bold text-white hover:underline">{it.title}</Link>
                  <p className="text-xs text-gray-400">{it.artistName} · {fmtDateTime(it.submittedAt)}</p>
                </div>
                <div className="flex gap-2">
                  {it.lines && <Badge tone="blue">Synchronisées ({it.lines.length} lignes)</Badge>}
                  {it.currentBody && <Badge tone="gray">Remplace une version en ligne</Badge>}
                </div>
              </div>
              {status === 'PENDING' ? (
                <>
                  <div className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 text-sm leading-relaxed text-gray-200">
                    {it.lines ? it.lines.map((l) => `[${mmss(l.t)}] ${l.text}`).join('\n') : it.lyrics}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={busy === it.songId} onClick={() => approve(it)} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-black hover:bg-emerald-400 disabled:opacity-50">Accepter</button>
                    <button type="button" disabled={busy === it.songId} onClick={() => reject(it)} className="rounded-lg border border-red-500/40 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-50">Refuser</button>
                  </div>
                </>
              ) : <p className="mt-2 text-sm text-red-300">Raison : {it.reason}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminLyrics;
