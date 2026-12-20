import React, { useEffect, useState } from 'react';
import ShareLink from '../../components/ShareLink';
import ReportLink from '../../components/ReportLink';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Disc3, Album, Edit } from 'lucide-react';
import api, { mediaUrl } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../../components/Avatar';
import MessageButton from '../../components/chat/MessageButton';
import { PlayBtn, TIER_NAME, mru } from '../../components/beats/BeatCard';

const RANK = ['BASIC', 'PREMIUM', 'UNLIMITED', 'EXCLUSIVE'];

// Fiche d'un beat : écoute, licences, achat.
export default function BeatPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [b, setB] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState('');
  const [sel, setSel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [buyError, setBuyError] = useState('');

  useEffect(() => {
    setB(null); setError('');
    api.get(`/api/beats/${id}`).then(({ data }) => { setB(data); setSel(data.licenses?.[0]?.id || null); })
      .catch(() => setError('Ce beat n’existe pas ou n’est plus disponible.'));
    api.get('/api/beats/meta').then(({ data }) => setMeta(data)).catch(() => {});
  }, [id, user?.id]);

  if (error) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-gray-300">{error} <Link to="/beats" className="text-amber-400 hover:underline">Voir les beats</Link></div>;
  if (!b) return <div className="mx-auto max-w-4xl px-4 py-10"><div className="h-64 animate-pulse rounded-3xl bg-white/5" /></div>;

  const best = b.owned.reduce((m, o) => Math.max(m, RANK.indexOf(o.tier)), -1);
  const buy = async () => {
    setBuyError('');
    if (!user) { navigate('/login', { state: { from: `/beat/${id}` } }); return; }
    setBusy(true);
    try {
      const { data } = await api.post('/api/orders', { licenseId: sel });
      navigate(`/paiement/${data.ref}`);
    } catch (e) { setBuyError(e.response?.data?.error || 'Achat impossible pour le moment.'); } finally { setBusy(false); }
  };
  const chosen = b.licenses.find((l) => l.id === sel);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <section className="grid grid-cols-1 gap-6 rounded-3xl border border-white/10 bg-gradient-to-br from-amber-600/15 via-transparent to-fuchsia-800/15 p-5 sm:grid-cols-[220px_1fr] sm:p-8">
        <div className="relative mx-auto aspect-square w-full max-w-[220px] overflow-hidden rounded-2xl bg-white/5">
          {b.cover ? <img src={mediaUrl(b.cover)} alt="" className="h-full w-full object-cover" /> : <Disc3 className="absolute inset-0 m-auto h-16 w-16 text-white/40" />}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300">Beat · {b.genre}</p>
          <h1 className="mt-1 break-words text-3xl font-black text-white">{b.title}</h1>
          <div className="mt-2"><ShareLink kind="beat" id={b.id} title={b.title} /></div>
          <Link to={`/user/${b.beatmakerId}`} className="mt-3 inline-flex items-center gap-2 text-sm text-gray-200 hover:text-white">
            <Avatar src={b.beatmakerPic} name={b.beatmakerName} size={32} /> Prod. <b>{b.beatmakerName}</b>
          </Link>
          <div className="mt-2"><ReportLink title={b.title} kind="beat" /></div>
          <p className="mt-3 flex flex-wrap gap-2 text-xs">
            {b.bpm && <span className="rounded-full bg-white/10 px-3 py-1 font-semibold text-gray-100">{b.bpm} BPM</span>}
            {b.musicKey && <span className="rounded-full bg-white/10 px-3 py-1 font-semibold text-gray-100">{b.musicKey}</span>}
            {b.mood && <span className="rounded-full bg-white/10 px-3 py-1 font-semibold text-gray-100">{b.mood}</span>}
            {b.tags.map((t) => <span key={t} className="rounded-full bg-white/5 px-3 py-1 text-gray-300">#{t}</span>)}
          </p>
          <div className="mt-5 flex items-center gap-3">
            <PlayBtn id={b.id} size="h-14 w-14" />
            <span className="text-sm text-gray-400">Extrait{b.duration ? ` · ${Math.floor(b.duration / 60)}:${String(b.duration % 60).padStart(2, '0')}` : ''} · {b.plays} écoute{b.plays > 1 ? 's' : ''}<br />Le fichier acheté est sans tag vocal.</span>
          </div>
          {b.description && <p className="mt-4 whitespace-pre-line text-sm text-gray-300">{b.description}</p>}
          {!b.owner && user?.id !== b.beatmakerId && <div className="mt-4"><MessageButton userId={b.beatmakerId} role="BEATMAKER" /></div>}
          {b.owner && <Link to={`/beatmaker/edit/${b.id}`} className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"><Edit className="h-4 w-4" /> Modifier ce beat</Link>}
        </div>
      </section>

      {b.owned.length > 0 && (
        <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
          <p className="flex items-center gap-2 font-bold"><CheckCircle2 className="h-5 w-5" /> Tu as acheté ce beat ({b.owned.map((o) => TIER_NAME[o.tier]).join(', ')}).</p>
          <Link to="/achats" className="mt-1 inline-block font-semibold underline">Télécharger mes fichiers et ma licence</Link>
        </div>
      )}

      {b.sold && <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 text-center text-gray-300">Ce beat a été vendu en exclusivité. Il n’est plus disponible à l’achat.</div>}

      {b.licenses.length > 0 && !b.owner && (
        <section className="mt-8">
          <h2 className="text-xl font-black text-white">Choisis ta licence</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {b.licenses.map((l) => {
              const t = meta?.tiers?.[l.tier];
              const lower = RANK.indexOf(l.tier) <= best;
              return (
                <button key={l.id} type="button" disabled={lower} onClick={() => setSel(l.id)} aria-pressed={sel === l.id}
                  className={`rounded-2xl border p-4 text-left transition ${lower ? 'cursor-not-allowed border-white/5 opacity-40' : sel === l.id ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 bg-white/[0.03] hover:border-white/25'}`}>
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-white">{TIER_NAME[l.tier]}{lower && ' (déjà acquise)'}</span>
                    <span className="font-black text-amber-300">{mru(l.price)}</span>
                  </span>
                  {t && <ul className="mt-2 space-y-1 text-xs text-gray-300">{t.terms.map((x) => <li key={x}>• {x}</li>)}</ul>}
                </button>
              );
            })}
          </div>
          {buyError && <p className="mt-3 text-sm text-red-300">{buyError}</p>}
          <button type="button" disabled={busy || !chosen || RANK.indexOf(chosen.tier) <= best} onClick={buy}
            className="mt-4 w-full rounded-full bg-amber-500 py-3.5 text-base font-bold text-black hover:bg-amber-400 disabled:opacity-40 sm:w-auto sm:px-10">
            {busy ? '…' : chosen ? `Acheter la licence ${TIER_NAME[chosen.tier]} · ${mru(chosen.price)}` : 'Acheter'}
          </button>
          <p className="mt-2 text-xs text-gray-500">Paiement par portefeuille mobile. Tes fichiers et ton contrat de licence arrivent dans « Mes achats » dès que le paiement est confirmé.</p>
        </section>
      )}

      {meta && (
        <section className="mt-10 rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <h3 className="flex items-center gap-2 font-bold text-white"><Album className="h-4 w-4 text-amber-400" /> Conditions communes à toutes les licences</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-gray-400">{meta.common.map((x) => <li key={x}>• {x}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
