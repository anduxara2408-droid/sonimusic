import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit, Reply, Trash2, X } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';
import { REACTIONS, ReactionIcon } from './Reactions';

const formatDate = (date) => {
  const diff = Date.now() - new Date(date).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  if (hours < 24) return `il y a ${hours} h`;
  if (days < 7) return `il y a ${days} j`;
  return new Date(date).toLocaleDateString('fr-FR');
};

const profileLink = (c) => (c.userRole === 'ARTIST' ? `/artist/${c.userId}` : `/user/${c.userId}`);

// Bouton « Réagir » + sélecteur des 6 réactions.
export const ReactionBar = ({ comment, onReact, canReact }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const counts = comment.reactions || {};
  const total = Object.values(counts).reduce((n, v) => n + v, 0);
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);
  const mine = REACTIONS.find((r) => r.id === comment.myReaction);

  return (
    <div ref={ref} className="relative flex items-center gap-3">
      {canReact && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className={`flex items-center gap-1 text-xs font-semibold transition-colors ${mine ? mine.color : 'text-gray-500 hover:text-amber-400'}`}
          aria-expanded={open}
        >
          <ReactionIcon type={mine?.id || 'like'} filled={Boolean(mine)} className="h-3.5 w-3.5" />
          {mine ? mine.label : 'Réagir'}
        </button>
      )}
      {total > 0 && (
        <span className="flex items-center gap-1 text-xs text-gray-400" title={REACTIONS.filter((r) => counts[r.id]).map((r) => `${r.label} : ${counts[r.id]}`).join(' · ')}>
          <span className="flex -space-x-1">
            {top.map((t) => (
              <span key={t} className={`flex h-4 w-4 items-center justify-center rounded-full bg-[#1f1f1f] ring-1 ring-[#121212] ${REACTIONS.find((r) => r.id === t)?.color}`}>
                <ReactionIcon type={t} filled className="h-3 w-3" />
              </span>
            ))}
          </span>
          {total}
        </span>
      )}
      {open && (
        <div className="absolute bottom-full left-0 z-20 mb-2 flex gap-1 rounded-full border border-white/10 bg-[#1b1b1b] p-1.5 shadow-xl">
          {REACTIONS.map((r) => (
            <button
              key={r.id}
              type="button"
              title={r.label}
              aria-label={r.label}
              onClick={() => { setOpen(false); onReact(r.id); }}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition hover:scale-110 hover:bg-white/10 ${r.color} ${comment.myReaction === r.id ? 'bg-white/10' : ''}`}
            >
              <ReactionIcon type={r.id} filled className="h-5 w-5" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const CommentItem = ({ comment, user, isAdmin, onReply, onReload, onPatch, depth = 0 }) => {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment.content);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const mineComment = user?.id === comment.userId;
  const canEdit = mineComment && Date.now() - new Date(comment.createdAt).getTime() < 24 * 3600 * 1000;

  const react = async (type) => {
    try {
      const { data } = await api.post(`/api/comments/${comment.id}/react`, { type });
      onPatch(comment.id, { reactions: data.reactions, myReaction: data.myReaction });
    } catch (e) {
      setErr(e.response?.data?.error || 'Réaction impossible');
    }
  };

  const save = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr('');
    try {
      await api.put(`/api/comments/${comment.id}`, { content: text.trim() });
      onPatch(comment.id, { content: text.trim(), editedAt: new Date().toISOString() });
      setEditing(false);
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Modification impossible');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm('Supprimer ce commentaire ? Les réponses seront aussi supprimées.')) return;
    try {
      await api.delete(`/api/comments/${comment.id}`);
      onReload();
    } catch (e) {
      setErr(e.response?.data?.error || 'Suppression impossible');
    }
  };

  return (
    <div className="flex gap-3">
      <Link to={profileLink(comment)} className="flex-shrink-0">
        <Avatar src={comment.profilePic} name={comment.name} size={depth ? 32 : 40} className="ring-2 ring-transparent transition hover:ring-amber-500" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="rounded-2xl bg-white/[0.05] px-4 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link to={profileLink(comment)} className="text-sm font-semibold text-white hover:text-amber-400">{comment.name}</Link>
            {comment.userRole === 'ARTIST' && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-400">Artiste</span>}
            {comment.userRole === 'LABEL' && <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-400">Label</span>}
            <span className="text-xs text-gray-500">{formatDate(comment.createdAt)}{comment.editedAt ? ' · modifié' : ''}</span>
          </div>
          {editing ? (
            <form onSubmit={save} className="mt-2 space-y-2">
              <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={2} autoFocus
                className="w-full resize-y rounded-lg bg-black/40 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500" />
              <div className="flex gap-2">
                <button type="submit" disabled={busy || !text.trim()} className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-black disabled:opacity-50">Enregistrer</button>
                <button type="button" onClick={() => { setEditing(false); setText(comment.content); }} className="rounded-lg px-3 py-1.5 text-xs text-gray-400 hover:text-white">Annuler</button>
              </div>
            </form>
          ) : (
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-200">{comment.content}</p>
          )}
        </div>
        {err && <p className="ml-1 mt-1 text-xs text-red-400">{err}</p>}
        <div className="ml-1 mt-1 flex flex-wrap items-center gap-4">
          <ReactionBar comment={comment} onReact={react} canReact={Boolean(user)} />
          {user && depth === 0 && (
            <button onClick={() => onReply(comment)} className="flex items-center gap-1 text-xs text-gray-500 hover:text-amber-400"><Reply className="h-3.5 w-3.5" /> Répondre</button>
          )}
          {canEdit && !editing && (
            <button onClick={() => setEditing(true)} className="flex items-center gap-1 text-xs text-gray-500 hover:text-amber-400"><Edit className="h-3.5 w-3.5" /> Modifier</button>
          )}
          {(mineComment || isAdmin) && (
            <button onClick={remove} className="flex items-center gap-1 text-xs text-gray-500 hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /> Supprimer</button>
          )}
        </div>
        {comment.replies?.length > 0 && (
          <div className="mt-3 space-y-3 border-l border-white/10 pl-3">
            {comment.replies.map((r) => (
              <CommentItem key={r.id} comment={r} user={user} isAdmin={isAdmin} onReply={onReply} onReload={onReload} onPatch={onPatch} depth={depth + 1} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const patchTree = (list, id, patch) => list.map((c) => (c.id === id
  ? { ...c, ...patch }
  : (c.replies?.length ? { ...c, replies: patchTree(c.replies, id, patch) } : c)));

const countAll = (list) => list.reduce((n, c) => n + 1 + countAll(c.replies || []), 0);

const Comments = ({ songId }) => {
  const { user, isAuthenticated } = useAuth();
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef(null);

  const fetchComments = useCallback(async (signal) => {
    if (!songId) return;
    try {
      const { data } = await api.get('/api/comments', { params: { songId }, signal });
      setComments(Array.isArray(data) ? data : []);
      setError('');
    } catch (e) {
      if (e.name !== 'CanceledError') setError('Impossible de charger les commentaires');
    } finally {
      setLoading(false);
    }
  }, [songId]);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    fetchComments(ctrl.signal);
    return () => ctrl.abort();
  }, [fetchComments]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newComment.trim() || submitting) return;
    setSubmitting(true);
    try {
      await api.post('/api/comments', { songId, content: newComment.trim(), parentId: replyTo?.id || null });
      setNewComment('');
      setReplyTo(null);
      await fetchComments();
    } catch (e2) {
      setError(e2.response?.data?.error || "Impossible d'ajouter le commentaire");
    } finally {
      setSubmitting(false);
    }
  };

  const startReply = (c) => {
    setReplyTo(c);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  if (loading) {
    return <div className="flex justify-center py-6"><div className="h-8 w-8 animate-spin rounded-full border-t-2 border-amber-500" /></div>;
  }

  return (
    <div className="mt-6">
      <h3 className="mb-4 text-lg font-semibold text-white">Commentaires ({countAll(comments)})</h3>

      {error && (
        <div className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
          {error}
          <button onClick={() => fetchComments()} className="ml-2 text-amber-400 hover:text-amber-300">Réessayer</button>
        </div>
      )}

      {isAuthenticated ? (
        <form onSubmit={handleAdd} className="mb-6">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-white/[0.05] px-4 py-2">
              <span className="text-sm text-gray-400">Réponse à <span className="text-amber-400">{replyTo.name}</span></span>
              <button type="button" onClick={() => setReplyTo(null)} className="text-gray-500 hover:text-red-400" aria-label="Annuler la réponse"><X className="h-4 w-4" /></button>
            </div>
          )}
          <div className="flex gap-3">
            <Avatar src={user?.profilePic} name={user?.artistName || user?.name} size={40} />
            <div className="flex min-w-0 flex-1 gap-2">
              <input
                ref={inputRef}
                type="text"
                value={newComment}
                maxLength={1000}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder={replyTo ? `Répondre à ${replyTo.name}…` : 'Écrire un commentaire…'}
                className="min-w-0 flex-1 rounded-full bg-white/[0.06] px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                disabled={submitting}
              />
              <button type="submit" disabled={!newComment.trim() || submitting} className="flex-shrink-0 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50">
                {submitting ? '…' : 'Envoyer'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="mb-6 rounded-lg bg-white/[0.04] py-4 text-center text-gray-400">
          <Link to="/login" className="text-amber-400 hover:text-amber-300">Connecte-toi</Link> pour commenter et réagir
        </div>
      )}

      <div className="space-y-5">
        {comments.length === 0 ? (
          <p className="py-8 text-center text-gray-500">Aucun commentaire pour l'instant. Sois le premier !</p>
        ) : comments.map((c) => (
          <CommentItem
            key={c.id}
            comment={c}
            user={user}
            isAdmin={user?.role === 'ADMIN'}
            onReply={startReply}
            onReload={() => fetchComments()}
            onPatch={(id, patch) => setComments((list) => patchTree(list, id, patch))}
          />
        ))}
      </div>
    </div>
  );
};

export default Comments;
