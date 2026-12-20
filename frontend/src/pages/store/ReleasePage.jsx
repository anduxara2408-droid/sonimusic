import AddToCalendar from '../../components/AddToCalendar';
import React, { useEffect, useState } from 'react';
import ShareLink from '../../components/ShareLink';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Album, Clock, CreditCard, Disc3, Loader, Pause, Play, ShieldCheck } from 'lucide-react';
import api, { formatDuration } from '../../lib/api';
import { usePlayer } from '../../context/PlayerContext';
import { useAuth } from '../../context/AuthContext';
import { Cover } from '../../components/SongItems';
import Avatar from '../../components/Avatar';
import { conversions, formatMRU } from '../../lib/money';

const KIND = { SINGLE: 'Single', EP: 'EP', MIXTAPE: 'Mixtape', ALBUM: 'Album' };

// Page produit d'une sortie : pochette, description, extraits et achat.
const ReleasePage = () => {
  const { id } = useParams();
  const { current, isPlaying, playSong } = usePlayer();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [owned, setOwned] = useState(false);
  const [buying, setBuying] = useState(false);
  const [buyError, setBuyError] = useState('');

  useEffect(() => {
    setOwned(false);
    if (user) api.get(`/api/me/owns/${id}`).then(({ data: d }) => setOwned(d.owned)).catch(() => {});
  }, [id, user]);

  const buy = async () => {
    setBuyError('');
    if (!user) { navigate('/login', { state: { from: `/release/${id}` } }); return; }
    setBuying(true);
    try {
      const { data: d } = await api.post('/api/orders', { releaseId: Number(id) });
      navigate(`/paiement/${d.ref}`);
    } catch (e) {
      if (e.response?.data?.owned) setOwned(true);
      setBuyError(e.response?.data?.error || 'Achat impossible pour le moment');
    } finally {
      setBuying(false);
    }
  };

  useEffect(() => {
    setData(null);
    setError('');
    api.get(`/api/releases/${id}/public`).then(({ data: d }) => setData(d))
      .catch((e) => setError(e.response?.status === 404 ? 'Ce projet n’existe pas ou n’est plus disponible.' : 'Impossible de charger ce projet.'));
  }, [id]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Disc3 className="mx-auto h-12 w-12 text-gray-600" />
        <p className="mt-4 text-gray-300">{error}</p>
        <Link to="/boutique" className="mt-6 inline-block rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-black">Voir la boutique</Link>
      </div>
    );
  }
  if (!data) return <div className="flex justify-center py-20"><div className="h-10 w-10 animate-spin rounded-full border-t-2 border-amber-500" /></div>;

  const { release: r, tracks, rates } = data;
  const pre = r.status === 'PREORDER';
  const preTracks = data.preorderTracks || [];
  const listLen = pre ? preTracks.length : tracks.length;
  const when = r.releaseDate ? new Date(r.releaseDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  const forSale = r.mode === 'SALE';
  const noPreview = forSale && r.previewSeconds === 0;
  const previewLabel = r.previewSeconds > 0 ? `${r.previewSeconds >= 60 ? `${r.previewSeconds / 60} minute` : `${r.previewSeconds} secondes`}` : 'environ 45 secondes';
  const total = (pre ? preTracks : tracks).reduce((n, t) => n + (Number(t.duration) || 0), 0);
  const playing = tracks.some((t) => t.id === current?.id) && isPlaying;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <section className="grid grid-cols-1 gap-6 md:grid-cols-[300px_1fr] md:gap-10">
        <Cover src={r.coverUrl} alt={r.title} className="aspect-square w-full max-w-[340px] rounded-2xl shadow-2xl md:max-w-none" />
        <div className="flex min-w-0 flex-col justify-end">
          <p className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-400">
            <span className="rounded-md bg-amber-500/15 px-2 py-0.5">{KIND[r.kind] || 'Projet'}</span>
            {pre ? <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-sky-300">Précommande · sortie le {when}</span> : <span className="text-gray-400">{r.mode === 'SALE' ? 'À vendre' : 'Gratuit'}</span>}
            {r.explicit && <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-gray-300">Explicite</span>}
          </p>
          <h1 className="mt-2 break-words text-3xl font-black text-white sm:text-5xl">{r.title}</h1>
          <div className="mt-3"><ShareLink kind="release" id={r.id} title={r.title} /></div>
          {pre && r.releaseDate && <div className="mt-3"><AddToCalendar title={`Sortie : ${r.title} — ${r.primaryArtist || r.artistName}`} date={r.releaseDate} url={`https://sonimusic.online/release/${r.id}`} details="Sortie sur DANBE MUSIC" /></div>}
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-gray-200">
            <Link to={`/artist/${r.artistId}`} className="inline-flex items-center gap-2 hover:text-white">
              <Avatar src={r.artistPic} name={r.artistName} size={28} />
              <span className="font-semibold">{r.primaryArtist || r.artistName}</span>
              {r.artistHandle && <span className="text-xs text-gray-500">@{r.artistHandle}</span>}
            </Link>
            {r.featuring && (
              <span className="text-gray-400">feat.{' '}
                {r.featuring.split(', ').map((name, k, arr) => {
                  const a = (r.featuringArtists || []).find((x) => x.name === name);
                  return <React.Fragment key={name}>{a ? <Link to={a.role === 'LABEL' ? `/label/${a.id}` : `/artist/${a.id}`} className="font-semibold text-gray-200 hover:text-amber-300">{name}</Link> : name}{k < arr.length - 1 ? ', ' : ''}</React.Fragment>;
                })}
              </span>
            )}
          </div>
          {r.labelName && <p className="mt-1 text-sm text-gray-400">Label : <Link to={`/label/${r.labelId}`} className="font-semibold text-gray-200 hover:text-amber-300">{r.labelName}</Link></p>}
          <p className="mt-2 text-sm text-gray-400">
            {[r.genre, r.releaseDate && new Date(r.releaseDate).getFullYear(), `${listLen} titre${listLen > 1 ? 's' : ''}`, total ? formatDuration(total) : null].filter(Boolean).join(' · ')}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {tracks.length > 0 && !noPreview && (
              <button onClick={() => playSong(tracks[0], tracks)} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-black hover:bg-amber-400">
                {playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
                {forSale ? 'Écouter les extraits' : 'Écouter'}
              </button>
            )}
          </div>
        </div>
      </section>

      {forSale && (
        <section className="mt-8 rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-transparent p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-gray-300">{pre ? 'Précommande · ' : ''}Prix {r.kind === 'SINGLE' ? 'du titre' : 'du projet complet'}</p>
              <p className="text-3xl font-black text-white">{formatMRU(r.price)}</p>
              <p className="mt-1 text-xs text-gray-400">≈ {conversions(r.price, rates).join(' · ')} (indicatif, paiement en MRU)</p>
            </div>
            <div className="sm:text-right">
              {owned ? (
                <Link to="/achats" className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-black hover:bg-emerald-400 sm:w-auto">
                  <Album className="h-5 w-5" /> {pre ? `Précommandé · sortie le ${when}` : 'Déjà acheté · écouter'}
                </Link>
              ) : (
                <button onClick={buy} disabled={buying || user?.id === r.artistId} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-amber-500 px-6 py-3.5 text-sm font-extrabold text-black hover:bg-amber-400 disabled:opacity-50 sm:w-auto">
                  {buying ? <Loader className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />} {pre ? 'Précommander' : 'Acheter'}
                </button>
              )}
              {buyError && <p className="mt-2 text-xs text-red-300">{buyError}</p>}
              <p className="mt-2 text-xs text-gray-400">Paiement par Bankily, Masrvi ou Wave.</p>
            </div>
          </div>
          <ul className="mt-5 grid grid-cols-1 gap-2 text-xs text-gray-300 sm:grid-cols-3">
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-400" /> {pre ? `Disponible le ${when}, remboursé si la sortie est annulée` : 'Téléchargement en haute qualité'}</li>
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-400" /> 60 % du prix reversé à l'artiste</li>
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-400" /> Reçu et accès dans « Mes achats »</li>
          </ul>
        </section>
      )}

      {r.description && (
        <section className="mt-8">
          <h2 className="text-lg font-bold text-white">À propos</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-300">{r.description}</p>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-lg font-bold text-white">Titres</h2>
        {pre && <p className="mt-1 text-xs text-gray-500">Les titres seront écoutables le {when}. Précommande ouverte maintenant.</p>}
        {forSale && !pre && <p className="mt-1 text-xs text-gray-500">{noPreview ? 'L’artiste réserve l’écoute aux acheteurs : pas d’extrait avant l’achat.' : `Chaque titre se découvre par un extrait gratuit de ${previewLabel}.`}</p>}
        {pre && (
          <ol className="mt-3 divide-y divide-white/5 rounded-2xl border border-white/10 bg-white/[0.02]">
            {preTracks.map((t, i) => (
              <li key={t.position} className="flex items-center gap-3 px-4 py-3">
                <span className="w-6 text-center text-sm tabular-nums text-gray-500">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{t.title}</span>
                {t.duration ? <span className="flex items-center gap-1 text-xs tabular-nums text-gray-500"><Clock className="h-3 w-3" />{formatDuration(t.duration)}</span> : null}
              </li>
            ))}
          </ol>
        )}
        <div className={`mt-3 divide-y divide-white/5 rounded-2xl border border-white/10 bg-white/[0.02] ${pre ? 'hidden' : ''}`}>
          {tracks.map((t, i) => {
            const active = current?.id === t.id;
            return (
              <button key={t.id} onClick={() => playSong(t, tracks)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/5">
                <span className="w-6 text-center text-sm tabular-nums text-gray-500">{active && isPlaying ? <Pause className="mx-auto h-4 w-4 text-amber-400" fill="currentColor" /> : i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-semibold ${active ? 'text-amber-400' : 'text-white'}`}>{t.title}</span>
                  {forSale && <span className="text-[11px] font-semibold uppercase text-amber-500/80">{noPreview ? 'Écoute après achat' : 'Extrait'}</span>}
                </span>
                {t.duration ? <span className="flex items-center gap-1 text-xs tabular-nums text-gray-500"><Clock className="h-3 w-3" />{formatDuration(t.duration)}</span> : null}
              </button>
            );
          })}
        </div>
        {r.mode === 'SALE' && r.downloadAt && new Date(r.downloadAt) > new Date() && (
          <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-gray-400">Après l’achat, écoute immédiate sur DANBE MUSIC. Téléchargement disponible à partir du {new Date(r.downloadAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}.</p>
        )}
      </section>
    </div>
  );
};

export default ReleasePage;
