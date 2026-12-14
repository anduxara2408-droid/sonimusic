import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api';

// Sortie refusée : rouvre le projet déjà rempli, l'artiste ne change que la partie demandée.
export default function FixReleaseButton({ release }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (release.status !== 'REJECTED' || !release.canFix) return null;
  const go = async () => {
    setBusy(true); setError('');
    try {
      const { data } = await api.post(`/api/releases/${release.id}/reopen`);
      navigate(`/studio/publish?draft=${data.draftId}`);
    } catch (e) {
      setError(e.response?.data?.error || 'Impossible de rouvrir le projet.');
      setBusy(false);
    }
  };
  return (
    <div className="mt-2">
      <button type="button" onClick={go} disabled={busy} className="rounded-full bg-amber-500 px-3.5 py-2 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-50">
        {busy ? 'Ouverture…' : 'Corriger et renvoyer'}
      </button>
      <p className="mt-1 text-[11px] text-gray-400">Tu retrouves tout ce que tu avais envoyé : tu ne changes que ce qui est demandé.</p>
      {error && <p className="mt-1 text-xs text-red-300">{error}</p>}
    </div>
  );
}
