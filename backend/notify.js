// Notifications dans le site (cloche en haut de page), en plus des e-mails.
// Une seule fonction pour tout le serveur : notify(pool, userId, {...}).

import { everyAligned } from './jobs.js';
export const NOTIFY_SCHEMA_SQL = `
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS link TEXT;
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "actorId" INTEGER;
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "dedupeKey" TEXT;
CREATE INDEX IF NOT EXISTS "Notification_user_idx" ON "Notification" ("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Notification_unread_idx" ON "Notification" ("userId") WHERE read = false;
CREATE UNIQUE INDEX IF NOT EXISTS "Notification_dedupe_idx" ON "Notification" ("userId", "dedupeKey") WHERE "dedupeKey" IS NOT NULL;
`;

const clip = (s, n) => (s == null ? null : String(s).slice(0, n));

// dedupeKey : évite les doublons (ex. s'abonner / se désabonner / se réabonner = une seule notification).
export const notify = (pool, userId, { type = 'info', title, message = '', link = null, actorId = null, dedupeKey = null }) => {
  if (!userId || !title || (actorId && Number(actorId) === Number(userId))) return Promise.resolve(0);
  return pool.query(
    `INSERT INTO "Notification" ("userId", type, title, message, link, "actorId", "dedupeKey")
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`,
    [userId, type, clip(title, 140), clip(message, 400), clip(link, 300), actorId, clip(dedupeKey, 200)],
  ).then((r) => r.rows.length).catch((e) => { console.error('Notification:', e.message); return 0; });
};

// Prévient tous les administrateurs (file d'attente de l'administration).
export const notifyAdmins = (pool, { type = 'admin', title, message = '', link = '/admin', dedupeKey = null }) => pool.query(
  `INSERT INTO "Notification" ("userId", type, title, message, link, "dedupeKey")
   SELECT id, $1, $2, $3, $4, $5 FROM "User" WHERE role = 'ADMIN' AND "accountStatus" = 'ACTIVE' ON CONFLICT DO NOTHING`,
  [type, clip(title, 140), clip(message, 400), clip(link, 300), clip(dedupeKey, 200)],
).catch((e) => console.error('Notification admin:', e.message));

// Prévient tous les comptes actifs (annonce officielle : maintenance, nouveauté, changement).
// Une ligne par personne : à revoir (affichage sans copie) si le site compte un jour des dizaines de milliers de comptes.
export const notifyEveryone = (pool, { type = 'info', title, message = '', link = null, actorId = null, dedupeKey = null }) => pool.query(
  `INSERT INTO "Notification" ("userId", type, title, message, link, "actorId", "dedupeKey")
   SELECT u.id, $1, $2, $3, $4, $5, $6 FROM "User" u
    WHERE u."accountStatus" = 'ACTIVE' AND u.role <> 'ADMIN' AND u.id IS DISTINCT FROM $5::int ON CONFLICT DO NOTHING`,
  [type, clip(title, 140), clip(message, 400), clip(link, 300), actorId, clip(dedupeKey, 200)],
).catch((e) => console.error('Notification générale:', e.message));

// Prévient les abonnés d'un artiste (nouvelle sortie).
export const notifyFollowers = (pool, artistId, { type = 'release', title, message = '', link = null, dedupeKey = null }) => pool.query(
  `INSERT INTO "Notification" ("userId", type, title, message, link, "actorId", "dedupeKey")
   SELECT f."followerId", $2, $3, $4, $5, $1, $6 FROM "Follow" f JOIN "User" u ON u.id = f."followerId"
    WHERE f."artistId" = $1 AND u."accountStatus" = 'ACTIVE' ON CONFLICT DO NOTHING`,
  [artistId, type, clip(title, 140), clip(message, 400), clip(link, 300), clip(dedupeKey, 200)],
).catch((e) => console.error('Notification abonnés:', e.message));

export function registerNotificationRoutes(app, { pool, authenticateToken }) {
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  app.get('/api/notifications', authenticateToken, wrap(async (req, res) => {
    const before = Number(req.query.before) || null;
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 30));
    const rows = (await pool.query(
      `SELECT n.id, n.type, n.title, n.message, n.link, n.read, n."createdAt", n."actorId",
              COALESCE(u."artistName", u.name) AS "actorName", u."profilePic" AS "actorPic"
         FROM "Notification" n LEFT JOIN "User" u ON u.id = n."actorId"
        WHERE n."userId" = $1 AND ($2::int IS NULL OR n.id < $2) ORDER BY n.id DESC LIMIT $3`,
      [req.user.id, before, limit],
    )).rows;
    // Anciennes notifications sans lien : on devine la bonne page d'après leur type.
    const role = (await pool.query('SELECT role FROM "User" WHERE id = $1', [req.user.id])).rows[0]?.role;
    const fallback = (n) => {
      if (n.link) return n.link;
      if (role === 'ADMIN') return { payment: '/admin/payments', payout: '/admin/payments', ticket: '/admin/tickets', label: '/admin/labels', release: '/admin/releases' }[n.type] || '/admin';
      if (n.type === 'follow' && n.actorId) return `/user/${n.actorId}`;
      const studio = role === 'LABEL' ? '/label-dashboard' : '/artist-dashboard';
      return { payment: '/achats', payout: '/revenus', release: '/my-songs', song: '/my-songs', label: studio, ticket: '/contact', security: '/settings?tab=securite', message: '/messages' }[n.type] || null;
    };
    res.set('Cache-Control', 'no-store');
    res.json(rows.map((n) => ({ ...n, link: fallback(n) })));
  }));

  app.get('/api/notifications/unread-count', authenticateToken, wrap(async (req, res) => {
    const n = (await pool.query(`SELECT COUNT(*)::int AS n FROM "Notification" WHERE "userId" = $1 AND read = false`, [req.user.id])).rows[0].n;
    res.set('Cache-Control', 'no-store');
    res.json({ count: n });
  }));

  app.post('/api/notifications/read', authenticateToken, wrap(async (req, res) => {
    if (req.body?.all) {
      await pool.query('UPDATE "Notification" SET read = true WHERE "userId" = $1 AND read = false', [req.user.id]);
    } else {
      const id = Number(req.body?.notificationId || req.body?.id);
      if (!id) return res.status(400).json({ error: 'Notification manquante' });
      await pool.query('UPDATE "Notification" SET read = true WHERE id = $1 AND "userId" = $2', [id, req.user.id]);
    }
    res.json({ success: true });
  }));

  app.delete('/api/notifications/:id', authenticateToken, wrap(async (req, res) => {
    await pool.query('DELETE FROM "Notification" WHERE id = $1 AND "userId" = $2', [Number(req.params.id), req.user.id]);
    res.json({ success: true });
  }));

  // Ménage : on garde 6 mois de notifications.
  const tick = () => pool.query(`DELETE FROM "Notification" WHERE "createdAt" < NOW() - INTERVAL '180 days'`).catch(() => {});
  everyAligned(() => { if (new Date().getUTCHours() === 3) tick(); });
}

export const nameOf = async (pool, id) => (await pool.query(
  'SELECT COALESCE("artistName", name) AS n FROM "User" WHERE id = $1', [id],
).catch(() => ({ rows: [] }))).rows[0]?.n || 'Quelqu’un';
