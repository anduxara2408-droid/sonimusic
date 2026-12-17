// Publications officielles : le compte DANBE MUSIC (@sonimusic) partage ses nouveautés sur son profil
// (affiches, nouveautés, maintenance…), avec réactions, commentaires et partage. Publiées depuis l'administration
// (le compte admin reste caché du réseau social) ; chaque publication peut prévenir tout le monde.
import crypto from 'crypto';
import express from 'express';
import { Readable } from 'stream';
import { notifyEveryone, notifyFollowers } from './notify.js';
import { buckets, deleteObject, publicUrl, putStream, storageConfigured } from './s3.js';
import { parseImageHeader } from './media.js';
import { featureOff, FEATURE_OFF_MSG } from './program.js';

export const POSTS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "OfficialPost" (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  "linkUrl"   TEXT,
  "linkLabel" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "OfficialPost_created_idx" ON "OfficialPost" ("createdAt" DESC);
ALTER TABLE "OfficialPost" ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'news';
ALTER TABLE "OfficialPost" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
ALTER TABLE "OfficialPost" ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "OfficialPost" ADD COLUMN IF NOT EXISTS "commentsOn" BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS "OfficialPostReaction" (
  "postId"    INTEGER NOT NULL REFERENCES "OfficialPost"(id) ON DELETE CASCADE,
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("postId", "userId")
);
CREATE TABLE IF NOT EXISTS "OfficialPostComment" (
  id          SERIAL PRIMARY KEY,
  "postId"    INTEGER NOT NULL REFERENCES "OfficialPost"(id) ON DELETE CASCADE,
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  content     TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "OfficialPostComment_post_idx" ON "OfficialPostComment" ("postId", id);
`;

export const POST_KINDS = ['news', 'poster', 'update', 'maintenance', 'event'];
const REACTION_TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry'];

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
// Lien interne (/song/12) ou https:// uniquement.
const cleanLink = (v) => {
  const s = clean(v, 300);
  if (!s) return null;
  if (/^\/[A-Za-z0-9_\-./?=&%#]*$/.test(s) && !s.startsWith('//')) return s;
  try { const u = new URL(s); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
};

const IMG_MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const MAX_IMAGE = 6 * 1024 * 1024;

export function registerPostRoutes(app, { pool, authenticateToken, optionalAuth, requireAdmin, rateLimit }) {
  const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
    console.error('Publications officielles:', e.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
  });
  const officialId = async () => (await pool.query(
    `SELECT id FROM "User" WHERE handle = 'sonimusic' AND role = 'LABEL' AND "accountStatus" = 'ACTIVE'`,
  )).rows[0]?.id || null;
  const ownImage = (url) => typeof url === 'string' && url.startsWith(publicUrl('official/'));
  const dropImage = (url) => { if (ownImage(url)) deleteObject(buckets().public, decodeURIComponent(url.slice(publicUrl('').length))).catch(() => {}); };

  // ---------- Lecture publique ----------
  app.get('/api/official/posts', optionalAuth, wrap(async (req, res) => {
    const id = await officialId();
    if (!id) return res.json({ officialId: null, posts: [], hasMore: false });
    const limit = Math.min(30, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const onlyKind = POST_KINDS.includes(req.query.kind) ? req.query.kind : null;
    const { rows } = await pool.query(
      `SELECT p.id, p.title, p.body, p."linkUrl", p."linkLabel", p."createdAt", p.kind, p."imageUrl", p.pinned, p."commentsOn",
              COALESCE((SELECT jsonb_object_agg(r.type, r.n) FROM (SELECT type, COUNT(*)::int AS n FROM "OfficialPostReaction" WHERE "postId" = p.id GROUP BY type) r), '{}'::jsonb) AS reactions,
              (SELECT type FROM "OfficialPostReaction" WHERE "postId" = p.id AND "userId" = $1) AS "myReaction",
              (SELECT COUNT(*)::int FROM "OfficialPostComment" WHERE "postId" = p.id) AS "commentCount"
         FROM "OfficialPost" p WHERE ($4::text IS NULL OR p.kind = $4) ORDER BY p.pinned DESC, p."createdAt" DESC, p.id DESC LIMIT $2 OFFSET $3`,
      [req.user?.id || 0, limit + 1, offset, onlyKind],
    );
    res.set('Cache-Control', 'no-store');
    res.json({ officialId: id, posts: rows.slice(0, limit), hasMore: rows.length > limit });
  }));

  // ---------- Réactions ----------
  const reactLimiter = rateLimit({ name: 'official-react', windowMs: 10 * 60 * 1000, max: 120 });
  app.post('/api/official/posts/:id/react', authenticateToken, reactLimiter, wrap(async (req, res) => {
    const postId = parseInt(req.params.id, 10);
    const type = String(req.body?.type || '');
    if (!REACTION_TYPES.includes(type)) return res.status(400).json({ error: 'Réaction inconnue' });
    if (!(await pool.query('SELECT 1 FROM "OfficialPost" WHERE id = $1', [postId])).rowCount) return res.status(404).json({ error: 'Publication introuvable' });
    const cur = (await pool.query('SELECT type FROM "OfficialPostReaction" WHERE "postId" = $1 AND "userId" = $2', [postId, req.user.id])).rows[0];
    if (cur?.type === type) {
      await pool.query('DELETE FROM "OfficialPostReaction" WHERE "postId" = $1 AND "userId" = $2', [postId, req.user.id]);
    } else {
      await pool.query(
        `INSERT INTO "OfficialPostReaction" ("postId", "userId", type) VALUES ($1,$2,$3)
         ON CONFLICT ("postId", "userId") DO UPDATE SET type = EXCLUDED.type, "createdAt" = NOW()`, [postId, req.user.id, type],
      );
    }
    const { rows } = await pool.query('SELECT type, COUNT(*)::int AS n FROM "OfficialPostReaction" WHERE "postId" = $1 GROUP BY type', [postId]);
    res.json({ success: true, reactions: Object.fromEntries(rows.map((r) => [r.type, r.n])), myReaction: cur?.type === type ? null : type });
  }));

  // ---------- Commentaires ----------
  app.get('/api/official/posts/:id/comments', wrap(async (req, res) => {
    const postId = parseInt(req.params.id, 10);
    const { rows } = await pool.query(
      `SELECT c.id, c.content, c."createdAt", c."userId", u.role AS "userRole", u.handle,
              COALESCE(u."artistName", u.name) AS "userName", u."profilePic"
         FROM "OfficialPostComment" c JOIN "User" u ON u.id = c."userId"
        WHERE c."postId" = $1 AND u."accountStatus" = 'ACTIVE' ORDER BY c.id DESC LIMIT 100`, [postId],
    );
    res.json(rows.reverse());
  }));

  const commentLimiter = rateLimit({ name: 'official-comment', windowMs: 60 * 60 * 1000, max: 30 });
  app.post('/api/official/posts/:id/comments', authenticateToken, commentLimiter, wrap(async (req, res) => {
    const postId = parseInt(req.params.id, 10);
    if (await featureOff(pool, req.user.id, 'COMMENT')) return res.status(403).json({ error: FEATURE_OFF_MSG });
    const content = clean(req.body?.content, 500);
    if (content.length < 1) return res.status(400).json({ error: 'Écris un commentaire.' });
    const post = (await pool.query('SELECT "commentsOn" FROM "OfficialPost" WHERE id = $1', [postId])).rows[0];
    if (!post) return res.status(404).json({ error: 'Publication introuvable' });
    if (!post.commentsOn) return res.status(403).json({ error: 'Les commentaires sont fermés pour cette publication.' });
    const me = (await pool.query('SELECT "accountStatus", role FROM "User" WHERE id = $1', [req.user.id])).rows[0];
    if (!me || me.accountStatus !== 'ACTIVE' || me.role === 'ADMIN') return res.status(403).json({ error: 'Compte non autorisé à commenter.' });
    const r = await pool.query('INSERT INTO "OfficialPostComment" ("postId", "userId", content) VALUES ($1,$2,$3) RETURNING id', [postId, req.user.id, content]);
    res.json({ success: true, id: r.rows[0].id });
  }));

  app.delete('/api/official/comments/:id', authenticateToken, wrap(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const c = (await pool.query('SELECT "userId" FROM "OfficialPostComment" WHERE id = $1', [id])).rows[0];
    if (!c) return res.json({ success: true });
    const isAdmin = req.user.role === 'ADMIN';
    if (c.userId !== req.user.id && !isAdmin) return res.status(403).json({ error: 'Action non autorisée' });
    await pool.query('DELETE FROM "OfficialPostComment" WHERE id = $1', [id]);
    res.json({ success: true });
  }));

  // ---------- Administration ----------
  app.post('/api/admin/official/image', authenticateToken, requireAdmin, rateLimit({ name: 'official-image', windowMs: 60 * 60 * 1000, max: 30 }),
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_IMAGE }),
    wrap(async (req, res) => {
      if (!storageConfigured()) return res.status(503).json({ error: 'Le stockage des images est momentanément indisponible.' });
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 100) return res.status(400).json({ error: 'Image manquante ou format non accepté (JPG, PNG ou WebP).' });
      const img = parseImageHeader(buf);
      if (!img || !IMG_MIME[img.format]) return res.status(400).json({ error: 'Ce fichier n’est pas une image JPG, PNG ou WebP valide.' });
      if (img.width && img.height && (img.width < 300 || img.height < 200)) return res.status(400).json({ error: 'Image trop petite (300 × 200 pixels minimum).' });
      const key = `official/${crypto.randomBytes(12).toString('hex')}.${img.format === 'jpeg' ? 'jpg' : img.format}`;
      await putStream(buckets().public, key, Readable.from(buf), { contentType: IMG_MIME[img.format], contentLength: buf.length });
      res.json({ success: true, url: publicUrl(key) });
    }));

  const postLimiter = rateLimit({ name: 'official-post', windowMs: 60 * 60 * 1000, max: 20 });
  app.post('/api/admin/official/posts', authenticateToken, requireAdmin, postLimiter, wrap(async (req, res) => {
    const id = await officialId();
    if (!id) return res.status(409).json({ error: 'Le compte officiel DANBE MUSIC (@sonimusic) est introuvable.' });
    const title = clean(req.body?.title, 100);
    const body = clean(req.body?.body, 2000);
    if (title.length < 3 || body.length < 5) return res.status(400).json({ error: 'Écris un titre et un texte.' });
    const kind = POST_KINDS.includes(req.body?.kind) ? req.body.kind : 'news';
    const linkUrl = cleanLink(req.body?.linkUrl);
    if (req.body?.linkUrl && !linkUrl) return res.status(400).json({ error: 'Lien invalide : utilise un lien du site (/song/12) ou https://…' });
    const linkLabel = linkUrl ? clean(req.body?.linkLabel, 40) || 'Voir' : null;
    const imageUrl = req.body?.imageUrl ? (ownImage(req.body.imageUrl) ? req.body.imageUrl : null) : null;
    if (req.body?.imageUrl && !imageUrl) return res.status(400).json({ error: 'Image invalide : envoie-la depuis le formulaire.' });
    const pinned = req.body?.pinned === true;
    const commentsOn = req.body?.commentsOn !== false;
    let audience = req.body?.notify;
    if (audience === true) audience = 'followers';
    if (audience === false) audience = 'none';
    if (!['all', 'followers', 'none'].includes(audience)) audience = 'all';
    if (pinned) await pool.query('UPDATE "OfficialPost" SET pinned = false WHERE pinned');
    const r = await pool.query(
      'INSERT INTO "OfficialPost" (title, body, "linkUrl", "linkLabel", kind, "imageUrl", pinned, "commentsOn") VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',
      [title, body, linkUrl, linkLabel, kind, imageUrl, pinned, commentsOn],
    );
    const note = {
      type: 'info', title: `${kind === 'maintenance' ? 'Maintenance' : 'DANBE MUSIC'} : ${title}`.slice(0, 140), message: body,
      link: `/label/${id}#post-${r.rows[0].id}`, actorId: id, dedupeKey: `official-post:${r.rows[0].id}`,
    };
    if (audience === 'all') await notifyEveryone(pool, note);
    else if (audience === 'followers') await notifyFollowers(pool, id, note);
    res.json({ success: true, id: r.rows[0].id });
  }));

  app.patch('/api/admin/official/posts/:id', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const n = parseInt(req.params.id, 10);
    if (typeof req.body?.pinned === 'boolean') {
      if (req.body.pinned) await pool.query('UPDATE "OfficialPost" SET pinned = false WHERE pinned AND id <> $1', [n]);
      await pool.query('UPDATE "OfficialPost" SET pinned = $2 WHERE id = $1', [n, req.body.pinned]);
    }
    if (typeof req.body?.commentsOn === 'boolean') await pool.query('UPDATE "OfficialPost" SET "commentsOn" = $2 WHERE id = $1', [n, req.body.commentsOn]);
    res.json({ success: true });
  }));

  app.delete('/api/admin/official/posts/:id', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const n = parseInt(req.params.id, 10);
    if (n) {
      const row = (await pool.query('DELETE FROM "OfficialPost" WHERE id = $1 RETURNING "imageUrl"', [n])).rows[0];
      if (row?.imageUrl) dropImage(row.imageUrl);
      await pool.query('DELETE FROM "Notification" WHERE "dedupeKey" = $1', [`official-post:${n}`]).catch(() => {});
    }
    res.json({ success: true });
  }));
}
