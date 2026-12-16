// Missions des artistes : des étapes réelles, calculées à partir des données du site (jamais inventées).
// Chaque étape atteinte est enregistrée une seule fois et fait l'objet d'une notification.
import { notify } from './notify.js';
import { everyAligned } from './jobs.js';

export const MISSIONS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "MissionDone" (
  "userId"  INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  code      TEXT NOT NULL,
  "doneAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("userId", code)
);
`;

// metric : nom de la mesure ; target : valeur à atteindre.
export const MISSIONS = [
  { id: 'profile', metric: 'profile', target: 1, title: 'Profil complet', hint: 'Ajoute une photo, une biographie (40 caractères ou plus), ton pays et ta ville.', link: '/settings?tab=profil' },
  { id: 'song1', metric: 'songs', target: 1, title: 'Premier titre en ligne', hint: 'Publie ton premier titre.', link: '/studio/publish' },
  { id: 'song3', metric: 'songs', target: 3, title: 'Trois titres en ligne', hint: 'Publie trois titres pour donner envie de te suivre.', link: '/studio/publish' },
  { id: 'follower1', metric: 'followers', target: 1, title: 'Premier abonné', hint: 'Partage ton profil pour recevoir ton premier abonné.', link: '/settings?tab=profil' },
  { id: 'follower10', metric: 'followers', target: 10, title: '10 abonnés', hint: 'Partage ton lien dans tes statuts WhatsApp et sur tes réseaux.', link: '/settings?tab=profil' },
  { id: 'follower100', metric: 'followers', target: 100, title: '100 abonnés', hint: 'Une communauté qui grandit.', link: '/settings?tab=profil' },
  { id: 'plays100', metric: 'plays', target: 100, title: '100 écoutes', hint: 'Tes titres ont été écoutés 100 fois.', link: '/artist-dashboard' },
  { id: 'plays1000', metric: 'plays', target: 1000, title: '1 000 écoutes', hint: 'Mille écoutes sur DANBE MUSIC.', link: '/artist-dashboard' },
];

// Mesures de tous les artistes demandés (ou de tous les artistes actifs si ids est vide).
const metricsSql = (all) => `
  SELECT u.id,
    (u."profilePic" IS NOT NULL AND length(COALESCE(u.bio, '')) >= 40 AND COALESCE(u.country, '') <> '' AND COALESCE(u.city, '') <> '')::int AS profile,
    (SELECT COUNT(*)::int FROM "Song" s WHERE s."artistId" = u.id AND s.status = 'ACCEPTED') AS songs,
    (SELECT COUNT(*)::int FROM "Follow" f WHERE f."artistId" = u.id) AS followers,
    (SELECT COUNT(*)::int FROM "Play" p JOIN "Song" s ON s.id = p."songId" WHERE s."artistId" = u.id AND s.status = 'ACCEPTED') AS plays
  FROM "User" u WHERE u.role = 'ARTIST' AND u."accountStatus" = 'ACTIVE' AND u.handle IS DISTINCT FROM 'sonimusic' ${all ? '' : 'AND u.id = $1'}`;

export function registerMissionRoutes(app, { pool, authenticateToken, disableJobs }) {
  const seeded = async () => Boolean((await pool.query(`SELECT 1 FROM "Setting" WHERE key = 'missionsSeeded'`)).rowCount);
  const markSeeded = () => pool.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('missionsSeeded', 'true'::jsonb, NOW()) ON CONFLICT (key) DO NOTHING`);

  // Enregistre les étapes atteintes ; prévient l'artiste pour chacune (sauf lors du tout premier calcul).
  const award = async (row, silent) => {
    const reached = MISSIONS.filter((m) => Number(row[m.metric]) >= m.target);
    for (const m of reached) {
      // eslint-disable-next-line no-await-in-loop
      const ins = await pool.query('INSERT INTO "MissionDone" ("userId", code) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING "doneAt"', [row.id, m.id]);
      if (ins.rowCount && !silent) {
        // eslint-disable-next-line no-await-in-loop
        await notify(pool, row.id, { type: 'info', title: `Mission accomplie : ${m.title}`, message: 'Bravo. Retrouve toutes tes missions dans ton espace artiste.', link: '/artist-dashboard', dedupeKey: `mission:${m.id}` });
      }
    }
  };

  app.get('/api/me/missions', authenticateToken, async (req, res) => {
    try {
      const row = (await pool.query(metricsSql(false), [req.user.id])).rows[0];
      if (!row) return res.json({ missions: [] });
      await award(row, !(await seeded()));
      const done = new Map((await pool.query('SELECT code, "doneAt" FROM "MissionDone" WHERE "userId" = $1', [req.user.id])).rows.map((d) => [d.code, d.doneAt]));
      res.json({
        missions: MISSIONS.map((m) => ({
          id: m.id, title: m.title, hint: m.hint, link: m.link, target: m.target,
          current: Math.min(Number(row[m.metric]), m.target), done: done.has(m.id), doneAt: done.get(m.id) || null,
        })),
      });
    } catch (e) {
      console.error('Erreur missions:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });

  const tick = async () => {
    const silent = !(await seeded());
    const { rows } = await pool.query(metricsSql(true));
    for (const row of rows) {
      // eslint-disable-next-line no-await-in-loop
      await award(row, silent);
    }
    if (silent) await markSeeded();
  };
  if (!disableJobs) everyAligned(() => tick().catch((e) => console.error('Tâche missions:', e.message)));
}
