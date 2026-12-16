// Appels audio entre comptes certifiés (WebRTC). Le son passe directement entre les deux appareils
// (chiffré par WebRTC) ; le serveur ne fait que transmettre les messages de mise en relation
// (« signalisation »), gardés en mémoire quelques secondes. Rien n'est écrit en base pendant l'appel :
// la base de données gratuite peut continuer à dormir.
import crypto from 'crypto';
import { isCertified } from './badge.js';
import { notify as pushNotify } from './notify.js';

const RING_MS = 45 * 1000;
const MAX_CALL_MS = 3 * 3600 * 1000;
const QUEUE_MAX = 200;
const TYPES = new Set(['accept', 'reject', 'end', 'offer', 'answer', 'candidate']);

export function registerCallRoutes(app, deps) {
  const { pool, authenticateToken, rateLimit } = deps;
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const R = Object.fromEntries(['get', 'post'].map((m) => [m, (path, ...hs) => app[m](path, authenticateToken, ...hs.map(wrap))]));
  const startLimiter = rateLimit({ name: 'call-start', windowMs: 60 * 60 * 1000, max: 30 });
  const pollLimiter = rateLimit({ name: 'call-poll', windowMs: 60 * 1000, max: 90 });
  const signalLimiter = rateLimit({ name: 'call-signal', windowMs: 60 * 1000, max: 400 });

  const calls = new Map();   // id -> { id, from, to, state, createdAt, acceptedAt }
  const queues = new Map();  // userId -> événements à remettre
  const certCache = new Map(); // userId -> { ok, at }

  const certified = async (id) => {
    const c = certCache.get(id);
    if (c && Date.now() - c.at < 60000) return c.ok;
    const ok = await isCertified(pool, id);
    certCache.set(id, { ok, at: Date.now() });
    if (certCache.size > 2000) certCache.clear();
    return ok;
  };
  const push = (userId, ev) => {
    const q = queues.get(userId) || [];
    if (q.length >= QUEUE_MAX) q.shift();
    q.push({ ...ev, at: Date.now() });
    queues.set(userId, q);
  };
  const busy = (userId) => [...calls.values()].some((c) => (c.from === userId || c.to === userId) && c.state !== 'ended');
  const finish = (call, reason, notifyBoth = true) => {
    if (call.state === 'ended') return;
    call.state = 'ended';
    if (notifyBoth) { push(call.from, { callId: call.id, type: reason }); push(call.to, { callId: call.id, type: reason }); }
    setTimeout(() => calls.delete(call.id), 30000).unref?.();
  };

  // Nettoyage en mémoire (aucune requête base) : appels sans réponse et appels trop longs.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const call of calls.values()) {
      if (call.state === 'ringing' && now - call.createdAt > RING_MS) {
        finish(call, 'timeout');
        pushNotify(pool, call.to, { type: 'call', title: 'Appel manqué', message: 'Quelqu’un a essayé de t’appeler sur DANBE MUSIC.', actorId: call.from, link: '/messages' }).catch(() => {});
      } else if (call.state === 'active' && now - call.acceptedAt > MAX_CALL_MS) finish(call, 'end');
    }
    for (const [uid, q] of queues) {
      const fresh = q.filter((e) => now - e.at < 120000);
      if (fresh.length) queues.set(uid, fresh); else queues.delete(uid);
    }
  }, 5000);
  sweep.unref?.();

  // Serveurs de connexion réseau (STUN gratuit ; TURN optionnel pour les réseaux difficiles).
  R.get('/api/calls/config', async (req, res) => {
    if (!(await certified(req.user.id))) return res.status(403).json({ error: 'Les appels sont réservés aux comptes certifiés.', code: 'CERT' });
    const iceServers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    const turn = String(process.env.TURN_URLS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (turn.length && process.env.TURN_USERNAME) iceServers.push({ urls: turn, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL || '' });
    res.json({ iceServers, turn: turn.length > 0 });
  });

  R.post('/api/calls', startLimiter, async (req, res) => {
    const to = Number(req.body?.to) || 0;
    const from = req.user.id;
    if (!to || to === from) return res.status(400).json({ error: 'Appel impossible' });
    if (!(await certified(from))) return res.status(403).json({ error: 'Les appels sont réservés aux comptes certifiés.', code: 'CERT' });
    const o = (await pool.query('SELECT id, name, "artistName", "profilePic", "accountStatus" FROM "User" WHERE id = $1', [to])).rows[0];
    if (!o || o.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Ce compte n’est pas disponible.' });
    if (!(await certified(to))) return res.status(403).json({ error: 'Cette personne n’a pas de compte certifié : les appels ne sont possibles qu’entre comptes certifiés.', code: 'PEER_CERT' });
    const [low, high] = from < to ? [from, to] : [to, from];
    const conv = (await pool.query('SELECT status FROM "ChatConversation" WHERE "userLow" = $1 AND "userHigh" = $2', [low, high])).rows[0];
    if (!conv || conv.status !== 'ACTIVE') return res.status(403).json({ error: 'Écris d’abord un message et attends qu’il soit accepté : on ne peut appeler que quelqu’un avec qui on a une conversation.' });
    const blocked = (await pool.query('SELECT 1 FROM "ChatBlock" WHERE ("userId" = $1 AND "blockedId" = $2) OR ("userId" = $2 AND "blockedId" = $1) LIMIT 1', [from, to])).rows[0];
    if (blocked) return res.status(403).json({ error: 'Appel impossible vers ce compte.' });
    if (busy(from)) return res.status(409).json({ error: 'Tu es déjà en appel.', code: 'BUSY_SELF' });
    if (busy(to)) return res.status(409).json({ error: `${o.artistName || o.name} est déjà en appel.`, code: 'BUSY' });
    const me = (await pool.query('SELECT name, "artistName", "profilePic" FROM "User" WHERE id = $1', [from])).rows[0];
    const call = { id: crypto.randomBytes(9).toString('hex'), from, to, state: 'ringing', createdAt: Date.now() };
    calls.set(call.id, call);
    push(to, { callId: call.id, type: 'incoming', from: { id: from, name: me.artistName || me.name, profilePic: me.profilePic || null } });
    res.status(201).json({ id: call.id, peer: { id: o.id, name: o.artistName || o.name, profilePic: o.profilePic || null } });
  });

  R.post('/api/calls/:id/signal', signalLimiter, async (req, res) => {
    const call = calls.get(String(req.params.id));
    const uid = req.user.id;
    if (!call || (call.from !== uid && call.to !== uid) || call.state === 'ended') return res.status(404).json({ error: 'Appel terminé' });
    const type = String(req.body?.type || '');
    if (!TYPES.has(type)) return res.status(400).json({ error: 'Signal invalide' });
    const data = req.body?.data;
    if (data !== undefined && JSON.stringify(data).length > 20000) return res.status(400).json({ error: 'Signal trop gros' });
    const peer = call.from === uid ? call.to : call.from;
    if (type === 'accept') {
      if (uid !== call.to || call.state !== 'ringing') return res.status(400).json({ error: 'Impossible' });
      call.state = 'active'; call.acceptedAt = Date.now();
    }
    if (type === 'reject') { if (uid !== call.to || call.state !== 'ringing') return res.status(400).json({ error: 'Impossible' }); finish(call, 'reject', false); }
    if (type === 'end') finish(call, 'end', false);
    if ((type === 'offer' || type === 'answer' || type === 'candidate') && call.state !== 'active') return res.status(400).json({ error: 'Appel non actif' });
    push(peer, { callId: call.id, type, data });
    res.json({ success: true });
  });

  // Chaque appareil interroge cette adresse toutes les quelques secondes tant que la page est visible.
  R.get('/api/calls/poll', pollLimiter, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const q = queues.get(req.user.id) || [];
    queues.delete(req.user.id);
    res.json({ events: q });
  });

  return { calls, queues };
}
