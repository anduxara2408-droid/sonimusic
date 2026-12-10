import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, X } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

const AMOUNTS = [100, 200, 500, 1000];

// Bouton « Soutenir » : le fan envoie un pourboire à l'artiste (paiement mobile habituel, quasi tout va à l'artiste).
const TipButton = ({ artistId, name }) => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(200);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!artistId || user?.id === artistId || user?.role === 'ADMIN') return null;

  const value = custom ? Number(custom) : amount;
  const start = () => {
    if (!isAuthenticated) { navigate('/login', { state: { from: window.location.pathname } }); return; }
    setError(''); setOpen(true);
  };
  const send = async () => {
    if (!Number.isInteger(value) || value < 50 || value > 50000) { setError('Choisis un montant entre 50 et 50 000 MRU.'); return; }
    setBusy(true); setError('');
    try {
      const { data } = await api.post('/api/tips', { artistId, amount: value });
      navigate(`/paiement/${data.ref}`);
    } catch (e) {
      setError(e.response?.data?.error || 'Impossible pour l’instant.');
      setBusy(false);
    }
  };

  return (
    <>
      <button onClick={start} className="flex items-center gap-2 rounded-full border border-amber-500/50 px-5 py-3 text-sm font-bold text-amber-300 hover:bg-amber-500/10">
        <Heart className="h-4 w-4" /> Soutenir
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#141210] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-black text-white">Soutenir {name}</h2>
              <button onClick={() => setOpen(false)} aria-label="Fermer" className="rounded-full p-1 text-gray-400 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            <p className="mt-1 text-sm text-gray-400">Un petit pourboire pour encourager l’artiste. Presque tout lui revient.</p>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {AMOUNTS.map((a) => (
                <button key={a} onClick={() => { setAmount(a); setCustom(''); }}
                  className={`rounded-xl py-3 text-sm font-bold ${!custom && amount === a ? 'bg-amber-500 text-black' : 'bg-white/5 text-white hover:bg-white/10'}`}>{a}</button>
              ))}
            </div>
            <label className="mt-3 block text-xs text-gray-400">Autre montant (MRU)
              <input inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="ex. 300"
                className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-amber-500" />
            </label>
            {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
            <button onClick={send} disabled={busy} className="mt-4 w-full rounded-full bg-amber-500 py-3 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">
              {busy ? 'Un instant…' : `Envoyer ${Number.isFinite(value) && value ? value : ''} MRU`}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default TipButton;
