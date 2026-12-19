import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Disc3, Plus, RefreshCw, CheckCircle2, Clock, XCircle, AlertCircle, Building2, Trash2 } from 'lucide-react';
import api from '../lib/api';
import FixReleaseButton from '../components/studio/FixReleaseButton';
import ThemePicker from '../components/ThemePicker';

// Titres gratuits : l'artiste choisit s'ils passent à la radio.
const RadioControl = ({ r, onChange }) => {
  const [busy, setBusy] = useState(false);
  if (r.mode !== 'FREE' || r.status !== 'PUBLISHED') return null;
  const toggle = async (on) => {
    setBusy(true);
    try { await api.put(`/api/releases/${r.id}/radio`, { on }); onChange(); } catch { /* ignore */ } finally { setBusy(false); }
  };
  const on = r.radio !== false;
  return (
    <div className="mt-2 flex items-center gap-2 text-xs text-gray-400">
      <button type="button" role="switch" aria-checked={on} disabled={busy} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(!on); }}
        className={`relative h-5 w-9 flex-shrink-0 rounded-full transition ${on ? 'bg-amber-500' : 'bg-white/20'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </button>
      Diffuser sur la radio DANBE MUSIC
    </div>
  );
};

// Thèmes d'une sortie en ligne : modifiables à tout moment, sans nouvelle vérification.
const ThemesControl = ({ r, onChange }) => {
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState(r.themes || []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (r.status !== 'PUBLISHED' && r.status !== 'PREORDER') return null;
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  const save = async (e) => {
    stop(e); setBusy(true); setErr('');
    try { await api.put(`/api/releases/${r.id}/themes`, { themes: val }); setOpen(false); onChange(); } catch { setErr('Enregistrement impossible. Réessaie.'); } finally { setBusy(false); }
  };
  return (
    <div className="mt-2 text-xs text-gray-400" onClick={(e) => { if (open) stop(e); }}>
      {!open ? (
        <button type="button" onClick={(e) => { stop(e); setVal(r.themes || []); setOpen(true); }} className="underline hover:text-white">
          {(r.themes || []).length ? `Thèmes : ${r.themes.join(', ')}` : 'Ajouter des thèmes (amour, nostalgie…)'}
        </button>
      ) : (
        <div className="space-y-2">
          <ThemePicker value={val} onChange={setVal} />
          {err && <p className="text-red-400">{err}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={save} className="rounded-full bg-amber-500 px-3 py-1 font-bold text-black disabled:opacity-50">Enregistrer</button>
            <button type="button" onClick={(e) => { stop(e); setOpen(false); }} className="rounded-full bg-white/10 px-3 py-1">Annuler</button>
          </div>
        </div>
      )}
    </div>
  );
};

export const KIND_LABEL = { SINGLE: 'Single', EP: 'EP', MIXTAPE: 'Mixtape', ALBUM: 'Album' };

const STATUS = {
  PUBLISHED: { text: 'En ligne', cls: 'bg-emerald-500/15 text-emerald-400', Icon: CheckCircle2 },
  PREORDER: { text: 'Précommande ouverte', cls: 'bg-sky-500/15 text-sky-400', Icon: Clock },
  PENDING_REVIEW: { text: 'En vérification', cls: 'bg-amber-500/15 text-amber-400', Icon: Clock },
  SCHEDULED: { text: 'Programmée', cls: 'bg-sky-500/15 text-sky-400', Icon: Clock },
  REJECTED: { text: 'Refusée', cls: 'bg-red-500/15 text-red-400', Icon: XCircle },
  TAKEN_DOWN: { text: 'Retirée', cls: 'bg-red-500/15 text-red-400', Icon: AlertCircle },
};

const ACCESS = [['CREDIT', 'Nom seulement'], ['STATS', 'Nom + statistiques'], ['FULL', 'Nom + statistiques + ventes']];
const LABEL_STATUS = { PENDING: 'en attente de confirmation', CONFIRMED: 'confirmé', DECLINED: 'refusé' };

// Label crédité : l'artiste peut changer ce que le label voit, ou retirer le crédit.
const LabelControl = ({ r, onChange }) => {
  const [busy, setBusy] = useState(false);
  if (!r.labelId) return null;
  const save = async (body) => {
    setBusy(true);
    try { await api.put(`/api/releases/${r.id}/label`, body); onChange(); } catch { /* ignore */ } finally { setBusy(false); }
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-400" onClick={(e) => e.preventDefault()}>
      <Building2 className="h-3.5 w-3.5" /> Label {r.labelName} ({LABEL_STATUS[r.labelStatus] || '—'}) · voit :
      <select disabled={busy} value={r.labelAccess || 'STATS'} onChange={(e) => save({ access: e.target.value })} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-xs text-white">
        {ACCESS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <button type="button" disabled={busy} onClick={() => window.confirm('Retirer le label de cette sortie ?') && save({ labelId: null })} className="font-semibold text-gray-400 hover:text-red-300">Retirer</button>
    </div>
  );
};

const Drafts = () => {
  const [list, setList] = useState([]);
  useEffect(() => { api.get('/api/releases/drafts').then(({ data }) => setList(data)).catch(() => {}); }, []);
  if (!list.length) return null;
  const remove = async (id) => {
    if (!window.confirm('Supprimer ce brouillon ?')) return;
    await api.delete(`/api/releases/drafts/${id}`).catch(() => {});
    setList((l) => l.filter((d) => d.id !== id));
  };
  return (
    <section className="mt-6 rounded-2xl border border-amber-500/20 bg-amber-500/[0.04] p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-white"><Clock className="h-4 w-4 text-amber-400" /> Brouillons à terminer</p>
      <ul className="mt-2 divide-y divide-white/5">
        {list.map((d) => (
          <li key={d.id} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-white">N°{d.number} · {d.title || 'Sans titre'}</span>
              <span className="block text-xs text-gray-400">{d.summary.tracks} titre{d.summary.tracks > 1 ? 's' : ''} · étape {d.step + 1}/5 · gardé jusqu’au {new Date(d.expiresAt).toLocaleDateString('fr-FR')}</span>
            </span>
            <Link to={`/studio/publish?draft=${d.id}`} className="rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-amber-400">Reprendre</Link>
            <button type="button" onClick={() => remove(d.id)} className="p-1.5 text-gray-500 hover:text-red-400" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
};

const FILTERS = [['all', 'Tout'], ['PUBLISHED', 'En ligne'], ['PREORDER', 'Précommandes'], ['PENDING_REVIEW', 'En vérification'], ['REJECTED', 'Refusées']];

export default function MySongs() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [seenStrikes, setSeenStrikes] = useState(() => { try { return Number(localStorage.getItem('dm-strikes-seen') || 0); } catch { return 0; } });

  const load = () => {
    setError('');
    api.get('/api/releases/mine')
      .then(({ data: d }) => setData(d))
      .catch(() => setError('Impossible de charger tes sorties. Vérifie ta connexion puis réessaie.'));
  };
  useEffect(load, []);

  const all = data?.releases || [];
  const hiddenCount = all.filter((r) => r.ownerHidden).length;
  const releases = all.filter((r) => (filter === 'hidden' ? r.ownerHidden : !r.ownerHidden && (filter === 'all' || r.status === filter || (filter === 'REJECTED' && r.status === 'TAKEN_DOWN'))));
  const setHidden = async (id, hidden) => {
    try { await api.put(`/api/releases/${id}/hidden`, { hidden }); load(); } catch { setError('Action impossible pour le moment. Réessaie.'); }
  };
  const strikeCount = data?.strikes?.length || 0;
  const dismissStrikes = () => { try { localStorage.setItem('dm-strikes-seen', String(strikeCount)); } catch { /* ignore */ } setSeenStrikes(strikeCount); };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Mes sorties</h1>
          <p className="text-sm text-gray-400">Singles, EP, mixtapes et albums, gratuits ou payants.</p>
        </div>
        <Link to="/studio/publish" className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400">
          <Plus className="h-4 w-4" /> Publier
        </Link>
      </div>

      {error && (
        <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          <span>{error}</span>
          <button type="button" onClick={load} className="inline-flex items-center gap-1 font-semibold text-white"><RefreshCw className="h-4 w-4" /> Réessayer</button>
        </div>
      )}

      {strikeCount > 0 && strikeCount !== seenStrikes && (
        <div className="mt-6 flex items-start justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-100">
          <span><b>Avertissements : {strikeCount}/{data.maxStrikes}.</b> Chaque avertissement expire après 90 jours.</span>
          <button type="button" onClick={dismissStrikes} className="flex-shrink-0 text-xs font-semibold underline hover:text-white" title="Masque l'affichage seulement : l'avertissement reste enregistré jusqu'à son expiration">Masquer</button>
        </div>
      )}

      <Drafts />

      {!data && !error && <p className="mt-10 text-center text-gray-400">Chargement…</p>}

      {data && (
        <>
          <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
            {[...FILTERS, ...(hiddenCount ? [['hidden', `Masquées (${hiddenCount})`]] : [])].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setFilter(k)}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold ${filter === k ? 'bg-white text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>{label}</button>
            ))}
          </div>

          {releases.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
              <Disc3 className="mx-auto h-10 w-10 text-gray-500" />
              <p className="mt-3 text-gray-300">{filter === 'all' ? 'Tu n’as encore rien publié.' : 'Aucune sortie dans cette catégorie.'}</p>
              {filter === 'all' && <Link to="/studio/publish" className="mt-4 inline-block font-semibold text-amber-400 hover:underline">Publier ma première sortie</Link>}
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {releases.map((r) => {
                const st = STATUS[r.status] || STATUS.PENDING_REVIEW;
                const inner = (
                  <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 hover:border-white/20">
                    {r.coverUrl ? <img src={r.coverUrl} alt="" className="h-20 w-20 flex-shrink-0 rounded-xl object-cover" />
                      : <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-xl bg-white/5"><Disc3 className="h-8 w-8 text-gray-500" /></div>}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-400">{KIND_LABEL[r.kind] || r.kind}</span>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}><st.Icon className="h-3 w-3" />{st.text}</span>
                      </div>
                      <p className="mt-1 truncate font-semibold text-white">{r.title}</p>
                      <p className="text-xs text-gray-400">
                        {r.genre ? `${r.genre} · ` : ''}{r.tracks} titre{r.tracks > 1 ? 's' : ''} · {r.mode === 'SALE' ? `${Number(r.price).toLocaleString('fr-FR')} MRU` : 'Gratuit'} · {new Date(r.createdAt).toLocaleDateString('fr-FR')}
                      </p>
                      <p className="text-[11px] text-gray-500" title="Visible seulement par toi et l’administration">Réf. {r.ref}</p>
                      {r.featuring && <p className="truncate text-xs text-gray-400">feat. {r.featuring}</p>}
                      {r.downloadAt && new Date(r.downloadAt) > new Date() && <p className="text-xs text-gray-400">Téléchargement des acheteurs à partir du {new Date(r.downloadAt).toLocaleDateString('fr-FR')}</p>}
                      <LabelControl r={r} onChange={load} />
                      <RadioControl r={r} onChange={load} />
                      <ThemesControl r={r} onChange={load} />
                      {r.rejectionReason && <p className="mt-1 text-xs text-red-300">Motif : {r.rejectionReason}</p>}
                      <FixReleaseButton release={r} />
                      {(r.status === 'REJECTED' || r.status === 'TAKEN_DOWN') && (
                        <button type="button" onClick={() => setHidden(r.id, !r.ownerHidden)} className="mt-2 text-xs text-gray-400 underline hover:text-white" title="Rien n'est supprimé : tu peux la réafficher dans « Masquées »">
                          {r.ownerHidden ? 'Réafficher' : 'Masquer de ma liste'}
                        </button>
                      )}
                    </div>
                  </div>
                );
                return <li key={r.id}>{r.status === 'PUBLISHED' || r.status === 'PREORDER' ? <Link to={`/release/${r.id}`}>{inner}</Link> : inner}</li>;
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
