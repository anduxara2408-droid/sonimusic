// Clés de sécurité et connexion par empreinte / visage du téléphone (WebAuthn, « passkeys »).
// Réservé aux comptes certifiés. Aucune bibliothèque externe : on vérifie nous-mêmes la signature
// (ES256 et RS256) avec le module crypto de Node. L'empreinte ou le visage ne quittent jamais le téléphone :
// le site reçoit seulement une signature, après que l'appareil a vérifié la personne (userVerification obligatoire).
import crypto from 'crypto';
import { isCertified } from './badge.js';

export const PASSKEY_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "Passkey" (
  id             SERIAL PRIMARY KEY,
  "userId"       INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "credentialId" TEXT NOT NULL UNIQUE,
  "publicKey"    TEXT NOT NULL,
  alg            INTEGER NOT NULL,
  counter        BIGINT NOT NULL DEFAULT 0,
  transports     TEXT,
  label          TEXT,
  "createdAt"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "lastUsedAt"   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS "Passkey_user_idx" ON "Passkey" ("userId");
`;

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const fromB64u = (s) => Buffer.from(String(s || ''), 'base64url');
const sha256 = (b) => crypto.createHash('sha256').update(b).digest();

// ---------- Décodeur CBOR minimal (entiers, octets, texte, tableaux, tables) ----------
export function cborDecode(buf, start = 0) {
  let o = start;
  const read = () => {
    if (o >= buf.length) throw new Error('CBOR tronqué');
    const ib = buf[o]; o += 1;
    const major = ib >> 5;
    let info = ib & 31;
    const num = () => {
      if (info < 24) return info;
      if (info === 24) { const v = buf[o]; o += 1; return v; }
      if (info === 25) { const v = buf.readUInt16BE(o); o += 2; return v; }
      if (info === 26) { const v = buf.readUInt32BE(o); o += 4; return v; }
      if (info === 27) { const v = Number(buf.readBigUInt64BE(o)); o += 8; return v; }
      throw new Error('CBOR non pris en charge');
    };
    if (major === 0) return num();
    if (major === 1) return -1 - num();
    if (major === 2) { const n = num(); const v = buf.subarray(o, o + n); o += n; return v; }
    if (major === 3) { const n = num(); const v = buf.subarray(o, o + n).toString('utf8'); o += n; return v; }
    if (major === 4) { const n = num(); const a = []; for (let i = 0; i < n; i += 1) a.push(read()); return a; }
    if (major === 5) { const n = num(); const m = new Map(); for (let i = 0; i < n; i += 1) { const k = read(); m.set(k, read()); } return m; }
    if (major === 7) { if (info === 20) return false; if (info === 21) return true; if (info === 22) return null; }
    info = -1;
    throw new Error('CBOR non pris en charge');
  };
  const value = read();
  return [value, o];
}

// Clé publique COSE → objet KeyObject Node (ES256 ou RS256).
const coseToKey = (cose) => {
  const kty = cose.get(1); const alg = cose.get(3);
  if (kty === 2 && alg === -7 && cose.get(-1) === 1) {
    return { alg: -7, key: crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(cose.get(-2)), y: b64u(cose.get(-3)) }, format: 'jwk' }) };
  }
  if (kty === 3 && alg === -257) {
    return { alg: -257, key: crypto.createPublicKey({ key: { kty: 'RSA', n: b64u(cose.get(-1)), e: b64u(cose.get(-2)) }, format: 'jwk' }) };
  }
  throw new Error('Type de clé non pris en charge');
};

export function parseAuthData(buf) {
  if (buf.length < 37) throw new Error('Données d’authentification invalides');
  const flags = buf[32];
  const out = { rpIdHash: buf.subarray(0, 32), up: Boolean(flags & 1), uv: Boolean(flags & 4), at: Boolean(flags & 64), counter: buf.readUInt32BE(33) };
  if (out.at) {
    let o = 37 + 16;
    const len = buf.readUInt16BE(o); o += 2;
    out.credentialId = buf.subarray(o, o + len); o += len;
    const [cose] = cborDecode(buf, o);
    out.cose = cose;
  }
  return out;
}

export function registerPasskeyRoutes(app, deps) {
  const { pool, authenticateToken, rateLimit, signToken, securityApi, accountDeps, frontendUrl } = deps;
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const R = Object.fromEntries(['get', 'post', 'delete'].map((m) => [m, (path, ...hs) => app[m](path, ...hs.map(wrap))]));
  const origin = String(process.env.PASSKEY_ORIGIN || frontendUrl || 'https://sonimusic.online').replace(/\/+$/, '');
  const host = new URL(origin).hostname;
  const rpId = process.env.PASSKEY_RP_ID || (host.endsWith('sonimusic.online') ? 'sonimusic.online' : host);
  // Le site est accessible avec ou sans « www » : les deux sont acceptés (même domaine de référence).
  const origins = new Set([origin, `https://${rpId}`, `https://www.${rpId}`]);
  const limiter = rateLimit({ name: 'passkey', windowMs: 10 * 60 * 1000, max: 40 });
  const MAX_KEYS = 6;

  // Défis à usage unique, gardés en mémoire 5 minutes (pas de base de données : le serveur ne la réveille pas pour ça).
  const challenges = new Map();
  const newChallenge = (data) => {
    const now = Date.now();
    for (const [k, v] of challenges) if (v.exp < now) challenges.delete(k);
    if (challenges.size > 5000) challenges.clear();
    const c = b64u(crypto.randomBytes(32));
    challenges.set(c, { ...data, exp: now + 5 * 60 * 1000 });
    return c;
  };
  const takeChallenge = (c, kind) => {
    const v = challenges.get(c);
    challenges.delete(c);
    return v && v.exp > Date.now() && v.kind === kind ? v : null;
  };

  // Vérifications communes (clientDataJSON + flags).
  const checkClient = (clientDataB64, type) => {
    const raw = fromB64u(clientDataB64);
    let cd;
    try { cd = JSON.parse(raw.toString('utf8')); } catch { throw new Error('Réponse invalide'); }
    if (cd.type !== type) throw new Error('Réponse invalide');
    if (!origins.has(cd.origin)) throw new Error('Cette clé ne vient pas du bon site.');
    return { raw, challenge: cd.challenge };
  };

  // ---------- Enregistrer une clé (compte certifié) ----------
  R.post('/api/passkeys/register/options', authenticateToken, limiter, async (req, res) => {
    if (!(await isCertified(pool, req.user.id))) return res.status(403).json({ error: 'Les clés de sécurité sont réservées aux comptes certifiés.', needsCertification: true });
    const u = (await pool.query('SELECT id, email, name, "artistName" FROM "User" WHERE id = $1', [req.user.id])).rows[0];
    const have = (await pool.query('SELECT "credentialId", transports FROM "Passkey" WHERE "userId" = $1', [u.id])).rows;
    if (have.length >= MAX_KEYS) return res.status(400).json({ error: `Tu peux enregistrer ${MAX_KEYS} clés au maximum. Supprime-en une d’abord.` });
    const challenge = newChallenge({ kind: 'reg', userId: u.id });
    res.json({
      challenge,
      rp: { name: 'DANBE MUSIC', id: rpId },
      user: { id: b64u(Buffer.from(`u${u.id}`)), name: u.email, displayName: u.artistName || u.name || u.email },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      timeout: 120000,
      attestation: 'none',
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      excludeCredentials: have.map((k) => ({ type: 'public-key', id: k.credentialId })),
    });
  });

  R.post('/api/passkeys/register/verify', authenticateToken, limiter, async (req, res) => {
    try {
      if (!(await isCertified(pool, req.user.id))) return res.status(403).json({ error: 'Les clés de sécurité sont réservées aux comptes certifiés.' });
      const cred = req.body?.credential;
      if (!cred?.response?.clientDataJSON || !cred?.response?.attestationObject) return res.status(400).json({ error: 'Réponse invalide' });
      const { challenge } = checkClient(cred.response.clientDataJSON, 'webauthn.create');
      const ch = takeChallenge(challenge, 'reg');
      if (!ch || ch.userId !== req.user.id) return res.status(400).json({ error: 'La demande a expiré. Recommence.' });
      const [att] = cborDecode(fromB64u(cred.response.attestationObject));
      const auth = parseAuthData(Buffer.from(att.get('authData')));
      if (!auth.rpIdHash.equals(sha256(rpId))) return res.status(400).json({ error: 'Cette clé ne vient pas du bon site.' });
      if (!auth.up || !auth.uv) return res.status(400).json({ error: 'La vérification par empreinte, visage ou code de l’appareil est obligatoire.' });
      if (!auth.at || !auth.cose) return res.status(400).json({ error: 'Réponse invalide' });
      const { alg, key } = coseToKey(auth.cose);
      const credentialId = b64u(auth.credentialId);
      const label = String(req.body?.label || '').trim().slice(0, 40) || 'Ma clé';
      const transports = Array.isArray(cred.transports) ? cred.transports.filter((t) => /^[a-z-]{2,12}$/.test(t)).join(',') : null;
      try {
        await pool.query(
          'INSERT INTO "Passkey" ("userId", "credentialId", "publicKey", alg, counter, transports, label) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          [req.user.id, credentialId, key.export({ type: 'spki', format: 'der' }).toString('base64'), alg, auth.counter, transports, label],
        );
      } catch (e) {
        if (e.code === '23505') return res.status(409).json({ error: 'Cette clé est déjà enregistrée.' });
        throw e;
      }
      res.status(201).json({ success: true });
    } catch (e) {
      console.error('Passkey enregistrement:', e.message);
      res.status(400).json({ error: e.message?.startsWith('Cette') || e.message?.startsWith('Réponse') ? e.message : 'Impossible d’enregistrer cette clé.' });
    }
  });

  R.get('/api/passkeys', authenticateToken, async (req, res) => {
    const rows = (await pool.query('SELECT id, label, "createdAt", "lastUsedAt", transports FROM "Passkey" WHERE "userId" = $1 ORDER BY id', [req.user.id])).rows;
    res.json({ keys: rows, certified: await isCertified(pool, req.user.id), max: MAX_KEYS });
  });

  R.delete('/api/passkeys/:id', authenticateToken, async (req, res) => {
    const r = await pool.query('DELETE FROM "Passkey" WHERE id = $1 AND "userId" = $2 RETURNING id', [Number(req.params.id) || 0, req.user.id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Clé introuvable' });
    res.json({ success: true });
  });

  // ---------- Connexion par clé (sans mot de passe) ----------
  R.post('/api/auth/passkey/options', limiter, async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    let allow = [];
    if (email) {
      allow = (await pool.query(
        `SELECT p."credentialId" FROM "Passkey" p JOIN "User" u ON u.id = p."userId" WHERE LOWER(u.email) = $1`, [email],
      )).rows.map((k) => ({ type: 'public-key', id: k.credentialId }));
    }
    res.json({ challenge: newChallenge({ kind: 'auth' }), rpId, timeout: 120000, userVerification: 'required', allowCredentials: allow });
  });

  R.post('/api/auth/passkey/verify', limiter, async (req, res) => {
    const fail = (code, msg) => res.status(code).json({ error: msg });
    try {
      const cred = req.body?.credential;
      const r = cred?.response;
      if (!cred?.id || !r?.clientDataJSON || !r?.authenticatorData || !r?.signature) return fail(400, 'Réponse invalide');
      const { raw, challenge } = checkClient(r.clientDataJSON, 'webauthn.get');
      if (!takeChallenge(challenge, 'auth')) return fail(400, 'La demande a expiré. Recommence.');
      const k = (await pool.query('SELECT * FROM "Passkey" WHERE "credentialId" = $1', [String(cred.id)])).rows[0];
      if (!k) return fail(401, 'Clé inconnue. Connecte-toi avec ton mot de passe.');
      const authData = fromB64u(r.authenticatorData);
      const auth = parseAuthData(authData);
      if (!auth.rpIdHash.equals(sha256(rpId)) || !auth.up || !auth.uv) return fail(401, 'Vérification refusée.');
      const key = crypto.createPublicKey({ key: Buffer.from(k.publicKey, 'base64'), format: 'der', type: 'spki' });
      const signed = Buffer.concat([authData, sha256(raw)]);
      const sig = fromB64u(r.signature);
      const valid = k.alg === -7 ? crypto.verify('sha256', signed, { key, dsaEncoding: 'der' }, sig) : crypto.verify('sha256', signed, key, sig);
      if (!valid) return fail(401, 'Signature invalide.');
      // Compteur : s'il existe, il doit avancer (sinon la clé a peut-être été copiée).
      if ((auth.counter > 0 || Number(k.counter) > 0) && auth.counter <= Number(k.counter)) return fail(401, 'Cette clé a été refusée par sécurité. Connecte-toi avec ton mot de passe.');
      const user = (await pool.query('SELECT * FROM "User" WHERE id = $1', [k.userId])).rows[0];
      if (!user) return fail(401, 'Compte introuvable');
      if (user.emailVerified === false) return fail(403, 'Confirme d’abord ton adresse e-mail.');
      if (!(await isCertified(pool, user.id))) return fail(403, 'Ta certification est terminée : connecte-toi avec ton mot de passe. Les clés se réactivent avec la certification.');
      const step = await securityApi.afterPassword(user, req, { strong: true });
      if (step.block) return fail(403, step.block);
      await pool.query('UPDATE "Passkey" SET counter = $1, "lastUsedAt" = NOW() WHERE id = $2', [auth.counter, k.id]);
      const lifecycle = accountDeps?.onLogin ? await accountDeps.onLogin(user) : { restored: false };
      res.json({
        success: true,
        token: signToken(user, step.deviceId),
        restored: lifecycle.restored,
        user: { id: user.id, email: user.email, name: user.name, role: user.role, artistName: user.artistName || null, profilePic: user.profilePic || null },
      });
    } catch (e) {
      console.error('Passkey connexion:', e.message);
      fail(400, 'Connexion par clé impossible. Utilise ton mot de passe.');
    }
  });
}
