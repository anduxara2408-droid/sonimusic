// Publications officielles : le compte SONIMUSIC (@sonimusic) partage ses nouveautés sur son profil
// et prévient ses abonnés. Publiées depuis l'administration (le compte admin reste caché du réseau social).
import { notifyFollowers } from './notify.js';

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
`;

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
// Lien interne (/song/12) ou https:// uniquement.
const cleanLink = (v) => {
  const s = clean(v, 300);
  if (!s) return null;
  if (/^\/[A-Za-z0-9_\-./?=&%#]*$/.test(s) && !s.startsWith('//')) return s;
  try { const u = new URL(s); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
};

export function registerPostRoutes(app, { pool, authenticateToken, requireAdmin, rateLimit }) {
  const officialId = async () => (await pool.query(
    `SELECT id FROM "User" WHERE handle = 'sonimusic' AND role = 'LABEL' AND "accountStatus" = 'ACTIVE'`,
  )).rows[0]?.id || null;

  app.get('/api/official/posts', async (req, res) => {
    try {
      const id = await officialId();
      const { rows } = id ? await pool.query(
        'SELECT id, title, body, "linkUrl", "linkLabel", "createdAt" FROM "OfficialPost" ORDER BY "createdAt" DESC LIMIT 20',
      ) : { rows: [] };
      res.set('Cache-Control', 'public, max-age=30');
      res.json({ officialId: id, posts: rows });
    } catch { res.status(500).json({ error: 'Erreur serveur' }); }
  });

  const postLimiter = rateLimit({ name: 'official-post', windowMs: 60 * 60 * 1000, max: 10 });
  app.post('/api/admin/official/posts', authenticateToken, requireAdmin, postLimiter, async (req, res) => {
    try {
      const id = await officialId();
      if (!id) return res.status(409).json({ error: 'Le compte officiel SONIMUSIC (@sonimusic) est introuvable.' });
      const title = clean(req.body?.title, 100);
      const body = clean(req.body?.body, 1000);
      if (title.length < 3 || body.length < 5) return res.status(400).json({ error: 'Écris un titre et un texte.' });
      const linkUrl = cleanLink(req.body?.linkUrl);
      if (req.body?.linkUrl && !linkUrl) return res.status(400).json({ error: 'Lien invalide : utilise un lien du site (/song/12) ou https://…' });
      const linkLabel = linkUrl ? clean(req.body?.linkLabel, 40) || 'Voir' : null;
      const r = await pool.query(
        'INSERT INTO "OfficialPost" (title, body, "linkUrl", "linkLabel") VALUES ($1,$2,$3,$4) RETURNING id', [title, body, linkUrl, linkLabel],
      );
      if (req.body?.notify !== false) {
        await notifyFollowers(pool, id, { type: 'info', title: `SONIMUSIC : ${title}`, message: body, link: `/label/${id}`, dedupeKey: `official-post:${r.rows[0].id}` });
      }
      res.json({ success: true, id: r.rows[0].id });
    } catch (e) {
      console.error('Erreur publication officielle:', e.message);
      res.status(500).json({ error: 'Publication impossible' });
    }
  });

  app.delete('/api/admin/official/posts/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const n = parseInt(req.params.id, 10);
      if (n) await pool.query('DELETE FROM "OfficialPost" WHERE id = $1', [n]);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Erreur serveur' }); }
  });
}
