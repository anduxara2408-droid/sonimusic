// DanbeMap : la carte des artistes par pays, et les routes qui l'alimentent.
import { BY_CODE, codeFromText, frName } from './countries.js';

export function registerAtlasRoutes(app, { pool, rateLimit }) {
  const limiter = rateLimit({ name: 'atlas', windowMs: 60 * 1000, max: 90 });
  let cache = { at: 0, rows: [] };

  // Artistes et labels visibles, avec leur pays reconnu (pays écrit à la main dans le profil).
  const creators = async () => {
    if (Date.now() - cache.at < 60000) return cache.rows;
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u."artistName", u.handle, u.role, u."profilePic", u.country, u.community,
              (SELECT COUNT(*)::int FROM "Song" s WHERE s."artistId" = u.id AND s.status = 'ACCEPTED') AS songs,
              COALESCE((SELECT json_agg(x.g) FROM (SELECT MIN(TRIM(s.genre)) AS g FROM "Song" s WHERE s."artistId" = u.id AND s.status = 'ACCEPTED' AND s.genre IS NOT NULL AND TRIM(s.genre) <> ''
                         GROUP BY LOWER(TRIM(s.genre)) ORDER BY COUNT(*) DESC LIMIT 3) x), '[]'::json) AS genres,
              COALESCE((SELECT json_agg(x.l) FROM (SELECT MIN(TRIM(r.language)) AS l FROM "Release" r WHERE r."artistId" = u.id AND r.status = 'PUBLISHED' AND r.language IS NOT NULL AND TRIM(r.language) NOT IN ('', 'Instrumental')
                         GROUP BY LOWER(TRIM(r.language)) ORDER BY COUNT(*) DESC LIMIT 3) x), '[]'::json) AS languages
         FROM "User" u
        WHERE u.role IN ('ARTIST', 'LABEL') AND u."accountStatus" = 'ACTIVE' AND COALESCE(u.handle, '') <> 'sonimusic'
          AND u.country IS NOT NULL AND TRIM(u.country) <> ''
        ORDER BY u.id`,
    );
    const mapped = rows.map((r) => ({ ...r, code: codeFromText(r.country) })).filter((r) => r.code);
    cache = { at: Date.now(), rows: mapped };
    return mapped;
  };

  app.get('/api/atlas', limiter, async (req, res) => {
    try {
      const by = {};
      for (const c of await creators()) {
        by[c.code] ||= { code: c.code, name: frName(c.code), artists: 0, labels: 0 };
        if (c.role === 'LABEL') by[c.code].labels += 1; else by[c.code].artists += 1;
      }
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json({ countries: Object.values(by).sort((a, b) => (b.artists + b.labels) - (a.artists + a.labels) || a.name.localeCompare(b.name, 'fr')) });
    } catch (e) {
      console.error('Carte (liste):', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.get('/api/atlas/:code', limiter, async (req, res) => {
    try {
      const code = String(req.params.code || '').toUpperCase();
      if (!BY_CODE[code]) return res.status(404).json({ error: 'Pays inconnu' });
      const all = (await creators()).filter((c) => c.code === code);
      const tally = (pick) => {
        const m = new Map();
        for (const c of all) for (const v of pick(c)) { const k = v.toLowerCase(); m.set(k, { name: v, n: (m.get(k)?.n || 0) + 1 }); }
        return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'fr'));
      };
      const language = String(req.query.language || '').trim().toLowerCase();
      const genre = String(req.query.genre || '').trim().toLowerCase();
      const langsOf = (c) => [...new Set([...(c.languages || []), ...(c.community ? [c.community] : [])])];
      const list = all
        .filter((c) => !language || langsOf(c).some((l) => l.toLowerCase() === language))
        .filter((c) => !genre || (c.genres || []).some((g) => g.toLowerCase() === genre))
        .sort((a, b) => b.songs - a.songs || a.id - b.id)
        .slice(0, 60)
        .map((c) => ({ id: c.id, name: c.artistName || c.name, handle: c.handle, role: c.role, profilePic: c.profilePic, community: c.community, songs: c.songs, genres: c.genres, languages: langsOf(c) }));
      res.json({ code, name: frName(code), total: all.length, artists: list, languages: tally(langsOf), genres: tally((c) => c.genres || []) });
    } catch (e) {
      console.error('Carte (pays):', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });
}
