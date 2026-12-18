import React, { useEffect, useRef, useState } from 'react';
import { Loader, ImagePlus } from 'lucide-react';
import api from '../../lib/api';
import { cropToSquare } from '../../lib/image';
import { setAssistantProfile, useAssistantProfile } from '../../lib/assistantProfile';
import Avatar from '../../components/assistant/Avatar';
import { Tabs, fmtDateTime } from './ui';

// Profil de l'assistant : nom et avatar, modifiables autant de fois que tu veux. Le changement est visible tout de suite.
const ProfileCard = () => {
  const current = useAssistantProfile();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(undefined); // undefined = pas touché
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const ref = useRef(null);
  useEffect(() => { setName((n) => n || current.name); }, [current.name]);
  const shown = avatar === undefined ? current.avatar : avatar;

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setMsg(null); setBusy(true);
    try {
      const blob = await cropToSquare(f, 512);
      const { data } = await api.post('/api/admin/assistant/avatar', blob, { headers: { 'Content-Type': 'image/jpeg' } });
      setAvatar(data.url);
    } catch (x) { setMsg({ ok: false, text: x.response?.data?.error || x.message || 'Envoi impossible' }); }
    setBusy(false);
  };
  const save = async () => {
    setMsg(null); setBusy(true);
    try {
      const { data } = await api.put('/api/admin/assistant/profile', { name, avatar: shown || null });
      setAssistantProfile({ name: data.name, custom: data.name !== 'Assistant DANBE MUSIC', avatar: data.avatar });
      setAvatar(undefined);
      setMsg({ ok: true, text: 'Profil enregistré. Il est visible tout de suite sur le site.' });
    } catch (x) { setMsg({ ok: false, text: x.response?.data?.error || 'Enregistrement impossible' }); }
    setBusy(false);
  };
  return (
    <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-4">
      <h2 className="font-bold text-white">Profil de l’assistant</h2>
      <p className="mb-3 text-sm text-gray-400">Son nom et son image, comme les gens les voient. Tu peux les changer autant de fois que tu veux : l’assistant connaît son nouveau nom tout de suite et l’utilise pour se présenter. Tant que tu n’as pas choisi de nom, il se présente simplement comme l’assistant de DANBE MUSIC.</p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <Avatar size={72} src={shown || null} />
          <Avatar size={32} src={shown || null} />
        </div>
        <div className="min-w-[14rem] flex-1 space-y-2">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Nom de l’assistant" className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none" />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50"><ImagePlus className="h-4 w-4" /> Changer l’image</button>
            {shown && <button type="button" disabled={busy} onClick={() => setAvatar(null)} className="rounded-full border border-white/20 px-4 py-2 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50">Remettre le robot</button>}
            <button type="button" disabled={busy || name.trim().length < 2} onClick={save} className="rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy ? '…' : 'Enregistrer'}</button>
          </div>
          <input ref={ref} type="file" accept="image/*" onChange={pick} className="hidden" />
        </div>
      </div>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.text}</p>}
    </section>
  );
};

// Résumé de l'assistant : ce que les gens demandent le plus (questions sans nom, nettoyées).
const AdminAssistant = () => {
  const [days, setDays] = useState('30');
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); api.get('/api/admin/assistant/stats', { params: { days } }).then(({ data }) => setD(data)).catch(() => setD(false)); }, [days]);
  const maxCat = Math.max(1, ...(d?.categories || []).map((c) => c.n));
  const maxDay = Math.max(1, ...(d?.perDay || []).map((c) => c.n));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-black text-white">Assistant IA</h1>
      <p className="mb-4 text-sm text-gray-400">Ce que les utilisateurs demandent le plus. Les questions sont enregistrées sans nom, sans e-mail ni numéro, et effacées après 90 jours.</p>
      <ProfileCard />
      <Tabs items={[['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours']]} value={days} onChange={setDays} />
      {d === null && <Loader className="h-6 w-6 animate-spin text-amber-400" />}
      {d === false && <p className="text-sm text-red-300">Impossible de charger les statistiques.</p>}
      {d && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[[d.questions, 'Questions'], [d.users, 'Personnes'], [`${(d.avgMs / 1000).toFixed(1)} s`, 'Temps moyen'], [`${d.up} 👍 · ${d.down} 👎`, 'Avis']].map(([n, l]) => (
              <div key={l} className="rounded-2xl border border-white/10 bg-white/5 p-4"><p className="text-xl font-black text-white">{n}</p><p className="text-xs text-gray-400">{l}</p></div>
            ))}
          </div>

          <section className="mb-6">
            <h2 className="mb-2 font-bold text-white">Sujets les plus demandés</h2>
            {d.categories.length === 0 ? <p className="text-sm text-gray-500">Pas encore de questions.</p> : (
              <ul className="space-y-2">
                {d.categories.map((c) => (
                  <li key={c.category}>
                    <div className="flex justify-between text-sm text-gray-300"><span>{c.category}</span><span>{c.n}{c.down ? ` · ${c.down} 👎` : ''}</span></div>
                    <div className="mt-1 h-2 rounded-full bg-white/10"><div className="h-2 rounded-full bg-amber-500" style={{ width: `${(c.n / maxCat) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {d.words.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 font-bold text-white">Mots qui reviennent</h2>
              <div className="flex flex-wrap gap-2">{d.words.map((w) => <span key={w.word} className="rounded-full bg-white/10 px-3 py-1 text-sm text-gray-200">{w.word} <b className="text-amber-300">{w.n}</b></span>)}</div>
            </section>
          )}

          {d.perDay.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 font-bold text-white">Par jour</h2>
              <div className="flex h-24 items-end gap-1">
                {d.perDay.map((p) => <div key={p.day} title={`${p.day} : ${p.n}`} className="min-w-[4px] flex-1 rounded-t bg-amber-500/80" style={{ height: `${Math.max(6, (p.n / maxDay) * 100)}%` }} />)}
              </div>
            </section>
          )}

          {d.disliked.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 font-bold text-white">Réponses jugées à améliorer 👎</h2>
              <ul className="space-y-1.5 text-sm text-gray-300">{d.disliked.map((r) => <li key={r.id} className="rounded-xl bg-red-500/10 p-2.5">{r.question} <span className="text-xs text-gray-500">· {r.category}</span></li>)}</ul>
            </section>
          )}

          <section>
            <h2 className="mb-2 font-bold text-white">Dernières questions</h2>
            <ul className="space-y-1.5 text-sm text-gray-300">
              {d.recent.map((r) => <li key={r.id} className="rounded-xl bg-white/[0.04] p-2.5">{r.question}<span className="block text-xs text-gray-500">{r.category} · {r.role || '—'} · {fmtDateTime(r.createdAt)}</span></li>)}
            </ul>
          </section>
        </>
      )}
    </div>
  );
};

export default AdminAssistant;
