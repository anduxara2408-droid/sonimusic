// Espace artiste (statistiques) et radio DANBE MUSIC 24h/24.
//
// La radio n'a besoin d'aucun service payant : le serveur calcule, à partir de l'heure,
// quel titre du catalogue passe en ce moment et à quelle seconde. Tous les auditeurs
// entendent donc la même chose au même moment, comme une vraie radio.

import { notify } from './notify.js';

// Choix de l'artiste : un titre gratuit peut être exclu de la radio.
export const RADIO_SCHEMA_SQL = `
ALTER TABLE "Song" ADD COLUMN IF NOT EXISTS "radioOptOut" BOOLEAN NOT NULL DEFAULT false;
`;

const NEW_DAYS = 7;

// Grille d'un cycle : les nouveautés passent deux fois, et le même artiste ne passe jamais deux fois de suite (si possible).
export const buildRadioList = (songs, seed, now = Date.now()) => {
  const base = [...songs];
  for (const s of songs) {
    const at = new Date(s.createdAt).getTime();
    if (Number.isFinite(at) && now - at < NEW_DAYS * 86400000) base.push(s);
  }
  const pool = seededShuffle(base, seed);
  const who = (x) => x.artistId ?? `s${x.id}`;
  const left = new Map();
  for (const x of pool) left.set(who(x), (left.get(who(x)) || 0) + 1);
  const order = [];
  while (pool.length) {
    const prev = order[order.length - 1];
    const prev2 = order[order.length - 2];
    let pick = -1;
    for (let k = 0; k < pool.length; k += 1) {
      const x = pool[k];
      if (prev && (who(x) === who(prev) || x.id === prev.id || (prev2 && x.id === prev2.id))) continue;
      // On préfère l'artiste qui a encore le plus de titres à placer : évite les répétitions en fin de grille.
      if (pick < 0 || left.get(who(x)) > left.get(who(pool[pick]))) pick = k;
    }
    if (pick < 0) pick = 0;
    const [x] = pool.splice(pick, 1);
    left.set(who(x), left.get(who(x)) - 1);
    order.push(x);
  }
  return { base, order };
};

