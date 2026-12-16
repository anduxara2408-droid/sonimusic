import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Loader, LogOut, Mail, MapPin, Monitor, ShieldAlert, ShieldCheck, Smartphone, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import { passkeysSupported, registerPasskey } from '../../lib/passkeys';
import { useAuth } from '../../context/AuthContext';
import PasswordInput from '../PasswordInput';

const input = 'w-full rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500';
const card = 'rounded-3xl border border-white/10 bg-[#121212] p-5 sm:p-7';
const when = (d) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

const EVENTS = {
  new_device: 'Connexion depuis un nouvel appareil',
  login_locked: 'Connexion bloquée après plusieurs mauvais mots de passe',
  account_secured: 'Compte sécurisé (tous les appareils déconnectés)',
  device_revoked: 'Appareil déconnecté',
  revoke_others: 'Autres appareils déconnectés',
  '2fa_enabled': 'Vérification en deux étapes activée',
  '2fa_disabled': 'Vérification en deux étapes désactivée',
  backup_code_used: 'Code de secours utilisé',
};

const BackupCodes = ({ codes, onClose }) => {
  const copy = () => navigator.clipboard?.writeText(codes.join('\n')).catch(() => {});
  const download = () => {
    const blob = new Blob([`Codes de secours DANBE MUSIC\nChaque code ne fonctionne qu'une fois.\n\n${codes.join('\n')}\n`], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sonimusic-codes-de-secours.txt'; a.click();
  };
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4">
      <p className="font-bold text-white">Tes codes de secours</p>
      <p className="mt-1 text-sm text-gray-300">Garde-les dans un endroit sûr. Ils servent si tu perds ton téléphone ou l’accès à ta boîte e-mail. Chaque code ne marche qu’une fois. Ils ne seront plus affichés.</p>
      <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm text-white sm:grid-cols-5">
        {codes.map((c) => <span key={c} className="rounded-lg bg-black/40 px-2 py-1.5 text-center">{c}</span>)}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15">Copier</button>
        <button type="button" onClick={download} className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15">Télécharger</button>
        <button type="button" onClick={onClose} className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400">Je les ai notés</button>
      </div>
    </div>
  );
};

