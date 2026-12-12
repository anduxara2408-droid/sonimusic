import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import useSeo from '../../lib/useSeo';
import { useAuth } from '../../context/AuthContext';

const field = 'w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none';
const lab = 'mb-1 block text-xs font-semibold text-gray-400';

const KINDS = {
  post: { label: 'Texte de promotion', hint: 'Deux textes prêts à publier pour annoncer ta sortie.' },
  bio: { label: 'Biographie', hint: 'Une présentation courte et une complète.' },
  ideas: { label: 'Idées', hint: 'Titres, accroches de pochette et hashtags.' },
  writing: { label: 'Aide à l’écriture', hint: 'Des pistes de rimes et d’images. Le texte final reste le tien.' },
};

const Field = ({ id, label, value, onChange, area, ...rest }) => (
  <div>
    <label className={lab} htmlFor={id}>{label}</label>
    {area ? <textarea id={id} rows={3} className={field} value={value} onChange={onChange} {...rest} /> : <input id={id} className={field} value={value} onChange={onChange} {...rest} />}
  </div>
);

// Rédacteur pour artistes : l'IA propose, l'artiste relit et corrige avant de publier.
const Writer = () => {
  useSeo('Rédacteur pour artistes', 'Biographie, texte de promotion, idées de titres : un coup de main pour écrire.');
  const { user } = useAuth();
  const [kind, setKind] = useState('post');
  const [f, setF] = useState({ name: user?.artistName || user?.name || '', network: 'WhatsApp', language: 'français' });
  const [out, setOut] = useState('');
  const [left, setLeft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const run = async () => {
    setBusy(true); setErr(''); setOut('');
    try {
      const { data } = await api.post('/api/assistant/write', { kind, fields: f });
      setOut(data.text); setLeft(data.left);
    } catch (e) { setErr(e.response?.data?.error || 'Une erreur est survenue. Réessaie dans un instant.'); }
    setBusy(false);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(out); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignoré */ } };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <Link to="/outils" className="text-sm text-gray-400 hover:text-white">← Outils et intégrations</Link>
      <h1 className="mt-2 text-2xl font-black text-white">Rédacteur pour artistes</h1>
      <p className="mt-1 text-sm text-gray-400">Décris ce que tu veux, l’IA écrit une première version. Relis-la toujours et corrige-la avant de la publier.</p>

      <div className="mt-4 flex flex-wrap gap-2">
        {Object.entries(KINDS).map(([k, v]) => (
          <button key={k} type="button" onClick={() => { setKind(k); setOut(''); setErr(''); }}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${kind === k ? 'bg-white text-black' : 'bg-white/10 text-gray-200 hover:bg-white/15'}`}>{v.label}</button>
        ))}
      </div>
      <p className="mt-2 text-xs text-gray-500">{KINDS[kind].hint}</p>

      <div className="mt-4 space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        {kind === 'post' && (
          <>
            <div>
              <label className={lab} htmlFor="w-net">Où vas-tu publier ?</label>
              <select id="w-net" className={field} value={f.network} onChange={set('network')}>{['WhatsApp', 'Facebook', 'Instagram', 'TikTok'].map((n) => <option key={n}>{n}</option>)}</select>
            </div>
            <Field id="w-name" label="Nom d’artiste" value={f.name || ''} onChange={set('name')} maxLength={80} />
            <Field id="w-title" label="Titre de la sortie" value={f.title || ''} onChange={set('title')} maxLength={100} />
            <Field id="w-date" label="Date ou moment" value={f.date || ''} onChange={set('date')} maxLength={60} placeholder="Vendredi 20 décembre" />
            <Field id="w-mood" label="Ambiance du titre" value={f.mood || ''} onChange={set('mood')} maxLength={200} placeholder="Rap engagé, mélodie douce, fête…" />
            <Field id="w-link" label="Lien (facultatif)" value={f.link || ''} onChange={set('link')} maxLength={120} placeholder="sonimusic.online/song/12" autoCapitalize="none" />
          </>
        )}
        {kind === 'bio' && (
          <>
            <Field id="w-name" label="Nom d’artiste" value={f.name || ''} onChange={set('name')} maxLength={80} />
            <Field id="w-genre" label="Style" value={f.genre || ''} onChange={set('genre')} maxLength={200} placeholder="Rap, hip-hop soninké…" />
            <Field id="w-city" label="Ville et pays" value={f.city || ''} onChange={set('city')} maxLength={200} placeholder="Nouakchott, Mauritanie" />
            <Field id="w-story" area label="Ton parcours, tes inspirations" value={f.story || ''} onChange={set('story')} maxLength={500} placeholder="Depuis quand tu fais de la musique, ce qui t’inspire, ce que tu as déjà fait…" />
          </>
        )}
        {kind === 'ideas' && (
          <>
            <Field id="w-genre" label="Style" value={f.genre || ''} onChange={set('genre')} maxLength={200} placeholder="Rap, afrobeats…" />
            <Field id="w-theme" area label="Thème ou message" value={f.theme || ''} onChange={set('theme')} maxLength={300} placeholder="De quoi parle ton prochain titre ?" />
          </>
        )}
        {kind === 'writing' && (
          <>
            <div>
              <label className={lab} htmlFor="w-lang">Langue</label>
              <select id="w-lang" className={field} value={f.language} onChange={set('language')}>{['français', 'anglais', 'arabe', 'soninké (qualité limitée)'].map((n) => <option key={n}>{n}</option>)}</select>
            </div>
            <Field id="w-theme" area label="Thème" value={f.theme || ''} onChange={set('theme')} maxLength={300} placeholder="Ce que tu veux dire dans ton texte" />
            <Field id="w-mood" label="Ambiance" value={f.mood || ''} onChange={set('mood')} maxLength={120} placeholder="Sombre, joyeuse, nostalgique…" />
            <Field id="w-ask" label="Ce que tu cherches" value={f.ask || ''} onChange={set('ask')} maxLength={300} placeholder="Des rimes en « -ation », des punchlines…" />
          </>
        )}
        <button type="button" onClick={run} disabled={busy} className="rounded-full bg-amber-500 px-6 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy ? 'Écriture en cours…' : 'Écrire'}</button>
        {left !== null && <span className="ml-3 text-xs text-gray-500">Il te reste {left} demande{left > 1 ? 's' : ''} aujourd’hui.</span>}
      </div>

      {err && <p className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{err}</p>}
      {out && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-gray-100">{out}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={copy} className="rounded-full bg-white px-4 py-2 text-sm font-bold text-black">{copied ? 'Copié !' : 'Copier'}</button>
            <button type="button" onClick={run} disabled={busy} className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-50">Réécrire</button>
          </div>
          <p className="mt-3 text-xs text-gray-500">Texte généré par une IA : vérifie les faits et l’orthographe avant de publier.</p>
        </div>
      )}
    </div>
  );
};

export default Writer;
