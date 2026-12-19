import { notify as pushNotify, notifyAdmins, notifyFollowers } from './notify.js';
import { adminPolicyError } from './adminGuard.js';
import { layout } from './emails.js';
import { certSql, isCertified } from './badge.js';
// Espace label : un label invite des artistes, qui acceptent ou refusent.
// Le label voit les statistiques regroupées de ses artistes et a une page publique.

export const LABEL_SCHEMA_SQL = `
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "labelVerified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "founder" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "verified" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS "LabelArtist" (
  id            SERIAL PRIMARY KEY,
  "labelId"     INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "artistId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'PENDING',
  message       TEXT,
  "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "respondedAt" TIMESTAMPTZ,
  UNIQUE ("labelId", "artistId")
);
CREATE INDEX IF NOT EXISTS "LabelArtist_artist_idx" ON "LabelArtist" ("artistId");
ALTER TABLE "Comment" ADD COLUMN IF NOT EXISTS "editedAt" TIMESTAMPTZ;
-- Seul un compte de type LABEL peut avoir des artistes : les liens créés autrefois par un autre type
-- de compte (par exemple l'administrateur) sont clôturés.
UPDATE "LabelArtist" la SET status = 'REMOVED', "respondedAt" = NOW()
 WHERE la.status IN ('PENDING','ACCEPTED') AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u.id = la."labelId" AND u.role = 'LABEL');
CREATE TABLE IF NOT EXISTS "CommentReaction" (
  "commentId" INTEGER NOT NULL REFERENCES "Comment"(id) ON DELETE CASCADE,
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("commentId", "userId")
);
INSERT INTO "CommentReaction" ("commentId", "userId", type)
  SELECT c.id, u.id, 'like' FROM "Comment" c
    CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(c."likedBy") = 'array' THEN c."likedBy" ELSE '[]'::jsonb END) AS l(v)
    JOIN "User" u ON u.id::text = l.v
  ON CONFLICT DO NOTHING;
UPDATE "Comment" SET "likedBy" = '[]'::jsonb WHERE jsonb_typeof("likedBy") = 'array' AND "likedBy" <> '[]'::jsonb;
CREATE TABLE IF NOT EXISTS "Setting" (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

// Taux indicatifs : 1 MRU = x devise (modifiables par l'admin).
export const DEFAULT_RATES = { EUR: 0.0223, USD: 0.0251, XOF: 14.62 };

const toInt = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

export function registerLabelRoutes(app, deps) {
  const { pool, authenticateToken, rateLimit, sendEmail, escapeHtml, frontendUrl, SONG_SELECT, withArtist } = deps;
  const inviteLimiter = rateLimit({ name: 'label-invite', windowMs: 60 * 60 * 1000, max: 30 });

  const getUser = async (id) => (await pool.query(
    'SELECT id, email, name, role, "artistName", "profilePic", "labelVerified", "emailVerified" FROM "User" WHERE id = $1', [id],
  )).rows[0];

  const requireLabel = async (req, res, next) => {
    const u = await getUser(req.user?.id).catch(() => null);
    if (!u) return res.status(401).json({ error: 'Compte introuvable' });
    if (u.role !== 'LABEL') return res.status(403).json({ error: 'Espace réservé aux comptes Label.' });
    req.label = u;
    next();
  };

  const notify = (userId, title, message, link = '/label-dashboard', actorId = null) => pushNotify(pool, userId, { type: 'label', title, message, link, actorId });

  // Tableau de bord du label.
  // Noms que le label peut publier sans justificatif : le sien et ceux de ses artistes acceptés.
  app.get('/api/label/own-names', authenticateToken, requireLabel, async (req, res) => {
    try {
      const rows = (await pool.query(
        `SELECT COALESCE(u."artistName", u.name) AS n, u.name AS n2 FROM "LabelArtist" la JOIN "User" u ON u.id = la."artistId"
          WHERE la."labelId" = $1 AND la.status = 'ACCEPTED'`, [req.label.id])).rows;
      res.json({ names: [req.user?.artistName, req.label.artistName, req.label.name, ...rows.flatMap((r) => [r.n, r.n2])].filter(Boolean) });
    } catch (e) { console.error('Noms label:', e.message); res.status(500).json({ error: 'Erreur serveur' }); }
  });
  app.get('/api/label/overview', authenticateToken, requireLabel, async (req, res) => {
    try {
      const labelId = req.label.id;
      const roster = (await pool.query(
        `SELECT la.id AS "linkId", la.status, la."createdAt", u.id, COALESCE(u."artistName", u.name) AS name, u."profilePic", u.country,
                (SELECT COUNT(*)::int FROM "Song" s WHERE s."artistId" = u.id AND s.status = 'ACCEPTED') AS songs,
                (SELECT COALESCE(SUM(s.plays),0)::int FROM "Song" s WHERE s."artistId" = u.id) AS plays,
                (SELECT COUNT(*)::int FROM "Follow" f WHERE f."artistId" = u.id) AS followers
           FROM "LabelArtist" la JOIN "User" u ON u.id = la."artistId"
          WHERE la."labelId" = $1 AND la.status IN ('PENDING','ACCEPTED')
          ORDER BY la.status, name`, [labelId],
      )).rows;
      const ids = roster.filter((r) => r.status === 'ACCEPTED').map((r) => r.id);
      let daily = [];
      let top = [];
      if (ids.length) {
        daily = (await pool.query(
          `SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COALESCE(COUNT(p.id),0)::int AS plays
             FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') AS d(day)
             LEFT JOIN "Play" p ON p."createdAt"::date = d.day::date
                              AND p."songId" IN (SELECT id FROM "Song" WHERE "artistId" = ANY($1::int[]))
            GROUP BY d.day ORDER BY d.day`, [ids],
        ).catch(() => ({ rows: [] }))).rows;
        top = (await pool.query(
          `${SONG_SELECT} WHERE s."artistId" = ANY($1::int[]) AND s.status = 'ACCEPTED' ORDER BY s.plays DESC NULLS LAST LIMIT 10`, [ids],
        )).rows.map(withArtist);
      }
      const accepted = roster.filter((r) => r.status === 'ACCEPTED');
      res.json({
        label: { id: req.label.id, name: req.label.artistName || req.label.name, profilePic: req.label.profilePic, verified: req.label.labelVerified, certified: await isCertified(pool, req.label.id) },
        roster,
        totals: {
          artists: accepted.length,
          pending: roster.length - accepted.length,
          songs: accepted.reduce((n, r) => n + r.songs, 0),
          plays: accepted.reduce((n, r) => n + r.plays, 0),
          followers: accepted.reduce((n, r) => n + r.followers, 0),
        },
        daily,
        top,
      });
    } catch (e) {
      console.error('Erreur espace label:', e.message);
      res.status(500).json({ error: 'Impossible de charger l’espace label' });
    }
  });

  // Recherche d'artistes à inviter.
  app.get('/api/label/search-artists', authenticateToken, requireLabel, async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 60);
    if (q.length < 2) return res.json([]);
    try {
      const { rows } = await pool.query(
        `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u."profilePic", u.country,
                (SELECT la."labelId" FROM "LabelArtist" la WHERE la."artistId" = u.id AND la.status = 'ACCEPTED' LIMIT 1) AS "currentLabel",
                (SELECT la.status FROM "LabelArtist" la WHERE la."artistId" = u.id AND la."labelId" = $2) AS "linkStatus"
           FROM "User" u
          WHERE u.role = 'ARTIST' AND (u."artistName" ILIKE $1 OR u.name ILIKE $1)
          ORDER BY name LIMIT 10`, [`%${q.replace(/[%_]/g, '')}%`, req.label.id],
      );
      res.json(rows);
    } catch (e) {
      res.status(500).json({ error: 'Recherche impossible' });
    }
  });

  // Invitation d'un artiste.
  app.post('/api/label/invite', authenticateToken, inviteLimiter, requireLabel, async (req, res) => {
    try {
      if (req.label.role === 'LABEL' && !req.label.emailVerified) return res.status(403).json({ error: 'Confirme ton adresse e-mail avant d’inviter des artistes.' });
      if (req.label.role === 'LABEL' && !req.label.labelVerified) return res.status(403).json({ error: 'Ton label doit d’abord être vérifié par l’équipe DANBE MUSIC. Envoie ta demande de vérification depuis ton espace label (pièce d’identité et photo de ton visage).' });
      const artistId = toInt(req.body?.artistId);
      const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 500) : '';
      const artist = artistId ? await getUser(artistId) : null;
      if (!artist || artist.role !== 'ARTIST') return res.status(404).json({ error: 'Artiste introuvable' });
      const taken = await pool.query(`SELECT 1 FROM "LabelArtist" WHERE "artistId" = $1 AND status = 'ACCEPTED' AND "labelId" <> $2`, [artistId, req.label.id]);
      if (taken.rowCount) return res.status(409).json({ error: 'Cet artiste fait déjà partie d’un autre label.' });
      const { rows } = await pool.query(
        `INSERT INTO "LabelArtist" ("labelId", "artistId", status, message) VALUES ($1,$2,'PENDING',$3)
         ON CONFLICT ("labelId", "artistId") DO UPDATE SET status = CASE WHEN "LabelArtist".status = 'ACCEPTED' THEN 'ACCEPTED' ELSE 'PENDING' END,
           message = EXCLUDED.message, "createdAt" = CASE WHEN "LabelArtist".status = 'ACCEPTED' THEN "LabelArtist"."createdAt" ELSE NOW() END
         RETURNING status`, [req.label.id, artistId, message],
      );
      if (rows[0].status === 'ACCEPTED') return res.status(409).json({ error: 'Cet artiste fait déjà partie de ton label.' });
      const labelName = req.label.artistName || req.label.name;
      notify(artistId, 'Invitation d’un label', `${labelName} t’invite à rejoindre son label. Réponds depuis ton Espace artiste.`, '/artist-dashboard', req.label?.id);
      sendEmail({
        to: artist.email, subject: `${labelName} t'invite sur DANBE MUSIC`,
        html: layout({
          badge: 'Invitation', accent: 'blue', title: `${labelName} t'invite à rejoindre son label`, to: artist.email,
          bodyHtml: `<p style="margin:0 0 14px">Bonjour <b style="color:#fff">${escapeHtml(artist.artistName || artist.name)}</b>,</p><p style="margin:0 0 14px"><b style="color:#fff">${escapeHtml(labelName)}</b> t'invite à rejoindre son label sur DANBE MUSIC.</p>${message ? `<p style="margin:0 0 14px;padding:12px 16px;border-left:4px solid #38bdf8;background:#0c2a3a;border-radius:10px">${escapeHtml(message)}</p>` : ''}<p style="margin:0 0 14px">Si tu acceptes, le label pourra voir tes statistiques et tes ventes. Il ne pourra pas modifier ton compte ni tes titres, et tu pourras quitter le label quand tu veux.</p>`,
          cta: { label: 'Répondre à l\'invitation', url: `${frontendUrl}/artist-dashboard` },
        }),
      }).catch(() => {});
      res.json({ success: true });
    } catch (e) {
      console.error('Erreur invitation label:', e.message);
      res.status(500).json({ error: 'Invitation impossible' });
    }
  });

  // Retirer un artiste (ou annuler une invitation).
  app.delete('/api/label/artists/:artistId', authenticateToken, requireLabel, async (req, res) => {
    const artistId = toInt(req.params.artistId);
    const { rowCount } = await pool.query(
      `UPDATE "LabelArtist" SET status = 'REMOVED', "respondedAt" = NOW() WHERE "labelId" = $1 AND "artistId" = $2 AND status IN ('PENDING','ACCEPTED')`,
      [req.label.id, artistId],
    ).catch(() => ({ rowCount: 0 }));
    if (!rowCount) return res.status(404).json({ error: 'Artiste introuvable dans ton label' });
    res.json({ success: true });
  });

  // Côté artiste : invitations et label actuel.
  app.get('/api/me/labels', authenticateToken, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT la.id, la.status, la.message, la."createdAt", u.id AS "labelId", COALESCE(u."artistName", u.name) AS "labelName", u."profilePic", u."labelVerified"
           FROM "LabelArtist" la JOIN "User" u ON u.id = la."labelId"
          WHERE la."artistId" = $1 AND la.status IN ('PENDING','ACCEPTED') AND u.role = 'LABEL' AND u."accountStatus" = 'ACTIVE' ORDER BY la."createdAt" DESC`, [req.user.id],
      );
      res.json({ current: rows.find((r) => r.status === 'ACCEPTED') || null, invitations: rows.filter((r) => r.status === 'PENDING') });
    } catch (e) {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.post('/api/me/labels/:id/:action', authenticateToken, async (req, res) => {
    const id = toInt(req.params.id);
    const { action } = req.params;
    if (!['accept', 'decline', 'leave'].includes(action)) return res.status(400).json({ error: 'Action inconnue' });
    try {
      const link = (await pool.query('SELECT * FROM "LabelArtist" WHERE id = $1 AND "artistId" = $2', [id, req.user.id])).rows[0];
      if (!link) return res.status(404).json({ error: 'Invitation introuvable' });
      if (action === 'accept') {
        if (link.status !== 'PENDING') return res.status(409).json({ error: 'Invitation déjà traitée' });
        const other = await pool.query(`SELECT 1 FROM "LabelArtist" WHERE "artistId" = $1 AND status = 'ACCEPTED'`, [req.user.id]);
        if (other.rowCount) return res.status(409).json({ error: 'Quitte d’abord ton label actuel.' });
        await pool.query(`UPDATE "LabelArtist" SET status = 'ACCEPTED', "respondedAt" = NOW() WHERE id = $1`, [id]);
        await pool.query(`UPDATE "LabelArtist" SET status = 'DECLINED', "respondedAt" = NOW() WHERE "artistId" = $1 AND status = 'PENDING' AND id <> $2`, [req.user.id, id]);
        notify(link.labelId, 'Invitation acceptée', 'Un artiste a rejoint ton label.');
      } else if (action === 'decline') {
        if (link.status !== 'PENDING') return res.status(409).json({ error: 'Invitation déjà traitée' });
        await pool.query(`UPDATE "LabelArtist" SET status = 'DECLINED', "respondedAt" = NOW() WHERE id = $1`, [id]);
      } else {
        if (link.status !== 'ACCEPTED') return res.status(409).json({ error: 'Tu ne fais pas partie de ce label' });
        await pool.query(`UPDATE "LabelArtist" SET status = 'REMOVED', "respondedAt" = NOW() WHERE id = $1`, [id]);
        notify(link.labelId, 'Un artiste a quitté ton label', 'Un artiste a quitté ton label.');
      }
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Page publique d'un label.
  app.get('/api/labels/:id', async (req, res) => {
    try {
      const id = toInt(req.params.id);
      const label = (await pool.query(
        `SELECT id, COALESCE("artistName", name) AS name, handle, bio, country, city, website, socials, CASE WHEN "whatsappPublic" THEN whatsapp END AS whatsapp, "profilePic", "labelVerified" AS verified, ${certSql('"User"')} AS certified, "User".verified AS "teamVerified", "createdAt"
           FROM "User" WHERE id = $1 AND role = 'LABEL' AND "accountStatus" = 'ACTIVE'`, [id],
      )).rows[0];
      if (!label) return res.status(404).json({ error: 'Label introuvable' });
      const artists = (await pool.query(
        `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u."profilePic", u.country
           FROM "LabelArtist" la JOIN "User" u ON u.id = la."artistId" WHERE la."labelId" = $1 AND la.status = 'ACCEPTED' ORDER BY name`, [id],
      )).rows;
      const songs = artists.length ? (await pool.query(
        `${SONG_SELECT} WHERE s."artistId" = ANY($1::int[]) AND s.status = 'ACCEPTED' ORDER BY s."createdAt" DESC LIMIT 30`, [artists.map((a) => a.id)],
      )).rows.map(withArtist) : [];
      res.json({ label, artists, songs });
    } catch (e) {
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Label d'un artiste (affiché sur son profil).
  app.get('/api/artists/:id/label', async (req, res) => {
    const id = toInt(req.params.id);
    const { rows } = await pool.query(
      `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u."labelVerified" AS verified FROM "LabelArtist" la JOIN "User" u ON u.id = la."labelId"
        WHERE la."artistId" = $1 AND la.status = 'ACCEPTED' AND u.role = 'LABEL' AND u."accountStatus" = 'ACTIVE' LIMIT 1`, [id],
    ).catch(() => ({ rows: [] }));
    res.json(rows[0] || null);
  });

  // Devises : taux indicatifs.
  const getRates = async () => {
    const r = await pool.query(`SELECT value FROM "Setting" WHERE key = 'currencyRates'`).catch(() => ({ rows: [] }));
    return { ...DEFAULT_RATES, ...(r.rows[0]?.value || {}) };
  };
  const requireAdmin = async (req, res, next) => {
    const u = await getUser(req.user?.id).catch(() => null);
    if (u?.role !== 'ADMIN') return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
    const blocked = await adminPolicyError(pool, req);
    if (blocked) return res.status(blocked.status).json(blocked.body);
    next();
  };

  // Admin : modifier les taux indicatifs.
  app.put('/api/admin/settings/currency', authenticateToken, requireAdmin, async (req, res) => {
    const rates = {};
    for (const cur of Object.keys(DEFAULT_RATES)) {
      const v = Number(req.body?.rates?.[cur]);
      if (!Number.isFinite(v) || v <= 0 || v > 1000) return res.status(400).json({ error: `Taux ${cur} invalide` });
      rates[cur] = v;
    }
    await pool.query(
      `INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('currencyRates', $1, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`, [JSON.stringify(rates)],
    );
    res.json({ success: true, rates });
  });

  // Admin : liste des labels et vérification.
  app.get('/api/admin/labels', authenticateToken, requireAdmin, async (req, res) => {
    const { rows } = await pool.query(
      `SELECT u.id, u.email, u.name, u."artistName" AS "labelName", u.country, u."labelVerified", u."createdAt",
              (SELECT COUNT(*)::int FROM "LabelArtist" la WHERE la."labelId" = u.id AND la.status = 'ACCEPTED') AS artists
         FROM "User" u WHERE u.role = 'LABEL' ORDER BY u."labelVerified", u."createdAt" DESC LIMIT 300`,
    );
    res.json(rows);
  });
  app.post('/api/admin/labels/:id/verify', authenticateToken, requireAdmin, async (req, res) => {
    const id = toInt(req.params.id);
    const verified = req.body?.verified !== false;
    const { rowCount } = await pool.query(`UPDATE "User" SET "labelVerified" = $1 WHERE id = $2 AND role = 'LABEL'`, [verified, id]);
    if (!rowCount) return res.status(404).json({ error: 'Label introuvable' });
    notify(id, verified ? 'Label vérifié' : 'Vérification retirée', verified ? 'Ton label est maintenant vérifié sur DANBE MUSIC.' : 'Le badge vérifié de ton label a été retiré.');
    res.json({ success: true });
  });

  app.get('/api/settings/currency', async (req, res) => {
    res.set('Cache-Control', 'public, max-age=600');
    res.json({ base: 'MRU', rates: await getRates() });
  });

  // ---------- BOUTIQUE (catalogue public) ----------
  // Titres à vendre (pour l'accueil et la page Boutique).
  app.get('/api/store/songs', async (req, res) => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 60);
      const { rows } = await pool.query(
        `${SONG_SELECT} WHERE s.status = 'ACCEPTED' AND s."isForSale" = true ORDER BY s."createdAt" DESC LIMIT $1`, [limit],
      );
      res.json(rows.map(withArtist));
    } catch (e) {
      console.error('Erreur boutique:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Projets à vendre (page Boutique), filtrables par type et recherche.
  app.get('/api/store/releases', async (req, res) => {
    try {
      const kind = ['SINGLE', 'EP', 'MIXTAPE', 'ALBUM'].includes(req.query.kind) ? req.query.kind : null;
      const q = String(req.query.q || '').trim().slice(0, 60).replace(/[%_]/g, '');
      const sort = req.query.sort === 'price' ? 'r.price ASC' : req.query.sort === 'price-desc' ? 'r.price DESC' : 'r."reviewedAt" DESC NULLS LAST, r.id DESC';
      const { rows } = await pool.query(
        `SELECT r.id, r.kind, r.title, r."primaryArtist", r."coverUrl", r.price, r.genre, r."artistId", r.status, r."releaseDate",
                COALESCE(u."artistName", u.name) AS "artistName",
                (SELECT COUNT(*)::int FROM "ReleaseTrack" rt WHERE rt."releaseId" = r.id) AS tracks
           FROM "Release" r JOIN "User" u ON u.id = r."artistId"
          WHERE r.status IN ('PUBLISHED', 'PREORDER') AND r.mode = 'SALE'
            AND ($1::text IS NULL OR r.kind = $1)
            AND ($2 = '' OR r.title ILIKE '%' || $2 || '%' OR r."primaryArtist" ILIKE '%' || $2 || '%' OR u."artistName" ILIKE '%' || $2 || '%')
          ORDER BY ${sort} LIMIT 120`, [kind, q],
      );
      res.json(rows);
    } catch (e) {
      console.error('Erreur boutique projets:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Fiche produit d'une sortie (single, EP, album) publiée.
  app.get('/api/releases/:id/public', async (req, res) => {
    try {
      const id = toInt(req.params.id);
      const r = (await pool.query(
        `SELECT r.id, r.mode, r.kind, r.title, r."primaryArtist", r.featuring, r.genre, r.language, r."releaseDate", r.description,
                r.explicit, r."coverUrl", r.price, r.status, r."artistId", r."downloadAt", r."previewSeconds", r."featuringIds", u."profilePic" AS "artistPic",
                COALESCE(u."artistName", u.name) AS "artistName", u.handle AS "artistHandle",
                CASE WHEN r."labelStatus" = 'CONFIRMED' THEN r."labelId" END AS "labelId",
                CASE WHEN r."labelStatus" = 'CONFIRMED' THEN (SELECT COALESCE(l."artistName", l.name) FROM "User" l WHERE l.id = r."labelId") END AS "labelName"
           FROM "Release" r JOIN "User" u ON u.id = r."artistId" WHERE r.id = $1 AND r.status IN ('PUBLISHED', 'PREORDER')`, [id],
      )).rows[0];
      if (!r) return res.status(404).json({ error: 'Projet introuvable' });
      // Artistes en featuring inscrits sur le site (liens vers leur profil).
      r.featuringArtists = (r.featuringIds || []).length ? (await pool.query(
        `SELECT id, COALESCE("artistName", name) AS name, handle, role FROM "User" WHERE id = ANY($1::int[]) AND "accountStatus" = 'ACTIVE'`, [r.featuringIds],
      )).rows : [];
      delete r.featuringIds;
      const tracks = (await pool.query(
        `${SONG_SELECT} JOIN "ReleaseTrack" rt ON rt."songId" = s.id WHERE rt."releaseId" = $1 AND s.status = 'ACCEPTED' ORDER BY rt.position`, [id],
      )).rows.map(withArtist);
      // Précommande : on montre la liste des titres (sans les écouter) jusqu'à la sortie.
      const preTracks = r.status === 'PREORDER'
        ? (await pool.query('SELECT position, title, duration FROM "ReleaseTrack" WHERE "releaseId" = $1 ORDER BY position', [id])).rows : [];
      res.json({ release: r, tracks, preorderTracks: preTracks, rates: await getRates() });
    } catch (e) {
      console.error('Erreur fiche projet:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });
}
