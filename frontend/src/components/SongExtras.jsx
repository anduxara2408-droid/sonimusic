import React, { useEffect, useState } from 'react';
import { Loader } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { isOffline, offlineSupported, removeOffline, saveOffline } from '../lib/offline';
import { CheckIcon, DownloadIcon, LyricsIcon } from './Glyphs';

// Bouton « Écouter sans connexion » (titres gratuits seulement).
export const OfflineButton = ({ song }) => {
  const [saved, setSaved] = useState(() => isOffline(song.id));
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState('');
  useEffect(() => { setSaved(isOffline(song.id)); setErr(''); }, [song.id]);
  if (song.isForSale || !offlineSupported() || !String(song.audioFile || '').includes('/api/stream/')) return null;
  const click = async () => {
    setErr('');
    if (saved) { await removeOffline(song.id); setSaved(false); return; }
    setBusy(true); setPct(0);
    try { await saveOffline(song, setPct); setSaved(true); } catch (e) { setErr(e.message || 'Enregistrement impossible'); }
    setBusy(false);
  };
  return (
    <div>
      <button type="button" onClick={click} disabled={busy} title={saved ? 'Retirer de mon téléphone' : 'Écouter sans connexion'}
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${saved ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-white/15 text-gray-200 hover:bg-white/10'}`}>
        {busy ? <Loader className="h-4 w-4 animate-spin" /> : saved ? <CheckIcon /> : <DownloadIcon />}
        {busy ? `${Math.round(pct * 100)} %` : saved ? 'Enregistré sur le téléphone' : 'Écouter sans connexion'}
      </button>
      {err && <p className="mt-1 text-xs text-red-300">{err}</p>}
    </div>
  );
};

// Paroles : visibles par tous, modifiables par l'artiste du titre.
export const Lyrics = ({ song }) => {
  const { user } = useAuth();
  const mine = user && song.artist?.id && (Number(user.id) === Number(song.artist.id) || user.role === 'ADMIN');
  const [text, setText] = useState(null);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState('');
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [state, setState] = useState(null); // état de la proposition (artiste seulement)
  const loadMine = () => (mine ? api.get(`/api/songs/${song.id}/lyrics/mine`).then(({ data }) => setState(data)).catch(() => {}) : null);
  useEffect(() => { setText(null); setEdit(false); setState(null); api.get(`/api/songs/${song.id}/lyrics`).then(({ data }) => setText(data.lyrics || '')).catch(() => setText('')); loadMine(); }, [song.id, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  if (text === null || (!text && !mine)) return null;
  const pendingText = state?.pending?.lyrics;
  const save = async () => {
    setBusy(true); setMsg('');
    try { const { data } = await api.put(`/api/songs/${song.id}/lyrics`, { lyrics: draft, rights }); if (data.status !== 'PENDING') setText(data.lyrics); setEdit(false); loadMine(); } catch (e) { setMsg(e.response?.data?.error || 'Enregistrement impossible'); }
    setBusy(false);
  };
  return (
    <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white"><LyricsIcon className="text-amber-400" /> Paroles</h2>
        {mine && !edit && <button type="button" onClick={() => { setDraft(pendingText || text); setRights(false); setEdit(true); }} className="text-sm font-semibold text-amber-400 hover:underline">{text ? 'Modifier' : 'Ajouter les paroles'}</button>}
      </div>
      {mine && state?.status === 'PENDING' && <p className="mt-3 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-200">Tes paroles sont en attente de validation par l’équipe SONIMUSIC.</p>}
      {mine && state?.status === 'REJECTED' && <p className="mt-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-200">Paroles refusées : {state.reason}. Tu peux les corriger et les renvoyer.</p>}
      {edit ? (
        <div className="mt-3">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={12} maxLength={8000} placeholder="Colle ou écris les paroles ici…" className="w-full rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none" />
          <label className="mt-2 flex items-start gap-2 text-xs text-gray-300">
            <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-500" />
            Je suis l’auteur de ces paroles ou j’ai le droit de les publier.
          </label>
          {msg && <p className="mt-2 text-sm text-red-300">{msg}</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy || (draft.trim() && !rights)} onClick={save} className="rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40">{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
            <button type="button" onClick={() => setEdit(false)} className="rounded-full bg-white/10 px-5 py-2 text-sm font-semibold text-white hover:bg-white/15">Annuler</button>
          </div>
          <p className="mt-2 text-xs text-gray-500">Laisse vide puis enregistre pour retirer les paroles.</p>
        </div>
      ) : text ? <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-gray-200">{text}</p> : <p className="mt-3 text-sm text-gray-400">Aucune parole pour l’instant.</p>}
    </section>
  );
};