const toId = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// Mélange déterministe (même graine => même ordre) pour que tout le monde ait la même grille.
const seededShuffle = (items, seed) => {
  const arr = [...items];
  let s = (seed * 2654435761) >>> 0 || 1;
  const rand = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

export function registerStudioRoutes(app, deps) {
  const { pool, authenticateToken, SONG_SELECT, withArtist, rateLimit } = deps;

  // ---------- Radio ----------
  let radioCache = { at: 0, songs: [] };
  const radioSongs = async () => {
    if (Date.now() - radioCache.at < 60 * 1000) return radioCache.songs;
    const r = await pool.query(
      `${SONG_SELECT} WHERE s.status = 'ACCEPTED' AND s.duration > 0 AND NOT COALESCE(s."isForSale", false) AND NOT COALESCE(s."radioOptOut", false) AND s."audioFile" IS NOT NULL ORDER BY s.id`
    );
    radioCache = { at: Date.now(), songs: r.rows.map(withArtist) };
    return radioCache.songs;
  };

  let lastOnAir = null;
  let gridMemo = { songs: null };
  const radioLimiter = rateLimit({ name: 'radio', windowMs: 60 * 1000, max: 60 });

  app.get('/api/radio/now', radioLimiter, async (req, res) => {
    try {
      const songs = await radioSongs();
      if (songs.length === 0) return res.json({ live: false, current: null, next: [] });
      const nowSec = Date.now() / 1000;
      // Calculs gardés en mémoire (même liste de titres = même grille) pour rester léger.
      if (gridMemo.songs !== songs) gridMemo = { songs, total: buildRadioList(songs, 1).base.reduce((sum, s) => sum + Number(s.duration), 0), cycle: -1, order: [] };
      const total0 = gridMemo.total;
      const cycle = Math.floor(nowSec / total0);
      let offset = nowSec - cycle * total0;
      if (gridMemo.cycle !== cycle) { gridMemo.order = buildRadioList(songs, cycle + 1).order; gridMemo.cycle = cycle; }
      const { order } = gridMemo;
      let index = 0;
      while (index < order.length && offset >= Number(order[index].duration)) {
        offset -= Number(order[index].duration);
        index += 1;
      }
      if (index >= order.length) { index = 0; offset = 0; }
      const current = order[index];
      // Prévient l'artiste (une fois par jour) quand son titre passe à l'antenne : seulement si quelqu'un écoute.
      if (current.artistId && current.id !== lastOnAir) {
        lastOnAir = current.id;
        notify(pool, current.artistId, {
          type: 'radio', title: 'Ton titre passe sur la radio', message: `« ${current.title} » passe en ce moment sur la radio DANBE MUSIC.`, link: '/radio',
          dedupeKey: `radio-${current.artistId}-${new Date().toISOString().slice(0, 10)}`,
        });
      }
      const next = [];
      for (let k = 1; k <= 3 && k < order.length; k += 1) next.push(order[(index + k) % order.length]);
      res.set('Cache-Control', 'no-store');
      res.json({
        live: true,
        serverTime: Date.now(),
        current,
        position: Math.round(offset * 10) / 10,
        remaining: Math.max(0, Math.round((Number(current.duration) - offset) * 10) / 10),
        next,
        listeners: null,
      });
    } catch (error) {
      console.error('Erreur radio:', error.message);
      res.status(500).json({ error: 'Radio indisponible' });
    }
  });

  // ---------- Statistiques de l'espace artiste ----------
  const canUseStudio = async (userId) => {
    const r = await pool.query('SELECT role FROM "User" WHERE id = $1', [userId]);
    return ['ARTIST', 'LABEL', 'BEATMAKER'].includes(r.rows[0]?.role); // l'admin a sa propre administration
  };

  // Audience : d'où viennent les auditeurs, qui sont les plus fidèles, à quelle heure on écoute.
  // Pour un label : ses propres titres + ceux des artistes qui ont accepté de le rejoindre.
  app.get('/api/studio/audience', authenticateToken, async (req, res) => {
    try {
      const me = toId(req.user?.id);
      if (!me || !(await canUseStudio(me))) return res.status(403).json({ error: 'Réservé aux artistes et labels' });
      let ids = [me];
      if (req.query.scope === 'label') {
        const r = await pool.query(`SELECT "artistId" FROM "LabelArtist" WHERE "labelId" = $1 AND status = 'ACCEPTED'`, [me]).catch(() => ({ rows: [] }));
        ids = [me, ...r.rows.map((x) => x.artistId)];
      }
      const countries = (await pool.query(
        `SELECT COALESCE(NULLIF(u.country, ''), 'Non renseigné') AS country, COUNT(DISTINCT p."userId")::int AS listeners
           FROM "Play" p JOIN "Song" s ON s.id = p."songId" JOIN "User" u ON u.id = p."userId"
          WHERE s."artistId" = ANY($1::int[]) AND p."createdAt" > NOW() - INTERVAL '90 days'
          GROUP BY 1 ORDER BY listeners DESC LIMIT 8`, [ids],
      )).rows;
      const cities = (await pool.query(
        `SELECT TRIM(u.city) AS city, COUNT(DISTINCT p."userId")::int AS listeners
           FROM "Play" p JOIN "Song" s ON s.id = p."songId" JOIN "User" u ON u.id = p."userId"
          WHERE s."artistId" = ANY($1::int[]) AND p."createdAt" > NOW() - INTERVAL '90 days' AND COALESCE(TRIM(u.city), '') <> ''
          GROUP BY 1 ORDER BY listeners DESC LIMIT 8`, [ids],
      )).rows;
      const fans = (await pool.query(
        `SELECT u.id, u.name, u."profilePic", COUNT(*)::int AS plays
           FROM "Play" p JOIN "Song" s ON s.id = p."songId" JOIN "User" u ON u.id = p."userId"
          WHERE s."artistId" = ANY($1::int[]) AND p."createdAt" > NOW() - INTERVAL '90 days'
            AND u."accountStatus" = 'ACTIVE' AND u.id <> ALL($1::int[])
          GROUP BY u.id ORDER BY plays DESC LIMIT 8`, [ids],
      )).rows;
      const hours = (await pool.query(
        `SELECT EXTRACT(HOUR FROM p."createdAt" AT TIME ZONE 'Africa/Nouakchott')::int AS h, COUNT(*)::int AS plays
           FROM "Play" p JOIN "Song" s ON s.id = p."songId"
          WHERE s."artistId" = ANY($1::int[]) AND p."createdAt" > NOW() - INTERVAL '90 days' GROUP BY 1`, [ids],
      )).rows;
      const byHour = Array.from({ length: 24 }, (_, h) => ({ h, plays: hours.find((x) => x.h === h)?.plays || 0 }));
      const t = (await pool.query(
        `SELECT COUNT(*) FILTER (WHERE p."userId" IS NOT NULL)::int AS logged, COUNT(*)::int AS total
           FROM "Play" p JOIN "Song" s ON s.id = p."songId"
          WHERE s."artistId" = ANY($1::int[]) AND p."createdAt" > NOW() - INTERVAL '90 days'`, [ids],
      )).rows[0];
      res.json({ countries, cities, fans, byHour, logged: t.logged, total: t.total });
    } catch (error) {
      console.error('Erreur audience:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  app.get('/api/studio/stats', authenticateToken, async (req, res) => {
    try {
      const me = toId(req.user?.id);
      if (!me || !(await canUseStudio(me))) return res.status(403).json({ error: 'Réservé aux artistes et labels' });

      const totals = await pool.query(
        `SELECT
           (SELECT COALESCE(SUM(plays),0) FROM "Song" WHERE "artistId" = $1 AND status = 'ACCEPTED') AS plays,
           (SELECT COUNT(*) FROM "Play" p JOIN "Song" s ON s.id = p."songId" WHERE s."artistId" = $1 AND p."createdAt" > NOW() - interval '30 days') AS "plays30",
           (SELECT COUNT(*) FROM "Play" p JOIN "Song" s ON s.id = p."songId" WHERE s."artistId" = $1 AND p."createdAt" > NOW() - interval '60 days' AND p."createdAt" <= NOW() - interval '30 days') AS "playsPrev30",
           (SELECT COUNT(DISTINCT p."listenerKey") FROM "Play" p JOIN "Song" s ON s.id = p."songId" WHERE s."artistId" = $1 AND p."createdAt" > NOW() - interval '60 days' AND p."createdAt" <= NOW() - interval '30 days') AS "listenersPrev30",
           (SELECT COUNT(DISTINCT p."listenerKey") FROM "Play" p JOIN "Song" s ON s.id = p."songId" WHERE s."artistId" = $1 AND p."createdAt" > NOW() - interval '30 days') AS "listeners30",
           (SELECT COUNT(*) FROM "Favorite" f JOIN "Song" s ON s.id = f."songId" WHERE s."artistId" = $1) AS likes,
           (SELECT COUNT(*) FROM "Comment" c JOIN "Song" s ON s.id = c."songId" WHERE s."artistId" = $1) AS comments,
           (SELECT COUNT(*) FROM "Share" x JOIN "Song" s ON s.id = x."songId" WHERE s."artistId" = $1) AS shares,
           (SELECT COUNT(*) FROM "Follow" WHERE "artistId" = $1) AS followers,
           (SELECT COUNT(*) FROM "Follow" WHERE "artistId" = $1 AND "createdAt" > NOW() - interval '30 days') AS "newFollowers30"`,
        [me]
      );

      const daily = await pool.query(
        `SELECT to_char(d::date, 'YYYY-MM-DD') AS day, COALESCE(c.n, 0) AS plays
         FROM generate_series(CURRENT_DATE - interval '29 days', CURRENT_DATE, interval '1 day') d
         LEFT JOIN (
           SELECT p."createdAt"::date AS day, COUNT(*) AS n FROM "Play" p JOIN "Song" s ON s.id = p."songId"
           WHERE s."artistId" = $1 AND p."createdAt" > CURRENT_DATE - interval '30 days' GROUP BY 1
         ) c ON c.day = d::date
         ORDER BY d`,
        [me]
      );

      // Heures d'écoute des 30 derniers jours (heure de Mauritanie = GMT).
      const hoursRes = await pool.query(
        `SELECT EXTRACT(HOUR FROM p."createdAt" AT TIME ZONE 'UTC')::int AS h, COUNT(*)::int AS n
           FROM "Play" p JOIN "Song" s ON s.id = p."songId"
          WHERE s."artistId" = $1 AND p."createdAt" > NOW() - interval '30 days' GROUP BY 1`,
        [me]
      );
      const hours = Array.from({ length: 24 }, (_, h) => ({ h, n: hoursRes.rows.find((r) => r.h === h)?.n || 0 }));

      const songs = await pool.query(
        `SELECT s.id, s.title, s.status, s.plays, s."coverArt", s."rejectionReason", s."createdAt", s.duration,
           (SELECT COUNT(*) FROM "Favorite" f WHERE f."songId" = s.id) AS likes,
           (SELECT COUNT(*) FROM "Comment" c WHERE c."songId" = s.id) AS comments,
           (SELECT COUNT(*) FROM "Share" x WHERE x."songId" = s.id) AS shares,
           (SELECT COUNT(*) FROM "Play" p WHERE p."songId" = s.id AND p."createdAt" > NOW() - interval '30 days') AS "plays30"
         FROM "Song" s WHERE s."artistId" = $1 ORDER BY s."createdAt" DESC, s.id DESC`,
        [me]
      );

      const t = totals.rows[0];
      const num = (v) => Number(v) || 0;
      res.json({
        totals: {
          plays: num(t.plays), plays30: num(t.plays30), playsPrev30: num(t.playsPrev30), listeners30: num(t.listeners30), listenersPrev30: num(t.listenersPrev30), likes: num(t.likes),
          comments: num(t.comments), shares: num(t.shares), followers: num(t.followers), newFollowers30: num(t.newFollowers30),
          songs: songs.rows.length,
          published: songs.rows.filter((s) => s.status === 'ACCEPTED').length,
          pending: songs.rows.filter((s) => s.status === 'PENDING').length,
        },
        daily: daily.rows.map((d) => ({ day: d.day, plays: num(d.plays) })),
        hours,
        songs: songs.rows.map((s) => ({
          ...s, plays: num(s.plays), likes: num(s.likes), comments: num(s.comments), shares: num(s.shares), plays30: num(s.plays30),
        })),
      });
    } catch (error) {
      console.error('Erreur statistiques artiste:', error.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });
}
