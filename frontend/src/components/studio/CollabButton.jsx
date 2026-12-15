import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Handshake, X } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export const COLLAB_KINDS = { feat: 'Featuring', beat: 'Beat ou production', mix: 'Mixage ou mastering', other: 'Autre projet' };

// Bouton « Proposer une collaboration » sur le profil d'un artiste ou d'un beatmaker.
const CollabButton = ({ toId, name }) => {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ kind: 'feat', title: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  if (!user || !['ARTIST', 'BEATMAKER'].includes(user.role) || user.id === toId) {
    return isAuthenticated ? null : null;
  }
  const send = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await api.post('/api/collabs', { toId, ...f }); setDone(true); } catch (x) { setErr(x.response?.data?.error || 'Envoi impossible'); }
    setBusy(false);
  };
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setDone(false); setErr(''); }} className="flex items-center gap-2 rounded-full border border-white/30 px-6 py-3 text-sm font-bold text-white hover:bg-white/10">
        <Handshake className="h-4 w-4" /> Collaborer
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-[#161616] p-5 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-black text-white">Proposer une collaboration à {name}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="rounded-full p-1.5 text-gray-400 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            {done ? (
              <div className="mt-4">
                <p className="text-sm text-emerald-300">Ta demande est envoyée. {name} recevra une notification.</p>
                <button type="button" onClick={() => navigate('/collaborations')} className="mt-4 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black">Voir mes demandes</button>
              </div>
            ) : (
              <form onSubmit={send} className="mt-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {Object.entries(COLLAB_KINDS).map(([id, label]) => (
                    <button key={id} type="button" onClick={() => setF((x) => ({ ...x, kind: id }))} className={`rounded-full px-3 py-1.5 text-xs font-bold ${f.kind === id ? 'bg-amber-500 text-black' : 'bg-white/10 text-gray-200'}`}>{label}</button>
                  ))}
                </div>
                <input value={f.title} onChange={(e) => setF((x) => ({ ...x, title: e.target.value }))} maxLength={100} required placeholder="Sujet (ex. Feat sur mon prochain single)" className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-amber-500" />
                <textarea value={f.message} onChange={(e) => setF((x) => ({ ...x, message: e.target.value }))} maxLength={600} rows={4} placeholder="Ton message : le projet, la date souhaitée, ce que tu proposes…" className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-amber-500" />
                {err && <p className="text-sm text-red-300">{err}</p>}
                <button type="submit" disabled={busy || f.title.trim().length < 3} className="w-full rounded-full bg-amber-500 px-5 py-3 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40">{busy ? 'Envoi…' : 'Envoyer la demande'}</button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default CollabButton;
