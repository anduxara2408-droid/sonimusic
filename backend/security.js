// Sécurité des comptes : appareils connus, alertes de connexion, verrouillage après
// plusieurs mauvais mots de passe, vérification en deux étapes (e-mail ou appli),
// levée automatique des suspensions à durée limitée.
import { notify as pushNotify, notifyAdmins } from './notify.js';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { layout, para, list, hello, fmtDate, escapeHtmlEmail as esc } from './emails.js';
import { everyAligned } from './jobs.js';

export const SECURITY_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "suspendedUntil" TIMESTAMPTZ;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "failedLogins" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lockedUntil" TIMESTAMPTZ;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "twoFactorMethod" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "totpSecret" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "totpPending" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "backupCodes" TEXT[];
CREATE TABLE IF NOT EXISTS "UserDevice" (
  id             SERIAL PRIMARY KEY,
  "userId"       INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "deviceKey"    TEXT NOT NULL,
  label          TEXT,
  ip             TEXT,
  location       TEXT,
  "trustedUntil" TIMESTAMPTZ,
  "createdAt"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "lastSeenAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "revokedAt"    TIMESTAMPTZ,
  UNIQUE ("userId", "deviceKey")
);
CREATE TABLE IF NOT EXISTS "SecurityEvent" (
  id          SERIAL PRIMARY KEY,
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  label       TEXT,
  ip          TEXT,
  location    TEXT,
  "deviceId"  INTEGER,
  status      TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "SecurityEvent_user_idx" ON "SecurityEvent" ("userId", "createdAt" DESC);
CREATE TABLE IF NOT EXISTS "LoginChallenge" (
  id          TEXT PRIMARY KEY,
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "deviceKey" TEXT NOT NULL,
  label       TEXT,
  ip          TEXT,
  method      TEXT NOT NULL,
  "codeHash"  TEXT,
  attempts    INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const TRUST_DAYS = 30;
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// ---------- Appareil : nom lisible à partir du navigateur ----------
export const deviceLabel = (ua = '') => {
  const s = String(ua);
  const os = /Android/i.test(s) ? 'Android' : /iPhone/i.test(s) ? 'iPhone' : /iPad/i.test(s) ? 'iPad'
    : /Windows/i.test(s) ? 'Windows' : /Mac OS X|Macintosh/i.test(s) ? 'Mac' : /CrOS/i.test(s) ? 'Chromebook' : /Linux/i.test(s) ? 'Linux' : 'Appareil inconnu';
  const br = /SamsungBrowser/i.test(s) ? 'Samsung Internet' : /OPR\/|Opera/i.test(s) ? 'Opera' : /Edg\//i.test(s) ? 'Edge'
    : /Firefox\//i.test(s) ? 'Firefox' : /Chrome\//i.test(s) ? 'Chrome' : /Safari\//i.test(s) ? 'Safari' : 'Navigateur';
  return `${br} sur ${os}`;
};

const cleanIp = (ip = '') => String(ip).replace(/^::ffff:/, '').slice(0, 64);

// Lieu à partir de l'adresse IP (service gratuit, sans clé). Jamais bloquant.
// Précision : la ville de l'opérateur (comme Google, YouTube ou TikTok). Le lieu exact
// (GPS) n'est possible qu'avec l'accord de la personne : voir identity.js.
export const isPrivateIp = (ip) => {
  const s = String(ip || '').replace(/^::ffff:/, '').toLowerCase();
  return !s || s === '::1' || s === '1.2.3.4' || /^(127\.|10\.|0\.|169\.254\.|192\.168\.)/.test(s)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(s) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(s)
    || /^(fc|fd|fe80)/.test(s);
};
const geoCache = new Map();
export const locate = async (ip) => {
  const s = String(ip || '').replace(/^::ffff:/, '');
  if (isPrivateIp(s)) return null;
  const hit = geoCache.get(s);
  if (hit && hit.at > Date.now() - 6 * 3600000) return hit.v;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3000);
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(s)}?lang=fr&fields=success,city,region,country`, { signal: ctrl.signal });
    clearTimeout(t);
    const d = await r.json();
    if (!d?.success) return null;
    const parts = [d.city, d.region && d.region !== d.city ? d.region : null, d.country].filter(Boolean);
    const v = parts.join(', ').slice(0, 120) || null;
    if (geoCache.size > 2000) geoCache.clear();
    geoCache.set(s, { v, at: Date.now() });
    return v;
  } catch {
    return null;
  }
};

// ---------- TOTP (RFC 6238), sans bibliothèque ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32encode = (buf) => {
  let bits = ''; let out = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out;
};
const b32decode = (str) => {
  let bits = '';
  for (const c of String(str).replace(/=+$/, '').toUpperCase()) {
    const v = B32.indexOf(c);
    if (v >= 0) bits += v.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
};
export const totpAt = (secret, counter) => {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1000000).padStart(6, '0');
};
export const verifyTotp = (secret, code, now = Date.now()) => {
  const c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return false;
  const step = Math.floor(now / 30000);
  return [-1, 0, 1].some((d) => safeEq(totpAt(secret, step + d), c));
};

export function registerSecurityRoutes(app, deps) {
  const {
    pool, authenticateToken, rateLimit, sendEmail, signToken, invalidateUserCache, frontendUrl, jwtSecret, sendPasswordReset,
  } = deps;
  const limiter = rateLimit({ name: 'security', windowMs: 15 * 60 * 1000, max: 20 });
  const codeLimiter = rateLimit({ name: '2fa', windowMs: 15 * 60 * 1000, max: 15 });

  // Chiffrement du secret de l'appli d'authentification (AES-256-GCM).
  const encKey = crypto.createHash('sha256').update(`totp:${process.env.TOTP_KEY || jwtSecret}`).digest();
  const seal = (plain) => {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', encKey, iv);
    const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
  };
  const open = (sealed) => {
    const [iv, tag, data] = String(sealed).split('.').map((s) => Buffer.from(s, 'base64'));
    const d = crypto.createDecipheriv('aes-256-gcm', encKey, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString('utf8');
  };

  const actionToken = (eventId) => crypto.createHmac('sha256', jwtSecret).update(`sec:${eventId}`).digest('hex').slice(0, 40);
  const alertLinks = (eventId) => {
    const base = `${frontendUrl}/securite/alerte?e=${eventId}&t=${actionToken(eventId)}`;
    return { me: `${base}&a=me`, notMe: `${base}&a=notme` };
  };

  const clientInfo = (req) => {
    const raw = String(req.headers?.['x-device-id'] || '');
    const ua = String(req.headers?.['user-agent'] || '');
    const key = /^[a-f0-9]{32,64}$/i.test(raw) ? raw.toLowerCase() : `ua:${sha(ua).slice(0, 32)}`;
    return { deviceKey: sha(`dev:${key}`), label: deviceLabel(ua), ip: String(req.ip || '') };
  };

  const event = async (userId, type, info = {}, status = null) => (await pool.query(
    `INSERT INTO "SecurityEvent" ("userId", type, label, ip, location, "deviceId", status) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [userId, type, info.label || null, info.ip ? cleanIp(info.ip) : null, info.location || null, info.deviceId || null, status],
  )).rows[0].id;

  const backupCodes = async (userId) => {
    const codes = Array.from({ length: 10 }, () => crypto.randomBytes(5).toString('hex').toUpperCase().replace(/(.{5})/, '$1-'));
    await pool.query('UPDATE "User" SET "backupCodes" = $1 WHERE id = $2', [codes.map((c) => sha(`bk:${c}`)), userId]);
    return codes;
  };

  const securityMail = (u, { subject, title, body, cta, accent = 'blue', after }) => sendEmail({
    to: u.email,
    subject,
    html: layout({ preheader: title, badge: 'Sécurité', title, bodyHtml: hello(u.name) + body, cta, afterCtaHtml: after, accent, to: u.email }),
  }).catch(() => {});

  const detailsList = (info, when = new Date()) => list([
    `Appareil : <b>${info.label || 'inconnu'}</b>`,
    `Lieu approximatif : <b>${esc(info.location || 'inconnu')}</b>`,
    `Adresse IP : ${esc(String(info.ip || 'inconnue').replace(/^::ffff:/, ''))}`,
    `Date : ${fmtDate(when)}`,
  ]);

  // ---------- Étapes de connexion ----------

  // Avant de vérifier le mot de passe : compte verrouillé temporairement ?
  const lockMessage = (u) => {
    if (u.lockedUntil && new Date(u.lockedUntil) > new Date()) {
      const min = Math.max(1, Math.ceil((new Date(u.lockedUntil) - Date.now()) / 60000));
      return `Trop de tentatives. Par sécurité, la connexion à ce compte est bloquée pendant encore ${min} minute${min > 1 ? 's' : ''}.`;
    }
    return null;
  };

  const onBadPassword = async (u, req) => {
    const n = (u.failedLogins || 0) + 1;
    if (n < MAX_FAILED) {
      await pool.query('UPDATE "User" SET "failedLogins" = $1 WHERE id = $2', [n, u.id]);
      return;
    }
    const until = new Date(Date.now() + LOCK_MINUTES * 60000);
    await pool.query('UPDATE "User" SET "failedLogins" = 0, "lockedUntil" = $1 WHERE id = $2', [until, u.id]);
    const info = clientInfo(req);
    info.location = await locate(info.ip);
    const id = await event(u.id, 'login_locked', info);
    const links = alertLinks(id);
    pushNotify(pool, u.id, { type: 'security', title: 'Tentatives de connexion bloquées', message: `${LOCK_MINUTES} minutes de blocage après plusieurs mots de passe faux. Si ce n’était pas toi, change ton mot de passe.`, link: '/settings?tab=securite' });
    securityMail(u, {
      subject: 'Tentatives de connexion à ton compte DANBE MUSIC',
      title: 'Quelqu’un essaie de se connecter',
      accent: 'red',
      body: para(`Il y a eu ${MAX_FAILED} essais de mot de passe incorrects sur ton compte. Par sécurité, la connexion est bloquée pendant ${LOCK_MINUTES} minutes.`)
        + detailsList(info)
        + para('<b>C’était toi ?</b> Tu n’as rien à faire : attends quelques minutes ou réinitialise ton mot de passe.')
        + para('<b>Ce n’était pas toi ?</b> Appuie sur le bouton : tous les appareils seront déconnectés et tu recevras un lien pour choisir un nouveau mot de passe.'),
      cta: { label: 'Ce n’était pas moi : sécuriser mon compte', url: links.notMe },
      after: para(`<a href="${links.me}" style="color:#9ca3af">C’était moi</a>`),
    });
  };

  // Mot de passe correct : suspension expirée, 2FA, appareil nouveau.
  // Renvoie { block } ou { challenge } ou { ok, deviceId }.
  const afterPassword = async (u, req, { strong = false } = {}) => {
    await pool.query('UPDATE "User" SET "failedLogins" = 0, "lockedUntil" = NULL WHERE id = $1', [u.id]);
    if (u.accountStatus === 'SUSPENDED') {
      if (u.suspendedUntil && new Date(u.suspendedUntil) <= new Date()) {
        await liftSuspension(u);
        u.accountStatus = 'ACTIVE';
      } else {
        const end = u.suspendedUntil ? ` jusqu’au ${fmtDate(u.suspendedUntil)}. Il sera réactivé automatiquement à cette date` : '';
        return { block: `Ce compte est suspendu${end}. Contacte le service client si tu penses qu’il s’agit d’une erreur.` };
      }
    }
    const info = clientInfo(req);
    const dev = (await pool.query('SELECT * FROM "UserDevice" WHERE "userId" = $1 AND "deviceKey" = $2', [u.id, info.deviceKey])).rows[0];
    const trusted = dev && !dev.revokedAt && dev.trustedUntil && new Date(dev.trustedUntil) > new Date();
    if (u.twoFactorMethod && !trusted && !strong) { // « strong » : connexion par clé (déjà une double preuve)
      const token = crypto.randomBytes(24).toString('hex');
      let codeHash = null;
      if (u.twoFactorMethod === 'email') {
        const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
        codeHash = sha(`code:${token}:${code}`);
        sendCodeMail(u, code);
      }
      await pool.query('DELETE FROM "LoginChallenge" WHERE "userId" = $1 AND ("expiresAt" < NOW() OR "deviceKey" = $2)', [u.id, info.deviceKey]);
      await pool.query(
        `INSERT INTO "LoginChallenge" (id, "userId", "deviceKey", label, ip, method, "codeHash", "expiresAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7, NOW() + INTERVAL '10 minutes')`,
        [sha(token), u.id, info.deviceKey, info.label, info.ip, u.twoFactorMethod, codeHash],
      );
      const [name, domain] = String(u.email).split('@');
      return { challenge: { token, method: u.twoFactorMethod, email: `${name.slice(0, 2)}•••@${domain}` } };
    }
    const deviceId = await registerDevice(u, info);
    return { ok: true, deviceId };
  };

  const sendCodeMail = (u, code) => securityMail(u, {
    subject: `${code} est ton code de connexion DANBE MUSIC`,
    title: 'Ton code de connexion',
    body: para('Voici ton code pour terminer la connexion. Il est valable 10 minutes.')
      + `<p style="margin:18px 0;font-size:34px;font-weight:800;letter-spacing:10px;color:#ffffff;text-align:center">${code}</p>`
      + para('Ne le donne à personne, même à quelqu’un qui dit faire partie de l’équipe DANBE MUSIC. Si tu n’as pas essayé de te connecter, change ton mot de passe.'),
  });

  // Enregistre l'appareil ; alerte par e-mail si c'est une première connexion depuis cet appareil.
  const registerDevice = async (u, info, { trust = false } = {}) => {
    const existing = (await pool.query('SELECT * FROM "UserDevice" WHERE "userId" = $1 AND "deviceKey" = $2', [u.id, info.deviceKey])).rows[0];
    const location = await locate(info.ip);
    const trustedUntil = trust ? new Date(Date.now() + TRUST_DAYS * 86400000) : null;
    if (existing) {
      await pool.query(
        `UPDATE "UserDevice" SET "lastSeenAt" = NOW(), ip = $1, location = COALESCE($2, location), label = $3, "revokedAt" = NULL,
                "trustedUntil" = COALESCE($4, "trustedUntil") WHERE id = $5`,
        [cleanIp(info.ip), location, info.label, trustedUntil, existing.id],
      );
      if (existing.revokedAt) invalidateUserCache(u.id);
      return existing.id;
    }
    const known = Number((await pool.query('SELECT COUNT(*) FROM "UserDevice" WHERE "userId" = $1', [u.id])).rows[0].count);
    const id = (await pool.query(
      `INSERT INTO "UserDevice" ("userId", "deviceKey", label, ip, location, "trustedUntil") VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [u.id, info.deviceKey, info.label, cleanIp(info.ip), location, trustedUntil],
    )).rows[0].id;
    const evId = await event(u.id, 'new_device', { ...info, location, deviceId: id });
    if (known > 0) {
      pushNotify(pool, u.id, { type: 'security', title: 'Nouvelle connexion', message: `Connexion depuis ${info.label}${location ? ` (${location})` : ''}. Pas toi ? Va dans Paramètres, Sécurité.`, link: '/settings?tab=securite' });
      const links = alertLinks(evId);
      securityMail(u, {
        subject: 'Nouvelle connexion à ton compte DANBE MUSIC',
        title: 'Nouvelle connexion détectée',
        body: para('Ton compte vient d’être utilisé sur un appareil où tu ne t’étais jamais connecté.')
          + detailsList({ ...info, location })
          + para('<b>C’était toi ?</b> Appuie sur « C’est moi » ou ignore ce message.')
          + para('<b>Ce n’était pas toi ?</b> Appuie sur « Ce n’est pas moi » : on déconnecte tous les appareils et tu choisis un nouveau mot de passe.'),
        cta: { label: 'Ce n’est pas moi', url: links.notMe },
        accent: 'red',
        after: `<p style="margin:14px 0 0;text-align:center"><a href="${links.me}" style="display:inline-block;padding:10px 22px;border-radius:999px;border:1px solid #374151;color:#e5e7eb;text-decoration:none;font-weight:600">C’est moi</a></p>`,
      });
    }
    return id;
  };

  const liftSuspension = async (u) => {
    await pool.query(`UPDATE "User" SET "accountStatus" = 'ACTIVE', "closeReason" = NULL, "suspendedUntil" = NULL WHERE id = $1 AND "accountStatus" = 'SUSPENDED'`, [u.id]);
    await pool.query(`UPDATE "Song" SET status = 'ACCEPTED' WHERE "artistId" = $1 AND status = 'ACCOUNT_HIDDEN'`, [u.id]);
    invalidateUserCache(u.id);
    securityMail(u, {
      subject: 'Ton compte DANBE MUSIC est de nouveau actif',
      title: 'Suspension terminée',
      accent: 'green',
      body: para('La période de suspension de ton compte est terminée. Tu peux de nouveau te connecter, et ta musique est de nouveau visible.')
        + para('Merci de respecter les règles de la communauté pour éviter une nouvelle suspension.'),
      cta: { label: 'Me connecter', url: `${frontendUrl}/login` },
    });
  };

  // Tâche régulière : lever les suspensions arrivées à échéance, nettoyer les défis expirés.
  const securityTick = async () => {
    const { rows } = await pool.query(`SELECT id, email, name FROM "User" WHERE "accountStatus" = 'SUSPENDED' AND "suspendedUntil" IS NOT NULL AND "suspendedUntil" <= NOW()`);
    for (const u of rows) await liftSuspension(u).catch((e) => console.error('Levée de suspension', u.id, e.message));
    await pool.query(`DELETE FROM "LoginChallenge" WHERE "expiresAt" < NOW() - INTERVAL '1 day'`);
    await pool.query(`DELETE FROM "SecurityEvent" WHERE "createdAt" < NOW() - INTERVAL '180 days'`);
  };
  if (!deps.disableJobs) {
    setTimeout(() => securityTick().catch((e) => console.error('Tâche sécurité:', e.message)), 30 * 1000).unref?.();
    everyAligned(() => securityTick().catch((e) => console.error('Tâche sécurité:', e.message)));
  }

  // ---------- Routes ----------

  // Deuxième étape de la connexion.
  app.post('/api/auth/2fa/verify', codeLimiter, async (req, res) => {
    try {
      const token = String(req.body?.token || '');
      const code = String(req.body?.code || '').trim().toUpperCase();
      const ch = token && (await pool.query('SELECT * FROM "LoginChallenge" WHERE id = $1', [sha(token)])).rows[0];
      if (!ch || new Date(ch.expiresAt) < new Date()) return res.status(400).json({ error: 'Code expiré. Reconnecte-toi.', expired: true });
      if (ch.attempts >= 5) return res.status(429).json({ error: 'Trop d’essais. Reconnecte-toi.', expired: true });
      await pool.query('UPDATE "LoginChallenge" SET attempts = attempts + 1 WHERE id = $1', [ch.id]);
      const u = (await pool.query('SELECT * FROM "User" WHERE id = $1', [ch.userId])).rows[0];
      if (!u) return res.status(400).json({ error: 'Compte introuvable', expired: true });
      let valid = false;
      if (/^[A-F0-9]{5}-[A-F0-9]{5}$/.test(code)) {
        const h = sha(`bk:${code}`);
        if ((u.backupCodes || []).includes(h)) {
          valid = true;
          await pool.query('UPDATE "User" SET "backupCodes" = array_remove("backupCodes", $1) WHERE id = $2', [h, u.id]);
          await event(u.id, 'backup_code_used', { label: ch.label, ip: ch.ip });
        }
      } else if (ch.method === 'email') {
        valid = Boolean(ch.codeHash) && safeEq(ch.codeHash, sha(`code:${token}:${code.replace(/\s/g, '')}`));
      } else if (ch.method === 'totp' && u.totpSecret) {
        valid = verifyTotp(open(u.totpSecret), code);
      }
      if (!valid) return res.status(400).json({ error: 'Code incorrect' });
      await pool.query('DELETE FROM "LoginChallenge" WHERE id = $1', [ch.id]);
      const deviceId = await registerDevice(u, { deviceKey: ch.deviceKey, label: ch.label, ip: ch.ip }, { trust: req.body?.trust === true });
      const lifecycle = deps.onLogin ? await deps.onLogin(u) : { restored: false };
      res.json({
        success: true, token: signToken(u, deviceId), restored: lifecycle.restored,
        user: { id: u.id, email: u.email, name: u.name, role: u.role, artistName: u.artistName || null, profilePic: u.profilePic || null },
      });
    } catch (e) {
      console.error('Erreur 2FA:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.post('/api/auth/2fa/resend', codeLimiter, async (req, res) => {
    try {
      const token = String(req.body?.token || '');
      const ch = token && (await pool.query('SELECT * FROM "LoginChallenge" WHERE id = $1', [sha(token)])).rows[0];
      if (!ch || ch.method !== 'email' || new Date(ch.expiresAt) < new Date()) return res.status(400).json({ error: 'Reconnecte-toi.', expired: true });
      const u = (await pool.query('SELECT id, email, name FROM "User" WHERE id = $1', [ch.userId])).rows[0];
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      await pool.query(`UPDATE "LoginChallenge" SET "codeHash" = $1, "expiresAt" = NOW() + INTERVAL '10 minutes' WHERE id = $2`, [sha(`code:${token}:${code}`), ch.id]);
      sendCodeMail(u, code);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Lien « C'est moi / Ce n'est pas moi » des e-mails d'alerte.
  app.post('/api/security/alert', limiter, async (req, res) => {
    try {
      const id = Number(req.body?.e);
      const t = String(req.body?.t || '');
      const a = req.body?.a === 'notme' ? 'notme' : 'me';
      if (!Number.isInteger(id) || !safeEq(t, actionToken(id))) return res.status(400).json({ error: 'Lien invalide' });
      const ev = (await pool.query(`SELECT * FROM "SecurityEvent" WHERE id = $1 AND "createdAt" > NOW() - INTERVAL '14 days'`, [id])).rows[0];
      if (!ev) return res.status(400).json({ error: 'Ce lien a expiré. Si tu as un doute, change ton mot de passe.' });
      const u = (await pool.query('SELECT id, email, name FROM "User" WHERE id = $1', [ev.userId])).rows[0];
      if (!u) return res.status(400).json({ error: 'Compte introuvable' });
      if (a === 'me') {
        await pool.query(`UPDATE "SecurityEvent" SET status = 'confirmed' WHERE id = $1 AND status IS NULL`, [id]);
        return res.json({ success: true, action: 'me' });
      }
      if (ev.status !== 'secured') {
        await pool.query(`UPDATE "User" SET "tokenVersion" = "tokenVersion" + 1 WHERE id = $1`, [u.id]);
        await pool.query(`UPDATE "UserDevice" SET "revokedAt" = NOW(), "trustedUntil" = NULL WHERE "userId" = $1 AND "revokedAt" IS NULL`, [u.id]);
        await pool.query(`UPDATE "SecurityEvent" SET status = 'secured' WHERE id = $1`, [id]);
        invalidateUserCache(u.id);
        await event(u.id, 'account_secured', {});
        await sendPasswordReset(u.email).catch(() => {});
      }
      res.json({ success: true, action: 'notme' });
    } catch (e) {
      console.error('Erreur alerte sécurité:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  const me = async (req) => (await pool.query('SELECT * FROM "User" WHERE id = $1', [req.user.id])).rows[0];
  const checkPassword = async (u, pw) => typeof pw === 'string' && pw.length > 0 && bcrypt.compare(pw, u.password);

  app.get('/api/security', authenticateToken, async (req, res) => {
    try {
      const u = await me(req);
      const devices = (await pool.query(
        `SELECT id, label, ip, location, "locationSource", "createdAt", "lastSeenAt", "trustedUntil" > NOW() AS trusted
           FROM "UserDevice" WHERE "userId" = $1 AND "revokedAt" IS NULL ORDER BY "lastSeenAt" DESC`, [u.id],
      )).rows.map((d) => ({ ...d, current: d.id === req.user.did }));
      const events = (await pool.query(
        `SELECT id, type, label, ip, location, status, "createdAt" FROM "SecurityEvent" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 20`, [u.id],
      )).rows;
      res.json({ twoFactorMethod: u.twoFactorMethod || null, backupCodesLeft: (u.backupCodes || []).length, devices, events });
    } catch (e) {
      console.error('Erreur sécurité:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.delete('/api/security/devices/:id', authenticateToken, async (req, res) => {
    const id = Number(req.params.id);
    const r = await pool.query(`UPDATE "UserDevice" SET "revokedAt" = NOW(), "trustedUntil" = NULL WHERE id = $1 AND "userId" = $2 RETURNING id`, [id, req.user.id]).catch(() => ({ rows: [] }));
    if (!r.rows.length) return res.status(404).json({ error: 'Appareil introuvable' });
    invalidateUserCache(req.user.id);
    await event(req.user.id, 'device_revoked', { deviceId: id }).catch(() => {});
    res.json({ success: true, current: id === req.user.did });
  });

  app.post('/api/security/devices/revoke-others', authenticateToken, async (req, res) => {
    try {
      const u = await me(req);
      // On change la version des jetons et on en redonne un à cet appareil seulement.
      await pool.query(`UPDATE "UserDevice" SET "revokedAt" = NOW(), "trustedUntil" = NULL WHERE "userId" = $1 AND id <> $2 AND "revokedAt" IS NULL`, [u.id, req.user.did || 0]);
      const tv = (await pool.query(`UPDATE "User" SET "tokenVersion" = "tokenVersion" + 1 WHERE id = $1 RETURNING "tokenVersion"`, [u.id])).rows[0].tokenVersion;
      invalidateUserCache(u.id);
      await event(u.id, 'revoke_others', clientInfo(req));
      res.json({ success: true, token: signToken({ ...u, tokenVersion: tv }, req.user.did) });
    } catch (e) {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  const twoFaMail = (u, enabled, method) => securityMail(u, {
    subject: enabled ? 'Vérification en deux étapes activée' : 'Vérification en deux étapes désactivée',
    title: enabled ? 'Ton compte est mieux protégé' : 'Vérification en deux étapes désactivée',
    accent: enabled ? 'green' : 'red',
    body: enabled
      ? para(`La vérification en deux étapes est activée (${method === 'totp' ? 'appli d’authentification' : 'code par e-mail'}). À chaque connexion depuis un nouvel appareil, un code te sera demandé.`)
        + para('Garde tes codes de secours dans un endroit sûr : ils te permettent de te connecter si tu perds l’accès à ton téléphone ou à ta boîte e-mail.')
      : para('La vérification en deux étapes vient d’être désactivée sur ton compte. Si ce n’est pas toi, change immédiatement ton mot de passe.'),
    cta: { label: 'Voir la sécurité de mon compte', url: `${frontendUrl}/settings?tab=securite` },
  });

  app.post('/api/security/2fa/email', authenticateToken, limiter, async (req, res) => {
    const u = await me(req);
    if (!(await checkPassword(u, req.body?.password))) return res.status(400).json({ error: 'Mot de passe incorrect' });
    await pool.query(`UPDATE "User" SET "twoFactorMethod" = 'email', "totpSecret" = NULL, "totpPending" = NULL WHERE id = $1`, [u.id]);
    const codes = await backupCodes(u.id);
    await event(u.id, '2fa_enabled', clientInfo(req));
    twoFaMail(u, true, 'email');
    res.json({ success: true, method: 'email', backupCodes: codes });
  });

  app.post('/api/security/2fa/totp/setup', authenticateToken, limiter, async (req, res) => {
    const u = await me(req);
    if (!(await checkPassword(u, req.body?.password))) return res.status(400).json({ error: 'Mot de passe incorrect' });
    const secret = b32encode(crypto.randomBytes(20));
    await pool.query('UPDATE "User" SET "totpPending" = $1 WHERE id = $2', [seal(secret), u.id]);
    const label = encodeURIComponent(`DANBE MUSIC:${u.email}`);
    res.json({ secret: secret.replace(/(.{4})/g, '$1 ').trim(), otpauthUrl: `otpauth://totp/${label}?secret=${secret}&issuer=DANBE MUSIC&digits=6&period=30` });
  });

  app.post('/api/security/2fa/totp/confirm', authenticateToken, codeLimiter, async (req, res) => {
    const u = await me(req);
    if (!u.totpPending) return res.status(400).json({ error: 'Recommence la configuration' });
    const secret = open(u.totpPending);
    if (!verifyTotp(secret, req.body?.code)) return res.status(400).json({ error: 'Code incorrect. Vérifie l’heure de ton téléphone et réessaie.' });
    await pool.query(`UPDATE "User" SET "twoFactorMethod" = 'totp', "totpSecret" = "totpPending", "totpPending" = NULL WHERE id = $1`, [u.id]);
    const codes = await backupCodes(u.id);
    await event(u.id, '2fa_enabled', clientInfo(req));
    twoFaMail(u, true, 'totp');
    res.json({ success: true, method: 'totp', backupCodes: codes });
  });

  app.post('/api/security/2fa/disable', authenticateToken, limiter, async (req, res) => {
    const u = await me(req);
    if (!(await checkPassword(u, req.body?.password))) return res.status(400).json({ error: 'Mot de passe incorrect' });
    await pool.query(`UPDATE "User" SET "twoFactorMethod" = NULL, "totpSecret" = NULL, "totpPending" = NULL, "backupCodes" = NULL WHERE id = $1`, [u.id]);
    await pool.query(`UPDATE "UserDevice" SET "trustedUntil" = NULL WHERE "userId" = $1`, [u.id]);
    await event(u.id, '2fa_disabled', clientInfo(req));
    twoFaMail(u, false);
    res.json({ success: true });
  });

  app.post('/api/security/2fa/backup-codes', authenticateToken, limiter, async (req, res) => {
    const u = await me(req);
    if (!u.twoFactorMethod) return res.status(400).json({ error: 'Active d’abord la vérification en deux étapes' });
    if (!(await checkPassword(u, req.body?.password))) return res.status(400).json({ error: 'Mot de passe incorrect' });
    res.json({ success: true, backupCodes: await backupCodes(u.id) });
  });

  return { lockMessage, onBadPassword, afterPassword, securityTick, liftSuspension, clientInfo };
}
