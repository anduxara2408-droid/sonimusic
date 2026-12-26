import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, X, Disc3, MessageCircle } from 'lucide-react';
import api, { mediaUrl } from '../../lib/api';
import Avatar from '../../components/Avatar';
import { mru } from '../../components/beats/BeatCard';

const STATUS = { PENDING: ['En attente de réponse', 'text-amber-300'], ACCEPTED: ['Invitation acceptée', 'text-emerald-300'], DECLINED: ['Invitation refusée', 'text-red-300'] };

// Invitation d'un beatmaker à un artiste : l'artiste accepte ou refuse ici.
export default function InvitePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [inv, setInv] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [msgErr, setMsgErr] = useState('');

  useEffect(() => {
    api.get(`/api/beat-invites/${id}`).then(({ data }) => setInv(data)).catch((e) => setError(e.response?.data?.error || 'Cette invitation est introuvable.'));
  }, [id]);

  const respond = async (accept) => {
    setBusy(true); setMsgErr('');
    try {
      const { data } = await api.post(`/api/beat-invites/${id}/respond`, { accept });
      setInv((x) => ({ ...x, status: data.status, respondedAt: new Date().toISOString() }));
    } catch (e) { setMsgErr(e.response?.data?.error || 'Réponse impossible pour le moment.'); } finally { setBusy(false); }
  };
  const write = async () => {
    setBusy(true); setMsgErr('');
    try {
      const { data } = await api.post('/api/chat/conversations', { userId: inv.from.id });
      navigate(`/messages/${data.id}`);
    } catch (e) { setMsgErr(e.response?.data?.error || 'Impossible pour le moment.'); setBusy(false); }
  };

  if (error) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-gray-300">{error} <Link to="/" className="text-amber-400 hover:underline">Retour à l’accueil</Link></div>;
  if (!inv) return <div className="mx-auto max-w-xl px-4 py-10"><div className="h-48 animate-pulse rounded-3xl bg-white/5" /></div>;

  const [label, color] = STATUS[inv.status] || STATUS.PENDING;
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8">
      <p className="text-xs font-bold uppercase tracking-wider text-violet-300">Invitation de beatmaker</p>
      <h1 className="mt-1 break-words text-2xl font-black text-white">{inv.mine ? `${inv.from.name} t’invite` : `Invitation envoyée à ${inv.to.name}`}</h1>
      <p className={`mt-1 text-sm font-semibold ${color}`}>{label}</p>

      <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <Link to={`/user/${inv.from.id}`} className="flex items-center gap-3 hover:opacity-90">
          <Avatar src={inv.from.pic} name={inv.from.name} size={48} />
          <span className="min-w-0"><span className="block truncate font-bold text-white">{inv.from.name}</span><span className="block text-xs text-gray-400">Beatmaker · voir le profil</span></span>
        </Link>
        {inv.message && <p className="mt-4 whitespace-pre-line break-words rounded-xl bg-black/30 p-3 text-sm text-gray-200">{inv.message}</p>}
        {inv.beat && (
          <Link to={`/beat/${inv.beat.id}`} className="mt-4 flex items-center gap-3 rounded-xl border border-white/10 p-3 hover:bg-white/5">
            <span className="relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg bg-white/5">
              {inv.beat.cover ? <img src={mediaUrl(inv.beat.cover)} alt="" className="h-full w-full object-cover" /> : <Disc3 className="absolute inset-0 m-auto h-6 w-6 text-white/50" />}
            </span>
            <span className="min-w-0"><span className="block text-xs text-gray-400">Beat proposé</span><span className="block truncate font-semibold text-white">{inv.beat.title}</span></span>
          </Link>
        )}
        {inv.services?.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Services proposés</p>
            <ul className="mt-2 space-y-2">
              {inv.services.map((s) => (
                <li key={s.id} className="min-w-0 rounded-xl border border-white/10 p-3 text-sm">
                  <p className="break-words font-semibold text-white">{s.title}</p>
                  <p className="text-xs text-gray-400">{s.priceFrom ? `À partir de ${mru(s.priceFrom)}` : 'Prix sur demande'}{s.deliveryDays ? ` · ${s.deliveryDays} jour${s.deliveryDays > 1 ? 's' : ''}` : ''}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {msgErr && <p className="mt-3 text-sm text-red-300">{msgErr}</p>}

      {inv.mine && inv.status === 'PENDING' && (
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" disabled={busy} onClick={() => respond(true)} className="flex items-center justify-center gap-2 rounded-full bg-emerald-500 py-3.5 font-bold text-black hover:bg-emerald-400 disabled:opacity-50"><Check className="h-5 w-5" /> Accepter</button>
          <button type="button" disabled={busy} onClick={() => respond(false)} className="flex items-center justify-center gap-2 rounded-full border border-white/25 py-3.5 font-bold text-white hover:bg-white/10 disabled:opacity-50"><X className="h-5 w-5" /> Refuser</button>
        </div>
      )}
      {inv.mine && inv.status === 'ACCEPTED' && (
        <button type="button" disabled={busy} onClick={write} className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-violet-400 py-3.5 font-bold text-black hover:bg-violet-300 disabled:opacity-50"><MessageCircle className="h-5 w-5" /> Écrire à {inv.from.name}</button>
      )}
      {inv.mine && inv.status === 'DECLINED' && <p className="mt-5 text-sm text-gray-400">Tu as refusé cette invitation. {inv.from.name} en est informé.</p>}
      {!inv.mine && inv.status === 'PENDING' && <p className="mt-5 text-sm text-gray-400">{inv.to.name} n’a pas encore répondu. Tu seras prévenu dès qu’il ou elle répond.</p>}
    </div>
  );
}
