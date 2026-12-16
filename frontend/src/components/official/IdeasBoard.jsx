import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronUp, Lightbulb, Trash2 } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

const STATUS = {
  NEW: ['Nouvelle', 'bg-white/10 text-gray-200'],
  PLANNED: ['Prévue', 'bg-sky-500/20 text-sky-300'],
  DOING: ['En cours', 'bg-amber-500/20 text-amber-300'],
  DONE: ['Faite', 'bg-emerald-500/20 text-emerald-300'],
  DECLINED: ['Non retenue', 'bg-red-500/15 text-red-300'],
};
const inputCls = 'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50';

const Admin = ({ idea, onDone }) => {
  const [status, setStatus] = useState(idea.status);
  const [reply, setReply] = useState(idea.reply || '');
  const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { await api.patch(`/api/admin/ideas/${idea.id}`, { status, reply }); onDone(); } catch { /* ignoré */ } setBusy(false); };
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
      <select aria-label="Statut" value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
        {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k} className="bg-neutral-900">{l}</option>)}
      </select>
      <input aria-label="Réponse" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={400} placeholder="Réponse visible par tous (facultatif)" className={inputCls} />
      <button type="button" onClick={save} disabled={busy} className="rounded-full bg-amber-500 px-4 py-1.5 text-xs font-extrabold text-black disabled:opacity-50">Enregistrer</button>
    </div>
  );
};

// Boîte à idées : chacun propose, vote, et DANBE MUSIC répond.
const IdeasBoard = () => {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';
  const [view, setView] = useState('open');
  const [list, setList] = useState(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState('');

  const load = useCallback(() => api.get('/api/ideas', { params: { view } }).then(({ data }) => setList(data)).catch(() => setList([])), [view]);
  useEffect(() => { setList(null); load(); }, [load]);

  const send = async (e) => {
    e.preventDefault();
    setMsg(''); setOk('');
    if (!isAuthenticated) { navigate('/login'); return; }
    setBusy(true);
    try { await api.post('/api/ideas', { title, body }); setTitle(''); setBody(''); setOk('Merci ! Ton idée est publiée.'); setView('open'); await load(); } catch (x) { setMsg(x.response?.data?.error || 'Envoi impossible. Réessaie.'); }
    setBusy(false);
  };
  const vote = async (i) => {
    if (!isAuthenticated) { navigate('/login'); return; }
    try { const { data } = await api.post(`/api/ideas/${i.id}/vote`); setList((l) => l.map((x) => (x.id === i.id ? { ...x, voted: data.voted, votes: data.votes } : x))); } catch (x) { setMsg(x.response?.data?.error || ''); }
  };
  const remove = async (i) => { if (!window.confirm('Supprimer cette idée ?')) return; await api.delete(`/api/ideas/${i.id}`).catch(() => {}); load(); };

  return (
    <section>
      <h2 className="flex items-center gap-2 text-lg font-extrabold text-white"><Lightbulb className="h-5 w-5 text-amber-400" />Boîte à idées</h2>
      <p className="mt-1 text-sm text-gray-400">Tu veux une fonction, un changement, une amélioration ? Dis-le ici. Les idées les plus votées passent en premier, et l’équipe répond.</p>

      {!isAdmin && (
        <form onSubmit={send} className="mt-4 space-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={90} placeholder="Ton idée en une phrase" aria-label="Titre de l’idée" className={inputCls} />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={600} rows={3} placeholder="Explique un peu (facultatif)" aria-label="Détails" className={`${inputCls} resize-y`} />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-gray-500">3 idées par jour au maximum.</p>
            <button type="submit" disabled={busy || title.trim().length < 4} className="rounded-full bg-amber-500 px-5 py-2 text-sm font-extrabold text-black disabled:opacity-40">{isAuthenticated ? 'Proposer' : 'Se connecter'}</button>
          </div>
          {msg && <p role="alert" className="text-sm text-red-300">{msg}</p>}
          {ok && <p role="status" className="text-sm text-emerald-300">{ok}</p>}
        </form>
      )}
      {!isAuthenticated && <p className="mt-2 text-xs text-gray-400"><Link to="/login" className="font-semibold text-amber-400 hover:underline">Connecte-toi</Link> pour proposer et voter.</p>}

      <div className="mt-5 flex gap-2">
        {[['open', 'En discussion'], ['done', 'Traitées']].map(([id, l]) => (
          <button key={id} type="button" onClick={() => setView(id)} aria-pressed={view === id}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${view === id ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-white/10 text-gray-300'}`}>{l}</button>
        ))}
      </div>

      {list === null ? <div className="mt-4 h-24 animate-pulse rounded-2xl bg-white/5" /> : list.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-sm text-gray-400">{view === 'open' ? 'Aucune idée pour le moment. Sois le premier à en proposer une.' : 'Rien de traité pour le moment.'}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {list.map((i) => {
            const [sl, sc] = STATUS[i.status] || STATUS.NEW;
            return (
              <li key={i.id} className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                <button type="button" onClick={() => vote(i)} disabled={view === 'done'} aria-pressed={i.voted} aria-label={`Voter, ${i.votes} vote${i.votes > 1 ? 's' : ''}`}
                  className={`flex h-14 w-12 flex-shrink-0 flex-col items-center justify-center rounded-xl border text-sm font-extrabold ${i.voted ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-white/15 text-gray-300'} disabled:opacity-60`}>
                  <ChevronUp className="h-4 w-4" />{i.votes}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-white">{i.title}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${sc}`}>{sl}</span>
                  </div>
                  {i.body && <p className="mt-1 whitespace-pre-line break-words text-sm text-gray-300">{i.body}</p>}
                  <p className="mt-1 text-xs text-gray-500">Proposée par {i.author}</p>
                  {i.reply && <p className="mt-2 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-100"><b>Réponse de DANBE MUSIC :</b> {i.reply}</p>}
                  {isAdmin && <Admin idea={i} onDone={load} />}
                  {(isAdmin || (user?.id === i.userId && i.status === 'NEW')) && (
                    <button type="button" onClick={() => remove(i)} className="mt-2 inline-flex items-center gap-1 text-[11px] text-gray-500 hover:text-red-300"><Trash2 className="h-3 w-3" />Supprimer</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default IdeasBoard;
