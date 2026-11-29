// Espace auditeur : ses écoutes, ses goûts, son historique, ses abonnements.

export const SPACES_SCHEMA_SQL = `
CREATE INDEX IF NOT EXISTS "Play_user_created_idx" ON "Play" ("userId", "createdAt") WHERE "userId" IS NOT NULL;
`;

export function registerSpaceRoutes(app, { pool, authenticateToken, SONG_SELECT, withArtist }) {
  app.get('/api/me/listener', authenticateToken, async (req, res) => {
    try {
      const me = req.user.id;
      const num = (v) => Number(v) || 0;
      const totals = (await pool.query(
        `SELECT
           (SELECT COUNT(*) FROM "Play" WHERE "userId" = $1 AND "createdAt" > NOW() - INTERVAL '30 days') AS plays30,
           (SELECT COUNT(*) FROM "Play" WHERE "userId" = $1) AS "playsAll",
           (SELECT COUNT(DISTINCT "songId") FROM "Play" WHERE "userId" = $1 AND "createdAt" > NOW() - INTERVAL '30 days') AS songs30,
           (SELECT COUNT(DISTINCT s."artistId") FROM "Play" p JOIN "Song" s ON s.id = p."songId" WHERE p."userId" = $1 AND p."createdAt" > NOW() - INTERVAL '30 days') AS artists30,
           (SELECT COALESCE(SUM(COALESCE(s.duration, 180)), 0) FROM "Play" p JOIN "Song" s ON s.id = p."songId" WHERE p."userId" = $1 AND p."createdAt" > NOW() - INTERVAL '30 days') AS seconds30,
           (SELECT COUNT(*) FROM "Favorite" WHERE "userId" = $1) AS favorites,
           (SELECT COUNT(*) FROM "Playlist" WHERE "userId" = $1) AS playlists,
           (SELECT COUNT(*) FROM "Follow" WHERE "followerId" = $1) AS following,
           (SELECT COUNT(*) FROM "Comment" WHERE "userId" = $1) AS comments`, [me],
      ).catch(() => ({ rows: [{}] }))).rows[0];

      const daily = (await pool.query(
        `SELECT to_char(d::date, 'YYYY-MM-DD') AS day, COALESCE(c.n, 0)::int AS plays
           FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') d
           LEFT JOIN (SELECT "createdAt"::date AS day, COUNT(*) AS n FROM "Play" WHERE "userId" = $1 AND "createdAt" > CURRENT_DATE - INTERVAL '30 days' GROUP BY 1) c
             ON c.day = d::date ORDER BY d`, [me],
      )).rows;

      const topArtists = (await pool.query(
        `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u."profilePic", COUNT(*)::int AS plays
           FROM "Play" p JOIN "Song" s ON s.id = p."songId" JOIN "User" u ON u.id = s."artistId"
          WHERE p."userId" = $1 AND p."createdAt" > NOW() - INTERVAL '90 days' AND u."accountStatus" = 'ACTIVE'
          GROUP BY u.id ORDER BY plays DESC LIMIT 6`, [me],
      )).rows;

      const topSongs = (await pool.query(
        `${SONG_SELECT} JOIN (SELECT "songId", COUNT(*) AS n FROM "Play" WHERE "userId" = $1 AND "createdAt" > NOW() - INTERVAL '90 days' GROUP BY "songId") t ON t."songId" = s.id
          WHERE s.status = 'ACCEPTED' ORDER BY t.n DESC LIMIT 10`, [me],
      )).rows.map(withArtist);

      const genres = (await pool.query(
        `SELECT COALESCE(NULLIF(s.genre, ''), 'Autre') AS genre, COUNT(*)::int AS plays
           FROM "Play" p JOIN "Song" s ON s.id = p."songId" WHERE p."userId" = $1 AND p."createdAt" > NOW() - INTERVAL '90 days'
          GROUP BY 1 ORDER BY plays DESC LIMIT 5`, [me],
      )).rows;

      const recent = (await pool.query(
        `${SONG_SELECT} JOIN (SELECT "songId", MAX("createdAt") AS last FROM "Play" WHERE "userId" = $1 GROUP BY "songId" ORDER BY last DESC LIMIT 20) r ON r."songId" = s.id
          WHERE s.status = 'ACCEPTED' ORDER BY r.last DESC`, [me],
      )).rows.map(withArtist);

      const following = (await pool.query(
        `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u."profilePic", u.role
           FROM "Follow" f JOIN "User" u ON u.id = f."artistId" WHERE f."followerId" = $1 AND u."accountStatus" = 'ACTIVE'
          ORDER BY f."createdAt" DESC LIMIT 24`, [me],
      )).rows;

      // Nouveautés des artistes suivis (30 derniers jours).
      const fromFollowing = (await pool.query(
        `${SONG_SELECT} WHERE s.status = 'ACCEPTED' AND s."createdAt" > NOW() - INTERVAL '30 days'
           AND s."artistId" IN (SELECT "artistId" FROM "Follow" WHERE "followerId" = $1) ORDER BY s."createdAt" DESC LIMIT 12`, [me],
      )).rows.map(withArtist);

      res.json({
        totals: {
          plays30: num(totals.plays30), playsAll: num(totals.playsAll), songs30: num(totals.songs30), artists30: num(totals.artists30),
          minutes30: Math.round(num(totals.seconds30) / 60), favorites: num(totals.favorites), playlists: num(totals.playlists),
          following: num(totals.following), comments: num(totals.comments),
        },
        daily, topArtists, topSongs, genres, recent, following, fromFollowing,
      });
    } catch (e) {
      console.error('Erreur espace auditeur:', e.message);
      res.status(500).json({ error: 'Impossible de charger ton espace' });
    }
  });
}
