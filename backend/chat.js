// Messagerie privée chiffrée de bout en bout.
//
// Chaque appareil crée sa propre paire de clés (ECDH P-256) dans le navigateur. La clé privée
// ne quitte jamais l'appareil ; le serveur ne reçoit que la clé publique.
// Pour chaque message, le navigateur de l'expéditeur tire une clé AES-256 au hasard, chiffre le
// texte, puis « emballe » cette clé pour chaque appareil des deux participants. Le serveur stocke
// uniquement des données chiffrées : ni l'équipe SONIMUSIC ni un pirate de la base ne peut lire
// les messages. Un signalement se fait en envoyant volontairement le texte du message concerné.
import crypto from 'crypto';
import { notify, notifyAdmins, nameOf } from './notify.js';
import { simpleTpl, para, escapeHtmlEmail as esc } from './emails.js';
import { certSql, isCertified } from './badge.js';
import { everyAligned } from './jobs.js';
import { presign, storageConfigured, buckets, headObject, deleteObject } from './s3.js';

export const CHAT_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "showPresence" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "showReadReceipts" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastActiveAt" TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS "ChatKey" (
  id            SERIAL PRIMARY KEY,
  "userId"      INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "publicKey"   TEXT NOT NULL,
  fingerprint   TEXT NOT NULL,
  label         TEXT,
  "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "lastUsedAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "revokedAt"   TIMESTAMPTZ,
  UNIQUE ("userId", fingerprint)
);
CREATE TABLE IF NOT EXISTS "ChatConversation" (
  id              SERIAL PRIMARY KEY,
  "userLow"       INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "userHigh"      INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "createdBy"     INTEGER NOT NULL,
  status          TEXT NOT NULL DEFAULT 'REQUEST',
  "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "lastMessageAt" TIMESTAMPTZ,
  UNIQUE ("userLow", "userHigh")
);
CREATE TABLE IF NOT EXISTS "ChatState" (
  "conversationId" INTEGER NOT NULL REFERENCES "ChatConversation"(id) ON DELETE CASCADE,
  "userId"         INTEGER NOT NULL,
  "lastReadId"     BIGINT NOT NULL DEFAULT 0,
  "clearedId"      BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY ("conversationId", "userId")
);
ALTER TABLE "ChatState" ADD COLUMN IF NOT EXISTS "lastDeliveredId" BIGINT NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS "ChatMessage" (
  id               BIGSERIAL PRIMARY KEY,
  "conversationId" INTEGER NOT NULL REFERENCES "ChatConversation"(id) ON DELETE CASCADE,
  "senderId"       INTEGER NOT NULL,
  "senderKeyId"    INTEGER NOT NULL,
  iv               TEXT,
  body             TEXT,
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "deletedAt"      TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS "ChatMessage_conv_idx" ON "ChatMessage" ("conversationId", id);
CREATE TABLE IF NOT EXISTS "ChatEnvelope" (
  "messageId" BIGINT NOT NULL REFERENCES "ChatMessage"(id) ON DELETE CASCADE,
  "keyId"     INTEGER NOT NULL,
  iv          TEXT NOT NULL,
  wrapped     TEXT NOT NULL,
  PRIMARY KEY ("messageId", "keyId")
);
CREATE TABLE IF NOT EXISTS "ChatAttachment" (
  id               BIGSERIAL PRIMARY KEY,
  "conversationId" INTEGER NOT NULL REFERENCES "ChatConversation"(id) ON DELETE CASCADE,
  "uploaderId"     INTEGER NOT NULL,
  kind             TEXT NOT NULL,
  key              TEXT NOT NULL,
  size             BIGINT NOT NULL DEFAULT 0,
  "messageId"      BIGINT,
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "ChatAttachment_conv_idx" ON "ChatAttachment" ("conversationId");
CREATE TABLE IF NOT EXISTS "ChatBlock" (
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "blockedId" INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("userId", "blockedId")
);
`;

const MAX_KEYS = 10;
const VOICE_MAX = 4 * 1024 * 1024; // message vocal : 4 Mo
const FILE_MAX = 20 * 1024 * 1024; // fichier : 20 Mo
const ATTACH_DAYS = 30; // conservation des pièces jointes
const REQUEST_LIMIT = 3; // messages avant que le destinataire accepte
const B64 = /^[A-Za-z0-9+/_=-]+$/;
const isB64 = (s, max) => typeof s === 'string' && s.length > 0 && s.length <= max && B64.test(s);

// Clé publique au format JWK, courbe P-256, sans partie privée.
const parseJwk = (input) => {
  let j = input;
  if (typeof j === 'string') { try { j = JSON.parse(j); } catch { return null; } }
  if (!j || j.kty !== 'EC' || j.crv !== 'P-256' || j.d) return null;
  if (!isB64(j.x, 64) || !isB64(j.y, 64)) return null;
  try {
    crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: j.x, y: j.y }, format: 'jwk' });
  } catch { return null; }
  return { kty: 'EC', crv: 'P-256', x: j.x, y: j.y };
};

export function registerChatRoutes(app, deps) {
  const { pool, authenticateToken, rateLimit, sendEmail, frontendUrl } = deps;
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const R = Object.fromEntries(['get', 'post', 'delete'].map((m) => [m, (path, ...hs) => app[m](path, authenticateToken, ...hs.map(wrap))]));
  const sendLimiter = rateLimit({ name: 'chat-send', windowMs: 60 * 1000, max: 40 });
  const startLimiter = rateLimit({ name: 'chat-start', windowMs: 60 * 60 * 1000, max: 20 });

  const me = async (req) => (await pool.query('SELECT id, role, "accountStatus", "showPresence", "showReadReceipts", "lastActiveAt", "disabledFeatures" FROM "User" WHERE id = $1', [req.user.id])).rows[0];
  const requireChatUser = async (req, res, next) => {
    const u = await me(req);
    if (!u || u.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Compte indisponible' });
    if (u.role === 'ADMIN') return res.status(403).json({ error: 'La messagerie n’est pas disponible pour le compte administrateur. Utilise le service client.' });
    if (u.disabledFeatures?.includes('MESSAGES')) return res.status(403).json({ error: 'La messagerie est désactivée sur ton compte. Contacte le service client.' });
    req.me = u;
    // Présence en ligne : on note l'activité (au plus une écriture toutes les 30 secondes).
    if (!u.lastActiveAt || Date.now() - new Date(u.lastActiveAt) > 30000) {
      pool.query('UPDATE "User" SET "lastActiveAt" = NOW() WHERE id = $1', [u.id]).catch(() => {});
    }
    next();
  };
  const ONLINE_MS = 75 * 1000;
  // Présence visible seulement si les DEUX personnes la partagent (comme sur WhatsApp).
  const presenceOf = (viewer, p) => {
    if (!viewer.showPresence || !p?.showPresence || !p.lastActiveAt) return null;
    const ago = Date.now() - new Date(p.lastActiveAt);
    return { online: ago < ONLINE_MS, lastActiveAt: ago < 7 * 86400000 ? p.lastActiveAt : null };
  };
  const blocked = async (a, b) => (await pool.query(
    'SELECT "userId" FROM "ChatBlock" WHERE ("userId" = $1 AND "blockedId" = $2) OR ("userId" = $2 AND "blockedId" = $1)', [a, b],
  )).rows;
  const activeKeys = async (userIds) => (await pool.query(
    `SELECT id, "userId", "publicKey", label, "createdAt" FROM "ChatKey"
      WHERE "userId" = ANY($1::int[]) AND "revokedAt" IS NULL AND "lastUsedAt" > NOW() - INTERVAL '180 days' ORDER BY id`, [userIds],
  )).rows.map((k) => ({ ...k, publicKey: JSON.parse(k.publicKey) }));
  const other = (c, uid) => (c.userLow === uid ? c.userHigh : c.userLow);
  // Une demande refusée ressemble, pour l'expéditeur, à une demande toujours en attente :
  // il ne sait ni si elle a été lue, ni si elle a été refusée.
  const statusFor = (c, uid) => (c.status === 'DECLINED' && c.createdBy === uid ? 'REQUEST' : c.status);
  const loadConv = async (req, res) => {
    const c = (await pool.query('SELECT * FROM "ChatConversation" WHERE id = $1', [Number(req.params.id)])).rows[0];
    if (!c || (c.userLow !== req.me.id && c.userHigh !== req.me.id)) { res.status(404).json({ error: 'Conversation introuvable' }); return null; }
    return c;
  };
  const person = async (id) => (await pool.query(
    `SELECT id, name, "artistName", email, "profilePic", role, "accountStatus", "labelVerified", "showPresence", "lastActiveAt", ${certSql('"User"')} AS certified FROM "User" WHERE id = $1`, [id],
  )).rows[0];
  const publicPerson = (p) => p && ({ id: p.id, name: p.artistName || p.name, profilePic: p.profilePic, role: p.role, active: p.accountStatus === 'ACTIVE', verified: Boolean(p.labelVerified || p.certified), certified: Boolean(p.certified) });

  // ---------- Clés des appareils ----------
  R.post('/api/chat/keys', requireChatUser, async (req, res) => {
    const jwk = parseJwk(req.body?.publicKey);
    if (!jwk) return res.status(400).json({ error: 'Clé publique invalide' });
    const fingerprint = crypto.createHash('sha256').update(`${jwk.x}.${jwk.y}`).digest('hex');
    const label = String(req.body?.label || '').slice(0, 80) || null;
    const row = (await pool.query(
      `INSERT INTO "ChatKey" ("userId", "publicKey", fingerprint, label) VALUES ($1,$2,$3,$4)
       ON CONFLICT ("userId", fingerprint) DO UPDATE SET "lastUsedAt" = NOW(), "revokedAt" = NULL, label = COALESCE(EXCLUDED.label, "ChatKey".label)
       RETURNING id`, [req.me.id, JSON.stringify(jwk), fingerprint, label],
    )).rows[0];
    // Au-delà de 10 appareils, les plus anciens sont retirés.
    await pool.query(
      `UPDATE "ChatKey" SET "revokedAt" = NOW() WHERE "userId" = $1 AND "revokedAt" IS NULL AND id NOT IN
         (SELECT id FROM "ChatKey" WHERE "userId" = $1 AND "revokedAt" IS NULL ORDER BY "lastUsedAt" DESC LIMIT ${MAX_KEYS})`, [req.me.id],
    );
    res.json({ keyId: row.id });
  });

  R.get('/api/chat/keys/mine', requireChatUser, async (req, res) => {
    res.json((await pool.query(
      `SELECT id, label, "createdAt", "lastUsedAt" FROM "ChatKey" WHERE "userId" = $1 AND "revokedAt" IS NULL ORDER BY "lastUsedAt" DESC`, [req.me.id],
    )).rows);
  });

  R.delete('/api/chat/keys/:id', requireChatUser, async (req, res) => {
    await pool.query('UPDATE "ChatKey" SET "revokedAt" = NOW() WHERE id = $1 AND "userId" = $2', [Number(req.params.id), req.me.id]);
    res.json({ success: true });
  });

  // ---------- Conversations ----------
  R.post('/api/chat/conversations', requireChatUser, startLimiter, async (req, res) => {
    const target = Number(req.body?.userId);
    if (!target || target === req.me.id) return res.status(400).json({ error: 'Destinataire invalide' });
    const t = await person(target);
    if (!t || t.accountStatus !== 'ACTIVE') return res.status(404).json({ error: 'Ce compte n’est pas disponible.' });
    if (t.role === 'ADMIN') return res.status(400).json({ error: 'Pour joindre l’équipe, utilise le service client.' });
    if ((await blocked(req.me.id, target)).length) return res.status(403).json({ error: 'Impossible d’écrire à ce compte.' });
    const [low, high] = req.me.id < target ? [req.me.id, target] : [target, req.me.id];
    let c = (await pool.query('SELECT * FROM "ChatConversation" WHERE "userLow" = $1 AND "userHigh" = $2', [low, high])).rows[0];
    if (!c) {
      c = (await pool.query(
        `INSERT INTO "ChatConversation" ("userLow", "userHigh", "createdBy") VALUES ($1,$2,$3)
         ON CONFLICT ("userLow", "userHigh") DO UPDATE SET "userLow" = EXCLUDED."userLow" RETURNING *`, [low, high, req.me.id],
      )).rows[0];
    }
    res.json({ id: c.id });
  });

  R.get('/api/chat/conversations', requireChatUser, async (req, res) => {
    const rows = (await pool.query(
      `SELECT c.*, s."lastReadId", s."clearedId",
              (SELECT MAX(id) FROM "ChatMessage" m WHERE m."conversationId" = c.id) AS "lastId",
              (SELECT "senderId" FROM "ChatMessage" m WHERE m."conversationId" = c.id ORDER BY id DESC LIMIT 1) AS "lastSenderId",
              (SELECT COUNT(*)::int FROM "ChatMessage" m WHERE m."conversationId" = c.id AND m."senderId" <> $1 AND m.id > COALESCE(s."lastReadId", 0) AND m."deletedAt" IS NULL) AS unread
         FROM "ChatConversation" c LEFT JOIN "ChatState" s ON s."conversationId" = c.id AND s."userId" = $1
        WHERE ($1 IN (c."userLow", c."userHigh")) AND c."lastMessageAt" IS NOT NULL
        ORDER BY c."lastMessageAt" DESC LIMIT 100`, [req.me.id],
    )).rows.filter((c) => Number(c.lastId || 0) > Number(c.clearedId || 0) && !(c.status === 'DECLINED' && c.createdBy !== req.me.id));
    const people = new Map();
    for (const c of rows) {
      const oid = other(c, req.me.id);
      if (!people.has(oid)) { const pp = await person(oid); people.set(oid, { ...publicPerson(pp), presence: presenceOf(req.me, pp) }); }
    }
    const blocks = new Set((await pool.query('SELECT "blockedId" FROM "ChatBlock" WHERE "userId" = $1', [req.me.id])).rows.map((r) => r.blockedId));
    res.set('Cache-Control', 'no-store');
    res.json(rows.map((c) => ({
      id: c.id, status: statusFor(c, req.me.id), lastMessageAt: c.lastMessageAt, lastSenderId: c.lastSenderId, unread: c.unread,
      isRequest: c.status === 'REQUEST' && c.createdBy !== req.me.id,
      other: people.get(other(c, req.me.id)), blockedByMe: blocks.has(other(c, req.me.id)),
    })));
  });

  R.get('/api/chat/unread', requireChatUser, async (req, res) => {
    const n = (await pool.query(
      `SELECT COUNT(*)::int AS n FROM "ChatMessage" m JOIN "ChatConversation" c ON c.id = m."conversationId"
         LEFT JOIN "ChatState" s ON s."conversationId" = c.id AND s."userId" = $1
        WHERE $1 IN (c."userLow", c."userHigh") AND c.status <> 'DECLINED' AND m."senderId" <> $1 AND m."deletedAt" IS NULL
          AND m.id > GREATEST(COALESCE(s."lastReadId", 0), COALESCE(s."clearedId", 0))
          AND NOT EXISTS (SELECT 1 FROM "ChatBlock" b WHERE b."userId" = $1 AND b."blockedId" = m."senderId")`, [req.me.id],
    )).rows[0].n;
    // Tant que l'application est ouverte, les messages reçus sont « délivrés » (✓✓). Aucune écriture si rien n'a changé.
    pool.query(
      `INSERT INTO "ChatState" ("conversationId", "userId", "lastDeliveredId")
         SELECT c.id, $1::int, MAX(m.id) FROM "ChatConversation" c JOIN "ChatMessage" m ON m."conversationId" = c.id
          WHERE $1 IN (c."userLow", c."userHigh") AND c.status <> 'DECLINED' AND m."senderId" <> $1 GROUP BY c.id
       ON CONFLICT ("conversationId", "userId") DO UPDATE SET "lastDeliveredId" = EXCLUDED."lastDeliveredId" WHERE "ChatState"."lastDeliveredId" < EXCLUDED."lastDeliveredId"`, [req.me.id],
    ).catch(() => {});
    res.set('Cache-Control', 'no-store');
    res.json({ count: n });
  });

  R.get('/api/chat/conversations/:id', requireChatUser, async (req, res) => {
    const c = await loadConv(req, res);
    if (!c) return;
    const oid = other(c, req.me.id);
    const blocks = await blocked(req.me.id, oid);
    const sent = Number((await pool.query('SELECT COUNT(*) FROM "ChatMessage" WHERE "conversationId" = $1 AND "senderId" = $2', [c.id, req.me.id])).rows[0].count);
    const op = await person(oid);
    res.set('Cache-Control', 'no-store');
    res.json({
      id: c.id, status: statusFor(c, req.me.id), createdBy: c.createdBy, other: publicPerson(op), meCertified: await isCertified(pool, req.me.id),
      presence: blocks.length ? null : presenceOf(req.me, op),
      ...(await (async () => { const o = await otherRead(c, oid, req.me); return { otherLastReadId: o.read, otherDeliveredId: o.delivered }; })()),
      isRequest: c.status === 'REQUEST' && c.createdBy !== req.me.id,
      requestLeft: statusFor(c, req.me.id) === 'REQUEST' && c.createdBy === req.me.id ? Math.max(0, REQUEST_LIMIT - sent) : null,
      blockedByMe: blocks.some((b) => b.userId === req.me.id), blockedMe: blocks.some((b) => b.userId === oid),
      keys: await activeKeys([req.me.id, oid]),
    });
  });

  // « Vu » : seulement quand la conversation est acceptée. Tant qu'une demande n'est pas
  // acceptée, l'expéditeur ne sait pas si son message a été lu.
  // Coches : ✓ envoyé, ✓✓ reçu (l'autre a l'application ouverte), ✓✓ bleus lu. Les coches « lu » ne s'affichent que si les DEUX personnes les ont activées (comme WhatsApp).
  const otherRead = async (c, oid, viewer) => {
    if (c.status !== 'ACTIVE') return { read: null, delivered: null };
    const r = (await pool.query(
      `SELECT s."lastReadId", s."lastDeliveredId", u."showReadReceipts" FROM "User" u LEFT JOIN "ChatState" s ON s."conversationId" = $1 AND s."userId" = u.id WHERE u.id = $2`, [c.id, oid],
    )).rows[0] || {};
    const readId = Number(r.lastReadId || 0);
    const receipts = viewer?.showReadReceipts !== false && r.showReadReceipts !== false;
    return { read: receipts ? readId : null, delivered: Math.max(Number(r.lastDeliveredId || 0), readId) };
  };

  // État léger, interrogé souvent pendant qu'une conversation est ouverte.
  R.get('/api/chat/conversations/:id/status', requireChatUser, async (req, res) => {
    const c = await loadConv(req, res);
    if (!c) return;
    const oid = other(c, req.me.id);
    const blocks = await blocked(req.me.id, oid);
    const op = await person(oid);
    res.set('Cache-Control', 'no-store');
    res.json({ status: statusFor(c, req.me.id), presence: blocks.length ? null : presenceOf(req.me, op), ...(await (async () => { const o = await otherRead(c, oid, req.me); return { otherLastReadId: o.read, otherDeliveredId: o.delivered }; })()) });
  });

  R.get('/api/chat/settings', requireChatUser, async (req, res) => {
    res.json({ showPresence: req.me.showPresence, showReadReceipts: req.me.showReadReceipts });
  });
  R.post('/api/chat/settings', requireChatUser, async (req, res) => {
    const showPresence = req.body?.showPresence === undefined ? req.me.showPresence : req.body.showPresence !== false;
    const showReadReceipts = req.body?.showReadReceipts === undefined ? req.me.showReadReceipts : req.body.showReadReceipts !== false;
    await pool.query('UPDATE "User" SET "showPresence" = $1, "showReadReceipts" = $2 WHERE id = $3', [showPresence, showReadReceipts, req.me.id]);
    res.json({ showPresence, showReadReceipts });
  });

  // Demande de message : notification + e-mail au destinataire (une seule fois par conversation).
  const announceRequest = async (c, fromId, toUser) => {
    const who = await nameOf(pool, fromId);
    const inserted = await notify(pool, toUser.id, { type: 'message', title: 'Nouvelle demande de message', message: `${who} veut t’écrire. Accepte la demande pour lui répondre.`, link: `/messages/${c.id}`, actorId: fromId, dedupeKey: `chatreq:${c.id}` });
    if (inserted && sendEmail && toUser.email) {
      sendEmail({ to: toUser.email, ...simpleTpl({
        subject: `${who} veut t’écrire sur SONIMUSIC`, title: 'Nouvelle demande de message', badge: 'Messagerie', accent: 'blue', to: toUser.email,
        bodyHtml: para(`<b>${esc(who)}</b> t’a envoyé une demande de message.`)
          + para('Tant que tu n’as pas accepté, cette personne ne sait pas si tu as lu ses messages et ne peut pas t’en envoyer plus de 3. Tu peux aussi refuser ou bloquer.')
          + para('Les messages sont chiffrés de bout en bout : personne d’autre que vous deux ne peut les lire, pas même l’équipe SONIMUSIC.'),
        cta: { label: 'Voir la demande', url: `${frontendUrl}/messages/${c.id}` },
      }) }).catch(() => {});
    }
  };

  R.get('/api/chat/conversations/:id/messages', requireChatUser, async (req, res) => {
    const c = await loadConv(req, res);
    if (!c) return;
    const keyId = Number(req.query.keyId) || 0;
    const after = Number(req.query.after) || 0;
    const before = Number(req.query.before) || null;
    const st = (await pool.query('SELECT "clearedId" FROM "ChatState" WHERE "conversationId" = $1 AND "userId" = $2', [c.id, req.me.id])).rows[0];
    const floor = Math.max(after, Number(st?.clearedId || 0));
    const rows = (await pool.query(
      `SELECT m.id, m."senderId", m."senderKeyId", m.iv, m.body, m."createdAt", m."deletedAt", k."publicKey" AS "senderPublicKey",
              e.iv AS "envIv", e.wrapped AS "envWrapped"
         FROM "ChatMessage" m LEFT JOIN "ChatKey" k ON k.id = m."senderKeyId"
         LEFT JOIN "ChatEnvelope" e ON e."messageId" = m.id AND e."keyId" = $2
        WHERE m."conversationId" = $1 AND m.id > $3 AND ($4::bigint IS NULL OR m.id < $4)
        ORDER BY m.id ${before || !after ? 'DESC' : 'ASC'} LIMIT 60`, [c.id, keyId, floor, before],
    )).rows;
    if (before || !after) rows.reverse();
    res.set('Cache-Control', 'no-store');
    res.json(rows.map((m) => ({
      id: Number(m.id), senderId: m.senderId, senderKeyId: m.senderKeyId, createdAt: m.createdAt, deleted: Boolean(m.deletedAt),
      iv: m.deletedAt ? null : m.iv, body: m.deletedAt ? null : m.body,
      senderPublicKey: m.senderPublicKey ? JSON.parse(m.senderPublicKey) : null,
      envelope: m.envWrapped && !m.deletedAt ? { iv: m.envIv, wrapped: m.envWrapped } : null,
    })));
  });

  R.post('/api/chat/conversations/:id/messages', requireChatUser, sendLimiter, async (req, res) => {
    const c = await loadConv(req, res);
    if (!c) return;
    const oid = other(c, req.me.id);
    if (c.status === 'DECLINED' && c.createdBy !== req.me.id) return res.status(403).json({ error: 'Tu as refusé cette demande. Accepte-la pour répondre.' });
    if ((await blocked(req.me.id, oid)).length) return res.status(403).json({ error: 'Impossible d’envoyer un message à ce compte.' });
    const o = await person(oid);
    if (!o || o.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Ce compte n’est plus disponible.' });
    const { senderKeyId, iv, body, envelopes } = req.body || {};
    const attachmentId = req.body?.attachmentId ? Number(req.body.attachmentId) : null;
    let att = null;
    if (attachmentId) {
      if (c.status !== 'ACTIVE') return res.status(403).json({ error: 'Les vocaux et fichiers sont possibles une fois la conversation acceptée.' });
      if (!o.certified || !(await isCertified(pool, req.me.id))) return res.status(403).json({ error: 'Les vocaux et les fichiers sont réservés aux échanges entre comptes certifiés.', code: 'CERT' });
      att = (await pool.query('SELECT * FROM "ChatAttachment" WHERE id = $1 AND "conversationId" = $2 AND "uploaderId" = $3 AND "messageId" IS NULL', [attachmentId, c.id, req.me.id])).rows[0];
      if (!att) return res.status(400).json({ error: 'Pièce jointe introuvable. Recommence l’envoi.' });
      const head = await headObject(buckets().private, att.key).catch(() => null);
      const max = att.kind === 'voice' ? VOICE_MAX : FILE_MAX;
      if (!head || head.size <= 0 || head.size > max + 64) {
        await deleteObject(buckets().private, att.key).catch(() => {});
        await pool.query('DELETE FROM "ChatAttachment" WHERE id = $1', [att.id]);
        return res.status(400).json({ error: !head ? 'L’envoi du fichier n’est pas terminé. Réessaie.' : 'Fichier trop volumineux.' });
      }
      await pool.query('UPDATE "ChatAttachment" SET size = $1 WHERE id = $2', [head.size, att.id]);
    }
    if (!isB64(iv, 32) || !isB64(body, 16000)) return res.status(400).json({ error: 'Message invalide ou trop long' });
    if (!Array.isArray(envelopes) || envelopes.length === 0 || envelopes.length > 2 * MAX_KEYS) return res.status(400).json({ error: 'Message invalide' });
    const keys = await activeKeys([req.me.id, oid]);
    const byId = new Map(keys.map((k) => [k.id, k]));
    const mine = byId.get(Number(senderKeyId));
    if (!mine || mine.userId !== req.me.id) return res.status(400).json({ error: 'Clé de cet appareil inconnue. Recharge la page.', code: 'KEY' });
    const env = [];
    const seen = new Set();
    for (const e of envelopes) {
      const k = byId.get(Number(e?.keyId));
      if (!k || seen.has(k.id) || !isB64(e.iv, 32) || !isB64(e.wrapped, 200)) return res.status(400).json({ error: 'Message invalide', code: 'KEYS' });
      seen.add(k.id);
      env.push([k.id, e.iv, e.wrapped]);
    }
    // Chaque appareil du destinataire doit pouvoir lire le message.
    const missing = keys.filter((k) => k.userId === oid && !seen.has(k.id));
    if (missing.length) return res.status(409).json({ error: 'Le destinataire a un nouvel appareil. Nouvel essai…', code: 'KEYS_CHANGED' });
    if (!keys.some((k) => k.userId === oid)) {
      if (c.status === 'REQUEST' && c.createdBy === req.me.id) await announceRequest(c, req.me.id, o);
      return res.status(409).json({ error: `${o.artistName || o.name} ne s’est pas encore connecté(e) depuis l’ouverture de la messagerie : son appareil n’a pas encore de clé de chiffrement. Nous l’avons prévenu(e). Réessaie après sa prochaine connexion.`, code: 'NO_KEYS' });
    }

    if (['REQUEST', 'DECLINED'].includes(c.status) && c.createdBy === req.me.id) {
      const sent = Number((await pool.query('SELECT COUNT(*) FROM "ChatMessage" WHERE "conversationId" = $1 AND "senderId" = $2', [c.id, req.me.id])).rows[0].count);
      if (sent >= REQUEST_LIMIT) return res.status(429).json({ error: `Tu peux envoyer ${REQUEST_LIMIT} messages maximum tant que cette personne n’a pas accepté ta demande.` });
    }
    const client = await pool.connect();
    let msg;
    try {
      await client.query('BEGIN');
      msg = (await client.query(
        `INSERT INTO "ChatMessage" ("conversationId", "senderId", "senderKeyId", iv, body) VALUES ($1,$2,$3,$4,$5) RETURNING id, "createdAt"`,
        [c.id, req.me.id, mine.id, iv, body],
      )).rows[0];
      if (att) await client.query('UPDATE "ChatAttachment" SET "messageId" = $1 WHERE id = $2', [msg.id, att.id]);
      for (const [keyId, eiv, wrapped] of env) {
        await client.query('INSERT INTO "ChatEnvelope" ("messageId", "keyId", iv, wrapped) VALUES ($1,$2,$3,$4)', [msg.id, keyId, eiv, wrapped]);
      }
      const accept = c.status === 'REQUEST' && c.createdBy !== req.me.id;
      await client.query(`UPDATE "ChatConversation" SET "lastMessageAt" = NOW()${accept ? ", status = 'ACTIVE'" : ''} WHERE id = $1`, [c.id]);
      await client.query(
        `INSERT INTO "ChatState" ("conversationId", "userId", "lastReadId") VALUES ($1,$2,$3)
         ON CONFLICT ("conversationId", "userId") DO UPDATE SET "lastReadId" = GREATEST("ChatState"."lastReadId", EXCLUDED."lastReadId")`, [c.id, req.me.id, msg.id],
      );
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
    pool.query('UPDATE "ChatKey" SET "lastUsedAt" = NOW() WHERE id = $1', [mine.id]).catch(() => {});
    if (c.status === 'REQUEST' && c.createdBy === req.me.id) await announceRequest(c, req.me.id, o);
    res.status(201).json({ id: Number(msg.id), createdAt: msg.createdAt });
  });

  R.post('/api/chat/conversations/:id/read', requireChatUser, async (req, res) => {
    const c = await loadConv(req, res);
    if (!c) return;
    const lastId = Number(req.body?.lastId) || 0;
    await pool.query(
      `INSERT INTO "ChatState" ("conversationId", "userId", "lastReadId") VALUES ($1,$2,$3)
       ON CONFLICT ("conversationId", "userId") DO UPDATE SET "lastReadId" = GREATEST("ChatState"."lastReadId", EXCLUDED."lastReadId")`, [c.id, req.me.id, lastId],
    );
    res.json({ success: true });
  });

  R.post('/api/chat/conversations/:id/accept', requireChatUser, async (req, res) => {
    const c = await loadConv(req, res);
    if (!c) return;
    if (c.createdBy === req.me.id) return res.status(400).json({ error: 'Action impossible' });
    await pool.query(`UPDATE "ChatConversation" SET status = 'ACTIVE' WHERE id = $1 AND status IN ('REQUEST', 'DECLINED')`, [c.id]);
    res.json({ success: true });
  });

  R.post('/api/chat/conversations/:id/decline', requireChatUser, async (req, res) => {
    const c = await loadConv(req, res);
    if (!c) return;
    if (c.createdBy === req.me.id || c.status !== 'REQUEST') return res.status(400).json({ error: 'Action impossible' });
    const last = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM "ChatMessage" WHERE "conversationId" = $1', [c.id])).rows[0].m;
    await pool.query(`UPDATE "ChatConversation" SET status = 'DECLINED' WHERE id = $1`, [c.id]);
    await pool.query(
      `INSERT INTO "ChatState" ("conversationId", "userId", "lastReadId", "clearedId") VALUES ($1,$2,$3,$3)
       ON CONFLICT ("conversationId", "userId") DO UPDATE SET "lastReadId" = EXCLUDED."lastReadId", "clearedId" = EXCLUDED."clearedId"`, [c.id, req.me.id, last],
    );
    res.json({ success: true });
  });

  // Supprimer la conversation de MON côté (l'autre personne garde la sienne).
  R.delete('/api/chat/conversations/:id', requireChatUser, async (req, res) => {
    const c = await loadConv(req, res);
    if (!c) return;
    const last = (await pool.query('SELECT COALESCE(MAX(id), 0) AS m FROM "ChatMessage" WHERE "conversationId" = $1', [c.id])).rows[0].m;
    await pool.query(
      `INSERT INTO "ChatState" ("conversationId", "userId", "lastReadId", "clearedId") VALUES ($1,$2,$3,$3)
       ON CONFLICT ("conversationId", "userId") DO UPDATE SET "lastReadId" = EXCLUDED."lastReadId", "clearedId" = EXCLUDED."clearedId"`, [c.id, req.me.id, last],
    );
    res.json({ success: true });
  });

  // Supprimer un de MES messages pour tout le monde (le contenu chiffré est effacé).
  R.delete('/api/chat/messages/:id', requireChatUser, async (req, res) => {
    const m = (await pool.query(
      `UPDATE "ChatMessage" SET "deletedAt" = NOW(), body = NULL, iv = NULL WHERE id = $1 AND "senderId" = $2 AND "deletedAt" IS NULL RETURNING id`,
      [Number(req.params.id), req.me.id],
    )).rows[0];
    if (!m) return res.status(404).json({ error: 'Message introuvable' });
    await pool.query('DELETE FROM "ChatEnvelope" WHERE "messageId" = $1', [m.id]);
    res.json({ success: true });
  });

  R.post('/api/chat/block', requireChatUser, async (req, res) => {
    const target = Number(req.body?.userId);
    if (!target || target === req.me.id) return res.status(400).json({ error: 'Compte invalide' });
    if (req.body?.block === false) {
      await pool.query('DELETE FROM "ChatBlock" WHERE "userId" = $1 AND "blockedId" = $2', [req.me.id, target]);
    } else {
      await pool.query('INSERT INTO "ChatBlock" ("userId", "blockedId") VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.me.id, target]);
    }
    res.json({ success: true, blocked: req.body?.block !== false });
  });

  // ---------- Vocaux et fichiers (comptes certifiés des deux côtés, chiffrés avant l'envoi) ----------
  // Le navigateur chiffre le fichier (AES-256-GCM) puis l'envoie directement au stockage : le serveur ne voit que des données illisibles.
  // La clé de déchiffrement voyage dans le message chiffré de bout en bout.
  R.post('/api/chat/conversations/:id/attachments', requireChatUser, rateLimit({ name: 'chat-att', windowMs: 60 * 60 * 1000, max: 40 }), async (req, res) => {
    const c = await loadConv(req, res);
    if (!c) return;
    if (!storageConfigured()) return res.status(503).json({ error: 'L’envoi de fichiers n’est pas disponible pour le moment.' });
    if (c.status !== 'ACTIVE') return res.status(403).json({ error: 'Les vocaux et fichiers sont possibles une fois la conversation acceptée.' });
    const oid = other(c, req.me.id);
    if ((await blocked(req.me.id, oid)).length) return res.status(403).json({ error: 'Impossible d’envoyer à ce compte.' });
    const o = await person(oid);
    if (!o || o.accountStatus !== 'ACTIVE') return res.status(403).json({ error: 'Ce compte n’est plus disponible.' });
    if (!(await isCertified(pool, req.me.id))) return res.status(403).json({ error: 'Les vocaux et les fichiers sont réservés aux comptes certifiés.', code: 'CERT' });
    if (!o.certified) return res.status(403).json({ error: `${o.artistName || o.name} n’a pas de compte certifié : les vocaux et fichiers ne sont possibles qu’entre comptes certifiés.`, code: 'PEER_CERT' });
    const kind = req.body?.kind === 'voice' ? 'voice' : 'file';
    const size = Number(req.body?.size) || 0;
    const max = kind === 'voice' ? VOICE_MAX : FILE_MAX;
    if (size <= 0 || size > max) return res.status(400).json({ error: kind === 'voice' ? 'Vocal trop long (4 Mo maximum).' : 'Fichier trop volumineux (20 Mo maximum).' });
    const pending = Number((await pool.query(`SELECT COUNT(*) FROM "ChatAttachment" WHERE "uploaderId" = $1 AND "messageId" IS NULL AND "createdAt" > NOW() - INTERVAL '1 day'`, [req.me.id])).rows[0].count);
    if (pending >= 10) return res.status(429).json({ error: 'Trop d’envois en attente. Réessaie dans un moment.' });
    const key = `chat/${c.id}/${crypto.randomBytes(16).toString('hex')}`;
    const row = (await pool.query('INSERT INTO "ChatAttachment" ("conversationId", "uploaderId", kind, key, size) VALUES ($1,$2,$3,$4,$5) RETURNING id', [c.id, req.me.id, kind, key, size])).rows[0];
    res.status(201).json({ id: Number(row.id), putUrl: presign({ method: 'PUT', bucket: buckets().private, key, expires: 900 }), max });
  });

  R.get('/api/chat/attachments/:id/url', requireChatUser, async (req, res) => {
    const a = (await pool.query('SELECT a.*, c."userLow", c."userHigh" FROM "ChatAttachment" a JOIN "ChatConversation" c ON c.id = a."conversationId" WHERE a.id = $1 AND a."messageId" IS NOT NULL', [Number(req.params.id) || 0])).rows[0];
    if (!a || (a.userLow !== req.me.id && a.userHigh !== req.me.id)) return res.status(404).json({ error: 'Pièce jointe introuvable' });
    res.set('Cache-Control', 'no-store');
    res.json({ url: presign({ method: 'GET', bucket: buckets().private, key: a.key, expires: 300 }) });
  });

  // Nettoyage horaire : envois jamais terminés (24 h) et pièces jointes de plus de 30 jours.
  const cleanup = async () => {
    if (!storageConfigured()) return;
    const old = (await pool.query(
      `SELECT id, key FROM "ChatAttachment" WHERE ("messageId" IS NULL AND "createdAt" < NOW() - INTERVAL '1 day') OR "createdAt" < NOW() - INTERVAL '${ATTACH_DAYS} days' LIMIT 100`,
    )).rows;
    for (const a of old) {
      if (await deleteObject(buckets().private, a.key).catch(() => false)) await pool.query('DELETE FROM "ChatAttachment" WHERE id = $1', [a.id]);
    }
  };
  if (!deps.disableJobs) everyAligned(() => cleanup().catch((e) => console.error('Nettoyage pièces jointes:', e.message)));

  // Signalement : la personne choisit d'envoyer le texte déchiffré des messages concernés à l'équipe.
  R.post('/api/chat/report', requireChatUser, rateLimit({ name: 'chat-report', windowMs: 60 * 60 * 1000, max: 10 }), async (req, res) => {
    const c = (await pool.query('SELECT * FROM "ChatConversation" WHERE id = $1', [Number(req.body?.conversationId)])).rows[0];
    if (!c || (c.userLow !== req.me.id && c.userHigh !== req.me.id)) return res.status(404).json({ error: 'Conversation introuvable' });
    const oid = other(c, req.me.id);
    const reason = String(req.body?.reason || '').trim().slice(0, 1000);
    const excerpt = Array.isArray(req.body?.messages) ? req.body.messages.slice(-20).map((m) => `[${String(m.at || '').slice(0, 25)}] ${m.mine ? 'Moi' : 'Autre'} : ${String(m.text || '').slice(0, 1000)}`).join('\n') : '';
    if (reason.length < 5) return res.status(400).json({ error: 'Explique en quelques mots le problème' });
    const u = (await pool.query('SELECT name, email FROM "User" WHERE id = $1', [req.me.id])).rows[0];
    const ins = (await pool.query(
      `INSERT INTO "Ticket" (ref, "userId", name, email, category, subject, message)
       VALUES ('TMP-' || md5(random()::text), $1, $2, $3, 'reclamation', $4, $5) RETURNING id`,
      [req.me.id, u.name, u.email, `Signalement messagerie : compte n° ${oid}`, `${reason}\n\nMessages transmis volontairement par la personne qui signale :\n${excerpt || '(aucun)'}`],
    )).rows[0];
    const ref = `SM-T-${String(ins.id).padStart(6, '0')}`;
    await pool.query('UPDATE "Ticket" SET ref = $1 WHERE id = $2', [ref, ins.id]);
    if (req.body?.block) await pool.query('INSERT INTO "ChatBlock" ("userId", "blockedId") VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.me.id, oid]);
    notifyAdmins(pool, { type: 'ticket', title: 'Signalement dans la messagerie', message: `${ref} · compte n° ${oid}`, link: '/admin/tickets', dedupeKey: `chatreport:${ins.id}` });
    res.json({ success: true, ref });
  });
}
