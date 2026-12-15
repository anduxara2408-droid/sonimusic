// Demandes de collaboration entre artistes et beatmakers (feat, beat, mixage) : demande, réponse, notification.
import { notify } from './notify.js';

export const COLLAB_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "CollabRequest" (
  id            SERIAL PRIMARY KEY,
  "fromId"      INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "toId"        INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL DEFAULT 'feat',
  title         TEXT NOT NULL,
  message       TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'PENDING',
  "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "respondedAt" TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS "CollabRequest_pending_idx" ON "CollabRequest" ("fromId", "toId") WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS "CollabRequest_to_idx" ON "CollabRequest" ("toId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "CollabRequest_from_idx" ON "CollabRequest" ("fromId", "createdAt" DESC);
`;

const KINDS = ['feat', 'beat', 'mix', 'other'];
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const CAN_ASK = ['ARTIST', 'BEATMAKER'];

export function registerCollabRoutes(app, { pool, authenticateToken, rateLimit }) {
  const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
    console.error('Collaborations:', e.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
  });
  const nameOf = async (id) => {
    const u = (await pool.query('SELECT COALESCE("artistName", name) AS n FROM "User" WHERE id = $1', [id])).rows[0];
    return u?.n || 'Un membre';
  };

  const sendLimiter = rateLimit({ name: 'collab-send', windowMs: 24 * 60 * 60 * 1000, max: 10 });
  app.post('/api/collabs', authenticateToken, sendLimiter, wrap(async (req, res) => {
    const toId = parseInt(req.body?.toId, 10);
    const kind = KINDS.includes(req.body?.kind) ? req.body.kind : 'feat';
    const title = clean(req.body?.title, 100);
    const message = clean(req.body?.message, 600);
    if (!toId || toId === req.user.id) return res.status(400).json({ error: 'Destinataire invalide.' });
    if (title.length < 3) return res.status(400).json({ error: 'Donne un titre à ta demande (3 caractères ou plus).' });
    const me = (await pool.query(`SELECT role, "accountStatus" FROM "User" WHERE id = $1`, [req.user.id])).rows[0];
    if (!me || me.accountStatus !== 'ACTIVE' || !CAN_ASK.includes(me.role)) return res.status(403).json({ error: 'Les demandes de collaboration sont réservées aux artistes et aux beatmakers.' });
    const to = (await pool.query(`SELECT role FROM "User" WHERE id = $1 AND "accountStatus" = 'ACTIVE'`, [toId])).rows[0];
    if (!to || !CAN_ASK.includes(to.role)) return res.status(404).json({ error: 'Ce compte ne reçoit pas de demandes de collaboration.' });
    let id;
    try {
      id = (await pool.query('INSERT INTO "CollabRequest" ("fromId", "toId", kind, title, message) VALUES ($1,$2,$3,$4,$5) RETURNING id', [req.user.id, toId, kind, title, message])).rows[0].id;
    } catch (e) {
      if (e.code === '23505') return res.status(409).json({ error: 'Tu as déjà une demande en attente pour cette personne.' });
      throw e;
    }
    await notify(pool, toId, { type: 'info', title: `Demande de collaboration de ${await nameOf(req.user.id)}`, message: title, link: '/collaborations', actorId: req.user.id, dedupeKey: `collab:${id}` });
    res.json({ success: true, id });
  }));

  app.get('/api/collabs', authenticateToken, wrap(async (req, res) => {
    const base = `SELECT c.id, c.kind, c.title, c.message, c.status, c."createdAt", c."respondedAt",
                         o.id AS "otherId", o.role AS "otherRole", COALESCE(o."artistName", o.name) AS "otherName", o."profilePic" AS "otherPic"
                    FROM "CollabRequest" c JOIN "User" o ON o.id = c.%s WHERE c.%s = $1 ORDER BY c."createdAt" DESC LIMIT 60`;
    const received = (await pool.query(base.replace('%s', '"fromId"').replace('%s', '"toId"'), [req.user.id])).rows;
    const sent = (await pool.query(base.replace('%s', '"toId"').replace('%s', '"fromId"'), [req.user.id])).rows;
    res.json({ received, sent, pending: received.filter((r) => r.status === 'PENDING').length });
  }));

  app.post('/api/collabs/:id/respond', authenticateToken, wrap(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const accept = req.body?.action === 'accept';
    if (!accept && req.body?.action !== 'decline') return res.status(400).json({ error: 'Action inconnue' });
    const r = await pool.query(
      `UPDATE "CollabRequest" SET status = $3, "respondedAt" = NOW() WHERE id = $1 AND "toId" = $2 AND status = 'PENDING' RETURNING "fromId", title`,
      [id, req.user.id, accept ? 'ACCEPTED' : 'DECLINED'],
    );
    if (!r.rowCount) return res.status(404).json({ error: 'Demande introuvable ou déjà traitée.' });
    const { fromId, title } = r.rows[0];
    await notify(pool, fromId, {
      type: 'info', title: `${await nameOf(req.user.id)} a ${accept ? 'accepté' : 'décliné'} ta demande`, message: title,
      link: '/collaborations', actorId: req.user.id, dedupeKey: `collab-reply:${id}`,
    });
    res.json({ success: true, status: accept ? 'ACCEPTED' : 'DECLINED', otherId: fromId });
  }));

  app.post('/api/collabs/:id/cancel', authenticateToken, wrap(async (req, res) => {
    const r = await pool.query(`UPDATE "CollabRequest" SET status = 'CANCELLED', "respondedAt" = NOW() WHERE id = $1 AND "fromId" = $2 AND status = 'PENDING'`, [parseInt(req.params.id, 10), req.user.id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Demande introuvable ou déjà traitée.' });
    res.json({ success: true });
  }));
}
