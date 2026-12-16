import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CalendarDays, Image as ImageIcon, Megaphone, MessageCircle, Pin, RefreshCw, Send, Share2, Sparkles, Trash2 } from 'lucide-react';
import api, { mediaUrl } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../Avatar';
import { ReactionBar } from '../Comments';
import { shareCard } from '../../lib/shareCard';

export const KINDS = {
  news: { label: 'Nouveauté', icon: Sparkles, tone: 'bg-sky-500/15 text-sky-300', ring: 'border-white/10' },
  poster: { label: 'Affiche', icon: ImageIcon, tone: 'bg-amber-500/15 text-amber-300', ring: 'border-white/10' },
  update: { label: 'Mise à jour', icon: RefreshCw, tone: 'bg-emerald-500/15 text-emerald-300', ring: 'border-white/10' },
  maintenance: { label: 'Maintenance', icon: AlertTriangle, tone: 'bg-orange-500/20 text-orange-300', ring: 'border-orange-500/40' },
  event: { label: 'Événement', icon: CalendarDays, tone: 'bg-fuchsia-500/15 text-fuchsia-300', ring: 'border-white/10' },
};

const ago = (d) => {
  const min = Math.floor((Date.now() - new Date(d).getTime()) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.floor(h / 24);
  if (j < 7) return `il y a ${j} j`;
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};
const profileLink = (c) => (c.userRole === 'ARTIST' ? `/artist/${c.userId}` : c.userRole === 'LABEL' ? `/label/${c.userId}` : `/user/${c.userId}`);

const Comments = ({ post, onCount }) => {
  const { user, isAuthenticated } = useAuth();
  const [list, setList] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = useCallback(() => api.get(`/api/official/posts/${post.id}/comments`).then(({ data }) => { setList(data); onCount(data.length); }).catch(() => setList([])), [post.id, onCount]);
  useEffect(() => { load(); }, [load]);
  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setErr('');
    try { await api.post(`/api/official/posts/${post.id}/comments`, { content: text.trim() }); setText(''); await load(); } catch (x) { setErr(x.response?.data?.error || 'Envoi impossible'); }
    setBusy(false);
  };
  const remove = async (c) => {
    if (!window.confirm('Supprimer ce commentaire ?')) return;
    await api.delete(`/api/official/comments/${c.id}`).catch(() => {});
    load();
  };
  return (
    <div className="mt-3 border-t border-white/10 pt-3">
      {list === null ? <p className="text-xs text-gray-500">Chargement…</p> : list.length === 0 ? <p className="text-xs text-gray-500">Aucun commentaire. Sois le premier.</p> : (
        <ul className="space-y-3">
          {list.map((c) => (
            <li key={c.id} className="flex gap-2.5">
              <Link to={profileLink(c)}><Avatar src={c.profilePic} name={c.userName} size={32} /></Link>
              <div className="min-w-0 flex-1 rounded-2xl bg-white/[0.05] px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <Link to={profileLink(c)} className="truncate text-sm font-semibold text-white hover:underline">{c.userName}</Link>
                  <span className="flex-shrink-0 text-[11px] text-gray-500">{ago(c.createdAt)}</span>
                </div>
                <p className="mt-0.5 whitespace-pre-line break-words text-sm text-gray-200">{c.content}</p>
                {(user?.id === c.userId || user?.role === 'ADMIN') && (
                  <button type="button" onClick={() => remove(c)} className="mt-1 inline-flex items-center gap-1 text-[11px] text-gray-500 hover:text-red-300"><Trash2 className="h-3 w-3" /> Supprimer</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {post.commentsOn === false ? <p className="mt-3 text-xs text-gray-500">Les commentaires sont fermés.</p>
        : isAuthenticated && user?.role !== 'ADMIN' ? (
          <form onSubmit={send} className="mt-3 flex items-center gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Écris un commentaire…" className="min-w-0 flex-1 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none focus:border-amber-500" />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Envoyer" className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-amber-500 text-black disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </form>
        ) : !isAuthenticated ? <p className="mt-3 text-xs text-gray-400"><Link to="/login" className="font-semibold text-amber-400 hover:underline">Connecte-toi</Link> pour commenter.</p> : null}
      {err && <p className="mt-2 text-xs text-red-300">{err}</p>}
    </div>
  );
};

const Post = ({ post: initial, officialId, profilePic, name, focus }) => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [post, setPost] = useState(initial);
  const [open, setOpen] = useState(Boolean(focus));
  const [copied, setCopied] = useState(false);
  const [imgMsg, setImgMsg] = useState('');
  const ref = useRef(null);
  const kind = KINDS[post.kind] || KINDS.news;
  const KindIcon = kind.icon;
  useEffect(() => { if (focus && ref.current) ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [focus]);

  const react = async (type) => {
    if (!isAuthenticated) { navigate('/login'); return; }
    try {
      const { data } = await api.post(`/api/official/posts/${post.id}/react`, { type });
      setPost((p) => ({ ...p, reactions: data.reactions, myReaction: data.myReaction }));
    } catch { /* ignoré */ }
  };
  const share = async () => {
    const url = `${window.location.origin}/label/${officialId}#post-${post.id}`;
    if (navigator.share) { try { await navigator.share({ title: post.title, text: `${post.title} — DANBE MUSIC`, url }); } catch { /* annulé */ } return; }
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* ignoré */ }
  };
  // Carte image prête pour un statut WhatsApp ou un réseau social.
  const shareImage = async () => {
    setImgMsg('Préparation…');
    try {
      const r = await shareCard(
        { badge: kind.label, title: post.title, text: post.body, imageUrl: post.imageUrl ? mediaUrl(post.imageUrl) : '' },
        { fileName: 'sonimusic.png', shareText: `${post.title} — DANBE MUSIC`, shareUrl: `${window.location.origin}/label/${officialId}#post-${post.id}` },
      );
      setImgMsg(r === 'downloaded' ? 'Image enregistrée' : '');
    } catch { setImgMsg('Image impossible'); }
    setTimeout(() => setImgMsg(''), 3000);
  };
  const onCount = useCallback((n) => setPost((p) => ({ ...p, commentCount: n })), []);
  const link = post.linkUrl && (post.linkUrl.startsWith('/')
    ? <Link to={post.linkUrl} className="mt-3 inline-block rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400">{post.linkLabel || 'Voir'}</Link>
    : <a href={post.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400">{post.linkLabel || 'Voir'}</a>);

  return (
    <article id={`post-${post.id}`} ref={ref} className={`overflow-hidden rounded-3xl border bg-white/[0.04] ${kind.ring} ${focus ? 'ring-2 ring-amber-500/60' : ''}`}>
      <div className="flex items-center gap-3 p-4 pb-3">
        <Avatar src={profilePic} name={name} size={42} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{name}</p>
          <p className="text-xs text-gray-400">{ago(post.createdAt)}</p>
        </div>
        {post.pinned && <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-gray-200"><Pin className="h-3 w-3" /> Épinglé</span>}
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${kind.tone}`}><KindIcon className="h-3 w-3" /> {kind.label}</span>
      </div>
      {post.imageUrl && <img src={mediaUrl(post.imageUrl)} alt={post.title} loading="lazy" className="w-full bg-black/40 object-cover" style={{ maxHeight: 640 }} />}
      <div className="px-4 pb-3 pt-3">
        <h3 className="text-lg font-extrabold leading-snug text-white">{post.title}</h3>
        <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-gray-300">{post.body}</p>
        {link}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
          <ReactionBar comment={post} onReact={react} canReact />
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-amber-400" aria-expanded={open}>
              <MessageCircle className="h-4 w-4" /> {post.commentCount > 0 ? post.commentCount : ''} {post.commentCount === 1 ? 'commentaire' : 'commentaires'}
            </button>
            <button type="button" onClick={shareImage} className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-amber-400"><ImageIcon className="h-4 w-4" /> {imgMsg || 'Image'}</button>
            <button type="button" onClick={share} className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-amber-400"><Share2 className="h-4 w-4" /> {copied ? 'Lien copié' : 'Partager'}</button>
          </div>
        </div>
        {open && <Comments post={post} onCount={onCount} />}
      </div>
    </article>
  );
};

// Fil des publications du compte officiel.
const OfficialFeed = ({ officialId, profilePic, name, kind = '' }) => {
  const [posts, setPosts] = useState(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const focusId = (() => { const m = /^#post-(\d+)$/.exec(typeof window !== 'undefined' ? window.location.hash : ''); return m ? Number(m[1]) : null; })();

  const load = useCallback(async (offset) => {
    setBusy(true);
    try {
      const { data } = await api.get('/api/official/posts', { params: { offset, limit: 10, ...(kind ? { kind } : {}) } });
      setPosts((cur) => (offset ? [...(cur || []), ...data.posts] : data.posts));
      setMore(Boolean(data.hasMore));
    } catch { setPosts((cur) => cur || []); }
    setBusy(false);
  }, [kind]);
  useEffect(() => { setPosts(null); load(0); }, [load]);

  if (posts === null) return <div className="space-y-4">{[0, 1].map((i) => <div key={i} className="h-56 animate-pulse rounded-3xl bg-white/5" />)}</div>;
  if (!posts.length) {
    return (
      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-8 text-center">
        <Megaphone className="mx-auto h-8 w-8 text-amber-400" />
        <p className="mt-3 font-semibold text-white">{kind === 'update' ? 'Les nouveautés du site arriveront ici.' : 'Les annonces de DANBE MUSIC arriveront ici.'}</p>
        <p className="mt-1 text-sm text-gray-400">Nouveautés, affiches, événements et informations importantes.</p>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {posts.map((p) => <Post key={p.id} post={p} officialId={officialId} profilePic={profilePic} name={name} focus={focusId === p.id} />)}
      {more && <div className="text-center"><button type="button" onClick={() => load(posts.length)} disabled={busy} className="rounded-full border border-white/15 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-50">{busy ? 'Chargement…' : 'Voir plus de publications'}</button></div>}
    </div>
  );
};

export default OfficialFeed;
