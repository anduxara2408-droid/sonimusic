import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../lib/api';
import { useAuth } from './AuthContext';
import { usePlayer } from './PlayerContext';
import Avatar from '../components/Avatar';
import { MicIcon, MicOffIcon, PhoneIcon } from '../components/chat/Icons';

// Appels audio entre comptes certifiés (WebRTC). La mise en relation passe par le serveur
// (interrogé toutes les 3 s quand la page est visible), le son passe directement entre les deux appareils.
const CallContext = createContext({ enabled: false, call: null, start: async () => {} });
export const useCall = () => useContext(CallContext);

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function CallProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const { pause } = usePlayer();
  const [enabled, setEnabled] = useState(false);
  const [call, setCall] = useState(null); // { id, peer, dir, status, startedAt }
  const [muted, setMuted] = useState(false);
  const [notice, setNotice] = useState('');
  const [secs, setSecs] = useState(0);
  const callRef = useRef(null);
  const pc = useRef(null);
  const local = useRef(null);
  const remoteAudio = useRef(null);
  const iceCfg = useRef(null);
  const pending = useRef([]);
  const ring = useRef(null);
  const failTimer = useRef(null);

  const setCallBoth = (c) => { callRef.current = c; setCall(c); };
  const flash = (msg) => { setNotice(msg); setTimeout(() => setNotice(''), 4500); };

  // L'utilisateur est-il certifié ? (les appels ne sont proposés qu'à ceux-là)
  useEffect(() => {
    if (!isAuthenticated) { setEnabled(false); return undefined; }
    let stop = false;
    const check = () => api.get('/api/badge/me').then(({ data }) => { if (!stop) setEnabled(Boolean(data.teamBadge || data.status === 'ACTIVE')); }).catch(() => {});
    check();
    const t = setInterval(check, 5 * 60 * 1000);
    return () => { stop = true; clearInterval(t); };
  }, [isAuthenticated, user?.id]);

  // ---------- Sonnerie ----------
  const stopRing = () => { if (ring.current) { clearInterval(ring.current.t); try { ring.current.ctx.close(); } catch { /* déjà fermé */ } ring.current = null; } try { navigator.vibrate?.(0); } catch { /* non pris en charge */ } };
  const startRing = () => {
    stopRing();
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const beep = () => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 440; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
        o.start(); o.stop(ctx.currentTime + 1);
        try { navigator.vibrate?.([400, 200, 400]); } catch { /* non pris en charge */ }
      };
      beep();
      ring.current = { ctx, t: setInterval(beep, 2500) };
    } catch { /* son bloqué par le navigateur : l'écran suffit */ }
  };

  const cleanup = useCallback((msg) => {
    stopRing();
    clearTimeout(failTimer.current);
    if (pc.current) pc.current.onconnectionstatechange = null;
    try { pc.current?.close(); } catch { /* déjà fermé */ }
    pc.current = null;
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    if (remoteAudio.current) remoteAudio.current.srcObject = null;
    pending.current = [];
    iceCfg.current = null;
    setMuted(false); setSecs(0);
    setCallBoth(null);
    if (msg) flash(msg);
  }, []);

  const signal = (type, data) => {
    const c = callRef.current;
    if (!c) return Promise.resolve();
    return api.post(`/api/calls/${c.id}/signal`, { type, data }).catch(() => {});
  };

  const getMic = async () => {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      throw new Error('Micro inaccessible. Autorise le micro dans les réglages du navigateur.');
    }
  };
  const loadIce = async () => { if (!iceCfg.current) iceCfg.current = (await api.get('/api/calls/config')).data; return iceCfg.current; };

  const makePc = async () => {
    const cfg = await loadIce();
    const p = new RTCPeerConnection({ iceServers: cfg.iceServers });
    p.onicecandidate = (e) => { if (e.candidate) signal('candidate', e.candidate.toJSON()); };
    p.ontrack = (e) => { if (remoteAudio.current) { remoteAudio.current.srcObject = e.streams[0]; remoteAudio.current.play().catch(() => {}); } };
    p.onconnectionstatechange = () => {
      if (p.connectionState === 'connected') {
        clearTimeout(failTimer.current);
        setCallBoth({ ...callRef.current, status: 'active', startedAt: Date.now() });
      } else if (['failed', 'closed'].includes(p.connectionState) && callRef.current) {
        signal('end');
        cleanup('La connexion a échoué. Le réseau de l’un de vous bloque peut-être les appels.');
      }
    };
    local.current.getTracks().forEach((t) => p.addTrack(t, local.current));
    pc.current = p;
    failTimer.current = setTimeout(() => { if (callRef.current && callRef.current.status !== 'active') { signal('end'); cleanup('Connexion impossible. Réessaie, ou utilise le même réseau Wi-Fi.'); } }, 25000);
    return p;
  };

  const flushCandidates = async () => {
    for (const c of pending.current.splice(0)) await pc.current.addIceCandidate(c).catch(() => {});
  };

  // ---------- Actions ----------
  const start = useCallback(async (peer) => {
    if (callRef.current) return;
    try {
      pause?.();
      local.current = await getMic();
      await loadIce();
      const { data } = await api.post('/api/calls', { to: peer.id });
      setCallBoth({ id: data.id, peer: { ...peer, ...data.peer }, dir: 'out', status: 'ringing' });
    } catch (e) {
      local.current?.getTracks().forEach((t) => t.stop()); local.current = null;
      flash(e.response?.data?.error || e.message || 'Appel impossible');
    }
  }, [pause]);

  const accept = async () => {
    const c = callRef.current;
    if (!c) return;
    stopRing();
    try {
      pause?.();
      local.current = await getMic();
      await loadIce();
      setCallBoth({ ...c, status: 'connecting' });
      await signal('accept');
    } catch (e) {
      await signal('reject');
      cleanup(e.message || 'Appel impossible');
    }
  };
  const reject = async () => { await signal('reject'); cleanup(); };
  const hangup = async () => { await signal('end'); cleanup(); };
  const toggleMute = () => {
    const t = local.current?.getAudioTracks()[0];
    if (t) { t.enabled = !t.enabled; setMuted(!t.enabled); }
  };

  // ---------- Événements reçus ----------
  const handle = async (ev) => {
    const c = callRef.current;
    if (ev.type === 'incoming') {
      if (c) return;
      setCallBoth({ id: ev.callId, peer: ev.from, dir: 'in', status: 'ringing' });
      startRing();
      return;
    }
    if (!c || ev.callId !== c.id) return;
    if (ev.type === 'accept') {
      setCallBoth({ ...c, status: 'connecting' });
      const p = await makePc();
      const offer = await p.createOffer();
      await p.setLocalDescription(offer);
      await signal('offer', { type: offer.type, sdp: offer.sdp });
    } else if (ev.type === 'offer') {
      const p = pc.current || await makePc();
      await p.setRemoteDescription(ev.data);
      await flushCandidates();
      const answer = await p.createAnswer();
      await p.setLocalDescription(answer);
      await signal('answer', { type: answer.type, sdp: answer.sdp });
    } else if (ev.type === 'answer') {
      await pc.current?.setRemoteDescription(ev.data);
      await flushCandidates();
    } else if (ev.type === 'candidate') {
      if (pc.current?.remoteDescription) await pc.current.addIceCandidate(ev.data).catch(() => {});
      else pending.current.push(ev.data);
    } else if (ev.type === 'reject') cleanup(`${c.peer?.name || 'La personne'} a refusé l’appel.`);
    else if (ev.type === 'timeout') cleanup(c.dir === 'out' ? 'Pas de réponse.' : 'Appel manqué.');
    else if (ev.type === 'end') cleanup(c.dir === 'in' && c.status === 'ringing' ? 'Appel manqué.' : 'Appel terminé.');
  };
  const handleRef = useRef(handle);
  handleRef.current = handle;

  // Interrogation du serveur : 3 s au repos, 1,2 s pendant un appel ; seulement si la page est visible.
  useEffect(() => {
    if (!enabled) return undefined;
    let stop = false;
    let timer;
    const tick = async () => {
      if (!stop && document.visibilityState === 'visible') {
        try {
          const { data } = await api.get('/api/calls/poll');
          for (const ev of data.events || []) await handleRef.current(ev).catch(() => {});
        } catch { /* réseau : on réessaie */ }
      }
      if (!stop) timer = setTimeout(tick, callRef.current ? 1200 : 3000);
    };
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [enabled]);

  // Chronomètre
  useEffect(() => {
    if (call?.status !== 'active') return undefined;
    const t = setInterval(() => setSecs(Math.floor((Date.now() - call.startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [call?.status, call?.startedAt]);

  useEffect(() => () => cleanup(), [cleanup]);

  const label = !call ? '' : call.status === 'active' ? mmss(secs) : call.dir === 'in' && call.status === 'ringing' ? 'Appel entrant…' : call.status === 'ringing' ? 'Ça sonne…' : 'Connexion…';

  return (
    <CallContext.Provider value={{ enabled, call, start }}>
      {children}
      <audio ref={remoteAudio} autoPlay playsInline />
      {notice && !call && <div className="fixed left-1/2 top-4 z-[95] -translate-x-1/2 rounded-full bg-[#1b1b1b] px-5 py-2.5 text-sm text-white shadow-2xl ring-1 ring-white/10">{notice}</div>}
      {call && (
        <div className="fixed inset-x-0 top-0 z-[95] flex justify-center p-3" role="dialog" aria-label="Appel audio">
          <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-white/10 bg-[#141416] p-3 shadow-2xl">
            <Avatar src={call.peer?.profilePic} name={call.peer?.name} size={48} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-white">{call.peer?.name}</p>
              <p className={`text-xs ${call.status === 'active' ? 'text-emerald-300' : 'text-gray-400'}`}>{label}</p>
            </div>
            {call.dir === 'in' && call.status === 'ringing' ? (
              <>
                <button onClick={reject} className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500 text-white" aria-label="Refuser"><PhoneIcon className="h-5 w-5 rotate-[135deg]" /></button>
                <button onClick={accept} className="flex h-11 w-11 animate-pulse items-center justify-center rounded-full bg-emerald-500 text-white" aria-label="Répondre"><PhoneIcon className="h-5 w-5" /></button>
              </>
            ) : (
              <>
                {call.status === 'active' && <button onClick={toggleMute} className={`flex h-11 w-11 items-center justify-center rounded-full ${muted ? 'bg-white text-black' : 'bg-white/10 text-white'}`} aria-label={muted ? 'Réactiver le micro' : 'Couper le micro'}>{muted ? <MicOffIcon className="h-5 w-5" /> : <MicIcon className="h-5 w-5" />}</button>}
                <button onClick={hangup} className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500 text-white" aria-label="Raccrocher"><PhoneIcon className="h-5 w-5 rotate-[135deg]" /></button>
              </>
            )}
          </div>
        </div>
      )}
    </CallContext.Provider>
  );
}
