import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Edit, Plus, Save, Trash2, TrendingUp, X } from 'lucide-react';
import api from '../../lib/api';
import { Badge, PageTitle, Stat, Tabs, fmtDate, inputCls } from './ui';

const errMsg = (e) => e.response?.data?.error || 'Action impossible';
const day = (d) => (d ? String(d).slice(0, 10) : '');
const Field = ({ label, children, wide }) => (
  <label className={`block text-xs font-semibold text-gray-400 ${wide ? 'sm:col-span-2' : ''}`}>{label}<div className="mt-1">{children}</div></label>
);
const Msg = ({ m }) => (m ? <p className="mt-2 text-sm text-amber-300">{m}</p> : null);
const thisMonth = () => new Date().toISOString().slice(0, 7);
const lastMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };

// ───────── Google AdSense ─────────
function Adsense() {
  const [c, setC] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { api.get('/api/admin/adsense').then(({ data }) => setC(data)).catch(() => {}); }, []);
  if (!c) return null;
  const save = async () => {
    try { const { data } = await api.put('/api/admin/adsense', c); setC(data); setMsg(data.enabled ? 'AdSense activé.' : 'Enregistré (AdSense reste éteint tant qu’il n’y a pas de numéro de bloc).'); } catch (e) { setMsg(errMsg(e)); }
  };
  return (
    <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="font-bold text-white">Google AdSense</h2>
      <p className="mt-1 text-xs text-gray-500">Affiché aux mêmes endroits que les sponsors, seulement quand aucun sponsor direct n’est en ligne et que le visiteur a accepté les cookies publicitaires. Crée un bloc « display » dans AdSense (Publicités, Par bloc de pub) puis colle son numéro ici.</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Field label="Identifiant éditeur"><input className={`${inputCls} w-56`} value={c.client} onChange={(e) => setC((x) => ({ ...x, client: e.target.value.trim() }))} /></Field>
        <Field label="Numéro du bloc de pub"><input className={`${inputCls} w-44`} inputMode="numeric" value={c.slot} onChange={(e) => setC((x) => ({ ...x, slot: e.target.value.replace(/\D/g, '') }))} /></Field>
        <label className="flex items-center gap-2 pb-2 text-sm text-gray-300"><input type="checkbox" className="accent-amber-500" checked={c.enabled} onChange={(e) => setC((x) => ({ ...x, enabled: e.target.checked }))} /> Activer AdSense</label>
        <button type="button" onClick={save} className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black">Enregistrer</button>
      </div>
      <Msg m={msg} />
    </section>
  );
}

