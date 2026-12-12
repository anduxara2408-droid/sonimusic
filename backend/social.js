// Comptes et abonnements : recherche de tous les comptes (artistes, labels, beatmakers, auditeurs),
// abonnés / abonnements / j'aime, listes consultables, confidentialité de la liste d'abonnements.
// La table "Follow" garde sa colonne historique "artistId" : elle désigne le compte suivi, quel que soit son rôle.
import { notify, nameOf } from './notify.js';
import { featureOff, FEATURE_OFF_MSG } from './program.js';
import { certSql } from './badge.js';

export const SOCIAL_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "hideFollowing" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "Follow_follower_idx" ON "Follow" ("followerId", "createdAt");
-- Le compte administration ne suit personne et n'est suivi par personne : on nettoie les anciens abonnements.
DELETE FROM "Follow" WHERE "followerId" IN (SELECT id FROM "User" WHERE role = 'ADMIN') OR "artistId" IN (SELECT id FROM "User" WHERE role = 'ADMIN');
`;

const ROLES = ['ARTIST', 'LABEL', 'BEATMAKER', 'LISTENER'];
const PAGE = 30;
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch((e) => {
  console.error('Erreur comptes:', e.message);
  if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
});
const toId = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
export const profilePath = (role, id) => (role === 'ARTIST' ? `/artist/${id}` : role === 'LABEL' ? `/label/${id}` : `/user/${id}`);
const esc = (q) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

// Colonnes d'une ligne de liste, avec la relation au visiteur ($1 = visiteur ou 0).
const PERSON = `u.id, COALESCE(u."artistName", u.name) AS name, u.handle, u.role, u."profilePic", u."labelVerified", ${certSql('u')} AS verified, u.founder, u.country, u.city,
  (SELECT COUNT(*)::int FROM "Follow" x WHERE x."artistId" = u.id) AS followers,
  EXISTS (SELECT 1 FROM "Follow" x WHERE x."followerId" = $1 AND x."artistId" = u.id) AS "isFollowing",
  EXISTS (SELECT 1 FROM "Follow" x WHERE x."followerId" = u.id AND x."artistId" = $1) AS "followsYou"`;

export function registerSocialRoutes(app, { pool, authenticateToken, optionalAuth, rateLimit }) {
  const searchLimiter = rateLimit({ name: 'accounts-search', windowMs: 60_000, max: 90 });
  const followLimiter = rateLimit({ name: 'follow2', windowMs: 60_000, max: 60 });
  const viewer = (req) => toId(req.user?.id) || 0;
  const isAdmin = async (id) => id && (await pool.query('SELECT role FROM "User" WHERE id = $1', [id])).rows[0]?.role === 'ADMIN';
  const target = async (id) => (await pool.query(
    `SELECT id, role, "hideFollowing", socials, website, "contactEmail", CASE WHEN "whatsappPublic" THEN whatsapp END AS whatsapp FROM "User" WHERE id = $1 AND "accountStatus" = 'ACTIVE' AND role <> 'ADMIN'`, [id],
  )).rows[0];

  // Recherche de comptes. Sans texte : les comptes les plus suivis.
  app.get('/api/accounts/search', searchLimiter, optionalAuth, wrap(async (req, res) => {
    const q = String(req.query.q || '').trim().replace(/^@/, '').slice(0, 80);
    const roles = String(req.query.role || '').split(',').filter((r) => ROLES.includes(r));
    const offset = Math.min(Math.max(parseInt(req.query.offset, 10) || 0, 0), 600);
    const vals = [viewer(req), roles.length ? roles : ROLES];
    let where = `u."accountStatus" = 'ACTIVE' AND u.role = ANY($2::text[])`;
    let order = 'followers DESC, u.id DESC';
    if (q) {
      vals.push(esc(q), q.toLowerCase());
      where += ` AND (u."artistName" ILIKE $3 OR u.name ILIKE $3 OR u.handle ILIKE $3 OR u.city ILIKE $3)`;
      order = `(LOWER(u.handle) = $4) DESC, (LOWER(COALESCE(u."artistName", u.name)) = $4) DESC, followers DESC, u.id DESC`;
    }
    const { rows } = await pool.query(
      `SELECT ${PERSON},
              (SELECT COUNT(*)::int FROM "Song" s WHERE s."artistId" = u.id AND s.status = 'ACCEPTED') AS songs
         FROM "User" u WHERE ${where} ORDER BY ${order} LIMIT ${PAGE + 1} OFFSET ${offset}`, vals,
    );
    res.json({ accounts: rows.slice(0, PAGE), more: rows.length > PAGE });
  }));

  // Compteurs publics d'un compte.
  app.get('/api/users/:id/social', optionalAuth, wrap(async (req, res) => {
    const id = toId(req.params.id);
    const t = id && await target(id);
    if (!t) return res.status(404).json({ error: 'Compte introuvable' });
    const me = viewer(req);
    const canSeeFollowing = !t.hideFollowing || me === id || await isAdmin(me);
    const s = (await pool.query(
      `SELECT (SELECT COUNT(*)::int FROM "Follow" WHERE "artistId" = $1) AS followers,
              (SELECT COUNT(*)::int FROM "Follow" WHERE "followerId" = $1) AS following,
              (SELECT COUNT(*)::int FROM "Favorite" f JOIN "Song" s ON s.id = f."songId" WHERE s."artistId" = $1 AND s.status = 'ACCEPTED') AS likes,
              (SELECT COALESCE(SUM(plays), 0)::bigint FROM "Song" WHERE "artistId" = $1 AND status = 'ACCEPTED') AS plays,
              (SELECT COUNT(*)::int FROM "Song" WHERE "artistId" = $1 AND status = 'ACCEPTED') AS songs,
              (SELECT COUNT(*)::int FROM "Playlist" WHERE "userId" = $1 AND "isPublic") AS playlists,
              EXISTS (SELECT 1 FROM "Follow" WHERE "followerId" = $2 AND "artistId" = $1) AS "isFollowing",
              EXISTS (SELECT 1 FROM "Follow" WHERE "followerId" = $1 AND "artistId" = $2) AS "followsYou"`, [id, me],
    )).rows[0];
    res.json({
      ...s, plays: Number(s.plays), following: canSeeFollowing ? s.following : null, followingHidden: Boolean(t.hideFollowing),
      contacts: t.role === 'LISTENER' ? null : { socials: t.socials || {}, website: t.website || null, whatsapp: t.whatsapp || null, contactEmail: t.contactEmail || null },
    });
  }));

  // Playlists publiques d'un compte.
  app.get('/api/users/:id/playlists', wrap(async (req, res) => {
    const id = toId(req.params.id);
    if (!id || !(await target(id))) return res.status(404).json({ error: 'Compte introuvable' });
    const { rows } = await pool.query(
      `SELECT p.id, p.name, p.description, p."updatedAt",
              (SELECT COUNT(*)::int FROM "PlaylistSong" ps JOIN "Song" s ON s.id = ps."songId" WHERE ps."playlistId" = p.id AND s.status = 'ACCEPTED') AS songs,
              (SELECT s."coverArt" FROM "PlaylistSong" ps JOIN "Song" s ON s.id = ps."songId" WHERE ps."playlistId" = p.id AND s.status = 'ACCEPTED' ORDER BY ps."addedAt" LIMIT 1) AS cover
         FROM "Playlist" p WHERE p."userId" = $1 AND p."isPublic" ORDER BY p."updatedAt" DESC LIMIT 50`, [id],
    );
    res.json(rows);
  }));

  // Listes d'abonnés et d'abonnements (30 par page, recherche possible).
  const list = (kind) => wrap(async (req, res) => {
    const id = toId(req.params.id);
    const t = id && await target(id);
    if (!t) return res.status(404).json({ error: 'Compte introuvable' });
    const me = viewer(req);
    if (kind === 'following' && t.hideFollowing && me !== id && !(await isAdmin(me))) {
      return res.status(403).json({ error: 'Ce compte a masqué ses abonnements.', hidden: true });
    }
    const offset = Math.min(Math.max(parseInt(req.query.offset, 10) || 0, 0), 100000);
    const q = String(req.query.q || '').trim().replace(/^@/, '').slice(0, 80);
    const vals = [me, id];
    const join = kind === 'followers' ? 'f."followerId" = u.id AND f."artistId" = $2' : 'f."artistId" = u.id AND f."followerId" = $2';
    let extra = '';
    if (q) { vals.push(esc(q)); extra = ` AND (u."artistName" ILIKE $3 OR u.name ILIKE $3 OR u.handle ILIKE $3)`; }
    const { rows } = await pool.query(
      `SELECT ${PERSON}, f."createdAt" AS since FROM "Follow" f JOIN "User" u ON ${join}
        WHERE u."accountStatus" = 'ACTIVE'${extra} ORDER BY f."createdAt" DESC, u.id DESC LIMIT ${PAGE + 1} OFFSET ${offset}`, vals,
    );
    res.json({ accounts: rows.slice(0, PAGE), more: rows.length > PAGE });
  });
  app.get('/api/users/:id/followers', optionalAuth, list('followers'));
  app.get('/api/users/:id/following', optionalAuth, list('following'));

  // Suivre / ne plus suivre n'importe quel compte (sauf l'administration).
  const followCount = async (id) => (await pool.query('SELECT COUNT(*)::int AS n FROM "Follow" WHERE "artistId" = $1', [id])).rows[0].n;
  app.post('/api/users/:id/follow', followLimiter, authenticateToken, wrap(async (req, res) => {
    const id = toId(req.params.id);
    if (id === req.user.id) return res.status(400).json({ error: 'Tu ne peux pas te suivre toi-même.' });
    if (await isAdmin(req.user.id)) return res.status(403).json({ error: 'Le compte administration ne suit aucun compte.' });
    if (await featureOff(pool, req.user.id, 'FOLLOW')) return res.status(403).json({ error: FEATURE_OFF_MSG });
    const t = id && await target(id);
    if (!t) return res.status(404).json({ error: 'Compte introuvable' });
    const ins = await pool.query(`INSERT INTO "Follow" ("followerId", "artistId") VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`, [req.user.id, id]);
    if (ins.rows.length) {
      const me = (await pool.query('SELECT role FROM "User" WHERE id = $1', [req.user.id])).rows[0];
      notify(pool, id, { type: 'follow', title: 'Nouvel abonné', message: `${await nameOf(pool, req.user.id)} s’est abonné à toi.`,
        link: profilePath(me?.role, req.user.id), actorId: req.user.id, dedupeKey: `follow:${req.user.id}` }).catch(() => {});
    }
    res.json({ following: true, followers: await followCount(id) });
  }));
  app.delete('/api/users/:id/follow', authenticateToken, wrap(async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Compte introuvable' });
    await pool.query('DELETE FROM "Follow" WHERE "followerId" = $1 AND "artistId" = $2', [req.user.id, id]);
    res.json({ following: false, followers: await followCount(id) });
  }));

  // Retirer quelqu'un de ses abonnés.
  app.delete('/api/me/followers/:id', authenticateToken, wrap(async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Compte introuvable' });
    await pool.query('DELETE FROM "Follow" WHERE "followerId" = $1 AND "artistId" = $2', [id, req.user.id]);
    res.json({ removed: true, followers: await followCount(req.user.id) });
  }));

  // Confidentialité.
  app.put('/api/me/privacy', authenticateToken, wrap(async (req, res) => {
    const hide = Boolean(req.body?.hideFollowing);
    await pool.query('UPDATE "User" SET "hideFollowing" = $1 WHERE id = $2', [hide, req.user.id]);
    res.json({ hideFollowing: hide });
  }));
}
