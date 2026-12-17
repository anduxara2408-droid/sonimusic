import { profilePath } from './social.js';
import { certSql } from './badge.js';
import { notify, nameOf } from './notify.js';
// Fonctionnalités communautaires et statistiques : écoutes, j'aime, abonnements,
// partages, recherche, classements et artiste du jour / de la semaine / du mois.
// Tous les compteurs sont calculés côté serveur à partir d'actions authentifiées
// ou dédoublonnées : un client ne peut pas envoyer lui-même un nombre.
import crypto from 'crypto';

export const FEATURES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "Play" (
  id          BIGSERIAL PRIMARY KEY,
  "songId"    INTEGER NOT NULL REFERENCES "Song"(id) ON DELETE CASCADE,
  "userId"    INTEGER REFERENCES "User"(id) ON DELETE SET NULL,
  "listenerKey" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "Play_song_created_idx" ON "Play" ("songId", "createdAt");
CREATE INDEX IF NOT EXISTS "Play_created_idx" ON "Play" ("createdAt");
CREATE INDEX IF NOT EXISTS "Play_listener_idx" ON "Play" ("listenerKey", "songId", "createdAt");

CREATE TABLE IF NOT EXISTS "Follow" (
  "followerId" INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "artistId"   INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "createdAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("followerId", "artistId")
);
CREATE INDEX IF NOT EXISTS "Follow_artist_idx" ON "Follow" ("artistId", "createdAt");

CREATE TABLE IF NOT EXISTS "Share" (
  id          BIGSERIAL PRIMARY KEY,
  "songId"    INTEGER NOT NULL REFERENCES "Song"(id) ON DELETE CASCADE,
  "userId"    INTEGER REFERENCES "User"(id) ON DELETE SET NULL,
  "listenerKey" TEXT NOT NULL,
  channel     TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "Share_song_idx" ON "Share" ("songId", "createdAt");
CREATE INDEX IF NOT EXISTS "Favorite_song_created_idx" ON "Favorite" ("songId", "createdAt");
-- Écoutes refusées car suspectes (répétitions anormales). Jamais comptées dans les écoutes, classements ni revenus.
CREATE TABLE IF NOT EXISTS "PlayFlag" (
  id          BIGSERIAL PRIMARY KEY,
  "songId"    INTEGER NOT NULL REFERENCES "Song"(id) ON DELETE CASCADE,
  "listenerKey" TEXT NOT NULL,
  reason      TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "PlayFlag_created_idx" ON "PlayFlag" ("createdAt" DESC);
`;

const PERIOD_INTERVALS = { day: '1 day', week: '7 days', month: '30 days' };
const SHARE_CHANNELS = ['whatsapp', 'facebook', 'x', 'telegram', 'copy', 'native', 'other'];
const PLAY_DEDUP_MINUTES = 30;
// Seuils anti-fraude : un vrai auditeur ne dépasse pas ces chiffres.
const MAX_SAME_SONG_PER_DAY = 8;
const MAX_PLAYS_PER_DAY = 200;

export function registerFeatureRoutes(app, deps) {
  const { pool, authenticateToken, optionalAuth, rateLimit, SONG_SELECT, withArtist, jwtSecret } = deps;

  const toId = (value) => {
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : null;
  };

  // Identifiant d'auditeur : l'utilisateur connecté, sinon un hash de l'IP + navigateur
  // (l'IP brute n'est jamais stockée).
  const listenerKey = (req) => {
    if (req.user?.id) return `u:${req.user.id}`;
    const raw = `${req.ip}|${req.headers['user-agent'] || ''}`;
    return 'a:' + crypto.createHmac('sha256', jwtSecret).update(raw).digest('hex').slice(0, 32);
  };

  const playLimiter = rateLimit({ name: 'play', windowMs: 15 * 60 * 1000, max: 120 });
  const shareLimiter = rateLimit({ name: 'share', windowMs: 15 * 60 * 1000, max: 60 });
  const followLimiter = rateLimit({ name: 'follow', windowMs: 15 * 60 * 1000, max: 100 });
  const searchLimiter = rateLimit({ name: 'search', windowMs: 60 * 1000, max: 60 });

  const songIsPublic = async (songId) => {
    const r = await pool.query(`SELECT id FROM "Song" WHERE id = $1 AND status = 'ACCEPTED'`, [songId]);
    return r.rows.length > 0;
  };

  // ---------- Écoutes ----------
  // Le lecteur appelle cette route après 30 secondes d'écoute réelle.
  // Une même personne n'est comptée qu'une fois par morceau toutes les 30 minutes.
  app.post('/api/songs/:id/play', playLimiter, optionalAuth, async (req, res) => {
    try {
      const songId = toId(req.params.id);
      if (!songId || !(await songIsPublic(songId))) return res.status(404).json({ error: 'Musique non trouvée' });
      const key = listenerKey(req);
      const recent = await pool.query(
        `SELECT 1 FROM "Play" WHERE "listenerKey" = $1 AND "songId" = $2
           AND "createdAt" > NOW() - ($3 || ' minutes')::interval LIMIT 1`,
        [key, songId, String(PLAY_DEDUP_MINUTES)]
      );
      if (recent.rows.length > 0) {
        return res.json({ success: true, counted: false });
      }
      const day = (await pool.query(
        `SELECT COUNT(*) FILTER (WHERE "songId" = $2)::int AS same, COUNT(*)::int AS total
           FROM "Play" WHERE "listenerKey" = $1 AND "createdAt" > NOW() - INTERVAL '24 hours'`, [key, songId],
      )).rows[0];
      const reason = day.same >= MAX_SAME_SONG_PER_DAY ? 'repetition' : day.total >= MAX_PLAYS_PER_DAY ? 'volume' : null;
      if (reason) {
        await pool.query(`INSERT INTO "PlayFlag" ("songId", "listenerKey", reason) VALUES ($1, $2, $3)`, [songId, key, reason]);
        return res.json({ success: true, counted: false });
      }
      await pool.query(
        `INSERT INTO "Play" ("songId", "userId", "listenerKey") VALUES ($1, $2, $3)`,
        [songId, req.user?.id || null, key]
      );
      const upd = await pool.query(`UPDATE "Song" SET plays = plays + 1 WHERE id = $1 RETURNING plays`, [songId]);
      res.json({ success: true, counted: true, plays: upd.rows[0]?.plays ?? null });
    } catch (error) {
      console.error('Erreur écoute:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // ---------- Partages ----------
  app.post('/api/songs/:id/share', shareLimiter, optionalAuth, async (req, res) => {
    try {
      const songId = toId(req.params.id);
      if (!songId || !(await songIsPublic(songId))) return res.status(404).json({ error: 'Musique non trouvée' });
      const channel = SHARE_CHANNELS.includes(req.body?.channel) ? req.body.channel : 'other';
      const key = listenerKey(req);
      // Un partage par personne, morceau et canal toutes les 10 minutes.
      const recent = await pool.query(
        `SELECT 1 FROM "Share" WHERE "listenerKey" = $1 AND "songId" = $2 AND channel = $3
           AND "createdAt" > NOW() - interval '10 minutes' LIMIT 1`,
        [key, songId, channel]
      );
      if (recent.rows.length === 0) {
        await pool.query(
          `INSERT INTO "Share" ("songId", "userId", "listenerKey", channel) VALUES ($1, $2, $3, $4)`,
          [songId, req.user?.id || null, key, channel]
        );
      }
      res.json({ success: true });
    } catch (error) {
      console.error('Erreur partage:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // ---------- Statistiques publiques d'un morceau ----------
  app.get('/api/songs/:id/stats', optionalAuth, async (req, res) => {
    try {
      const songId = toId(req.params.id);
      if (!songId || !(await songIsPublic(songId))) return res.status(404).json({ error: 'Musique non trouvée' });
      const r = await pool.query(
        `SELECT
           (SELECT plays FROM "Song" WHERE id = $1) AS plays,
           (SELECT COUNT(*) FROM "Favorite" WHERE "songId" = $1) AS likes,
           (SELECT COUNT(*) FROM "Share" WHERE "songId" = $1) AS shares,
           (SELECT COUNT(*) FROM "Comment" WHERE "songId" = $1) AS comments,
           (SELECT COUNT(DISTINCT "listenerKey") FROM "Play" WHERE "songId" = $1) AS listeners`,
        [songId]
      );
      const row = r.rows[0];
      let liked = false;
      if (req.user?.id) {
        const l = await pool.query(`SELECT 1 FROM "Favorite" WHERE "userId" = $1 AND "songId" = $2`, [req.user.id, songId]);
        liked = l.rows.length > 0;
      }
      res.json({
        plays: Number(row.plays || 0),
        likes: Number(row.likes),
        shares: Number(row.shares),
        comments: Number(row.comments),
        listeners: Number(row.listeners),
        liked
      });
    } catch (error) {
      console.error('Erreur stats morceau:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // ---------- Abonnements aux artistes ----------
  app.post('/api/artists/:id/follow', followLimiter, authenticateToken, async (req, res) => {
    try {
      const artistId = toId(req.params.id);
      if (!artistId) return res.status(404).json({ error: 'Artiste non trouvé' });
      if (artistId === req.user.id) return res.status(400).json({ error: 'Vous ne pouvez pas vous suivre vous-même' });
      const me = (await pool.query('SELECT role FROM "User" WHERE id = $1', [req.user.id])).rows[0];
      if (me?.role === 'ADMIN') return res.status(403).json({ error: 'Le compte administration ne suit aucun compte.' });
      const a = await pool.query(`SELECT id FROM "User" WHERE id = $1 AND role <> 'ADMIN' AND "accountStatus" = 'ACTIVE'`, [artistId]);
      if (a.rows.length === 0) return res.status(404).json({ error: 'Artiste non trouvé' });
      const del = await pool.query(
        `DELETE FROM "Follow" WHERE "followerId" = $1 AND "artistId" = $2 RETURNING 1`,
        [req.user.id, artistId]
      );
      let following = false;
      if (del.rows.length === 0) {
        await pool.query(`INSERT INTO "Follow" ("followerId", "artistId") VALUES ($1, $2) ON CONFLICT DO NOTHING`, [req.user.id, artistId]);
        following = true;
        notify(pool, artistId, { type: 'follow', title: 'Nouvel abonné', message: `${await nameOf(pool, req.user.id)} s’est abonné à toi.`,
          link: profilePath(me?.role, req.user.id), actorId: req.user.id, dedupeKey: `follow:${req.user.id}` });
      }
      const c = await pool.query(`SELECT COUNT(*) FROM "Follow" WHERE "artistId" = $1`, [artistId]);
      res.json({ success: true, following, followers: Number(c.rows[0].count) });
    } catch (error) {
      console.error('Erreur abonnement:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.get('/api/artists/:id/profile', optionalAuth, async (req, res) => {
    try {
      const artistId = toId(req.params.id);
      if (!artistId) return res.status(404).json({ error: 'Artiste non trouvé' });
      const a = await pool.query(
        `SELECT id, name, "artistName", handle, bio, country, city, "profilePic", role, community, "createdAt", socials, website, "pinnedSongIds", ${certSql('"User"')} AS verified, verified AS "teamVerified", "labelVerified", founder, "founderNote", "founderSince",
                CASE WHEN "whatsappPublic" THEN whatsapp END AS whatsapp
         FROM "User" WHERE id = $1 AND role IN ('ARTIST', 'LABEL') AND "accountStatus" = 'ACTIVE'`,
        [artistId]
      );
      if (a.rows.length === 0) return res.status(404).json({ error: 'Artiste non trouvé' });
      const songs = await pool.query(`${SONG_SELECT} WHERE s."artistId" = $1 AND s.status = 'ACCEPTED' ORDER BY s."createdAt" DESC, s.id DESC`, [artistId]);
      const stats = await pool.query(
        `SELECT
           (SELECT COUNT(*) FROM "Follow" WHERE "artistId" = $1) AS followers,
           (SELECT COALESCE(SUM(plays), 0) FROM "Song" WHERE "artistId" = $1 AND status = 'ACCEPTED') AS plays,
           (SELECT COUNT(*) FROM "Favorite" f JOIN "Song" s ON s.id = f."songId" WHERE s."artistId" = $1) AS likes,
           (SELECT COUNT(DISTINCT p."listenerKey") FROM "Play" p JOIN "Song" s ON s.id = p."songId"
              WHERE s."artistId" = $1 AND p."createdAt" > NOW() - interval '30 days') AS "monthlyListeners"`,
        [artistId]
      );
      let following = false;
      if (req.user?.id) {
        const f = await pool.query(`SELECT 1 FROM "Follow" WHERE "followerId" = $1 AND "artistId" = $2`, [req.user.id, artistId]);
        following = f.rows.length > 0;
      }
      const s = stats.rows[0];
      const allSongs = songs.rows.map(withArtist);
      const pins = (a.rows[0].pinnedSongIds || []).map((pid) => allSongs.find((x) => x.id === pid)).filter(Boolean);
      res.json({
        ...a.rows[0],
        pinned: pins,
        songs: allSongs,
        stats: {
          followers: Number(s.followers),
          plays: Number(s.plays),
          likes: Number(s.likes),
          monthlyListeners: Number(s.monthlyListeners),
          totalSongs: songs.rows.length
        },
        following
      });
    } catch (error) {
      console.error('Erreur profil artiste:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.get('/api/me/following', authenticateToken, async (req, res) => {
    try {
      const r = await pool.query(
        `SELECT u.id, u.name, u."artistName", u."profilePic", u.role, u.handle
         FROM "Follow" f JOIN "User" u ON u.id = f."artistId"
         WHERE f."followerId" = $1 ORDER BY f."createdAt" DESC`,
        [req.user.id]
      );
      res.json(r.rows);
    } catch (error) {
      console.error('Erreur abonnements:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Fil d'actualités : nouveautés des artistes suivis.
  app.get('/api/feed', authenticateToken, async (req, res) => {
    try {
      const r = await pool.query(
        `${SONG_SELECT}
         WHERE s.status = 'ACCEPTED' AND s."artistId" IN (SELECT "artistId" FROM "Follow" WHERE "followerId" = $1)
         ORDER BY s."createdAt" DESC, s.id DESC LIMIT 50`,
        [req.user.id]
      );
      res.json(r.rows.map(withArtist));
    } catch (error) {
      console.error('Erreur fil:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // ---------- Recherche ----------
  // Genres et langues réellement présents dans le catalogue (pour les filtres de la recherche).
  app.get('/api/search/facets', searchLimiter, async (req, res) => {
    try {
      const g = await pool.query(
        `SELECT MIN(TRIM(genre)) AS name, COUNT(*)::int AS n FROM "Song"
          WHERE status = 'ACCEPTED' AND genre IS NOT NULL AND TRIM(genre) <> ''
          GROUP BY LOWER(TRIM(genre)) ORDER BY n DESC, name LIMIT 20`);
      const l = await pool.query(
        `SELECT MIN(TRIM(r.language)) AS name, COUNT(*)::int AS n FROM "Song" s JOIN "Release" r ON r.id = s."releaseId"
          WHERE s.status = 'ACCEPTED' AND r.language IS NOT NULL AND TRIM(r.language) <> ''
          GROUP BY LOWER(TRIM(r.language)) ORDER BY n DESC, name LIMIT 20`);
      res.json({ genres: g.rows, languages: l.rows });
    } catch (error) {
      console.error('Erreur filtres recherche:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Recherche de titres : texte libre, et/ou filtres genre / langue, tri par écoutes ou par date.
  app.get('/api/search', searchLimiter, async (req, res) => {
    try {
      const clean = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
      const q = clean(req.query.q, 100);
      const genre = clean(req.query.genre, 50);
      const language = clean(req.query.language, 40);
      const sort = req.query.sort === 'recent' ? 'recent' : 'plays';
      if (q.length < 2 && !genre && !language) return res.json({ songs: [], artists: [] });
      const esc = (v) => `%${v.replace(/[\\%_]/g, (m) => '\\' + m)}%`;
      const where = [`s.status = 'ACCEPTED'`];
      const params = [];
      if (q.length >= 2) {
        params.push(esc(q));
        where.push(`(s.title ILIKE $${params.length} OR u."artistName" ILIKE $${params.length} OR u.name ILIKE $${params.length} OR s.genre ILIKE $${params.length})`);
      }
      if (genre) { params.push(genre); where.push(`LOWER(TRIM(s.genre)) = LOWER($${params.length})`); }
      if (language) { params.push(language); where.push(`s."releaseId" IN (SELECT id FROM "Release" WHERE LOWER(TRIM(language)) = LOWER($${params.length}))`); }
      const songs = await pool.query(
        `${SONG_SELECT} WHERE ${where.join(' AND ')}
         ORDER BY ${sort === 'recent' ? 's."createdAt" DESC, s.id DESC' : 's.plays DESC, s.id DESC'} LIMIT 40`,
        params
      );
      let artists = [];
      if (q.length >= 2 && !genre && !language) {
        artists = (await pool.query(
          `SELECT id, name, "artistName", handle, role, "profilePic", country FROM "User"
           WHERE role IN ('ARTIST', 'LABEL') AND "accountStatus" = 'ACTIVE' AND ("artistName" ILIKE $1 OR name ILIKE $1 OR handle ILIKE $1)
           ORDER BY id LIMIT 20`, [esc(q)])).rows;
      }
      res.json({ songs: songs.rows.map(withArtist), artists });
    } catch (error) {
      console.error('Erreur recherche:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // ---------- Classements automatiques ----------
  const periodOf = (value) => (PERIOD_INTERVALS[value] ? value : 'week');

  // Les plus écoutés sur la période ; à défaut d'écoutes, les plus écoutés depuis toujours.
  app.get('/api/charts/top-songs', async (req, res) => {
    try {
      const period = req.query.period === 'all' ? 'all' : periodOf(req.query.period);
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
      let rows = [];
      if (period !== 'all') {
        const r = await pool.query(
          `SELECT x.*, pc.period_plays AS "periodPlays" FROM (
             SELECT "songId", COUNT(*) AS period_plays FROM "Play"
             WHERE "createdAt" > NOW() - $1::interval GROUP BY "songId"
           ) pc
           JOIN LATERAL (${SONG_SELECT} WHERE s.id = pc."songId" AND s.status = 'ACCEPTED') x ON true
           ORDER BY pc.period_plays DESC, x.plays DESC LIMIT $2`,
          [PERIOD_INTERVALS[period], limit]
        );
        rows = r.rows;
      }
      // Classement vrai : une période sans écoute reste vide (on ne remplace jamais par un autre classement).
      if (period === 'all') {
        const r = await pool.query(
          `${SONG_SELECT} WHERE s.status = 'ACCEPTED' AND s.plays > 0 ORDER BY s.plays DESC, s."createdAt" DESC, s.id DESC LIMIT $1`,
          [limit]
        );
        rows = r.rows;
      }
      res.json({
        period,
        songs: rows.map((row) => ({ ...withArtist(row), periodPlays: row.periodPlays != null ? Number(row.periodPlays) : null }))
      });
    } catch (error) {
      console.error('Erreur classement:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Meilleures ventes : projets les plus achetés (commandes payées) sur la période. Aucun montant n'est exposé.
  // Compte officiel DANBE MUSIC (identifiant @sonimusic) : sert au bouton « Suivre DANBE MUSIC ».
  app.get('/api/official', authenticateToken, async (req, res) => {
    try {
      const o = (await pool.query(
        `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u."profilePic",
                EXISTS (SELECT 1 FROM "Follow" f WHERE f."followerId" = $1 AND f."artistId" = u.id) AS following
           FROM "User" u WHERE u.handle = 'sonimusic' AND u.role = 'LABEL' AND u."accountStatus" = 'ACTIVE'`, [req.user.id],
      )).rows[0];
      res.json(o || null);
    } catch (e) { console.error('Compte officiel:', e.message); res.status(500).json({ error: 'Erreur serveur' }); }
  });

  app.get('/api/charts/best-sellers', async (req, res) => {
    try {
      const period = req.query.period === 'all' ? 'all' : periodOf(req.query.period);
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 30);
      const interval = period === 'all' ? null : PERIOD_INTERVALS[period];
      const { rows } = await pool.query(
        `SELECT r.id, r.kind, r.title, r."primaryArtist", r."coverUrl", r.price, r."artistId",
                COALESCE(u."artistName", u.name) AS "artistName", x.sales
           FROM (SELECT "releaseId", COUNT(*)::int AS sales FROM "Order"
                  WHERE status = 'PAID' AND "releaseId" IS NOT NULL
                    AND ($1::text IS NULL OR "paidAt" > NOW() - ($1::text)::interval)
                  GROUP BY "releaseId") x
           JOIN "Release" r ON r.id = x."releaseId" AND r.status = 'PUBLISHED' AND r.mode = 'SALE'
           JOIN "User" u ON u.id = r."artistId"
          ORDER BY x.sales DESC, r.id DESC LIMIT $2`, [interval, limit],
      );
      res.json({ period, releases: rows });
    } catch (error) {
      console.error('Erreur meilleures ventes:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Le compte officiel DANBE MUSIC ne distribue aucun son : il n'entre jamais dans les classements d'artistes.
  // Score d'un artiste sur la période : écoutes + 3 x j'aime + 5 x nouveaux abonnés + 2 x partages.
  const artistScores = async (period, limit) => {
    const interval = PERIOD_INTERVALS[period] || null; // null = depuis toujours
    const r = await pool.query(
      `WITH a AS (SELECT id, name, "artistName", "profilePic", country FROM "User" WHERE role IN ('ARTIST', 'LABEL') AND COALESCE(handle, '') <> 'sonimusic'),
       p AS (SELECT s."artistId" AS id, COUNT(*) AS n FROM "Play" pl JOIN "Song" s ON s.id = pl."songId"
             WHERE ($1::text IS NULL OR pl."createdAt" > NOW() - ($1::text)::interval) AND s.status = 'ACCEPTED' GROUP BY s."artistId"),
       l AS (SELECT s."artistId" AS id, COUNT(*) AS n FROM "Favorite" f JOIN "Song" s ON s.id = f."songId"
             WHERE ($1::text IS NULL OR f."createdAt" > NOW() - ($1::text)::interval) AND s.status = 'ACCEPTED' GROUP BY s."artistId"),
       f AS (SELECT "artistId" AS id, COUNT(*) AS n FROM "Follow" WHERE ($1::text IS NULL OR "createdAt" > NOW() - ($1::text)::interval) GROUP BY "artistId"),
       sh AS (SELECT s."artistId" AS id, COUNT(*) AS n FROM "Share" x JOIN "Song" s ON s.id = x."songId"
              WHERE ($1::text IS NULL OR x."createdAt" > NOW() - ($1::text)::interval) AND s.status = 'ACCEPTED' GROUP BY s."artistId")
       SELECT a.*, COALESCE(p.n,0) AS plays, COALESCE(l.n,0) AS likes, COALESCE(f.n,0) AS "newFollowers", COALESCE(sh.n,0) AS shares,
              COALESCE(p.n,0) + 3*COALESCE(l.n,0) + 5*COALESCE(f.n,0) + 2*COALESCE(sh.n,0) AS score
       FROM a LEFT JOIN p ON p.id = a.id LEFT JOIN l ON l.id = a.id LEFT JOIN f ON f.id = a.id LEFT JOIN sh ON sh.id = a.id
       WHERE COALESCE(p.n,0) + COALESCE(l.n,0) + COALESCE(f.n,0) + COALESCE(sh.n,0) > 0
       ORDER BY score DESC, plays DESC LIMIT $2`,
      [interval, limit]
    );
    return r.rows.map((row) => ({
      ...row,
      plays: Number(row.plays), likes: Number(row.likes), newFollowers: Number(row.newFollowers),
      shares: Number(row.shares), score: Number(row.score)
    }));
  };

  app.get('/api/charts/artists', async (req, res) => {
    try {
      const period = req.query.period === 'all' ? 'all' : periodOf(req.query.period);
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
      res.json({ period, artists: await artistScores(period, limit) });
    } catch (error) {
      console.error('Erreur classement artistes:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Albums, EP et singles populaires : classés par écoutes réelles de leurs titres (rien d'inventé : zéro écoute = absent).
  app.get('/api/charts/releases', async (req, res) => {
    try {
      const period = req.query.period === 'all' ? 'all' : periodOf(req.query.period);
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
      const interval = period === 'all' ? null : PERIOD_INTERVALS[period];
      const { rows } = await pool.query(
        `SELECT r.id, r.kind, r.title, r."primaryArtist", r."coverUrl", r."artistId", r.mode, r.price,
                COALESCE(u."artistName", u.name) AS "artistName", x.plays
           FROM (SELECT s."releaseId", COUNT(*)::int AS plays
                   FROM "Play" pl JOIN "Song" s ON s.id = pl."songId"
                  WHERE s."releaseId" IS NOT NULL AND s.status = 'ACCEPTED'
                    AND ($1::text IS NULL OR pl."createdAt" > NOW() - ($1::text)::interval)
                  GROUP BY s."releaseId") x
           JOIN "Release" r ON r.id = x."releaseId" AND r.status = 'PUBLISHED'
           JOIN "User" u ON u.id = r."artistId"
          WHERE x.plays > 0
          ORDER BY x.plays DESC, r.id DESC LIMIT $2`, [interval, limit],
      );
      res.json({ period, releases: rows });
    } catch (error) {
      console.error('Erreur classement sorties:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // « Écoutés récemment » : les derniers titres écoutés par la personne connectée (jamais ceux des autres).
  app.get('/api/me/recent-plays', authenticateToken, async (req, res) => {
    try {
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
      const r = await pool.query(
        `SELECT x.*, rp."lastAt" FROM (
           SELECT "songId", MAX("createdAt") AS "lastAt" FROM "Play" WHERE "userId" = $1 GROUP BY "songId"
         ) rp
         JOIN LATERAL (${SONG_SELECT} WHERE s.id = rp."songId" AND s.status = 'ACCEPTED') x ON true
         ORDER BY rp."lastAt" DESC LIMIT $2`, [req.user.id, limit],
      );
      res.json(r.rows.map(withArtist));
    } catch (error) {
      console.error('Erreur écoutes récentes:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // « Conçu pour vous » : des titres proches de ce que la personne écoute, aime ou suit. Sans habitude d'écoute : liste vide.
  app.get('/api/charts/for-you', authenticateToken, async (req, res) => {
    try {
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
      const r = await pool.query(
        `WITH g AS (
           SELECT LOWER(TRIM(s.genre)) AS genre, COUNT(*) AS n FROM "Play" pl JOIN "Song" s ON s.id = pl."songId"
            WHERE pl."userId" = $1 AND s.genre IS NOT NULL AND TRIM(s.genre) <> '' GROUP BY 1
           UNION ALL
           SELECT LOWER(TRIM(s.genre)), COUNT(*) * 3 FROM "Favorite" f JOIN "Song" s ON s.id = f."songId"
            WHERE f."userId" = $1 AND s.genre IS NOT NULL AND TRIM(s.genre) <> '' GROUP BY 1
         ),
         tg AS (SELECT genre, SUM(n) AS n FROM g GROUP BY genre ORDER BY SUM(n) DESC LIMIT 3),
         fa AS (SELECT "artistId" FROM "Follow" WHERE "followerId" = $1)
         SELECT x.* FROM (SELECT s.id FROM "Song" s
            WHERE s.status = 'ACCEPTED'
              AND (LOWER(TRIM(s.genre)) IN (SELECT genre FROM tg) OR s."artistId" IN (SELECT "artistId" FROM fa))
              AND s.id NOT IN (SELECT "songId" FROM "Favorite" WHERE "userId" = $1)
            ORDER BY (s."artistId" IN (SELECT "artistId" FROM fa)) DESC, s.plays DESC, s."createdAt" DESC LIMIT $2) pick
         JOIN LATERAL (${SONG_SELECT} WHERE s.id = pick.id) x ON true`, [req.user.id, limit],
      );
      res.json(r.rows.map(withArtist));
    } catch (error) {
      console.error('Erreur conçu pour vous:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Artiste du jour, de la semaine et du mois, calculés automatiquement.
  app.get('/api/charts/highlights', async (req, res) => {
    try {
      const [day, week, month] = await Promise.all([artistScores('day', 1), artistScores('week', 1), artistScores('month', 1)]);
      res.json({ day: day[0] || null, week: week[0] || null, month: month[0] || null });
    } catch (error) {
      console.error('Erreur artistes à la une:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  // Nouveautés.
  app.get('/api/charts/new', async (req, res) => {
    try {
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 50);
      const r = await pool.query(`${SONG_SELECT} WHERE s.status = 'ACCEPTED' ORDER BY s."createdAt" DESC, s.id DESC LIMIT $1`, [limit]);
      res.json(r.rows.map(withArtist));
    } catch (error) {
      console.error('Erreur nouveautés:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });
}
