import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Loader, Trash2, X } from 'lucide-react';
import api from '../../lib/api';
import { ASSISTANT_NAME } from '../../lib/assistant';
import { useAuth } from '../../context/AuthContext';
import Avatar from './Avatar';

const Send = ({ className }) => <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" /></svg>;
const SUGGESTIONS = ['Comment publier ma première sortie ?', 'Explique-moi la certification', 'Qui a inventé le hip-hop ?', 'Comment améliorer mon flow ?'];

// Affichage sûr : gras **x**, chemins du site cliquables, retours à la ligne. Aucun HTML brut.
const PATHS = '(?:song|user|certification|parrainage|studio\\/publish|rejoindre|contact|library|settings|dashboard|revenus|messages|register)(?:\\/\\d+)?';
const RE = new RegExp(`(\\[[^\\]]{1,80}\\]\\([^)\\s]{1,200}\\)|\\*\\*[^*]+\\*\\*|/${PATHS})`, 'g');
const ONLY_PATH = new RegExp(`^/${PATHS}$`);
const internal = (url) => {
  const u = url.replace(/^https?:\/\/(www\.)?sonimusic\.online/i, '');
  return ONLY_PATH.test(u) ? u : null;
};
// Affichage sûr : gras, liens markdown vers le site, chemins cliquables. Aucun HTML brut.
const Rich = ({ text, onNav }) => String(text).split(RE).map((p, i) => {
  const md = p.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
  if (md) {
    const to = internal(md[2]);
    return to ? <Link key={i} to={to} onClick={onNav} className="font-semibold text-amber-300 underline">{md[1]}</Link> : <React.Fragment key={i}>{md[1]}</React.Fragment>;
  }
  if (/^\*\*[^*]+\*\*$/.test(p)) return <b key={i}>{p.slice(2, -2)}</b>;
  if (ONLY_PATH.test(p)) return <Link key={i} to={p} onClick={onNav} className="font-semibold text-amber-300 underline">{p}</Link>;
  return <React.Fragment key={i}>{p}</React.Fragment>;
});

const AssistantWidget = () => {
  const { user, isAuthenticated } = useAuth();
  const loc = useLocation();
  const key = user ? `assistant:${user.id}` : '';
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [st, setSt] = useState(null);
  const end = useRef(null);

  useEffect(() => {
    if (!key) return;
    try { setMsgs(JSON.parse(localStorage.getItem(key) || '[]')); } catch { setMsgs([]); }
  }, [key]);
  useEffect(() => {
    if (!key) return;
    try { localStorage.setItem(key, JSON.stringify(msgs.slice(-20))); } catch { /* stockage indisponible */ }
  }, [msgs, key]);
  useEffect(() => { if (open && isAuthenticated && !st) api.get('/api/assistant/status').then(({ data }) => setSt(data)).catch(() => {}); }, [open, isAuthenticated, st]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy, open]);

  const send = useCallback(async (q) => {
    const content = (q ?? text).trim();
    if (!content || busy) return;
    setErr(''); setText(''); setBusy(true);
    const next = [...msgs, { role: 'user', content }];
    setMsgs(next);
    try {
      const { data } = await api.post('/api/assistant/chat', { messages: next.slice(-10) });
      setMsgs([...next, { role: 'assistant', content: data.reply }]);
      setSt((s) => ({ ...(s || {}), available: true, limit: data.limit, left: data.left }));
    } catch (e) {
      setErr(e.response?.data?.error || 'Impossible de joindre l’assistant.');
      if (e.response?.status === 429) setSt((s) => ({ ...(s || {}), left: 0 }));
    }
    setBusy(false);
  }, [text, busy, msgs]);

  if (!isAuthenticated) return null;
  if (loc.pathname.startsWith('/messages') || loc.pathname.startsWith('/admin') || loc.pathname.startsWith('/call')) return null;

  return (
    <>
      {!open && (
        <button onClick={() => setOpen(true)} aria-label={`Ouvrir ${ASSISTANT_NAME}`} className="fixed bottom-28 right-4 z-40 rounded-full shadow-xl ring-2 ring-amber-400/60 transition hover:scale-105 md:bottom-24">
          <Avatar size={56} />
        </button>
      )}
      {open && (
        <div className="fixed inset-x-0 bottom-0 z-50 flex h-[80vh] max-h-[640px] flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#101010] shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-4 sm:h-[600px] sm:w-[380px] sm:rounded-3xl">
          <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
            <Avatar size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-white">{ASSISTANT_NAME}</p>
              <p className="text-xs text-gray-400">{st ? `${st.left ?? '…'} question${st.left > 1 ? 's' : ''} restante${st.left > 1 ? 's' : ''} aujourd’hui` : 'Rap, musique et SONIMUSIC'}</p>
            </div>
            {msgs.length > 0 && <button onClick={() => { if (window.confirm('Effacer la conversation ?')) setMsgs([]); }} aria-label="Effacer la conversation" className="rounded-full p-2 text-gray-400 hover:bg-white/10"><Trash2 className="h-4 w-4" /></button>}
            <button onClick={() => setOpen(false)} aria-label="Fermer" className="rounded-full p-2 text-gray-400 hover:bg-white/10"><X className="h-5 w-5" /></button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {msgs.length === 0 && (
              <div className="pt-2 text-center">
                <Avatar size={72} className="mx-auto" />
                <p className="mt-3 font-semibold text-white">Salut {user?.name?.split(' ')[0] || ''} !</p>
                <p className="mt-1 text-sm text-gray-400">Pose-moi une question sur SONIMUSIC, le rap ou la musique.</p>
                <div className="mt-4 flex flex-col gap-2">
                  {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-sm text-gray-200 hover:bg-white/10">{s}</button>)}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${m.role === 'user' ? 'bg-amber-500 text-black' : 'bg-white/10 text-gray-100'}`}>
                  {m.role === 'user' ? m.content : <Rich text={m.content} onNav={() => setOpen(false)} />}
                </div>
              </div>
            ))}
            {busy && <div className="flex"><div className="rounded-2xl bg-white/10 px-3.5 py-2"><Loader className="h-4 w-4 animate-spin text-amber-400" /></div></div>}
            {err && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{err}</p>}
            <div ref={end} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t border-white/10 p-3">
            <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} rows={1} placeholder="Ta question…" aria-label="Ta question" className="max-h-28 min-h-[40px] flex-1 resize-none rounded-2xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none" />
            <button disabled={busy || !text.trim()} aria-label="Envoyer" className="rounded-full bg-amber-500 p-2.5 text-black hover:bg-amber-400 disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </form>
          <p className="px-4 pb-2 text-center text-[10px] text-gray-500">L’IA peut se tromper. Ne partage pas de mot de passe.</p>
        </div>
      )}
    </>
  );
};

export default AssistantWidget;
