import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader, Mic2 } from 'lucide-react';
import api, { formatDuration } from '../../lib/api';
import { usePlayer } from '../../context/PlayerContext';

const fmt = (t) => (t == null ? '—' : `${formatDuration(t)}.${String(Math.floor((t % 1) * 10))}`);
const toLines = (text) => String(text || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 500).map((x) => ({ text: x.slice(0, 200), t: null }));

// Éditeur plein écran : 1) écrire / coller les paroles  2) écouter et appuyer sur « Marquer » à chaque ligne  3) envoyer.
// Les paroles envoyées par l'artiste sont vérifiées par l'équipe avant d'apparaître dans le lecteur.
const SyncEditor = ({ song, initial, onClose, onSaved }) => {
  const { current, isPlaying, playSong, toggle, seek, getTime, progress } = usePlayer();
  const [step, setStep] = useState('text');
  const [text, setText] = useState(initial?.lines?.length ? initial.lines.map((l) => l.text).join('\n') : (initial?.lyrics || ''));
  const [lines, setLines] = useState(initial?.lines?.length ? initial.lines.map((l) => ({ ...l })) : []);
  const [pos, setPos] = useState(0); // prochaine ligne à marquer
  const [sel, setSel] = useState(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const startSync = () => {
    const fresh = toLines(text);
    if (!fresh.length) { setMsg('Écris d’abord les paroles.'); return; }
    // Garde les temps déjà posés si le texte de la ligne n'a pas changé.
    const old = new Map(lines.map((l) => [l.text, l.t]));
    const merged = fresh.map((l) => ({ text: l.text, t: old.has(l.text) ? old.get(l.text) : null }));
    setLines(merged);
    setPos(Math.max(0, merged.findIndex((l) => l.t == null)));
    setSel(null); setMsg(''); setStep('sync');
    if (current?.id !== song.id) playSong(song, [song]);
    else if (!isPlaying) toggle();
  };

  const mark = () => {
    if (pos >= lines.length) return;
    // −0,2 s : le temps de réaction du doigt (réglable ensuite ligne par ligne).
    const t = Math.max(0, Math.round((getTime() - 0.2) * 10) / 10);
    setLines((ls) => ls.map((l, i) => (i === pos ? { ...l, t } : l)));
    setPos((p) => p + 1);
  };
  const undo = () => {
    if (pos <= 0) return;
    setLines((ls) => ls.map((l, i) => (i === pos - 1 ? { ...l, t: null } : l)));
    setPos((p) => p - 1);
    const prevT = lines[pos - 2]?.t;
    seek(Math.max(0, (prevT ?? 0) - 1));
  };
  const nudge = (d) => {
    if (sel == null) return;
    setLines((ls) => ls.map((l, i) => (i === sel && l.t != null ? { ...l, t: Math.max(0, Math.round((l.t + d) * 10) / 10) } : l)));
  };
  const reset = () => { setLines((ls) => ls.map((l) => ({ ...l, t: null }))); setPos(0); setSel(null); seek(0); };

  // Espace ou Entrée = Marquer (ordinateur).
  useEffect(() => {
    if (step !== 'sync') return undefined;
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); mark(); }
      if (e.code === 'Backspace') { e.preventDefault(); undo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const el = listRef.current?.children[Math.min(pos, lines.length - 1)];
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = lines.filter((l) => l.t != null).length;
  const complete = lines.length > 0 && done === lines.length;

  const send = async (withTimes) => {
    setBusy(true); setMsg('');
    try {
      const payload = { lyrics: withTimes ? undefined : text, rights };
      if (withTimes) payload.lines = lines.map((l) => ({ t: l.t, text: l.text }));
      const { data } = await api.put(`/api/songs/${song.id}/lyrics`, payload);
      onSaved?.(data);
      onClose();
    } catch (e) { setMsg(e.response?.data?.error || 'Envoi impossible'); }
    setBusy(false);
  };

  const preview = useMemo(() => {
    const t = progress;
    let i = -1;
    lines.forEach((l, k) => { if (l.t != null && l.t <= t + 0.15) i = k; });
    return i;
  }, [progress, lines]);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#0b0b0d] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <p className="flex items-center gap-2 font-bold"><Mic2 className="h-5 w-5 text-amber-400" /> Paroles · {song.title}</p>
        <button type="button" onClick={onClose} className="rounded-full bg-white/10 px-4 py-1.5 text-sm font-semibold hover:bg-white/15">Fermer</button>
      </div>

      {step === 'text' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
          <p className="text-sm text-gray-300">Écris ou colle les paroles : <b>une ligne par phrase</b>. Soninké, arabe, français… toutes les langues sont acceptées.</p>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={14} maxLength={8000} placeholder="Colle les paroles ici…"
            className="mt-3 min-h-[40vh] w-full flex-1 rounded-xl border border-white/10 bg-black/40 p-3 text-base text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none" />
          <label className="mt-3 flex items-start gap-2 text-xs text-gray-300">
            <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-500" />
            Je suis l’auteur de ces paroles ou j’ai le droit de les publier.
          </label>
          {msg && <p className="mt-2 text-sm text-red-300">{msg}</p>}
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button type="button" onClick={startSync} disabled={!text.trim()} className="rounded-full bg-amber-500 px-5 py-3 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40">Synchroniser avec la voix →</button>
            <button type="button" onClick={() => send(false)} disabled={busy || !rights || !text.trim()} className="rounded-full bg-white/10 px-5 py-3 text-sm font-semibold hover:bg-white/15 disabled:opacity-40">
              {busy ? 'Envoi…' : 'Envoyer le texte seul'}
            </button>
          </div>
          <p className="mt-3 text-xs text-gray-500">Après l’envoi, l’équipe DANBE MUSIC vérifie les paroles avant de les afficher dans le lecteur.</p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-white/10 px-4 py-3 text-sm text-gray-300">
            <p><b className="text-white">Écoute le titre.</b> Au moment où l’artiste commence chaque ligne, appuie sur <b className="text-amber-400">MARQUER</b>.</p>
            <p className="mt-1 text-xs text-gray-400">{done}/{lines.length} lignes · {formatDuration(progress)} · Touche espace = marquer sur ordinateur</p>
          </div>
          <div ref={listRef} className="no-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3">
            {lines.map((l, i) => (
              <button key={i} type="button" onClick={() => { setSel(i); if (l.t != null) seek(Math.max(0, l.t - 0.5)); }}
                className={`flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left text-[15px] transition ${
                  i === pos ? 'bg-amber-500/20 text-white ring-1 ring-amber-500' : sel === i ? 'bg-white/10 text-white' : l.t != null ? (i === preview ? 'text-white' : 'text-gray-400') : 'text-gray-500'}`}>
                <span className="mt-0.5 w-14 flex-shrink-0 font-mono text-xs tabular-nums text-amber-400">{fmt(l.t)}</span>
                <span className="min-w-0 break-words">{l.text}</span>
              </button>
            ))}
          </div>
          {msg && <p className="px-4 text-sm text-red-300">{msg}</p>}
          <div className="space-y-2 border-t border-white/10 bg-black/40 p-3">
            {sel != null && lines[sel]?.t != null && (
              <div className="flex items-center justify-center gap-2 text-xs text-gray-300">
                Ligne {sel + 1} :
                <button type="button" onClick={() => nudge(-0.5)} className="rounded-full bg-white/10 px-3 py-1.5 font-semibold">−0,5 s</button>
                <button type="button" onClick={() => nudge(-0.1)} className="rounded-full bg-white/10 px-3 py-1.5 font-semibold">−0,1</button>
                <button type="button" onClick={() => nudge(0.1)} className="rounded-full bg-white/10 px-3 py-1.5 font-semibold">+0,1</button>
                <button type="button" onClick={() => nudge(0.5)} className="rounded-full bg-white/10 px-3 py-1.5 font-semibold">+0,5 s</button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <button type="button" onClick={toggle} className="rounded-full bg-white/10 px-4 py-3 text-sm font-semibold">{isPlaying ? 'Pause' : 'Lecture'}</button>
              <button type="button" onClick={undo} disabled={pos <= 0} className="rounded-full bg-white/10 px-4 py-3 text-sm font-semibold disabled:opacity-30">Annuler</button>
              <button type="button" onClick={mark} disabled={pos >= lines.length}
                className="flex-1 rounded-full bg-amber-500 py-3.5 text-base font-black tracking-wide text-black active:scale-95 disabled:bg-emerald-500">
                {pos >= lines.length ? <span className="inline-flex items-center gap-1"><Check className="h-5 w-5" /> TERMINÉ</span> : 'MARQUER'}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button type="button" onClick={() => setStep('text')} className="text-gray-400 hover:text-white">← Modifier le texte</button>
              <button type="button" onClick={reset} className="text-gray-400 hover:text-white">Tout recommencer</button>
              <button type="button" onClick={() => seek(0)} className="text-gray-400 hover:text-white">Revenir au début</button>
            </div>
            <label className="flex items-start gap-2 text-xs text-gray-300">
              <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-500" />
              Je suis l’auteur de ces paroles ou j’ai le droit de les publier.
            </label>
            <button type="button" onClick={() => send(true)} disabled={busy || !rights || !complete}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 py-3 text-sm font-bold text-black disabled:opacity-40">
              {busy && <Loader className="h-4 w-4 animate-spin" />}
              {complete ? 'Envoyer pour validation' : `Marque toutes les lignes (${done}/${lines.length})`}
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
};

export default SyncEditor;
