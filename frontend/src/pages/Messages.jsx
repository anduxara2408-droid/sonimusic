import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronRight, Loader, MessageCircle, MessageSquareWarning, Shield, ShieldCheck, Trash2, X, XCircle } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import { decryptMessage, e2eSupported, encryptMessage, ensureDeviceKey, safetyCode } from '../lib/e2e';
import { timeAgo } from '../components/notifications/NotifItem';
import { usePlayer } from '../context/PlayerContext';

const ROLE = { ARTIST: 'Artiste', LABEL: 'Label', LISTENER: 'Auditeur' };
const profileLink = (p) => (p?.role === 'ARTIST' ? `/artist/${p.id}` : p?.role === 'LABEL' ? `/label/${p.id}` : `/user/${p?.id}`);
const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dayOf = (d) => new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

const presenceText = (p) => {
  if (!p) return null;
  if (p.online) return 'En ligne';
  if (!p.lastActiveAt) return null;
  const m = Math.floor((Date.now() - new Date(p.lastActiveAt)) / 60000);
  if (m < 60) return `Actif il y a ${Math.max(1, m)} min`;
  if (m < 1440) return `Actif il y a ${Math.floor(m / 60)} h`;
  return `Actif il y a ${Math.floor(m / 1440)} j`;
};
const OnlineDot = ({ p }) => (p?.online ? <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-[#121212]" /> : null);

const E2EBadge = ({ className = '' }) => (
  <span className={`inline-flex items-center gap-1 text-[11px] text-emerald-300 ${className}`}><ShieldCheck className="h-3.5 w-3.5" /> Chiffré de bout en bout</span>
);

// ---------- Liste des conversations ----------
const ConversationList = ({ list, activeId }) => (
  <div className="flex h-full flex-col">
    <div className="border-b border-white/10 p-4">
      <h1 className="flex items-center gap-2 text-xl font-black text-white"><MessageCircle className="h-5 w-5 text-amber-400" /> Messages</h1>
      <E2EBadge className="mt-1" />
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {!list ? <div className="flex justify-center p-8"><Loader className="h-6 w-6 animate-spin text-amber-400" /></div>
        : list.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">
            <MessageCircle className="mx-auto mb-3 h-10 w-10 text-gray-600" />
            Aucune conversation. Ouvre le profil d’un artiste ou d’un fan et appuie sur « Message ».
          </div>
        ) : list.map((c) => (
          <Link key={c.id} to={`/messages/${c.id}`} className={`flex items-center gap-3 border-b border-white/5 px-4 py-3 hover:bg-white/5 ${String(c.id) === String(activeId) ? 'bg-white/[0.06]' : ''}`}>
            <span className="relative flex-shrink-0"><Avatar src={c.other?.profilePic} name={c.other?.name} size={44} /><OnlineDot p={c.other?.presence} /></span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm ${c.unread ? 'font-bold text-white' : 'font-medium text-gray-200'}`}>{c.other?.name || 'Compte supprimé'}</span>
              <span className="block truncate text-xs text-gray-500">
                {c.isRequest ? 'Demande de message' : c.blockedByMe ? 'Bloqué' : `${ROLE[c.other?.role] || ''} · ${timeAgo(c.lastMessageAt)}`}
              </span>
            </span>
            {c.unread > 0 && <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-black">{c.unread}</span>}
          </Link>
        ))}
    </div>
  </div>
);

// ---------- Une conversation ----------
const Chat = ({ id, onChanged }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [conv, setConv] = useState(null);
  const [me, setMe] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [menu, setMenu] = useState(false);
  const [code, setCode] = useState('');
  const [report, setReport] = useState(null);
  const [live, setLive] = useState({ presence: null, otherLastReadId: null });
  const lastId = useRef(0);
  const bottom = useRef(null);
  const convRef = useRef(null);

  const decryptAll = useCallback(async (k, list) => Promise.all(list.map(async (m) => ({
    ...m, text: m.deleted ? null : await decryptMessage(k, Number(id), m),
  }))), [id]);

  const loadConv = useCallback(async () => {
    const { data } = await api.get(`/api/chat/conversations/${id}`);
    setConv(data); convRef.current = data;
    setLive({ presence: data.presence, otherLastReadId: data.otherLastReadId });
    return data;
  }, [id]);

  const markRead = useCallback((last) => {
    if (last) api.post(`/api/chat/conversations/${id}/read`, { lastId: last }).then(onChanged).catch(() => {});
  }, [id, onChanged]);

  useEffect(() => {
    let stop = false;
    setConv(null); setMsgs([]); setError(''); lastId.current = 0; setCode('');
    (async () => {
      try {
        const k = await ensureDeviceKey(user.id);
        if (stop) return;
        setMe(k);
        await loadConv();
        const { data } = await api.get(`/api/chat/conversations/${id}/messages`, { params: { keyId: k.keyId } });
        const list = await decryptAll(k, data);
        if (stop) return;
        setMsgs(list);
        lastId.current = list.length ? list[list.length - 1].id : 0;
        markRead(lastId.current);
      } catch (e) {
        if (!stop) setError(e.response?.data?.error || 'Impossible d’ouvrir la conversation');
      }
    })();
    return () => { stop = true; };
  }, [id, user.id, loadConv, decryptAll, markRead]);

  // Nouveaux messages : toutes les 4 secondes quand la page est visible.
  useEffect(() => {
    if (!me) return undefined;
    const t = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      api.get(`/api/chat/conversations/${id}/status`).then(({ data: st }) => {
        setLive({ presence: st.presence, otherLastReadId: st.otherLastReadId });
        if (convRef.current && st.status !== convRef.current.status) loadConv().catch(() => {});
      }).catch(() => {});
      try {
        const { data } = await api.get(`/api/chat/conversations/${id}/messages`, { params: { keyId: me.keyId, after: lastId.current } });
        if (data.length) {
          const list = await decryptAll(me, data);
          lastId.current = list[list.length - 1].id;
          setMsgs((cur) => [...cur, ...list.filter((m) => !cur.some((x) => x.id === m.id))]);
          markRead(lastId.current);
          if (convRef.current?.status === 'REQUEST') loadConv().catch(() => {});
        }
      } catch { /* réseau : on réessaie */ }
    }, 4000);
    return () => clearInterval(t);
  }, [me, id, decryptAll, markRead, loadConv]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  const send = async (e) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t || sending) return;
    if (t.length > 4000) { setError('Message trop long (4 000 caractères maximum)'); return; }
    setSending(true); setError('');
    try {
      let c = conv;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const payload = await encryptMessage(me, Number(id), t, c.keys);
          const { data } = await api.post(`/api/chat/conversations/${id}/messages`, payload);
          const mine = { id: data.id, senderId: user.id, createdAt: data.createdAt, text: t };
          lastId.current = Math.max(lastId.current, data.id);
          setMsgs((cur) => [...cur, mine]);
          setText('');
          onChanged();
          loadConv().catch(() => {});
          break;
        } catch (err) {
          const codeErr = err.response?.data?.code;
          if (attempt === 0 && ['KEYS_CHANGED', 'KEYS', 'KEY'].includes(codeErr)) {
            if (codeErr === 'KEY') setMe(await ensureDeviceKey(user.id));
            c = await loadConv();
            continue;
          }
          throw err;
        }
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Envoi impossible');
    } finally {
      setSending(false);
    }
  };

  const act = async (fn) => { setMenu(false); try { await fn(); onChanged(); } catch (e) { setError(e.response?.data?.error || 'Action impossible'); } };
  const accept = () => act(async () => { await api.post(`/api/chat/conversations/${id}/accept`); await loadConv(); });
  const decline = () => act(async () => { await api.post(`/api/chat/conversations/${id}/decline`); navigate('/messages'); });
  const block = (b) => act(async () => { await api.post('/api/chat/block', { userId: conv.other.id, block: b }); await loadConv(); });
  const clear = () => act(async () => { if (!window.confirm('Supprimer cette conversation de ton côté ? L’autre personne garde la sienne.')) return; await api.delete(`/api/chat/conversations/${id}`); navigate('/messages'); });
  const removeMsg = (m) => act(async () => { if (!window.confirm('Supprimer ce message pour tout le monde ?')) return; await api.delete(`/api/chat/messages/${m.id}`); setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...x, deleted: true, text: null } : x))); });
  const showCode = async () => { setMenu(false); setCode(await safetyCode(conv.keys)); };
  const sendReport = async () => {
    try {
      const messages = msgs.filter((m) => m.text).slice(-20).map((m) => ({ at: m.createdAt, mine: m.senderId === user.id, text: m.text }));
      const { data } = await api.post('/api/chat/report', { conversationId: Number(id), reason: report.reason, messages: report.share ? messages : [], block: report.block });
      setReport({ done: data.ref });
      loadConv().catch(() => {});
    } catch (e) { setReport((r) => ({ ...r, error: e.response?.data?.error || 'Envoi impossible' })); }
  };

  if (error && !conv) return <div className="p-8 text-center text-sm text-red-300">{error}</div>;
  if (!conv || !me) return <div className="flex h-full items-center justify-center"><Loader className="h-6 w-6 animate-spin text-amber-400" /></div>;
  const o = conv.other;
  const cantWrite = conv.blockedByMe || conv.blockedMe || conv.status === 'DECLINED' || !o?.active || conv.isRequest || conv.requestLeft === 0;

  let lastDay = '';
  const lastMine = [...msgs].reverse().find((m) => m.senderId === user.id && !m.deleted);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2.5">
        <Link to="/messages" className="rounded-full p-1 text-gray-400 hover:text-white md:hidden" aria-label="Retour"><ChevronRight className="h-5 w-5 rotate-180" /></Link>
        <Link to={profileLink(o)} className="flex min-w-0 flex-1 items-center gap-3">
          <span className="relative flex-shrink-0"><Avatar src={o?.profilePic} name={o?.name} size={38} /><OnlineDot p={live.presence} /></span>
          <span className="min-w-0">
            <span className="block truncate font-bold text-white">{o?.name}</span>
            {presenceText(live.presence) ? <span className={`block text-[11px] ${live.presence?.online ? 'text-emerald-300' : 'text-gray-400'}`}>{presenceText(live.presence)}</span> : <E2EBadge />}
          </span>
        </Link>
        <div className="relative">
          <button onClick={() => setMenu((m) => !m)} className="rounded-full px-2 py-1 text-xl leading-none text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Options">⋯</button>
          {menu && (
            <div className="absolute right-0 z-20 mt-1 w-60 overflow-hidden rounded-xl border border-white/10 bg-[#1b1b1b] text-sm shadow-2xl">
              <button onClick={showCode} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-gray-200 hover:bg-white/5"><Shield className="h-4 w-4" /> Code de sécurité</button>
              <button onClick={() => { setMenu(false); setReport({ reason: '', share: true, block: true }); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-gray-200 hover:bg-white/5"><MessageSquareWarning className="h-4 w-4" /> Signaler</button>
              <button onClick={() => block(!conv.blockedByMe)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-gray-200 hover:bg-white/5"><XCircle className="h-4 w-4" /> {conv.blockedByMe ? 'Débloquer' : 'Bloquer'}</button>
              <button onClick={clear} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-red-300 hover:bg-white/5"><Trash2 className="h-4 w-4" /> Supprimer la conversation</button>
            </div>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4" onClick={() => setMenu(false)}>
        <div className="mx-auto mb-4 max-w-sm rounded-xl bg-emerald-500/[0.07] p-3 text-center text-[11px] text-emerald-200/80">
          <ShieldCheck className="mx-auto mb-1 h-4 w-4" />
          Les messages sont chiffrés de bout en bout. Personne en dehors de cette conversation, pas même SONIMUSIC, ne peut les lire.
        </div>
        {msgs.map((m) => {
          const mine = m.senderId === user.id;
          const day = dayOf(m.createdAt);
          const sep = day !== lastDay; lastDay = day;
          return (
            <React.Fragment key={m.id}>
              {sep && <p className="my-3 text-center text-[11px] capitalize text-gray-500">{day}</p>}
              <div className={`group mb-1.5 flex items-end gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
                {mine && !m.deleted && <button onClick={() => removeMsg(m)} className="mb-1 hidden text-gray-600 hover:text-red-400 group-hover:block" aria-label="Supprimer"><Trash2 className="h-3.5 w-3.5" /></button>}
                <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${mine ? 'rounded-br-md bg-amber-500 text-black' : 'rounded-bl-md bg-white/10 text-white'}`}>
                  {m.deleted ? <span className="italic opacity-60">Message supprimé</span>
                    : m.text == null ? <span className="italic opacity-70">Message illisible sur cet appareil (envoyé avant sa première connexion à la messagerie).</span>
                    : <span className="whitespace-pre-wrap break-words">{m.text}</span>}
                  <span className={`ml-2 align-bottom text-[10px] ${mine ? 'text-black/60' : 'text-gray-400'}`}>{hhmm(m.createdAt)}</span>
                </div>
              </div>
              {lastMine?.id === m.id && live.otherLastReadId != null && live.otherLastReadId >= m.id && <p className="-mt-0.5 mb-1.5 text-right text-[10px] text-gray-400">Vu</p>}
            </React.Fragment>
          );
        })}
        <div ref={bottom} />
      </div>

      {conv.isRequest && !conv.blockedByMe && (
        <div className="border-t border-white/10 p-3 text-center text-sm text-gray-300">
          <p><b className="text-white">{o?.name}</b> veut t’écrire. Accepter permet de répondre ; refuser empêche d’autres messages.</p>
          <div className="mt-2 flex justify-center gap-2">
            <button onClick={accept} className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black"><Check className="h-4 w-4" /> Accepter</button>
            <button onClick={decline} className="rounded-full border border-white/20 px-5 py-2 text-sm text-gray-200">Refuser</button>
            <button onClick={() => block(true)} className="rounded-full border border-red-500/40 px-5 py-2 text-sm text-red-300">Bloquer</button>
          </div>
        </div>
      )}
      {error && <p className="px-4 pt-2 text-xs text-red-300">{error}</p>}
      {cantWrite && !conv.isRequest ? (
        <p className="border-t border-white/10 p-4 text-center text-xs text-gray-500">
          {conv.blockedByMe ? 'Tu as bloqué ce compte.' : conv.blockedMe || conv.status === 'DECLINED' ? 'Tu ne peux plus écrire à ce compte.'
            : !o?.active ? 'Ce compte n’est plus disponible.' : `Demande envoyée : attends que ${o?.name} accepte pour écrire davantage.`}
        </p>
      ) : !conv.isRequest && (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-white/10 p-3">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={4000}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 768px)').matches) { e.preventDefault(); send(); } }}
            placeholder={conv.requestLeft != null ? `Demande de message (${conv.requestLeft} restant${conv.requestLeft > 1 ? 's' : ''})` : 'Écris un message…'}
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-amber-500" />
          <button disabled={sending || !text.trim()} className="h-11 rounded-full bg-amber-500 px-5 text-sm font-bold text-black disabled:opacity-40">{sending ? '…' : 'Envoyer'}</button>
        </form>
      )}

      {code && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setCode('')}>
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#161616] p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <ShieldCheck className="mx-auto h-10 w-10 text-emerald-400" />
            <p className="mt-2 font-bold text-white">Code de sécurité</p>
            <p className="mt-3 font-mono text-lg tracking-wider text-white">{code}</p>
            <p className="mt-3 text-xs text-gray-400">Compare ce code avec {o?.name} (en personne ou par appel). S’il est identique des deux côtés, personne ne s’est glissé dans votre conversation. Il change quand l’un de vous se connecte sur un nouvel appareil.</p>
            <button onClick={() => setCode('')} className="mt-4 rounded-full bg-white/10 px-5 py-2 text-sm text-white">Fermer</button>
          </div>
        </div>
      )}
      {report && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setReport(null)}>
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#161616] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><p className="font-bold text-white">Signaler {o?.name}</p><button onClick={() => setReport(null)}><X className="h-5 w-5 text-gray-400" /></button></div>
            {report.done ? <p className="mt-3 text-sm text-gray-300">Merci. Ton signalement {report.done} a été transmis à l’équipe.</p> : (
              <>
                <textarea value={report.reason} onChange={(e) => setReport((r) => ({ ...r, reason: e.target.value }))} rows={3} placeholder="Que se passe-t-il ? (harcèlement, arnaque, menace…)" className="mt-3 w-full rounded-xl border border-white/10 bg-black/40 p-3 text-sm text-white" />
                <label className="mt-2 flex items-start gap-2 text-xs text-gray-300"><input type="checkbox" checked={report.share} onChange={(e) => setReport((r) => ({ ...r, share: e.target.checked }))} className="mt-0.5" /> Joindre les 20 derniers messages. Comme ils sont chiffrés, l’équipe ne peut les lire que si tu choisis de les envoyer.</label>
                <label className="mt-2 flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={report.block} onChange={(e) => setReport((r) => ({ ...r, block: e.target.checked }))} /> Bloquer aussi ce compte</label>
                {report.error && <p className="mt-2 text-xs text-red-300">{report.error}</p>}
                <button onClick={sendReport} disabled={(report.reason || '').trim().length < 5} className="mt-4 w-full rounded-full bg-red-500 py-2.5 text-sm font-bold text-white disabled:opacity-40">Envoyer le signalement</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const Messages = () => {
  const { id } = useParams();
  const [list, setList] = useState(null);
  const playing = Boolean(usePlayer().current);
  const refresh = useCallback(() => {
    api.get('/api/chat/conversations').then(({ data }) => setList(data)).catch(() => setList([]));
    window.dispatchEvent(new CustomEvent('sonimusic:chat'));
  }, []);
  useEffect(() => { refresh(); const t = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 20000); return () => clearInterval(t); }, [refresh]);

  if (!e2eSupported()) return <p className="p-8 text-center text-gray-300">Ton navigateur ne permet pas le chiffrement des messages. Mets-le à jour ou utilise Chrome, Firefox ou Safari récents.</p>;

  return (
    <div className={`mx-auto w-full max-w-6xl md:p-4 ${id ? 'h-[calc(100dvh-3.5rem)]' : 'h-[calc(100dvh-3.5rem-60px)]'} ${playing ? 'md:h-[calc(100dvh-4rem-64px)]' : 'md:h-[calc(100dvh-4rem)]'}`}>
      <div className="flex h-full overflow-hidden border-white/10 bg-white/[0.02] md:rounded-2xl md:border">
        <div className={`${id ? 'hidden md:block' : 'block'} w-full border-r border-white/10 md:w-80`}><ConversationList list={list} activeId={id} /></div>
        <div className={`${id ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-1 flex-col`}>
          {id ? <Chat key={id} id={id} onChanged={refresh} />
            : <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center text-sm text-gray-500"><ShieldCheck className="mb-3 h-12 w-12 text-emerald-500/60" />Choisis une conversation.<br />Tes messages sont chiffrés de bout en bout.</div>}
        </div>
      </div>
    </div>
  );
};

export default Messages;