// ───────── Pubs et sponsors ─────────
const EMPTY_AD = { advertiser: '', title: '', text: '', imageUrl: '', linkUrl: '', placements: ['HOME'], active: true, startsAt: '', endsAt: '' };
function Ads() {
  const [d, setD] = useState(null);
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api.get('/api/admin/ads').then(({ data }) => setD(data)).catch((e) => setMsg(errMsg(e))), []);
  useEffect(() => { load(); }, [load]);
  if (!d) return <p className="text-sm text-gray-500">Chargement…</p>;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const toggle = (p) => setF((x) => ({ ...x, placements: x.placements.includes(p) ? x.placements.filter((y) => y !== p) : [...x.placements, p] }));
  const save = async () => {
    setMsg('');
    const body = { ...f, startsAt: f.startsAt || null, endsAt: f.endsAt || null };
    try {
      if (f.id) await api.put(`/api/admin/ads/${f.id}`, body); else await api.post('/api/admin/ads', body);
      setF(null); load();
    } catch (e) { setMsg(errMsg(e)); }
  };
  const remove = async (id) => { if (window.confirm('Supprimer cette pub ?')) { await api.delete(`/api/admin/ads/${id}`).catch(() => {}); load(); } };
  const totalViews = d.ads.reduce((s, a) => s + a.impressions, 0);
  const totalClicks = d.ads.reduce((s, a) => s + a.clicks, 0);

  return (
    <div>
      <Adsense />
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Pubs en ligne" value={d.ads.filter((a) => a.live).length} />
        <Stat label="Vues" value={totalViews} />
        <Stat label="Clics" value={totalClicks} hint={totalViews ? `${((totalClicks / totalViews) * 100).toFixed(1)} % des vues` : undefined} />
      </div>
      <p className="mt-3 text-xs text-gray-500">Les pubs sont toujours marquées « Sponsorisé ». Elles n’apparaissent jamais sur la connexion, l’inscription ni le paiement. Les vues sont approximatives (un même visiteur peut être compté plusieurs fois).</p>
      <button type="button" onClick={() => { setF({ ...EMPTY_AD }); setMsg(''); }} className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400"><Plus className="h-4 w-4" /> Nouvelle pub</button>

      {f && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nom du sponsor"><input className={`${inputCls} w-full`} value={f.advertiser} onChange={set('advertiser')} maxLength={80} /></Field>
            <Field label="Titre (facultatif si image)"><input className={`${inputCls} w-full`} value={f.title} onChange={set('title')} maxLength={120} /></Field>
            <Field label="Adresse du lien (https://…)" wide><input className={`${inputCls} w-full`} value={f.linkUrl} onChange={set('linkUrl')} placeholder="https://" /></Field>
            <Field label="Adresse de l’image (https://…, facultatif)" wide><input className={`${inputCls} w-full`} value={f.imageUrl || ''} onChange={set('imageUrl')} placeholder="https://" /></Field>
            <Field label="Petit texte (facultatif)" wide><input className={`${inputCls} w-full`} value={f.text} onChange={set('text')} maxLength={240} /></Field>
            <Field label="Début (facultatif)"><input type="date" className={`${inputCls} w-full`} value={day(f.startsAt)} onChange={set('startsAt')} /></Field>
            <Field label="Fin (facultatif)"><input type="date" className={`${inputCls} w-full`} value={day(f.endsAt)} onChange={set('endsAt')} /></Field>
          </div>
          <p className="mt-3 text-xs font-semibold text-gray-400">Où l’afficher</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {Object.entries(d.placements).map(([k, l]) => (
              <button key={k} type="button" onClick={() => toggle(k)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${f.placements.includes(k) ? 'bg-amber-500 text-black' : 'bg-white/5 text-gray-300'}`}>{l}</button>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" className="accent-amber-500" checked={f.active} onChange={(e) => setF((x) => ({ ...x, active: e.target.checked }))} /> Pub active</label>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={save} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black"><Save className="h-4 w-4" /> Enregistrer</button>
            <button type="button" onClick={() => setF(null)} className="rounded-full bg-white/5 px-4 py-2 text-sm text-gray-300">Annuler</button>
          </div>
          <Msg m={msg} />
        </div>
      )}
      {!f && <Msg m={msg} />}

      <ul className="mt-4 space-y-2">
        {d.ads.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-white">{a.advertiser}{a.title ? ` · ${a.title}` : ''}</p>
              <p className="text-xs text-gray-500">{a.placements.map((p) => d.placements[p] || p).join(', ')} · {a.startsAt || a.endsAt ? `${fmtDate(a.startsAt)} → ${fmtDate(a.endsAt)}` : 'sans limite de date'}</p>
              <p className="text-xs text-gray-400">{a.impressions} vues · {a.clicks} clics</p>
            </div>
            <Badge tone={a.live ? 'green' : 'gray'}>{a.live ? 'En ligne' : a.active ? 'Hors dates' : 'Désactivée'}</Badge>
            <button type="button" onClick={() => { setF({ ...a, imageUrl: a.imageUrl || '' }); setMsg(''); }} className="rounded-lg bg-white/5 p-2 text-gray-300 hover:bg-white/10" aria-label="Modifier"><Edit className="h-4 w-4" /></button>
            <button type="button" onClick={() => remove(a.id)} className="rounded-lg bg-white/5 p-2 text-red-300 hover:bg-white/10" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
        {d.ads.length === 0 && <li className="text-sm text-gray-500">Aucune pub pour l’instant.</li>}
      </ul>
    </div>
  );
}

// ───────── Annonces ─────────
const EMPTY_ANN = { title: '', body: '', linkUrl: '', linkLabel: '', kind: 'NEWS', level: 'INFO', published: true, startsAt: '', endsAt: '' };
const LEVELS = [['INFO', 'Information'], ['PROMO', 'Nouveauté'], ['WARNING', 'Important']];
function Announcements() {
  const [list, setList] = useState(null);
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api.get('/api/admin/announcements').then(({ data }) => setList(data)).catch((e) => setMsg(errMsg(e))), []);
  useEffect(() => { load(); }, [load]);
  if (!list) return <p className="text-sm text-gray-500">Chargement…</p>;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    setMsg('');
    const body = { ...f, startsAt: f.startsAt || null, endsAt: f.endsAt || null };
    try {
      if (f.id) await api.put(`/api/admin/announcements/${f.id}`, body); else await api.post('/api/admin/announcements', body);
      setF(null); load();
    } catch (e) { setMsg(errMsg(e)); }
  };
  const flip = async (a) => {
    await api.put(`/api/admin/announcements/${a.id}`, { ...a, published: !a.published }).catch((e) => setMsg(errMsg(e)));
    load();
  };
  const remove = async (id) => { if (window.confirm('Supprimer cette annonce ?')) { await api.delete(`/api/admin/announcements/${id}`).catch(() => {}); load(); } };

  return (
    <div>
      <p className="text-sm text-gray-400">« Bandeau » s’affiche en haut du site (le visiteur peut le fermer). « Actualité » apparaît dans la page Actualités.</p>
      <button type="button" onClick={() => { setF({ ...EMPTY_ANN }); setMsg(''); }} className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400"><Plus className="h-4 w-4" /> Nouvelle annonce</button>

      {f && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Titre" wide><input className={`${inputCls} w-full`} value={f.title} onChange={set('title')} maxLength={140} /></Field>
            <Field label="Texte (pour les actualités)" wide><textarea className={`${inputCls} w-full`} rows={5} value={f.body} onChange={set('body')} maxLength={4000} /></Field>
            <Field label="Type"><select className={`${inputCls} w-full`} value={f.kind} onChange={set('kind')}><option value="NEWS">Actualité</option><option value="BANNER">Bandeau en haut du site</option></select></Field>
            <Field label="Couleur"><select className={`${inputCls} w-full`} value={f.level} onChange={set('level')}>{LEVELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Lien (facultatif, https://…)"><input className={`${inputCls} w-full`} value={f.linkUrl || ''} onChange={set('linkUrl')} /></Field>
            <Field label="Texte du lien"><input className={`${inputCls} w-full`} value={f.linkLabel || ''} onChange={set('linkLabel')} maxLength={40} placeholder="En savoir plus" /></Field>
            <Field label="Début (facultatif)"><input type="date" className={`${inputCls} w-full`} value={day(f.startsAt)} onChange={set('startsAt')} /></Field>
            <Field label="Fin (facultatif)"><input type="date" className={`${inputCls} w-full`} value={day(f.endsAt)} onChange={set('endsAt')} /></Field>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" className="accent-amber-500" checked={f.published} onChange={(e) => setF((x) => ({ ...x, published: e.target.checked }))} /> Publiée (visible sur le site)</label>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={save} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black"><Save className="h-4 w-4" /> Enregistrer</button>
            <button type="button" onClick={() => setF(null)} className="rounded-full bg-white/5 px-4 py-2 text-sm text-gray-300">Annuler</button>
          </div>
          <Msg m={msg} />
        </div>
      )}
      {!f && <Msg m={msg} />}

      <ul className="mt-4 space-y-2">
        {list.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-white">{a.title}</p>
              <p className="text-xs text-gray-500">{a.kind === 'BANNER' ? 'Bandeau' : 'Actualité'} · créée le {fmtDate(a.createdAt)}</p>
            </div>
            <Badge tone={a.published ? 'green' : 'gray'}>{a.published ? 'Publiée' : 'Brouillon'}</Badge>
            <button type="button" onClick={() => flip(a)} className="rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-white/10">{a.published ? 'Retirer' : 'Publier'}</button>
            <button type="button" onClick={() => { setF({ ...a, linkUrl: a.linkUrl || '', linkLabel: a.linkLabel || '' }); setMsg(''); }} className="rounded-lg bg-white/5 p-2 text-gray-300 hover:bg-white/10" aria-label="Modifier"><Edit className="h-4 w-4" /></button>
            <button type="button" onClick={() => remove(a.id)} className="rounded-lg bg-white/5 p-2 text-red-300 hover:bg-white/10" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
        {list.length === 0 && <li className="text-sm text-gray-500">Aucune annonce.</li>}
      </ul>
    </div>
  );
}

// ───────── Revenus et part du mois ─────────
function Revenue() {
  const [rev, setRev] = useState(null);
  const [form, setForm] = useState({ month: lastMonth(), source: 'SPONSOR', amount: '', note: '' });
  const [month, setMonth] = useState(lastMonth());
  const [percent, setPercent] = useState('20');
  const [override, setOverride] = useState('');
  const [calc, setCalc] = useState(null);
  const [msg, setMsg] = useState('');
  const loadRev = useCallback(() => api.get('/api/admin/revenue').then(({ data }) => setRev(data)).catch((e) => setMsg(errMsg(e))), []);
  const compute = useCallback(() => api.get('/api/admin/share', { params: { month, percent, revenue: override || undefined } })
    .then(({ data }) => setCalc(data)).catch((e) => setMsg(errMsg(e))), [month, percent, override]);
  useEffect(() => { loadRev(); }, [loadRev]);
  useEffect(() => { compute(); }, [compute]);
  if (!rev) return <p className="text-sm text-gray-500">Chargement…</p>;

  const add = async () => {
    setMsg('');
    try { await api.post('/api/admin/revenue', form); setForm((x) => ({ ...x, amount: '', note: '' })); loadRev(); compute(); } catch (e) { setMsg(errMsg(e)); }
  };
  const del = async (id) => { if (window.confirm('Supprimer cette ligne ?')) { await api.delete(`/api/admin/revenue/${id}`).catch(() => {}); loadRev(); compute(); } };
  const record = async () => {
    setMsg('');
    if (!window.confirm(`Enregistrer la répartition de ${month} ? Elle ne pourra plus être recalculée.`)) return;
    try { await api.post('/api/admin/share', { month, percent, revenue: calc.revenue }); setMsg('Répartition enregistrée.'); compute(); } catch (e) { setMsg(errMsg(e)); }
  };
  const paid = async (id) => {
    if (!window.confirm('Confirme que tu as bien envoyé cet argent au créateur.')) return;
    try { await api.put(`/api/admin/share/${id}/paid`); compute(); } catch (e) { setMsg(errMsg(e)); }
  };
  const total = (calc?.creators || []).reduce((s, c) => s + c.amount, 0);

  return (
    <div className="space-y-8">
      <section>
        <h2 className="font-bold text-white">1. Argent encaissé par le site</h2>
        <p className="text-xs text-gray-500">Note ici l’argent réellement reçu (sponsors, réseau de pub, mises en avant…). Rien n’est calculé tout seul.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="Mois"><input type="month" className={inputCls} value={form.month} onChange={(e) => setForm((x) => ({ ...x, month: e.target.value }))} /></Field>
          <Field label="Source"><select className={inputCls} value={form.source} onChange={(e) => setForm((x) => ({ ...x, source: e.target.value }))}>{Object.entries(rev.sources).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Montant (MRU)"><input className={`${inputCls} w-32`} inputMode="decimal" value={form.amount} onChange={(e) => setForm((x) => ({ ...x, amount: e.target.value.replace(/[^\d.,]/g, '') }))} /></Field>
          <Field label="Note"><input className={`${inputCls} w-48`} value={form.note} maxLength={200} onChange={(e) => setForm((x) => ({ ...x, note: e.target.value }))} /></Field>
          <button type="button" onClick={add} className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black">Ajouter</button>
        </div>
        <ul className="mt-3 space-y-1 text-sm">
          {rev.entries.slice(0, 12).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2">
              <span className="text-gray-300">{r.month} · {rev.sources[r.source] || r.source}{r.note ? ` · ${r.note}` : ''}</span>
              <span className="flex items-center gap-3"><b className="text-white">{r.amount} {r.currency}</b><button type="button" onClick={() => del(r.id)} className="text-red-300" aria-label="Supprimer"><X className="h-4 w-4" /></button></span>
            </li>
          ))}
          {rev.entries.length === 0 && <li className="text-gray-500">Aucun revenu noté.</li>}
        </ul>
      </section>

      <section>
        <h2 className="font-bold text-white">2. Calculer la part du mois</h2>
        <p className="text-xs text-gray-500">Seuls les créateurs qui atteignent les seuils du programme sont comptés. Leur part dépend de leurs écoutes du mois. Tu paies à la main ensuite.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="Mois"><input type="month" className={inputCls} value={month} onChange={(e) => setMonth(e.target.value || lastMonth())} /></Field>
          <Field label="% du revenu partagé"><input className={`${inputCls} w-24`} inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value.replace(/\D/g, '').slice(0, 3))} /></Field>
          <Field label="Revenu du mois (vide = somme notée)"><input className={`${inputCls} w-40`} inputMode="decimal" value={override} onChange={(e) => setOverride(e.target.value.replace(/[^\d.,]/g, ''))} placeholder={calc ? String(calc.recorded) : ''} /></Field>
        </div>
        {calc && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Revenu du mois" value={`${calc.revenue} MRU`} />
              <Stat label="Part à partager" value={`${calc.pool} MRU`} hint={`${calc.percent} %`} tone="text-amber-300" />
              <Stat label="Créateurs éligibles" value={calc.creators.length} hint={`${calc.considered} actifs ce mois`} />
              <Stat label="Écoutes comptées" value={calc.totalPlays} />
            </div>
            {!calc.program.enabled && <p className="mt-3 text-xs text-amber-300">Le programme créateurs est fermé : ouvre-le dans la Vue d’ensemble avant de payer.</p>}
            <ul className="mt-3 space-y-1 text-sm">
              {calc.creators.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2">
                  <span className="min-w-0 truncate text-gray-200">{c.name} <span className="text-xs text-gray-500">· {c.plays} écoutes · {c.followers} abonnés</span></span>
                  <b className="text-white">{c.amount} MRU</b>
                </li>
              ))}
              {calc.creators.length === 0 && <li className="text-gray-500">Aucun créateur éligible ce mois-ci.</li>}
            </ul>
            {calc.creators.length > 0 && <p className="mt-2 text-xs text-gray-500">Total réparti : {Math.round(total * 100) / 100} MRU.</p>}
            {calc.saved.length === 0 ? (
              <button type="button" disabled={!calc.creators.length || calc.revenue <= 0} onClick={record} className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black disabled:opacity-40"><TrendingUp className="h-4 w-4" /> Enregistrer cette répartition</button>
            ) : (
              <div className="mt-4">
                <p className="text-sm font-bold text-white">Répartition enregistrée</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {calc.saved.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2">
                      <span className="min-w-0 truncate text-gray-200">{s.name}</span>
                      <span className="flex items-center gap-3"><b className="text-white">{s.amount} {s.currency}</b>
                        {s.status === 'PAID' ? <Badge tone="green">Payée</Badge> : <button type="button" onClick={() => paid(s.id)} className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-black">Marquer payée</button>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
        <Msg m={msg} />
      </section>
    </div>
  );
}

export default function AdminMonetize() {
  const [tab, setTab] = useState('ads');
  return (
    <div>
      <PageTitle icon={Bell} title="Pubs, annonces et revenus">Les sponsors, les annonces du site et la part mensuelle des créateurs. Les versements restent faits à la main.</PageTitle>
      <Tabs items={[['ads', 'Pubs et sponsors'], ['news', 'Annonces'], ['money', 'Revenus et part du mois']]} value={tab} onChange={setTab} />
      {tab === 'ads' && <Ads />}
      {tab === 'news' && <Announcements />}
      {tab === 'money' && <Revenue />}
    </div>
  );
}
