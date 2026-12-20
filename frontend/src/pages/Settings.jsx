import { passwordProblem } from '../lib/password';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, Bell, Check, EyeOff, Image, Mail, Save, Settings as SettingsIcon, Share2, Shield, Sparkles, Trash2, User, MessageCircle,
} from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import PasswordInput from '../components/PasswordInput';
import { cropToSquare } from '../lib/image';
import { SOCIAL_NETWORKS, STREAMING_PLATFORMS } from '../lib/socials';
import SocialIcon from '../components/social/SocialIcon';
import SecurityPanel from '../components/security/SecurityPanel';
import ChatSettings from '../components/chat/ChatSettings';
import PhoneField from '../components/PhoneField';
import { PHONE_COUNTRIES } from '../lib/phoneCountries';
import { COUNTRY_SUGGESTIONS } from '../lib/themes';

const input = 'w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500';
const label = 'mb-1 block text-sm font-medium text-gray-300';
const card = 'rounded-3xl border border-white/10 bg-[#121212] p-5 sm:p-7';

const Notice = ({ kind = 'ok', children }) => (
  <div className={`rounded-xl p-3 text-sm ${kind === 'ok' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-red-300'}`}>{children}</div>
);

const SaveBar = ({ busy, msg }) => (
  <div className="flex flex-wrap items-center gap-3 pt-2">
    <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">
      <Save className="h-4 w-4" /> {busy ? 'Enregistrement…' : 'Enregistrer'}
    </button>
    {msg && <span className={`text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.text}</span>}
  </div>
);

// ---------------- Profil ----------------
const ProfileTab = ({ data, onSaved }) => {
  const { refreshUser } = useAuth();
  const u = data.user;
  const creator = ['ARTIST', 'LABEL', 'ADMIN'].includes(u.role);
  const [f, setF] = useState({ name: u.name || '', artistName: u.artistName || '', bio: u.bio || '', country: u.country || '', city: u.city || '' });
  const [pic, setPic] = useState(u.profilePic || '');
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [msg, setMsg] = useState(null);
  const fileRef = useRef(null);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setMsg({ ok: false, text: 'Choisis une image JPG, PNG ou WebP.' }); return; }
    if (file.size > 15 * 1024 * 1024) { setMsg({ ok: false, text: 'Image trop lourde (15 Mo maximum).' }); return; }
    setUp(true);
    setMsg(null);
    try {
      const blob = await cropToSquare(file);
      const { data: r } = await api.post('/api/users/avatar', blob, { headers: { 'Content-Type': 'image/jpeg' } });
      setPic(r.profilePic);
      await refreshUser();
      setMsg({ ok: true, text: 'Photo mise à jour.' });
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || err.message || 'Envoi impossible.' });
    } finally {
      setUp(false);
    }
  };

  const removePic = async () => {
    if (!window.confirm('Supprimer ta photo de profil ?')) return;
    await api.delete('/api/users/avatar').catch(() => {});
    setPic('');
    refreshUser();
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const body = { ...f };
      if (!creator) delete body.artistName;
      const { data: r } = await api.put('/api/users/profile', body);
      onSaved(r.user);
      await refreshUser();
      setMsg({ ok: true, text: 'Profil enregistré.' });
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Enregistrement impossible.' });
    } finally {
      setBusy(false);
    }
  };

  const display = f.artistName || f.name;
  return (
    <form onSubmit={submit} className={`${card} space-y-5`}>
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div className="relative">
          <Avatar key={pic} src={pic} name={display} size={104} className="ring-4 ring-amber-500/30" />
          {up && <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60"><div className="h-8 w-8 animate-spin rounded-full border-t-2 border-amber-400" /></div>}
        </div>
        <div className="text-center sm:text-left">
          <p className="font-semibold text-white">Photo de profil</p>
          <p className="text-xs text-gray-400">JPG, PNG ou WebP, recadrée en carré automatiquement.</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
            <button type="button" disabled={up} onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15"><Image className="h-4 w-4" /> {pic ? 'Changer' : 'Ajouter une photo'}</button>
            {pic && <button type="button" onClick={removePic} className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm text-gray-400 hover:text-red-300"><Trash2 className="h-4 w-4" /> Retirer</button>}
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} className="hidden" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {creator && (
          <div className="sm:col-span-2">
            <label className={label} htmlFor="s-artist">{u.role === 'LABEL' ? 'Nom du label' : 'Nom d’artiste (affiché partout)'}</label>
            <input id="s-artist" className={input} value={f.artistName} onChange={set('artistName')} minLength={2} maxLength={100} required />
          </div>
        )}
        <div>
          <label className={label} htmlFor="s-name">{creator ? (u.role === 'LABEL' ? 'Nom du responsable' : 'Nom complet') : 'Nom affiché'}</label>
          <input id="s-name" className={input} value={f.name} onChange={set('name')} minLength={2} maxLength={100} required />
        </div>
        <div>
          <label className={label} htmlFor="s-country">Pays</label>
          <input id="s-country" className={input} value={f.country} onChange={set('country')} maxLength={100} placeholder="Mauritanie" list="s-country-list" autoComplete="country-name" />
          <datalist id="s-country-list">{COUNTRY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        {(u.role === 'ARTIST' || u.role === 'BEATMAKER') && (
          <div className="sm:col-span-2">
            <p className={label}>Communauté</p>
            <p className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-gray-300">{u.community || 'Non indiquée'}</p>
            <p className="mt-1 text-xs text-gray-500">Elle se choisit une seule fois, à la création du compte. Pour la changer, écris au <Link to="/contact?type=compte" className="text-amber-400 underline">service client</Link>.</p>
          </div>
        )}
        <div>
          <label className={label} htmlFor="s-city">Ville</label>
          <input id="s-city" className={input} value={f.city} onChange={set('city')} maxLength={100} placeholder="Nouakchott, Sélibaby…" />
        </div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="s-bio">{u.role === 'LABEL' ? 'Présentation du label' : 'Bio'}</label>
          <textarea id="s-bio" rows={4} className={`${input} resize-y`} value={f.bio} onChange={set('bio')} maxLength={1500}
            placeholder={creator ? 'Ton parcours, ton style, tes projets…' : 'Quelques mots sur toi et la musique que tu aimes'} />
          <p className="mt-1 text-right text-xs text-gray-500">{f.bio.length} / 1500</p>
        </div>
      </div>
      <SaveBar busy={busy} msg={msg} />
    </form>
  );
};

// ---------------- Contact et réseaux ----------------
const SocialTab = ({ data, onSaved }) => {
  const u = data.user;
  const ALL_LINKS = [...SOCIAL_NETWORKS, ...STREAMING_PLATFORMS];
  const [socials, setSocials] = useState(() => Object.fromEntries(ALL_LINKS.map((n) => [n.key, u.socials?.[n.key] || ''])));
  const [whatsapp, setWhatsapp] = useState(u.whatsapp || '');
  const [whatsappPublic, setWhatsappPublic] = useState(Boolean(u.whatsappPublic));
  const [website, setWebsite] = useState(u.website || '');
  const [contactEmail, setContactEmail] = useState(u.contactEmail || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { data: r } = await api.put('/api/users/profile', { socials, whatsapp, whatsappPublic, website, contactEmail });
      onSaved(r.user);
      setSocials(Object.fromEntries(ALL_LINKS.map((n) => [n.key, r.user.socials?.[n.key] || ''])));
      setWhatsapp(r.user.whatsapp || '');
      setContactEmail(r.user.contactEmail || '');
      setMsg({ ok: true, text: 'Enregistré.' });
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Enregistrement impossible.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={`${card} space-y-6`}>
      <div>
        <h3 className="font-bold text-white">WhatsApp</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <input className={input} inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+222 XX XX XX XX" maxLength={20} />
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-300">
            <input type="checkbox" checked={whatsappPublic} onChange={(e) => setWhatsappPublic(e.target.checked)} className="h-4 w-4 accent-amber-500" />
            Afficher sur mon profil
          </label>
        </div>
        <p className="mt-1 text-xs text-gray-500">S’il n’est pas affiché, ton numéro reste privé et sert uniquement à l’équipe DANBE MUSIC (paiements, sécurité).</p>
      </div>
      <div>
        <label className={label} htmlFor="s-mail">E-mail de contact (public)</label>
        <input id="s-mail" type="email" className={input} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="contact@monsite.com" maxLength={120} />
        <p className="mt-1 text-xs text-gray-500">Affiché sur ton profil pour que les gens puissent t’écrire. Ce n’est pas l’adresse de connexion : laisse vide pour ne rien montrer.</p>
      </div>
      <div>
        <label className={label} htmlFor="s-web">Site web</label>
        <input id="s-web" className={input} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://…" maxLength={200} />
      </div>
      <div>
        <h3 className="font-bold text-white">Réseaux sociaux</h3>
        <p className="text-xs text-gray-500">Colle le lien de ta page ou ton identifiant. Ils s’affichent sur ton profil, cliquables.</p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SOCIAL_NETWORKS.map((n) => (
            <div key={n.key} className="flex items-center gap-3">
              <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-white ${n.color}`}><SocialIcon name={n.key} className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <label className="sr-only" htmlFor={`so-${n.key}`}>{n.label}</label>
                <input id={`so-${n.key}`} className={input} value={socials[n.key]} placeholder={`${n.label} : ${n.placeholder}`} maxLength={200}
                  onChange={(e) => setSocials((s) => ({ ...s, [n.key]: e.target.value }))} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <h3 className="font-bold text-white">Écouter ailleurs</h3>
        <p className="text-xs text-gray-500">Si tes titres sont aussi sur ces plateformes, ajoute le lien. Il apparaît en petit bouton sur ton profil.</p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {STREAMING_PLATFORMS.map((n) => (
            <div key={n.key} className="flex items-center gap-3">
              <span className={`h-3 w-3 flex-shrink-0 rounded-full ${n.dot}`} />
              <div className="min-w-0 flex-1">
                <label className="sr-only" htmlFor={`so-${n.key}`}>{n.label}</label>
                <input id={`so-${n.key}`} className={input} value={socials[n.key]} placeholder={`${n.label} : ${n.placeholder}`} maxLength={200}
                  onChange={(e) => setSocials((s) => ({ ...s, [n.key]: e.target.value }))} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <SaveBar busy={busy} msg={msg} />
    </form>
  );
};

// ---------------- Titres épinglés ----------------
const PinsTab = ({ data, onSaved }) => {
  const [pins, setPins] = useState(data.user.pinnedSongIds || []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const toggle = (id) => setPins((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]));
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const { data: r } = await api.put('/api/account/pins', { songIds: pins });
      onSaved({ ...data.user, pinnedSongIds: r.pinnedSongIds });
      setMsg({ ok: true, text: 'Titres épinglés enregistrés.' });
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Enregistrement impossible.' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`${card} space-y-4`}>
      <div>
        <h3 className="font-bold text-white">Épingle jusqu’à 3 titres</h3>
        <p className="text-sm text-gray-400">Ils apparaissent tout en haut de ton profil, dans l’ordre choisi. {pins.length}/3 sélectionné{pins.length > 1 ? 's' : ''}.</p>
      </div>
      {data.mySongs.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-sm text-gray-400">Aucun titre en ligne pour l’instant. <Link to="/studio/publish" className="text-amber-400 hover:underline">Publier un titre</Link></p>
      ) : (
        <div className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
          {data.mySongs.map((s) => {
            const idx = pins.indexOf(s.id);
            const on = idx >= 0;
            return (
              <button key={s.id} type="button" onClick={() => toggle(s.id)} disabled={!on && pins.length >= 3}
                className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition ${on ? 'bg-amber-500/15 ring-1 ring-amber-500/50' : 'hover:bg-white/5 disabled:opacity-40'}`}>
                <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${on ? 'bg-amber-500 text-black' : 'bg-white/10 text-gray-400'}`}>{on ? idx + 1 : <Sparkles className="h-3.5 w-3.5" />}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-white">{s.title}</span>
                <span className="text-xs text-gray-500">{Number(s.plays || 0).toLocaleString('fr-FR')} écoutes</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50"><Save className="h-4 w-4" /> Enregistrer</button>
        {msg && <span className={`text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.text}</span>}
      </div>
    </div>
  );
};

// ---------------- Numéro de téléphone (facultatif) ----------------
const PhoneCard = ({ data, onSaved }) => {
  const u = data.user;
  const start = () => {
    const c = PHONE_COUNTRIES.find((x) => x.code === u.phoneCountry);
    const national = u.phone && c && c.code !== 'OTHER' && u.phone.startsWith(c.dial) ? u.phone.slice(c.dial.length) : (u.phone || '');
    return { phoneCountry: c ? c.code : 'MR', phone: national, phoneContactOk: Boolean(u.phoneContactOk) };
  };
  const [v, setV] = useState(start);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const save = async (value) => {
    setBusy(true); setMsg(null);
    try {
      const { data: r } = await api.put('/api/account/phone', value);
      onSaved({ ...u, phone: r.phone, phoneCountry: r.phoneCountry, phoneContactOk: r.phoneContactOk });
      setMsg({ ok: true, text: r.phone ? 'Numéro enregistré.' : 'Numéro supprimé.' });
    } catch (e) { setMsg({ ok: false, text: e.response?.data?.error || 'Enregistrement impossible.' }); }
    setBusy(false);
  };
  return (
    <div className={`${card} space-y-3`}>
      <h3 className="font-bold text-white">Numéro de téléphone</h3>
      <p className="text-sm text-gray-400">Facultatif. Il sert seulement à te contacter à propos de DANBE MUSIC si tu l’as accepté.</p>
      <PhoneField value={v} onChange={setV} inputClass={input} />
      <div className="flex gap-2">
        <button disabled={busy} onClick={() => save(v)} className="rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy ? '…' : 'Enregistrer'}</button>
        {u.phone && <button disabled={busy} onClick={() => { setV({ phoneCountry: v.phoneCountry, phone: '', phoneContactOk: false }); save({ phone: '' }); }} className="rounded-full border border-white/20 px-4 py-2 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50">Supprimer mon numéro</button>}
      </div>
      {msg && <Notice kind={msg.ok ? 'ok' : 'err'}>{msg.text}</Notice>}
    </div>
  );
};

// ---------------- Notifications ----------------
const NotifTab = ({ data, onSaved }) => {
  const [news, setNews] = useState(Boolean(data.user.emailNews));
  const [msg, setMsg] = useState(null);
  const toggle = async () => {
    const v = !news;
    setNews(v);
    try {
      await api.put('/api/account/preferences', { emailNews: v });
      onSaved({ ...data.user, emailNews: v });
      setMsg({ ok: true, text: 'Préférence enregistrée.' });
    } catch {
      setNews(!v);
      setMsg({ ok: false, text: 'Enregistrement impossible.' });
    }
  };
  return (
    <div className="space-y-4">
    <div className={`${card} space-y-4`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-bold text-white">Nouveautés par e-mail</h3>
          <p className="text-sm text-gray-400">Un e-mail par semaine au maximum avec les nouvelles sorties, seulement quand il y en a.</p>
        </div>
        <button type="button" role="switch" aria-checked={news} onClick={toggle} className={`relative h-7 w-12 flex-shrink-0 rounded-full transition ${news ? 'bg-amber-500' : 'bg-white/15'}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${news ? 'left-6' : 'left-1'}`} />
        </button>
      </div>
      <p className="text-xs text-gray-500">Les e-mails importants (sécurité, achats, validation de tes sorties, compte) sont toujours envoyés.</p>
      {msg && <Notice kind={msg.ok ? 'ok' : 'err'}>{msg.text}</Notice>}
    </div>
    <PhoneCard data={data} onSaved={onSaved} />
    </div>
  );
};

// ---------------- Identifiant (@nom) ----------------
const HandleCard = ({ data, onSaved }) => {
  const u = data.user;
  const [h, setH] = useState(u.handle || '');
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const clean = h.trim().toLowerCase().replace(/^@/, '');
  const nextChange = u.handleChangedAt ? new Date(new Date(u.handleChangedAt).getTime() + 30 * 86400000) : null;
  const locked = nextChange && nextChange > new Date();
  useEffect(() => {
    if (!clean || clean === u.handle) { setCheck(null); return undefined; }
    const t = setTimeout(() => {
      api.get('/api/identity/handle-check', { params: { handle: clean, me: u.id } }).then(({ data: d }) => setCheck(d)).catch(() => setCheck(null));
    }, 350);
    return () => clearTimeout(t);
  }, [clean, u.handle, u.id]);
  const save = async (e) => {
    e.preventDefault();
    if (!window.confirm(`Ton identifiant deviendra @${clean}. Tu ne pourras plus le changer pendant 30 jours. Continuer ?`)) return;
    setBusy(true); setMsg(null);
    try {
      const { data: r } = await api.put('/api/me/handle', { handle: clean });
      onSaved({ handle: r.handle, handleChangedAt: new Date().toISOString() });
      setMsg({ ok: true, text: 'Identifiant enregistré.' });
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Enregistrement impossible.' });
    } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className={`${card} mb-6 space-y-3`}>
      <div>
        <h3 className="font-bold text-white">Identifiant</h3>
        <p className="text-xs text-gray-500">Ton nom unique sur DANBE MUSIC : on peut te retrouver avec @{u.handle || 'identifiant'} dans la recherche.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-gray-500">@</span>
          <input className={`${input} pl-8`} value={h} onChange={(e) => setH(e.target.value.replace(/\s/g, ''))} maxLength={25} disabled={locked} aria-label="Identifiant" />
        </div>
        <button type="submit" disabled={busy || locked || !clean || clean === u.handle || check?.available === false}
          className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-40">Changer</button>
      </div>
      {locked && <p className="text-xs text-gray-400">Prochain changement possible le {nextChange.toLocaleDateString('fr-FR')}.</p>}
      {!locked && check && <p className={`text-xs ${check.available ? 'text-emerald-400' : 'text-red-300'}`}>{check.available ? 'Disponible.' : check.reason || 'Déjà pris.'}</p>}
      {msg && <Notice kind={msg.ok ? 'ok' : 'err'}>{msg.text}</Notice>}
    </form>
  );
};

// ---------------- Confidentialité ----------------
const PrivacyTab = ({ data, onSaved }) => {
  const [hide, setHide] = useState(Boolean(data.user.hideFollowing));
  const [msg, setMsg] = useState(null);
  const toggle = async () => {
    const v = !hide;
    setHide(v);
    try {
      await api.put('/api/me/privacy', { hideFollowing: v });
      onSaved({ hideFollowing: v });
      setMsg({ ok: true, text: v ? 'Ta liste d’abonnements est masquée.' : 'Ta liste d’abonnements est visible.' });
    } catch {
      setHide(!v);
      setMsg({ ok: false, text: 'Enregistrement impossible.' });
    }
  };
  return (
    <div className={`${card} space-y-4`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-white"><EyeOff className="h-4 w-4 text-amber-400" /> Masquer mes abonnements</h3>
          <p className="text-sm text-gray-400">Les autres verront « Masqué » à la place du nombre et de la liste des comptes que tu suis. Tes abonnés restent visibles.</p>
        </div>
        <button type="button" role="switch" aria-checked={hide} onClick={toggle} className={`relative h-7 w-12 flex-shrink-0 rounded-full transition ${hide ? 'bg-amber-500' : 'bg-white/15'}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${hide ? 'left-6' : 'left-1'}`} />
        </button>
      </div>
      <p className="text-xs text-gray-500">Ton numéro WhatsApp n’apparaît que si tu as choisi de l’afficher (onglet Contact et réseaux). Tu peux aussi retirer quelqu’un de tes abonnés depuis la liste de tes abonnés, sur ton profil.</p>
      {msg && <Notice kind={msg.ok ? 'ok' : 'err'}>{msg.text}</Notice>}
    </div>
  );
};

// ---------------- Sécurité ----------------
const SecurityTab = ({ data }) => {
  const { setSessionToken } = useAuth();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [em, setEm] = useState({ newEmail: '', password: '' });
  const [pwMsg, setPwMsg] = useState(null);
  const [emMsg, setEmMsg] = useState(null);
  const [busy, setBusy] = useState('');
  const [hasPw, setHasPw] = useState(data.user.hasPassword !== false);

  const changePw = async (e) => {
    e.preventDefault();
    setPwMsg(null);
    if (pw.newPassword !== pw.confirm) { setPwMsg({ ok: false, text: 'Les deux nouveaux mots de passe ne correspondent pas.' }); return; }
    const weak = passwordProblem(pw.newPassword);
    if (weak) { setPwMsg({ ok: false, text: weak }); return; }
    setBusy('pw');
    try {
      const { data: r } = await api.post('/api/account/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      if (r.token) setSessionToken(r.token);
      setHasPw(true);
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      setPwMsg({ ok: true, text: 'Mot de passe enregistré. Tes autres appareils ont été déconnectés.' });
    } catch (err) {
      setPwMsg({ ok: false, text: err.response?.data?.error || 'Modification impossible.' });
    } finally {
      setBusy('');
    }
  };

  const changeEmail = async (e) => {
    e.preventDefault();
    setEmMsg(null);
    setBusy('em');
    try {
      const { data: r } = await api.post('/api/account/email', em);
      setEm({ newEmail: '', password: '' });
      setEmMsg({ ok: true, text: r.message });
    } catch (err) {
      setEmMsg({ ok: false, text: err.response?.data?.error || 'Demande impossible.' });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={changeEmail} className={`${card} space-y-4`}>
        <div>
          <h3 className="flex items-center gap-2 font-bold text-white"><Mail className="h-5 w-5 text-amber-400" /> Adresse e-mail</h3>
          <p className="break-words text-sm text-gray-400">Adresse actuelle : <b className="text-gray-200">{data.user.email}</b></p>
          {data.user.pendingEmail && <p className="mt-1 text-xs text-amber-300">En attente de confirmation : {data.user.pendingEmail}</p>}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input type="email" required className={input} placeholder="Nouvelle adresse e-mail" value={em.newEmail} onChange={(e) => setEm((s) => ({ ...s, newEmail: e.target.value }))} />
          {hasPw ? <PasswordInput required className={input} placeholder="Mot de passe actuel" autoComplete="current-password" value={em.password} onChange={(e) => setEm((s) => ({ ...s, password: e.target.value }))} /> : <p className="self-center text-xs text-gray-500">Aucun mot de passe demandé : ton compte vient de Google ou Facebook.</p>}
        </div>
        <p className="text-xs text-gray-500">Un lien de confirmation est envoyé à la nouvelle adresse, et ton adresse actuelle est prévenue.</p>
        {emMsg && <Notice kind={emMsg.ok ? 'ok' : 'err'}>{emMsg.text}</Notice>}
        <button type="submit" disabled={busy === 'em'} className="rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-50">Changer d’adresse</button>
      </form>

      <form onSubmit={changePw} className={`${card} space-y-4`}>
        <h3 className="flex items-center gap-2 font-bold text-white"><Shield className="h-5 w-5 text-amber-400" /> {!hasPw ? 'Créer un mot de passe' : 'Mot de passe'}</h3>
        {!hasPw ? (
          <p className="text-sm text-gray-400">Ton compte a été créé avec Google ou Facebook, il n’a pas encore de mot de passe. Choisis-en un pour pouvoir aussi te connecter avec ton e-mail.</p>
        ) : (
          <PasswordInput required className={input} placeholder="Mot de passe actuel" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw((s) => ({ ...s, currentPassword: e.target.value }))} />
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <PasswordInput required minLength={10} maxLength={72} className={input} placeholder="Nouveau mot de passe (10 caractères min.)" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw((s) => ({ ...s, newPassword: e.target.value }))} />
          <PasswordInput required className={input} placeholder="Confirmer le nouveau mot de passe" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((s) => ({ ...s, confirm: e.target.value }))} />
        </div>
        {pwMsg && <Notice kind={pwMsg.ok ? 'ok' : 'err'}>{pwMsg.text}</Notice>}
        <button type="submit" disabled={busy === 'pw'} className="rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-50">{!hasPw ? 'Créer le mot de passe' : 'Modifier le mot de passe'}</button>
        {hasPw && <p className="text-xs text-gray-500">Mot de passe actuel oublié ou compte créé avec Google ? Utilise <a href="/forgot-password" className="text-amber-400 underline">Mot de passe oublié</a>.</p>}
      </form>

      <SecurityPanel />
    </div>
  );
};

// ---------------- Fermeture du compte ----------------
const CloseTab = ({ data }) => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [mode, setMode] = useState('deactivate');
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const isAdmin = data.user.role === 'ADMIN';

  const advice = {
    pause: 'Bonne idée de souffler un peu. Plutôt que de supprimer, désactive ton compte : il sera masqué et tu le retrouveras intact en te reconnectant.',
    notifications: 'Tu peux couper les e-mails de nouveautés dans l’onglet Notifications, sans fermer ton compte.',
    privacy: 'Tu peux retirer ta photo, masquer ton WhatsApp et effacer ta bio dans ton profil. Nous ne vendons jamais tes données.',
    bugs: 'Dis-nous ce qui ne marche pas via le service client : nous corrigeons vite.',
  }[reason];

  const submit = async () => {
    setErr('');
    setBusy(true);
    try {
      await api.post('/api/account/close', { mode, reason, details, password });
      logout();
      navigate('/', { replace: true, state: { closed: mode } });
    } catch (e) {
      setErr(e.response?.data?.error || 'Impossible de fermer le compte.');
    } finally {
      setBusy(false);
    }
  };

  if (isAdmin) return <div className={card}><p className="text-sm text-gray-300">Un compte administrateur ne peut pas être fermé depuis le site.</p></div>;

  return (
    <div className={`${card} space-y-5`}>
      <div className="flex items-center gap-2 text-xs font-semibold text-gray-500">
        {[1, 2, 3].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${step >= n ? 'bg-red-500' : 'bg-white/10'}`} />)}
      </div>

      {step === 1 && (
        <>
          <div>
            <h3 className="font-bold text-white">Pourquoi veux-tu partir ?</h3>
            <p className="text-sm text-gray-400">Ta réponse nous aide à améliorer DANBE MUSIC.</p>
          </div>
          <div className="space-y-2">
            {Object.entries(data.closeReasons).map(([k, v]) => (
              <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${reason === k ? 'border-red-500/60 bg-red-500/10 text-white' : 'border-white/10 text-gray-300 hover:border-white/25'}`}>
                <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} className="accent-red-500" /> {v}
              </label>
            ))}
          </div>
          <textarea rows={3} maxLength={1000} className={`${input} resize-none`} placeholder="Tu veux en dire plus ? (facultatif)" value={details} onChange={(e) => setDetails(e.target.value)} />
          {advice && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100">{advice}</div>}
          <button type="button" disabled={!reason} onClick={() => setStep(2)} className="rounded-full bg-white/10 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-40">Continuer</button>
        </>
      )}

      {step === 2 && (
        <>
          <h3 className="font-bold text-white">Que veux-tu faire ?</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button type="button" onClick={() => setMode('deactivate')} className={`rounded-2xl border p-4 text-left ${mode === 'deactivate' ? 'border-amber-500 bg-amber-500/10' : 'border-white/10 hover:border-white/25'}`}>
              <p className="font-bold text-white">Désactiver temporairement</p>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-gray-300">
                <li>Ton profil et tes titres sont masqués</li>
                <li>Rien n’est effacé</li>
                <li>Reconnecte-toi quand tu veux pour tout retrouver</li>
                <li>Sans connexion pendant 3 mois, le compte est supprimé (rappels par e-mail avant)</li>
              </ul>
            </button>
            <button type="button" onClick={() => setMode('delete')} className={`rounded-2xl border p-4 text-left ${mode === 'delete' ? 'border-red-500 bg-red-500/10' : 'border-white/10 hover:border-white/25'}`}>
              <p className="font-bold text-white">Supprimer mon compte</p>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-gray-300">
                <li>Ton profil et tes titres sont masqués tout de suite</li>
                <li>Tu as 30 jours pour changer d’avis en te reconnectant</li>
                <li>Après 30 jours, tout est effacé définitivement</li>
                <li>Revenus non versés : contacte-nous avant</li>
              </ul>
            </button>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setStep(1)} className="rounded-full px-5 py-2.5 text-sm text-gray-400 hover:text-white">Retour</button>
            <button type="button" onClick={() => setStep(3)} className="rounded-full bg-white/10 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/15">Continuer</button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <div className="flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" />
            <p className="text-sm text-red-100">
              {mode === 'delete'
                ? 'Ton compte sera supprimé définitivement dans 30 jours. Tu recevras des rappels par e-mail et un dernier avertissement 24 heures avant.'
                : 'Ton compte sera désactivé. Reconnecte-toi dans les 3 mois pour le retrouver.'}
            </p>
          </div>
          <PasswordInput required className={input} placeholder="Ton mot de passe" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          {mode === 'delete' && (
            <div>
              <label className={label} htmlFor="c-confirm">Écris SUPPRIMER pour confirmer</label>
              <input id="c-confirm" className={input} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
            </div>
          )}
          {err && <Notice kind="err">{err}</Notice>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setStep(2)} className="rounded-full px-5 py-2.5 text-sm text-gray-400 hover:text-white">Retour</button>
            <button type="button" onClick={submit} disabled={busy || !password || (mode === 'delete' && confirmText.trim().toUpperCase() !== 'SUPPRIMER')}
              className="rounded-full bg-red-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-40">
              {busy ? '…' : mode === 'delete' ? 'Supprimer mon compte' : 'Désactiver mon compte'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

const Settings = () => {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const tab = params.get('tab') || 'profil';

  useEffect(() => {
    api.get('/api/account').then(({ data: d }) => setData(d)).catch(() => setError('Impossible de charger tes paramètres.'));
  }, []);

  if (error) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-gray-300">{error}</div>;
  if (!data) return <div className="flex justify-center py-20"><div className="h-10 w-10 animate-spin rounded-full border-t-2 border-amber-500" /></div>;

  const creator = ['ARTIST', 'LABEL', 'ADMIN'].includes(data.user.role);
  const tabs = [
    { id: 'profil', icon: User, label: 'Profil' },
    ...(data.user.role !== 'LISTENER' ? [{ id: 'reseaux', icon: Share2, label: 'Contact et réseaux' }] : []),
    ...(creator ? [{ id: 'epingles', icon: Sparkles, label: 'Titres épinglés' }] : []),
    { id: 'notifications', icon: Bell, label: 'Notifications' },
    ...(data.user.role !== 'ADMIN' ? [{ id: 'confidentialite', icon: EyeOff, label: 'Confidentialité' }] : []),
    ...(data.user.role !== 'ADMIN' ? [{ id: 'messagerie', icon: MessageCircle, label: 'Messagerie' }] : []),
    { id: 'securite', icon: Shield, label: 'Sécurité' },
    { id: 'compte', icon: Trash2, label: 'Fermer le compte' },
  ];
  const onSaved = (user) => setData((d) => ({ ...d, user: { ...d.user, ...user } }));
  const profileUrl = data.user.role === 'ARTIST' ? `/artist/${data.user.id}` : data.user.role === 'LABEL' ? `/label/${data.user.id}` : `/user/${data.user.id}`;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-black text-white sm:text-3xl"><SettingsIcon className="h-7 w-7 text-amber-400" /> Paramètres</h1>
        <Link to={profileUrl} className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5">Voir mon profil public</Link>
      </div>
      {params.get('unsubscribed') === '1' && <div className="mt-4"><Notice>Tu ne recevras plus les e-mails de nouveautés.</Notice></div>}

      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr]">
        <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:flex-col md:px-0" aria-label="Sections">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setParams({ tab: t.id })}
              className={`flex flex-shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${tab === t.id ? 'bg-amber-500/15 text-amber-300' : 'text-gray-400 hover:bg-white/5 hover:text-white'} ${t.id === 'compte' ? 'md:mt-4' : ''}`}>
              <t.icon className="h-4 w-4" /> {t.label}
              {tab === t.id && <Check className="ml-auto hidden h-4 w-4 md:block" />}
            </button>
          ))}
        </nav>
        <div>
          {tab === 'profil' && <><HandleCard data={data} onSaved={onSaved} /><ProfileTab data={data} onSaved={onSaved} /></>}
          {tab === 'confidentialite' && <PrivacyTab data={data} onSaved={onSaved} />}
          {tab === 'reseaux' && <SocialTab data={data} onSaved={onSaved} />}
          {tab === 'epingles' && creator && <PinsTab data={data} onSaved={onSaved} />}
          {tab === 'notifications' && <NotifTab data={data} onSaved={onSaved} />}
          {tab === 'messagerie' && <ChatSettings />}
          {tab === 'securite' && <SecurityTab data={data} />}
          {tab === 'compte' && <CloseTab data={data} />}
        </div>
      </div>
    </div>
  );
};

export default Settings;
