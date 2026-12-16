import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import useSeo from '../../lib/useSeo';

const GREETING = 'Bonjour ! Je suis le rédacteur de DANBE MUSIC. Que veux-tu faire ?';
const START = [
  'Écrire ma biographie',
  'Écrire un texte pour annoncer ma sortie',
  'Trouver des idées de titres et de hashtags',
  'M’aider à écrire un texte',
];
const AFTER = ['Plus court', 'Plus percutant', 'Une autre version', 'Autre chose'];

// Rédacteur pour artistes : une conversation. L'IA propose, l'artiste relit et corrige avant de publier.
const Writer = () => {
  useSeo('Rédacteur pour artistes', 'Biographie, texte de promotion, idées de titres : discute avec le rédacteur pour écrire plus facilement.');
  const [msgs, setMsgs] = useState([]); // { role: 'user' | 'assistant', content }
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [left, setLeft] = useState(null);
  const [copied, setCopied] = useState(-1);
  const box = useRef(null);

  useEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs, busy]);

  const send = async (raw) => {
    const content = String(raw ?? text).trim();
    if (!content || busy) return;
    const next = [...msgs, { role: 'user', content }];
    setMsgs(next); setText(''); setErr(''); setBusy(true);
    try {
      const { data } = await api.post('/api/assistant/write', { messages: next });
      setMsgs([...next, { role: 'assistant', content: data.text }]);
      setLeft(data.left);
    } catch (e) {
      setErr(e.response?.data?.error || 'Une erreur est survenue. Réessaie dans un instant.');
      setMsgs(msgs); setText(content);
    }
    setBusy(false);
  };
  const copy = async (i) => {
    try { await navigator.clipboard.writeText(msgs[i].content); setCopied(i); setTimeout(() => setCopied(-1), 2000); } catch { /* ignoré */ }
  };
  const last = msgs[msgs.length - 1];

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-4 sm:px-6">
      <Link to="/outils" className="text-sm text-gray-400 hover:text-white">← Outils et intégrations</Link>
      <h1 className="mt-1 text-xl font-black text-white">Rédacteur pour artistes</h1>

      <div className="mt-3 flex h-[calc(100dvh-250px)] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        <div ref={box} className="flex-1 space-y-3 overflow-y-auto p-3">
          <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-white/10 px-3.5 py-2.5 text-[15px] text-gray-100">{GREETING}</div>
          {msgs.length === 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {START.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-amber-500/50 px-3.5 py-2 text-sm font-semibold text-amber-300 hover:bg-amber-500/10">{s}</button>
              ))}
            </div>
          )}
          {msgs.map((m, i) => (
            m.role === 'user' ? (
              <div key={i} className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-amber-500 px-3.5 py-2.5 text-[15px] font-medium text-black">{m.content}</div>
            ) : (
              <div key={i} className="max-w-[92%]">
                <div className="whitespace-pre-wrap rounded-2xl rounded-bl-md bg-white/10 px-3.5 py-2.5 text-[15px] leading-relaxed text-gray-100">{m.content}</div>
                <button type="button" onClick={() => copy(i)} className="mt-1 ml-1 text-xs font-semibold text-gray-400 hover:text-white">{copied === i ? 'Copié !' : 'Copier'}</button>
              </div>
            )
          ))}
          {busy && <div className="max-w-[60%] rounded-2xl rounded-bl-md bg-white/10 px-3.5 py-2.5 text-sm text-gray-400">Le rédacteur écrit…</div>}
          {!busy && last?.role === 'assistant' && (
            <div className="flex flex-wrap gap-2">
              {AFTER.map((s) => (
                <button key={s} type="button" onClick={() => send(s === 'Autre chose' ? 'Je voudrais faire autre chose.' : `Fais-le : ${s.toLowerCase()}.`)} className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-white/15">{s}</button>
              ))}
            </div>
          )}
          {err && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{err}</p>}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t border-white/10 p-2.5">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={1500} placeholder="Écris ton message…"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-[15px] text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none" />
          <button type="submit" disabled={busy || !text.trim()} className="h-11 rounded-full bg-amber-500 px-5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40">Envoyer</button>
        </form>
      </div>
      <p className="mt-2 text-center text-xs text-gray-500">
        Texte généré par une IA : relis-le et corrige-le avant de publier.{left !== null && ` Il te reste ${left} demande${left > 1 ? 's' : ''} aujourd’hui.`}
      </p>
    </div>
  );
};

export default Writer;
