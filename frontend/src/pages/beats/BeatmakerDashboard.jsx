import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Disc3, Eye, EyeOff, Plus, Search, Trash2 } from 'lucide-react';
import api, { mediaUrl } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../../components/Avatar';
import { TIER_NAME, mru } from '../../components/beats/BeatCard';

const STATUS = { PUBLISHED: ['En ligne', 'text-emerald-400'], HIDDEN: ['Masqué', 'text-gray-400'], SOLD: ['Vendu en exclusivité', 'text-sky-300'], BLOCKED: ['Retiré par l’équipe', 'text-red-300'] };
const input = 'w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder-gray-500 outline-none focus:border-violet-400';

const Services = ({ userId }) => {
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get(`/api/users/${userId}/services`).then(({ data }) => setList(data.map((s) => ({ ...s, priceFrom: s.priceFrom ?? '', deliveryDays: s.deliveryDays ?? '' })))).catch(() => setList([])); }, [userId]);
  if (!list) return null;
  const upd = (i, k, v) => { setMsg(null); setList((l) => l.map((s, j) => (j === i ? { ...s, [k]: v } : s))); };
  const save = async () => {
    setMsg(null); setBusy(true);
    try {
      await api.put('/api/beatmaker/services', { services: list.filter((s) => String(s.title || '').trim()) });
      const { data } = await api.get(`/api/users/${userId}/services`);
      setList(data.map((s) => ({ ...s, priceFrom: s.priceFrom ?? '', deliveryDays: s.deliveryDays ?? '' })));
      setMsg({ ok: true, text: data.length ? `C’est enregistré : ${data.length} service${data.length > 1 ? 's' : ''} visible${data.length > 1 ? 's' : ''} sur ton profil public.` : 'Aucun service sur ton profil.' });
    } catch (e) { setMsg({ ok: false, text: e.response?.data?.error || 'Enregistrement impossible.' }); } finally { setBusy(false); }
  };
  const lab = 'block text-xs font-semibold text-gray-300';
  return (
    <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="font-bold text-white">Mes services</h2>
      <p className="text-xs text-gray-500">Ce que tu proposes en plus de tes beats : mixage, mastering, beat sur mesure… Les artistes les voient sur ton profil public et te contactent par message.</p>
      {list.length === 0 && <p className="mt-3 rounded-xl border border-dashed border-white/15 p-4 text-center text-sm text-gray-400">Tu n’as pas encore de service. Touche « Ajouter un service ».</p>}
      <div className="mt-3 space-y-3">
        {list.map((s, i) => (
          <div key={s.id || `n${i}`} className="space-y-3 rounded-xl border border-white/10 p-3">
            <div className="flex items-start gap-2">
              <label className="min-w-0 flex-1"><span className={lab}>Nom du service</span>
                <input className={`${input} mt-1`} placeholder="Ex. Mixage d’un titre" maxLength={80} value={s.title} onChange={(e) => upd(i, 'title', e.target.value)} />
              </label>
              <button type="button" onClick={() => { setMsg(null); setList((l) => l.filter((_, j) => j !== i)); }} className="mt-5 flex-shrink-0 p-2 text-gray-500 hover:text-red-400" aria-label="Supprimer ce service"><Trash2 className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="min-w-0"><span className={lab}>Prix à partir de (MRU)</span>
                <input className={`${input} mt-1`} inputMode="numeric" placeholder="Ex. 400" value={s.priceFrom} onChange={(e) => upd(i, 'priceFrom', e.target.value.replace(/\D/g, ''))} />
              </label>
              <label className="min-w-0"><span className={lab}>Délai de livraison (jours)</span>
                <input className={`${input} mt-1`} inputMode="numeric" placeholder="Ex. 5" value={s.deliveryDays} onChange={(e) => upd(i, 'deliveryDays', e.target.value.replace(/\D/g, ''))} />
              </label>
            </div>
            <label className="block"><span className={lab}>Description</span>
              <textarea className={`${input} mt-1`} rows={2} placeholder="Ce que tu fais, ce que le client reçoit…" maxLength={500} value={s.description || ''} onChange={(e) => upd(i, 'description', e.target.value)} />
            </label>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {list.length < 12 && <button type="button" onClick={() => { setMsg(null); setList((l) => [...l, { title: '', description: '', priceFrom: '', deliveryDays: '' }]); }} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/15"><Plus className="h-3.5 w-3.5" /> Ajouter un service</button>}
        <button type="button" onClick={save} disabled={busy} className="rounded-full bg-violet-400 px-4 py-2 text-xs font-bold text-black hover:bg-violet-300 disabled:opacity-50">{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
      </div>
      {msg && (
        <p className={`mt-3 break-words text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>
          {msg.text} {msg.ok && userId && <Link to={`/artist/${userId}`} className="font-semibold underline">Voir mon profil public</Link>}
        </p>
      )}
    </section>
  );
};

// Inviter un artiste : on cherche un compte, on joint un beat et un message.
const Invite = ({ beats }) => {
  const [q, setQ] = useState('');
  const [res, setRes] = useState([]);
  const [to, setTo] = useState(null);
  const [beatId, setBeatId] = useState('');
  const [message, setMessage] = useState('');
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    if (!q.trim() || to) { setRes([]); return undefined; }
    const t = setTimeout(() => api.get('/api/accounts/search', { params: { q: q.trim(), role: 'ARTIST,LABEL' } }).then(({ data }) => setRes(data.accounts.slice(0, 6))).catch(() => setRes([])), 250);
    return () => clearTimeout(t);
  }, [q, to]);
  const send = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      await api.post('/api/beatmaker/invite', { userId: to.id, beatId: beatId || undefined, message });
      setMsg({ ok: true, text: `Invitation envoyée à ${to.name}.` });
      setTo(null); setQ(''); setMessage(''); setBeatId('');
    } catch (err) { setMsg({ ok: false, text: err.response?.data?.error || 'Envoi impossible.' }); }
  };
  return (
    <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="font-bold text-white">Inviter un artiste</h2>
      <p className="text-xs text-gray-500">Il reçoit une notification et un e-mail avec ton message et ton beat. Une invitation par personne et par semaine.</p>
      <form onSubmit={send} className="mt-3 space-y-2">
        {to ? (
          <div className="flex items-center justify-between rounded-xl border border-violet-400/30 bg-violet-400/5 px-3 py-2 text-sm text-white"><span>{to.name} <span className="text-gray-400">@{to.handle}</span></span><button type="button" onClick={() => setTo(null)} className="text-xs text-gray-400 hover:text-red-300">Changer</button></div>
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input className={`${input} pl-9`} placeholder="Nom ou @identifiant de l’artiste" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} aria-label="Artiste" />
            {res.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-white/10 bg-[#1a1a1a] p-1 shadow-2xl">
                {res.map((r) => <button key={r.id} type="button" onClick={() => setTo(r)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-white hover:bg-white/5"><Avatar src={r.profilePic} name={r.name} size={28} />{r.name}<span className="text-xs text-gray-400">@{r.handle}</span></button>)}
              </div>
            )}
          </div>
        )}
        <select className={input} value={beatId} onChange={(e) => setBeatId(e.target.value)} aria-label="Beat à proposer">
          <option value="">Pas de beat précis (mon profil)</option>
          {beats.filter((b) => b.status === 'PUBLISHED').map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
        <textarea className={`${input} resize-y`} rows={3} required minLength={5} maxLength={500} placeholder="Ton message" value={message} onChange={(e) => setMessage(e.target.value)} aria-label="Message" />
        <button disabled={!to} className="rounded-full bg-violet-400 px-5 py-2 text-sm font-bold text-black hover:bg-violet-300 disabled:opacity-40">Envoyer l’invitation</button>
        {msg && <p className={`text-xs ${msg.ok ? 'text-emerald-400' : 'text-red-300'}`}>{msg.text}</p>}
      </form>
    </section>
  );
};

export default function BeatmakerDashboard() {
  const [d, setD] = useState(null);
  const { user } = useAuth();
  const [error, setError] = useState('');
  const load = useCallback(() => { api.get('/api/beatmaker/beats').then(({ data }) => setD(data)).catch(() => setError('Impossible de charger tes beats.')); }, []);
  useEffect(() => { load(); }, [load]);
  const toggle = async (b) => {
    const body = await api.get(`/api/beatmaker/beats/${b.id}`).then(({ data }) => data).catch(() => null);
    if (!body) return;
    await api.put(`/api/beatmaker/beats/${b.id}`, { ...body, tags: body.tags, hidden: body.status === 'PUBLISHED', licenses: body.licenses }).catch(() => {});
    load();
  };
  const del = async (b) => {
    if (!window.confirm(`Supprimer « ${b.title} » ? Les acheteurs gardent leurs fichiers et leur licence.`)) return;
    await api.delete(`/api/beatmaker/beats/${b.id}`).catch(() => {});
    load();
  };
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-black text-white">Espace beatmaker</h1><p className="text-sm text-gray-400">Tes beats, tes ventes et tes services.</p></div>
        <Link to="/beatmaker/new" className="inline-flex items-center gap-2 rounded-full bg-violet-400 px-4 py-2 text-sm font-bold text-black hover:bg-violet-300"><Plus className="h-4 w-4" /> Ajouter un beat</Link>
      </div>
      {error && <p className="mt-4 text-sm text-red-300">{error}</p>}
      {d && (
        <>
          <div className="mt-5 grid grid-cols-3 gap-3 text-center">
            {[[d.beats.length, 'Beats'], [d.totals.sales, 'Ventes'], [mru(d.totals.revenue), 'Prix cumulés'], ...(d.totals.downloads ? [[d.totals.downloads, 'Téléchargements gratuits']] : [])].map(([v, l]) => (
              <div key={l} className="min-w-0 rounded-2xl bg-white/5 px-2 py-4"><p className="break-words text-base font-extrabold text-white sm:text-xl">{v}</p><p className="text-[11px] text-gray-400">{l}</p></div>
            ))}
          </div>
          <p className="mt-2 text-xs text-gray-500">Tu reçois 60 % du prix de chaque vente. <Link to="/revenus" className="font-semibold text-violet-300 hover:underline">Voir mon solde et demander un versement</Link></p>

          <h2 className="mt-8 font-bold text-white">Mes beats</h2>
          {d.beats.length === 0 ? <p className="mt-3 rounded-2xl border border-white/10 p-8 text-center text-gray-400">Aucun beat pour le moment. <Link to="/beatmaker/new" className="font-semibold text-violet-300">Ajoute le premier</Link>.</p> : (
            <ul className="mt-3 space-y-3">
              {d.beats.map((b) => {
                const [st, cls] = STATUS[b.status] || ['—', ''];
                return (
                  <li key={b.id} className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <Link to={`/beat/${b.id}`} className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl bg-white/5">{b.cover ? <img src={mediaUrl(b.cover)} alt="" className="h-full w-full object-cover" /> : <Disc3 className="m-5 h-6 w-6 text-gray-500" />}</Link>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-white">{b.title}</p>
                      <p className="text-xs text-gray-400"><span className={cls}>{st}</span> · {b.genre}{b.bpm ? ` · ${b.bpm} BPM` : ''} · {b.plays} écoute{b.plays > 1 ? 's' : ''} · {b.sales} vente{b.sales > 1 ? 's' : ''}</p>
                      <p className="text-[11px] text-gray-500">{(b.allLicenses || []).filter((l) => l.enabled).map((l) => (l.tier === 'FREE' ? 'Gratuit' : `${TIER_NAME[l.tier]} ${Number(l.price).toLocaleString('fr-FR')}`)).join(' · ')}</p>
                      {b.status === 'BLOCKED' && b.hiddenReason && <p className="text-xs text-red-300">Motif : {b.hiddenReason}</p>}
                    </div>
                    <div className="flex flex-col items-end gap-1 text-xs">
                      {b.status !== 'SOLD' && b.status !== 'BLOCKED' && <Link to={`/beatmaker/edit/${b.id}`} className="font-semibold text-violet-300 hover:underline">Modifier</Link>}
                      {(b.status === 'PUBLISHED' || b.status === 'HIDDEN') && <button type="button" onClick={() => toggle(b)} className="inline-flex items-center gap-1 text-gray-400 hover:text-white">{b.status === 'PUBLISHED' ? <><EyeOff className="h-3.5 w-3.5" /> Masquer</> : <><Eye className="h-3.5 w-3.5" /> Publier</>}</button>}
                      <button type="button" onClick={() => del(b)} className="text-gray-500 hover:text-red-400">Supprimer</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {d.recent.length > 0 && (
            <section className="mt-8">
              <h2 className="font-bold text-white">Dernières ventes</h2>
              <ul className="mt-3 divide-y divide-white/5 rounded-2xl border border-white/10 text-sm">
                {d.recent.map((r) => <li key={r.number} className="flex items-center justify-between gap-3 p-3"><span className="min-w-0 truncate text-white">{r.title} <span className="text-gray-400">· {TIER_NAME[r.tier]} · {r.buyer}</span></span><span className="flex-shrink-0 text-violet-200">{Number(r.price) ? mru(r.price) : 'Gratuit'}</span></li>)}
              </ul>
            </section>
          )}
          <Services userId={user?.id} />
          <Invite beats={d.beats} />
        </>
      )}
    </div>
  );
}
