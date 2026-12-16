// Profil officiel DANBE MUSIC : vitrine (coup de coeur, pépite), calendrier des sorties avec rappel, chiffres,
// nouveaux membres, boîte à idées, état du site et rendez-vous réguliers (publications automatiques).
import { notify, notifyFollowers } from './notify.js';
import { everyAligned } from './jobs.js';

export const OFFICIAL_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "Idea" (
  id          SERIAL PRIMARY KEY,
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'NEW',
  reply       TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "Idea_status_idx" ON "Idea" (status, "createdAt" DESC);
CREATE TABLE IF NOT EXISTS "IdeaVote" (
  "ideaId"    INTEGER NOT NULL REFERENCES "Idea"(id) ON DELETE CASCADE,
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("ideaId", "userId")
);
CREATE TABLE IF NOT EXISTS "ReleaseReminder" (
  "userId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "releaseId" INTEGER NOT NULL REFERENCES "Release"(id) ON DELETE CASCADE,
  notified    BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("userId", "releaseId")
);
CREATE TABLE IF NOT EXISTS "WelcomeCheer" (
  "fromId"    INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "toId"      INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("fromId", "toId")
);
`;

const IDEA_STATUS = ['NEW', 'PLANNED', 'DOING', 'DONE', 'DECLINED'];
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const DEFAULT_SHOWCASE = { coup: null, pepite: null, status: { on: false, level: 'info', text: '' }, rhythm: { monday: true, friday: true } };
const weekKey = (d = new Date()) => { // semaine ISO, ex. 2026-W51
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  return `${y}-W${Math.ceil(((t - new Date(Date.UTC(y, 0, 1))) / 86400000 + 1) / 7)}`;
};

export function registerOfficialRoutes(app, { pool, authenticateToken, optionalAuth, requireAdmin, rateLimit, SONG_SELECT, withArtist, disableJobs }) {
  const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
    console.error('Profil officiel:', e.message);
    if (!res.headersSent) res.status(500).json({ error: 'Erreur serveur' });
  });
  const officialId = async () => (await pool.query(
    `SELECT id FROM "User" WHERE handle = 'sonimusic' AND role = 'LABEL' AND "accountStatus" = 'ACTIVE'`)).rows[0]?.id || null;
  const getShowcase = async () => {
    const v = (await pool.query(`SELECT value FROM "Setting" WHERE key = 'officialShowcase'`)).rows[0]?.value || {};
    return { ...DEFAULT_SHOWCASE, ...v, status: { ...DEFAULT_SHOWCASE.status, ...(v.status || {}) }, rhythm: { ...DEFAULT_SHOWCASE.rhythm, ...(v.rhythm || {}) } };
  };
  const saveSetting = (key, value) => pool.query(
    `INSERT INTO "Setting" (key, value, "updatedAt") VALUES ($1, $2, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`, [key, JSON.stringify(value)]);

  // ---------- Vitrine publique : coup de coeur, pépite, calendrier, état du site ----------
  app.get('/api/official/showcase', optionalAuth, wrap(async (req, res) => {
    const sc = await getShowcase();
    const uid = req.user?.id || 0;
    let coup = null;
    if (sc.coup?.songId) {
      const r = (await pool.query(`${SONG_SELECT} WHERE s.id = $1 AND s.status = 'ACCEPTED'`, [Number(sc.coup.songId)])).rows[0];
      if (r) coup = { song: withArtist(r), note: sc.coup.note || '' };
    }
    let pepite = null;
    if (sc.pepite?.artistId) {
      const a = (await pool.query(
        `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u."profilePic", u.bio, u.country, u.city,
                (SELECT COUNT(*)::int FROM "Follow" f WHERE f."artistId" = u.id) AS followers,
                (SELECT COUNT(*)::int FROM "Song" s WHERE s."artistId" = u.id AND s.status = 'ACCEPTED') AS songs
           FROM "User" u WHERE u.id = $1 AND u."accountStatus" = 'ACTIVE' AND u.role IN ('ARTIST','BEATMAKER','LABEL')`, [Number(sc.pepite.artistId)])).rows[0];
      if (a) pepite = { artist: { ...a, bio: String(a.bio || '').slice(0, 220) }, note: sc.pepite.note || '' };
    }
    const upcoming = (await pool.query(
      `SELECT r.id, r.title, r.kind, r."releaseDate", r."coverUrl", r."artistId", COALESCE(r."primaryArtist", u."artistName", u.name) AS artist,
              (SELECT COUNT(*)::int FROM "ReleaseReminder" x WHERE x."releaseId" = r.id) AS reminders,
              EXISTS (SELECT 1 FROM "ReleaseReminder" x WHERE x."releaseId" = r.id AND x."userId" = $1) AS "remindMe"
         FROM "Release" r JOIN "User" u ON u.id = r."artistId"
        WHERE r.status = 'PREORDER' AND r."releaseDate" >= CURRENT_DATE
        ORDER BY r."releaseDate", r.id LIMIT 8`, [uid])).rows;
    res.set('Cache-Control', 'no-store');
    res.json({ coup, pepite, upcoming, status: sc.status.on && sc.status.text ? { level: sc.status.level, text: sc.status.text } : null });
  }));

  app.post('/api/official/reminders/:releaseId', authenticateToken, rateLimit({ name: 'release-remind', windowMs: 60 * 60 * 1000, max: 60 }), wrap(async (req, res) => {
    const id = parseInt(req.params.releaseId, 10);
    const rel = (await pool.query(`SELECT 1 FROM "Release" WHERE id = $1 AND status = 'PREORDER' AND "releaseDate" >= CURRENT_DATE`, [id])).rowCount;
    if (!rel) return res.status(404).json({ error: 'Cette sortie n’est plus à venir.' });
    const del = await pool.query('DELETE FROM "ReleaseReminder" WHERE "userId" = $1 AND "releaseId" = $2', [req.user.id, id]);
    if (!del.rowCount) await pool.query('INSERT INTO "ReleaseReminder" ("userId", "releaseId") VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.id, id]);
    res.json({ remindMe: !del.rowCount });
  }));

  // ---------- Chiffres de la communauté (vrais chiffres, gardés 10 minutes en mémoire) ----------
  let statsCache = { at: 0, data: null };
  app.get('/api/official/stats', wrap(async (req, res) => {
    if (!statsCache.data || Date.now() - statsCache.at > 10 * 60 * 1000) {
      const r = (await pool.query(
        `SELECT (SELECT COUNT(*)::int FROM "User" WHERE role IN ('ARTIST','BEATMAKER') AND "accountStatus" = 'ACTIVE' AND COALESCE(handle,'') <> 'sonimusic') AS artists,
                (SELECT COUNT(*)::int FROM "User" WHERE role <> 'ADMIN' AND "accountStatus" = 'ACTIVE' AND COALESCE(handle,'') <> 'sonimusic') AS members,
                (SELECT COUNT(*)::int FROM "Song" WHERE status = 'ACCEPTED') AS songs,
                (SELECT COUNT(*)::int FROM "Play" WHERE "createdAt" > NOW() - INTERVAL '7 days') AS plays7`)).rows[0];
      statsCache = { at: Date.now(), data: r };
    }
    res.json(statsCache.data);
  }));

  // ---------- Nouveaux membres : mur de bienvenue ----------
  app.get('/api/official/newcomers', optionalAuth, wrap(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT u.id, COALESCE(u."artistName", u.name) AS name, u.role, u."profilePic", u."createdAt",
              (SELECT COUNT(*)::int FROM "WelcomeCheer" c WHERE c."toId" = u.id) AS cheers,
              EXISTS (SELECT 1 FROM "WelcomeCheer" c WHERE c."toId" = u.id AND c."fromId" = $1) AS cheered
         FROM "User" u
        WHERE u.role IN ('ARTIST','BEATMAKER','LABEL') AND u."accountStatus" = 'ACTIVE' AND u."emailVerified" = true
          AND COALESCE(u.handle,'') <> 'sonimusic' AND u.id <> $1
        ORDER BY u."createdAt" DESC LIMIT 12`, [req.user?.id || 0]);
    res.set('Cache-Control', 'no-store');
    res.json(rows);
  }));

  app.post('/api/official/cheer/:userId', authenticateToken, rateLimit({ name: 'welcome-cheer', windowMs: 60 * 60 * 1000, max: 40 }), wrap(async (req, res) => {
    const to = parseInt(req.params.userId, 10);
    if (!to || to === req.user.id) return res.status(400).json({ error: 'Action impossible.' });
    const target = (await pool.query(`SELECT id FROM "User" WHERE id = $1 AND role IN ('ARTIST','BEATMAKER','LABEL') AND "accountStatus" = 'ACTIVE'`, [to])).rows[0];
    if (!target) return res.status(404).json({ error: 'Compte introuvable.' });
    const me = (await pool.query(`SELECT COALESCE("artistName", name) AS n, role FROM "User" WHERE id = $1`, [req.user.id])).rows[0];
    if (!me || me.role === 'ADMIN') return res.status(403).json({ error: 'Action non autorisée.' });
    const del = await pool.query('DELETE FROM "WelcomeCheer" WHERE "fromId" = $1 AND "toId" = $2', [req.user.id, to]);
    if (!del.rowCount) {
      await pool.query('INSERT INTO "WelcomeCheer" ("fromId", "toId") VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.id, to]);
      await notify(pool, to, { type: 'info', title: 'Bienvenue sur DANBE MUSIC', message: `${me.n} te souhaite la bienvenue.`, link: `/artist/${req.user.id}`, actorId: req.user.id, dedupeKey: `cheer:${req.user.id}:${to}` });
    }
    const n = (await pool.query('SELECT COUNT(*)::int AS n FROM "WelcomeCheer" WHERE "toId" = $1', [to])).rows[0].n;
    res.json({ cheered: !del.rowCount, cheers: n });
  }));

  // ---------- Boîte à idées ----------
  app.get('/api/ideas', optionalAuth, wrap(async (req, res) => {
    const done = req.query.view === 'done';
    const { rows } = await pool.query(
      `SELECT i.id, i.title, i.body, i.status, i.reply, i."createdAt", i."userId",
              CASE WHEN u.role IN ('ARTIST','BEATMAKER','LABEL') THEN COALESCE(u."artistName", split_part(u.name, ' ', 1)) ELSE split_part(u.name, ' ', 1) END AS author,
              (SELECT COUNT(*)::int FROM "IdeaVote" v WHERE v."ideaId" = i.id) AS votes,
              EXISTS (SELECT 1 FROM "IdeaVote" v WHERE v."ideaId" = i.id AND v."userId" = $1) AS voted
         FROM "Idea" i JOIN "User" u ON u.id = i."userId"
        WHERE ${done ? `i.status IN ('DONE','DECLINED')` : `i.status IN ('NEW','PLANNED','DOING')`}
        ORDER BY ${done ? 'i."updatedAt" DESC' : `CASE i.status WHEN 'DOING' THEN 0 WHEN 'PLANNED' THEN 1 ELSE 2 END, votes DESC, i."createdAt" DESC`} LIMIT 40`, [req.user?.id || 0]);
    res.set('Cache-Control', 'no-store');
    res.json(rows);
  }));

  app.post('/api/ideas', authenticateToken, rateLimit({ name: 'idea-new', windowMs: 60 * 60 * 1000, max: 10 }), wrap(async (req, res) => {
    const title = clean(req.body?.title, 90);
    const body = clean(req.body?.body, 600);
    if (title.length < 4) return res.status(400).json({ error: 'Donne un titre à ton idée (au moins 4 lettres).' });
    const me = (await pool.query(`SELECT role, "accountStatus" FROM "User" WHERE id = $1`, [req.user.id])).rows[0];
    if (!me || me.accountStatus !== 'ACTIVE' || me.role === 'ADMIN') return res.status(403).json({ error: 'Compte non autorisé.' });
    const today = (await pool.query(`SELECT COUNT(*)::int AS n FROM "Idea" WHERE "userId" = $1 AND "createdAt" > NOW() - INTERVAL '24 hours'`, [req.user.id])).rows[0].n;
    if (today >= 3) return res.status(429).json({ error: 'Tu as déjà proposé 3 idées aujourd’hui. Reviens demain.' });
    const dup = (await pool.query(`SELECT 1 FROM "Idea" WHERE "userId" = $1 AND lower(title) = lower($2)`, [req.user.id, title])).rowCount;
    if (dup) return res.status(409).json({ error: 'Tu as déjà proposé cette idée.' });
    const r = await pool.query('INSERT INTO "Idea" ("userId", title, body) VALUES ($1, $2, $3) RETURNING id', [req.user.id, title, body]);
    await pool.query('INSERT INTO "IdeaVote" ("ideaId", "userId") VALUES ($1, $2) ON CONFLICT DO NOTHING', [r.rows[0].id, req.user.id]);
    res.json({ success: true, id: r.rows[0].id });
  }));

  app.post('/api/ideas/:id/vote', authenticateToken, rateLimit({ name: 'idea-vote', windowMs: 60 * 60 * 1000, max: 120 }), wrap(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const idea = (await pool.query(`SELECT status FROM "Idea" WHERE id = $1`, [id])).rows[0];
    if (!idea) return res.status(404).json({ error: 'Idée introuvable.' });
    if (['DONE', 'DECLINED'].includes(idea.status)) return res.status(400).json({ error: 'Cette idée est terminée.' });
    const del = await pool.query('DELETE FROM "IdeaVote" WHERE "ideaId" = $1 AND "userId" = $2', [id, req.user.id]);
    if (!del.rowCount) await pool.query('INSERT INTO "IdeaVote" ("ideaId", "userId") VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, req.user.id]);
    const votes = (await pool.query('SELECT COUNT(*)::int AS n FROM "IdeaVote" WHERE "ideaId" = $1', [id])).rows[0].n;
    res.json({ voted: !del.rowCount, votes });
  }));

  app.delete('/api/ideas/:id', authenticateToken, wrap(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const idea = (await pool.query('SELECT "userId", status FROM "Idea" WHERE id = $1', [id])).rows[0];
    if (!idea) return res.json({ success: true });
    const admin = req.user.role === 'ADMIN';
    if (!admin && (idea.userId !== req.user.id || idea.status !== 'NEW')) return res.status(403).json({ error: 'Action non autorisée.' });
    await pool.query('DELETE FROM "Idea" WHERE id = $1', [id]);
    res.json({ success: true });
  }));

  app.patch('/api/admin/ideas/:id', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const cur = (await pool.query('SELECT "userId", title, status, reply FROM "Idea" WHERE id = $1', [id])).rows[0];
    if (!cur) return res.status(404).json({ error: 'Idée introuvable.' });
    const status = IDEA_STATUS.includes(req.body?.status) ? req.body.status : cur.status;
    const reply = req.body?.reply === undefined ? cur.reply : clean(req.body.reply, 400);
    await pool.query('UPDATE "Idea" SET status = $2, reply = $3, "updatedAt" = NOW() WHERE id = $1', [id, status, reply]);
    if (status !== cur.status || reply !== cur.reply) {
      const label = { NEW: 'reçue', PLANNED: 'prévue', DOING: 'en cours', DONE: 'faite', DECLINED: 'non retenue' }[status];
      await notify(pool, cur.userId, { type: 'info', title: `Ton idée est ${label}`, message: `« ${cur.title} »${reply ? ` : ${reply}` : ''}`.slice(0, 380), link: `/label/${await officialId()}`, dedupeKey: `idea:${id}:${status}:${reply.length}` });
    }
    res.json({ success: true });
  }));

  // ---------- Administration de la vitrine ----------
  app.get('/api/admin/official/showcase', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const sc = await getShowcase();
    const song = sc.coup?.songId ? (await pool.query(`SELECT s.id, s.title, COALESCE(u."artistName", u.name) AS artist FROM "Song" s LEFT JOIN "User" u ON u.id = s."artistId" WHERE s.id = $1`, [Number(sc.coup.songId)])).rows[0] : null;
    const artist = sc.pepite?.artistId ? (await pool.query(`SELECT id, COALESCE("artistName", name) AS name FROM "User" WHERE id = $1`, [Number(sc.pepite.artistId)])).rows[0] : null;
    res.json({ ...sc, coupSong: song || null, pepiteArtist: artist || null });
  }));

  app.get('/api/admin/official/search', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const q = clean(req.query.q, 60).replace(/[%_]/g, '');
    if (q.length < 2) return res.json([]);
    if (req.query.type === 'artist') {
      const { rows } = await pool.query(
        `SELECT id, COALESCE("artistName", name) AS name, role FROM "User" WHERE role IN ('ARTIST','BEATMAKER','LABEL') AND "accountStatus" = 'ACTIVE'
            AND COALESCE(handle,'') <> 'sonimusic' AND (name ILIKE $1 OR "artistName" ILIKE $1) ORDER BY id DESC LIMIT 8`, [`%${q}%`]);
      return res.json(rows);
    }
    const { rows } = await pool.query(
      `SELECT s.id, s.title, COALESCE(u."artistName", u.name) AS artist FROM "Song" s LEFT JOIN "User" u ON u.id = s."artistId"
        WHERE s.status = 'ACCEPTED' AND (s.title ILIKE $1 OR u."artistName" ILIKE $1 OR u.name ILIKE $1) ORDER BY s.id DESC LIMIT 8`, [`%${q}%`]);
    res.json(rows);
  }));

  app.put('/api/admin/official/showcase', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const cur = await getShowcase();
    const b = req.body || {};
    const next = { ...cur };
    if ('coup' in b) {
      const id = parseInt(b.coup?.songId, 10);
      if (!b.coup || !id) next.coup = null;
      else {
        if (!(await pool.query(`SELECT 1 FROM "Song" WHERE id = $1 AND status = 'ACCEPTED'`, [id])).rowCount) return res.status(400).json({ error: 'Ce titre n’existe pas ou n’est pas en ligne.' });
        next.coup = { songId: id, note: clean(b.coup.note, 400), at: new Date().toISOString() };
      }
    }
    if ('pepite' in b) {
      const id = parseInt(b.pepite?.artistId, 10);
      if (!b.pepite || !id) next.pepite = null;
      else {
        if (!(await pool.query(`SELECT 1 FROM "User" WHERE id = $1 AND role IN ('ARTIST','BEATMAKER','LABEL') AND "accountStatus" = 'ACTIVE'`, [id])).rowCount) return res.status(400).json({ error: 'Ce compte n’existe pas.' });
        next.pepite = { artistId: id, note: clean(b.pepite.note, 400), at: new Date().toISOString() };
      }
    }
    if (b.status) next.status = { on: b.status.on === true, level: ['info', 'warn', 'ok'].includes(b.status.level) ? b.status.level : 'info', text: clean(b.status.text, 200) };
    if (b.rhythm) next.rhythm = { monday: b.rhythm.monday !== false, friday: b.rhythm.friday !== false };
    await saveSetting('officialShowcase', next);
    res.json({ success: true });
  }));

  // ---------- Tâche de fond : rappels de sortie et rendez-vous réguliers ----------
  const tick = async () => {
    // 1. Rappels : la sortie est en ligne, on prévient ceux qui l'attendaient.
    const due = (await pool.query(
      `SELECT x."userId", x."releaseId", r.title, COALESCE(r."primaryArtist", u."artistName", u.name) AS artist
         FROM "ReleaseReminder" x JOIN "Release" r ON r.id = x."releaseId" JOIN "User" u ON u.id = r."artistId"
        WHERE x.notified = false AND r.status = 'PUBLISHED' LIMIT 500`)).rows;
    for (const d of due) {
      await notify(pool, d.userId, { type: 'release', title: 'Elle est sortie', message: `« ${d.title} » de ${d.artist} est disponible.`, link: `/release/${d.releaseId}`, dedupeKey: `remind:${d.releaseId}:${d.userId}` });
    }
    if (due.length) await pool.query(`UPDATE "ReleaseReminder" SET notified = true WHERE notified = false AND "releaseId" IN (SELECT id FROM "Release" WHERE status = 'PUBLISHED')`);

    // 2. Rendez-vous réguliers (heure de Nouakchott = UTC) : lundi nouveautés, vendredi découverte.
    const oid = await officialId();
    if (!oid) return;
    const sc = await getShowcase();
    const now = new Date();
    const wk = weekKey(now);
    const last = (await pool.query(`SELECT value FROM "Setting" WHERE key = 'officialRhythmLast'`)).rows[0]?.value || {};
    const publish = async (kind, title, body, link, linkLabel) => {
      const r = await pool.query(`INSERT INTO "OfficialPost" (title, body, "linkUrl", "linkLabel", kind) VALUES ($1,$2,$3,$4,'news') RETURNING id`, [title, body, link, linkLabel]);
      await notifyFollowers(pool, oid, { type: 'info', title: `DANBE MUSIC : ${title}`.slice(0, 140), message: body, link: `/label/${oid}#post-${r.rows[0].id}`, dedupeKey: `official-post:${r.rows[0].id}` });
      await saveSetting('officialRhythmLast', { ...last, [kind]: wk });
    };
    if (sc.rhythm.monday && now.getUTCDay() === 1 && now.getUTCHours() >= 9 && last.monday !== wk) {
      const songs = (await pool.query(
        `SELECT s.title, COALESCE(u."artistName", u.name) AS artist FROM "Song" s JOIN "User" u ON u.id = s."artistId"
          WHERE s.status = 'ACCEPTED' AND s."createdAt" > NOW() - INTERVAL '7 days' AND COALESCE(u.handle,'') <> 'sonimusic' ORDER BY s."createdAt" DESC LIMIT 40`)).rows;
      if (songs.length) {
        const lines = songs.slice(0, 6).map((s) => `• ${s.title} — ${s.artist}`).join('\n');
        await publish('monday', 'Les nouveautés de la semaine', `${songs.length} nouveau${songs.length > 1 ? 'x' : ''} titre${songs.length > 1 ? 's' : ''} cette semaine sur DANBE MUSIC :\n${lines}${songs.length > 6 ? `\net ${songs.length - 6} autre${songs.length - 6 > 1 ? 's' : ''}…` : ''}`, '/', 'Écouter');
      } else await saveSetting('officialRhythmLast', { ...last, monday: wk });
    }
    if (sc.rhythm.friday && now.getUTCDay() === 5 && now.getUTCHours() >= 12 && last.friday !== wk && sc.pepite?.artistId) {
      const a = (await pool.query(`SELECT id, COALESCE("artistName", name) AS name FROM "User" WHERE id = $1 AND "accountStatus" = 'ACTIVE'`, [Number(sc.pepite.artistId)])).rows[0];
      if (a) await publish('friday', `Découverte de la semaine : ${a.name}`, sc.pepite.note || `Prenez le temps d’écouter ${a.name}, un artiste à découvrir sur DANBE MUSIC.`, `/artist/${a.id}`, 'Voir le profil');
      else await saveSetting('officialRhythmLast', { ...last, friday: wk });
    }
  };
  if (!disableJobs) everyAligned(() => tick().catch((e) => console.error('Tâche profil officiel:', e.message)));
}