const TwoFactor = ({ info, reload }) => {
  const [mode, setMode] = useState(null); // 'email' | 'totp' | 'disable' | 'codes'
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const reset = () => { setMode(null); setPassword(''); setSetup(null); setCode(''); setMsg(null); };

  const run = async (fn) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (e) { setMsg({ ok: false, text: e.response?.data?.error || 'Action impossible' }); }
    setBusy(false);
  };
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      if (mode === 'email') { const { data } = await api.post('/api/security/2fa/email', { password }); setCodes(data.backupCodes); reset(); reload(); }
      if (mode === 'totp' && !setup) { const { data } = await api.post('/api/security/2fa/totp/setup', { password }); setSetup(data); }
      if (mode === 'totp' && setup) { const { data } = await api.post('/api/security/2fa/totp/confirm', { code }); setCodes(data.backupCodes); reset(); reload(); }
      if (mode === 'disable') { await api.post('/api/security/2fa/disable', { password }); reset(); reload(); }
      if (mode === 'codes') { const { data } = await api.post('/api/security/2fa/backup-codes', { password }); setCodes(data.backupCodes); reset(); reload(); }
    });
  };

  const on = info.twoFactorMethod;
  return (
    <div className={`${card} space-y-4`}>
      <div className="flex items-start gap-3">
        {on ? <ShieldCheck className="h-6 w-6 flex-shrink-0 text-emerald-400" /> : <ShieldAlert className="h-6 w-6 flex-shrink-0 text-amber-400" />}
        <div>
          <h3 className="font-bold text-white">Vérification en deux étapes</h3>
          <p className="text-sm text-gray-400">{on
            ? `Activée (${on === 'totp' ? 'appli d’authentification' : 'code par e-mail'}). Un code est demandé à chaque connexion depuis un nouvel appareil. Codes de secours restants : ${info.backupCodesLeft}.`
            : 'Même si quelqu’un découvre ton mot de passe, il ne pourra pas entrer sans le code. Fortement conseillé pour les artistes et les labels.'}</p>
        </div>
      </div>
      {codes && <BackupCodes codes={codes} onClose={() => setCodes(null)} />}

      {!mode && !codes && (
        <div className="flex flex-wrap gap-2">
          {!on && <button onClick={() => setMode('email')} className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400"><Mail className="h-4 w-4" /> Activer par e-mail</button>}
          {on !== 'totp' && <button onClick={() => setMode('totp')} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15"><Smartphone className="h-4 w-4" /> {on ? 'Passer à l’appli d’authentification' : 'Activer avec une appli (plus sûr)'}</button>}
          {on && <button onClick={() => setMode('codes')} className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15">Nouveaux codes de secours</button>}
          {on && <button onClick={() => setMode('disable')} className="rounded-full px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/10">Désactiver</button>}
        </div>
      )}

      {mode && (
        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-4">
          {mode === 'totp' && setup ? (
            <>
              <p className="text-sm text-gray-300">1. Installe <b>Google Authenticator</b> ou <b>Microsoft Authenticator</b>. 2. Sur ce téléphone, appuie sur le bouton ci-dessous, ou ajoute la clé à la main dans l’appli. 3. Saisis le code à 6 chiffres affiché.</p>
              <a href={setup.otpauthUrl} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15"><Smartphone className="h-4 w-4" /> Ouvrir dans mon appli</a>
              <div>
                <p className="text-xs text-gray-500">Clé à saisir à la main (type : basé sur le temps)</p>
                <p className="select-all break-all rounded-lg bg-black/40 px-3 py-2 font-mono text-sm text-amber-200">{setup.secret}</p>
              </div>
              <input autoFocus inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={`${input} text-center text-xl tracking-[0.4em]`} placeholder="000000" />
            </>
          ) : (
            <>
              <p className="text-sm text-gray-300">{{
                email: 'Un code te sera envoyé par e-mail à chaque connexion depuis un nouvel appareil.',
                totp: 'Tu vas relier ton compte à une appli de codes sur ton téléphone. Elle fonctionne même sans Internet.',
                disable: 'Ton compte sera moins protégé. Confirme avec ton mot de passe.',
                codes: 'Les anciens codes de secours ne fonctionneront plus.',
              }[mode]}</p>
              <PasswordInput required autoComplete="current-password" className={input} placeholder="Ton mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} />
            </>
          )}
          {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.text}</p>}
          <div className="flex gap-2">
            <button disabled={busy} className={`rounded-full px-5 py-2 text-sm font-bold disabled:opacity-50 ${mode === 'disable' ? 'bg-red-500 text-white' : 'bg-amber-500 text-black'}`}>
              {mode === 'totp' && setup ? 'Vérifier le code' : 'Continuer'}
            </button>
            <button type="button" onClick={reset} className="rounded-full px-4 py-2 text-sm text-gray-400 hover:text-white">Annuler</button>
          </div>
        </form>
      )}
    </div>
  );
};

const Devices = ({ info, reload }) => {
  const { setSessionToken, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const revoke = async (d) => {
    if (!window.confirm(d.current ? 'Te déconnecter de cet appareil ?' : `Déconnecter « ${d.label} » ?`)) return;
    const { data } = await api.delete(`/api/security/devices/${d.id}`);
    if (data.current) { logout(); window.location.assign('/login'); } else reload();
  };
  const revokeOthers = async () => {
    if (!window.confirm('Déconnecter tous les autres appareils ?')) return;
    setBusy(true);
    try { const { data } = await api.post('/api/security/devices/revoke-others'); if (data.token) setSessionToken(data.token); reload(); } finally { setBusy(false); }
  };
  return (
    <div className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-bold text-white"><Monitor className="h-5 w-5 text-amber-400" /> Appareils connectés</h3>
        {info.devices.length > 1 && <button disabled={busy} onClick={revokeOthers} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"><LogOut className="h-4 w-4" /> Déconnecter les autres</button>}
      </div>
      <p className="text-sm text-gray-400">Si tu ne reconnais pas un appareil, déconnecte-le puis change ton mot de passe.</p>
      <ul className="divide-y divide-white/5">
        {info.devices.length === 0 && <li className="py-2 text-sm text-gray-500">Les appareils apparaîtront ici à ta prochaine connexion.</li>}
        {info.devices.map((d) => (
          <li key={d.id} className="flex items-center gap-3 py-3">
            {/Android|iPhone/.test(d.label) ? <Smartphone className="h-5 w-5 flex-shrink-0 text-gray-400" /> : <Monitor className="h-5 w-5 flex-shrink-0 text-gray-400" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{d.label}{d.current && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">Cet appareil</span>}</p>
              <p className="text-xs text-gray-500">{d.location || 'Lieu inconnu'}{d.locationSource === 'gps' ? ' (position confirmée)' : ''} · actif le {when(d.lastSeenAt)}{d.trusted ? ' · appareil de confiance' : ''}</p>
              {d.ip && <p className="text-[11px] text-gray-600">Adresse IP : {d.ip}</p>}
              {d.current && <ConfirmPosition onDone={reload} />}
            </div>
            <button onClick={() => revoke(d)} aria-label="Déconnecter" className="rounded-full p-2 text-gray-400 hover:bg-white/5 hover:text-red-300"><X className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
};

// La ville d'après l'adresse IP est celle de l'opérateur. Pour la position exacte, il faut l'accord du téléphone.
const ConfirmPosition = ({ onDone }) => {
  const [state, setState] = useState('');
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  const go = () => {
    setState('Recherche de ta position…');
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        try {
          const { data } = await api.post('/api/security/location', { lat: p.coords.latitude, lon: p.coords.longitude });
          setState(`Position confirmée : ${data.location}`);
          onDone();
        } catch (e) { setState(e.response?.data?.error || 'Impossible pour le moment.'); }
      },
      (err) => setState(err.code === 1 ? 'Tu as refusé l’accès à la position. Tu peux l’autoriser dans les réglages du navigateur.' : 'Position introuvable. Active la localisation du téléphone et réessaie.'),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  };
  return (
    <div className="mt-1.5">
      <button type="button" onClick={go} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/15"><MapPin className="h-3.5 w-3.5" /> Confirmer ma position</button>
      {state && <p className="mt-1 text-[11px] text-gray-400">{state}</p>}
      <p className="mt-1 text-[10px] text-gray-600">Seule la ville est enregistrée, jamais ta position exacte.</p>
    </div>
  );
};

const Activity = ({ info }) => (
  <div className={`${card} space-y-3`}>
    <h3 className="flex items-center gap-2 font-bold text-white"><Clock className="h-5 w-5 text-amber-400" /> Activité de sécurité</h3>
    <ul className="space-y-2">
      {info.events.length === 0 && <li className="text-sm text-gray-500">Rien à signaler.</li>}
      {info.events.map((e) => (
        <li key={e.id} className="flex items-start gap-3 text-sm">
          {['login_locked', 'account_secured', '2fa_disabled'].includes(e.type) ? <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-400" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-500" />}
          <div className="min-w-0">
            <p className="text-gray-200">{EVENTS[e.type] || e.type}{e.status === 'confirmed' ? ' (confirmé par toi)' : ''}</p>
            <p className="truncate text-xs text-gray-500">{when(e.createdAt)}{e.label ? ` · ${e.label}` : ''}{e.location ? ` · ${e.location}` : ''}</p>
          </div>
        </li>
      ))}
    </ul>
  </div>
);

// Clés de sécurité, empreinte et visage : réservé aux comptes certifiés.
const Passkeys = () => {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api.get('/api/passkeys').then(({ data }) => setD(data)).catch(() => setD(false)); }, []);
  useEffect(() => { load(); }, [load]);
  if (!d) return null;
  const add = async () => {
    setBusy(true); setMsg(null);
    const label = window.prompt('Nom de cette clé (par exemple : mon téléphone)', 'Mon téléphone');
    if (label === null) { setBusy(false); return; }
    const r = await registerPasskey(label);
    setMsg(r.success ? { ok: true, text: 'Clé enregistrée. Tu peux maintenant te connecter avec elle.' } : { ok: false, text: r.error });
    setBusy(false); load();
  };
  const remove = async (id) => {
    if (!window.confirm('Supprimer cette clé ?')) return;
    await api.delete(`/api/passkeys/${id}`).catch(() => {});
    load();
  };
  return (
    <div className={`${card} space-y-4`}>
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-6 w-6 flex-shrink-0 text-sky-400" />
        <div>
          <h3 className="text-lg font-bold text-white">Clé de sécurité, empreinte ou visage</h3>
          <p className="mt-1 text-sm text-gray-400">Connecte-toi en touchant ton capteur d’empreinte ou en regardant ton téléphone, sans mot de passe. Ton empreinte et ton visage restent sur ton appareil : DANBE MUSIC ne les reçoit jamais.</p>
        </div>
      </div>
      {!d.certified ? (
        <p className="rounded-xl bg-sky-500/10 p-3 text-sm text-sky-100">Cette protection est réservée aux comptes certifiés. <Link to="/certification" className="font-semibold text-sky-300 underline">Découvrir la certification</Link> (7 jours gratuits).</p>
      ) : (
        <>
          {d.keys.length > 0 && (
            <ul className="divide-y divide-white/5 rounded-xl border border-white/10">
              {d.keys.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{k.label || 'Ma clé'}</p><p className="text-xs text-gray-500">Ajoutée le {when(k.createdAt)}{k.lastUsedAt ? ` · utilisée le ${when(k.lastUsedAt)}` : ''}</p></div>
                  <button onClick={() => remove(k.id)} className="text-xs font-semibold text-red-400 hover:underline">Supprimer</button>
                </li>
              ))}
            </ul>
          )}
          {msg && <p className={`rounded-xl p-3 text-sm ${msg.ok ? 'bg-emerald-500/10 text-emerald-200' : 'bg-red-500/10 text-red-300'}`}>{msg.text}</p>}
          {passkeysSupported()
            ? <button disabled={busy || d.keys.length >= d.max} onClick={add} className="rounded-full bg-sky-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-sky-400 disabled:opacity-50">{busy ? 'Patiente…' : 'Ajouter une clé'}</button>
            : <p className="text-sm text-amber-300">Ce navigateur ne gère pas les clés de sécurité. Essaie avec Chrome ou Safari à jour.</p>}
        </>
      )}
    </div>
  );
};

const SecurityPanel = () => {
  const [info, setInfo] = useState(null);
  const load = useCallback(() => { api.get('/api/security').then(({ data }) => setInfo(data)).catch(() => setInfo(false)); }, []);
  // Met d'abord à jour l'adresse et la ville de cet appareil, puis affiche la liste.
  useEffect(() => { api.post('/api/security/seen').catch(() => {}).finally(load); }, [load]);
  if (info === null) return <Loader className="h-6 w-6 animate-spin text-amber-400" />;
  if (!info) return null;
  return (
    <>
      <Passkeys />
      <TwoFactor info={info} reload={load} />
      <Devices info={info} reload={load} />
      <Activity info={info} />
    </>
  );
};

export default SecurityPanel;
