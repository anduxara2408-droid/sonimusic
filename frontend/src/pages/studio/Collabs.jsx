import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Handshake, MessageCircle } from 'lucide-react';
import api from '../../lib/api';
import Avatar from '../../components/Avatar';
import { COLLAB_KINDS } from '../../components/studio/CollabButton';

const STATUS = {
  PENDING: ['En attente', 'bg-amber-500/15 text-amber-300'],
  ACCEPTED: ['Acceptée', 'bg-emerald-500/15 text-emerald-300'],
  DECLINED: ['Déclinée', 'bg-red-500/15 text-red-300'],
  CANCELLED: ['Annulée', 'bg-white/10 text-gray-400'],
};
const when = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const link = (r) => (r.otherRole === 'ARTIST' ? `/artist/${r.otherId}` : `/user/${r.otherId}`);

const Row = ({ r, mode, onAct, onWrite }) => {
  const [label, tone] = STATUS[r.status] || STATUS.PENDING;
  return (
    <li className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <div className="flex items-center gap-3">
        <Link to={link(r)}><Avatar src={r.otherPic} name={r.otherName} size={44} /></Link>
        <div className="min-w-0 flex-1">
          <Link to={link(r)} className="block truncate text-sm font-bold text-white hover:underline">{r.otherName}</Link>
          <p className="text-xs text-gray-400">{COLLAB_KINDS[r.kind] || 'Collaboration'} · {when(r.createdAt)}</p>
        </div>
        <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${tone}`}>{label}</span>
      </div>
      <p className="mt-3 text-sm font-semibold text-white">{r.title}</p>
      {r.message && <p className="mt-1 whitespace-pre-line text-sm text-gray-300">{r.message}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {mode === 'received' && r.status === 'PENDING' && (
          <>
            <button type="button" onClick={() => onAct(r, 'accept')} className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400">Accepter</button>
            <button type="button" onClick={() => onAct(r, 'decline')} className="rounded-full border border-white/25 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">Décliner</button>
          </>
        )}
        {mode === 'sent' && r.status === 'PENDING' && <button type="button" onClick={() => onAct(r, 'cancel')} className="rounded-full border border-white/25 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">Annuler la demande</button>}
        {r.status === 'ACCEPTED' && <button type="button" onClick={() => onWrite(r.otherId)} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20"><MessageCircle className="h-4 w-4" /> Écrire à {r.otherName}</button>}
      </div>
    </li>
  );
};

// Demandes de collaboration reçues et envoyées.
const Collabs = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState('received');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => api.get('/api/collabs').then(({ data: d }) => setData(d)).catch(() => setData({ received: [], sent: [], pending: 0 })), []);
  useEffect(() => { load(); }, [load]);

  const act = async (r, action) => {
    setErr('');
    try {
      await api.post(`/api/collabs/${r.id}/${action === 'cancel' ? 'cancel' : 'respond'}`, action === 'cancel' ? {} : { action });
      load();
    } catch (e) { setErr(e.response?.data?.error || 'Action impossible'); }
  };
  const write = async (userId) => {
    try { const { data: c } = await api.post('/api/chat/conversations', { userId }); navigate(`/messages/${c.id}`); } catch (e) { setErr(e.response?.data?.error || 'Messagerie indisponible'); }
  };
  const list = data ? data[tab] : null;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <h1 className="flex items-center gap-3 text-3xl font-black text-white"><Handshake className="h-7 w-7 text-amber-400" /> Collaborations</h1>
      <p className="mt-2 text-sm text-gray-400">Les demandes de featuring, de beat ou de mixage entre artistes et beatmakers. Pour en envoyer une, ouvre un profil et appuie sur « Collaborer ».</p>
      <div className="mt-5 flex gap-2">
        {[['received', `Reçues${data?.pending ? ` (${data.pending})` : ''}`], ['sent', 'Envoyées']].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-full px-4 py-2 text-sm font-bold ${tab === id ? 'bg-amber-500 text-black' : 'bg-white/10 text-gray-200'}`}>{label}</button>
        ))}
      </div>
      {err && <p className="mt-3 text-sm text-red-300">{err}</p>}
      <div className="mt-4">
        {list === null ? <div className="h-32 animate-pulse rounded-2xl bg-white/5" />
          : list.length === 0 ? <p className="rounded-2xl bg-white/[0.04] p-6 text-center text-sm text-gray-400">{tab === 'received' ? 'Aucune demande reçue pour le moment.' : 'Tu n’as envoyé aucune demande.'}</p>
            : <ul className="space-y-3">{list.map((r) => <Row key={r.id} r={r} mode={tab} onAct={act} onWrite={write} />)}</ul>}
      </div>
    </div>
  );
};

export default Collabs;
