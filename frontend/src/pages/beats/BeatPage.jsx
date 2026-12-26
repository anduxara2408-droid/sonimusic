import React, { useEffect, useState } from 'react';
import ShareLink from '../../components/ShareLink';
import ReportLink from '../../components/ReportLink';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Disc3, Album, Edit, Download, Smartphone } from 'lucide-react';
import api, { mediaUrl } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../../components/Avatar';
import MessageButton from '../../components/chat/MessageButton';
import { PlayBtn, TIER_NAME, mru } from '../../components/beats/BeatCard';
import UsageRights from '../../components/beats/UsageRights';

const RANK = ['FREE', 'BASIC', 'PREMIUM', 'UNLIMITED', 'EXCLUSIVE'];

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
    api.get(`/api/beats/${id}`).then(({ data }) => { setB(data);
      const best0 = (data.owned || []).reduce((m, o) => Math.max(m, RANK.indexOf(o.tier)), -1);
      setSel((data.licenses.find((l) => RANK.indexOf(l.tier) > best0) || data.licenses[0])?.id || null); })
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
  const hasFree = b.licenses.some((l) => l.tier === 'FREE');
  const hasPaid = b.licenses.some((l) => l.tier !== 'FREE');
  const freeDownload = async () => {
    setBuyError('');
    if (!user) { navigate('/login', { state: { from: `/beat/${id}` } }); return; }
    setBusy(true);
    try {
      await api.post(`/api/beats/${id}/free`);
      navigate('/achats');
    } catch (e) { setBuyError(e.response?.data?.error || 'Téléchargement impossible pour le moment.'); } finally { setBusy(false); }
  };
  const isFreeSel = chosen?.tier === 'FREE';

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <section className="grid grid-cols-1 gap-6 rounded-3xl border border-white/10 bg-gradient-to-br from-amber-600/15 via-transparent to-fuchsia-800/15 p-5 sm:grid-cols-[220px_1fr] sm:p-8">
        <div className="relative mx-auto aspect-square w-full max-w-[220px] overflow-hidden rounded-2xl bg-white/5">
          {b.cover ? <img src={mediaUrl(b.cover)} alt="" className="h-full w-full object-cover" /> : <Disc3 className="absolute inset-0 m-auto h-16 w-16 text-white/40" />}
        </div>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <span>Beat · {b.genre}</span>
            {hasFree && <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-300">Gratuit</span>}
            {hasPaid && <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-amber-200">Payant dès {mru(Math.min(...b.licenses.filter((l) => l.tier !== 'FREE').map((l) => l.price)))}</span>}
          </p>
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
            <span className="text-sm text-gray-400">Extrait{b.duration ? ` · ${Math.floor(b.duration / 60)}:${String(b.duration % 60).padStart(2, '0')}` : ''} · {b.plays} écoute{b.plays > 1 ? 's' : ''}<br />{hasPaid ? 'Le fichier acheté est sans tag vocal.' : 'Le fichier gratuit peut contenir le tag du beatmaker.'}</span>
          </div>
          {b.description && <p className="mt-4 whitespace-pre-line text-sm text-gray-300">{b.description}</p>}
          {!b.owner && user?.id !== b.beatmakerId && <div className="mt-4"><MessageButton userId={b.beatmakerId} role="BEATMAKER" /></div>}
          {b.owner && <Link to={`/beatmaker/edit/${b.id}`} className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"><Edit className="h-4 w-4" /> Modifier ce beat</Link>}
        </div>
      </section>

      {b.owned.length > 0 && (
        <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
          <p className="flex items-center gap-2 font-bold"><CheckCircle2 className="h-5 w-5" /> {b.owned.every((o) => o.tier === 'FREE') ? 'Tu as téléchargé ce beat gratuitement' : 'Tu as acheté ce beat'} ({b.owned.map((o) => TIER_NAME[o.tier]).join(', ')}).</p>
          <Link to="/achats" className="mt-1 inline-block font-semibold underline">Télécharger mon fichier et ma licence</Link>
        </div>
      )}

      {b.sold && <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 text-center text-gray-300">Ce beat a été vendu en exclusivité. Il n’est plus disponible à l’achat.</div>}

      {b.licenses.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-black text-white">{b.owner ? 'Ce que voient les acheteurs' : hasFree && !hasPaid ? 'Télécharger ce beat' : 'Choisis ta licence'}</h2>
          {b.owner && <p className="mt-1 text-sm text-gray-400">Voici ta page telle qu’un acheteur la voit. Pour changer les prix ou les droits, utilise « Modifier ce beat ».</p>}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {b.licenses.map((l) => {
              const t = meta?.tiers?.[l.tier];
              const lower = !b.owner && RANK.indexOf(l.tier) <= best;
              const free = l.tier === 'FREE';
              return (
                <button key={l.id} type="button" disabled={lower} onClick={() => setSel(l.id)} aria-pressed={sel === l.id}
                  className={`min-w-0 rounded-2xl border p-4 text-left transition ${lower ? 'cursor-not-allowed border-white/5 opacity-40' : sel === l.id ? (free ? 'border-emerald-400 bg-emerald-500/10' : 'border-amber-500 bg-amber-500/10') : 'border-white/10 bg-white/[0.03] hover:border-white/25'}`}>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="font-bold text-white">{free ? 'Téléchargement gratuit' : `Licence ${TIER_NAME[l.tier]}`}{lower && ' (déjà acquise)'}</span>
                    <span className={`font-black ${free ? 'text-emerald-300' : 'text-amber-300'}`}>{free ? 'Gratuit' : mru(l.price)}</span>
                  </span>
                  {t && <ul className="mt-2 space-y-1 text-xs text-gray-300">{t.terms.map((x) => <li key={x}>• {x}</li>)}</ul>}
                </button>
              );
            })}
          </div>

          {chosen && meta?.tiers?.[chosen.tier]?.use && <div className="mt-4"><UsageRights use={meta.tiers[chosen.tier].use} title={isFreeSel ? 'Ce que tu peux faire avec le téléchargement gratuit' : `Ce que tu peux faire avec la licence ${TIER_NAME[chosen.tier]}`} /></div>}
          {isFreeSel && hasPaid && <p className="mt-2 text-xs text-amber-200">Pour mettre ta chanson sur Spotify ou les autres plateformes, choisis une licence payante.</p>}

          {!b.owner && (
            <>
              {buyError && <p className="mt-3 text-sm text-red-300">{buyError}</p>}
              {isFreeSel ? (
                <button type="button" disabled={busy || !chosen || RANK.indexOf(chosen.tier) <= best} onClick={freeDownload}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 py-3.5 text-base font-bold text-black hover:bg-emerald-400 disabled:opacity-40 sm:w-auto sm:px-10">
                  <Download className="h-5 w-5" /> {busy ? '…' : user ? 'Télécharger gratuitement' : 'Se connecter pour télécharger'}
                </button>
              ) : (
                <button type="button" disabled={busy || !chosen || RANK.indexOf(chosen.tier) <= best} onClick={buy}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-amber-500 py-3.5 text-base font-bold text-black hover:bg-amber-400 disabled:opacity-40 sm:w-auto sm:px-10">
                  <Smartphone className="h-5 w-5" /> {busy ? '…' : chosen ? `Acheter · ${mru(chosen.price)}` : 'Acheter'}
                </button>
              )}
              <p className="mt-2 text-xs text-gray-500">
                {isFreeSel ? 'Le fichier arrive tout de suite dans « Mes achats », avec ton contrat de licence.' : 'Après avoir appuyé, tu choisis ton moyen de paiement (portefeuille mobile) sur la page suivante. Tes fichiers et ton contrat arrivent dans « Mes achats » dès que le paiement est confirmé.'}
              </p>
            </>
          )}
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
