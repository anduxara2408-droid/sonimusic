// Santé du site : base de données, stockage, e-mails, IA, erreurs, sauvegarde.
// Objectif : prévenir l'admin AVANT qu'une limite gratuite soit atteinte.
import { everyAligned } from './jobs.js';
import { notifyAdmins } from './notify.js';
import { listAll } from './backup.js';
import { buckets, storageConfigured } from './s3.js';
import { simpleTpl, para, box } from './emails.js';

export const HEALTH_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "DailyCounter" (
  day  DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')::date,
  key  TEXT NOT NULL,
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, key)
);
`;

// Compteur simple par jour (e-mails envoyés, erreurs 5xx...). Ne casse jamais l'appelant.
export const bump = (pool, key, by = 1) => pool.query(
  `INSERT INTO "DailyCounter" (day, key, n) VALUES ((NOW() AT TIME ZONE 'UTC')::date, $1, $2)
   ON CONFLICT (day, key) DO UPDATE SET n = "DailyCounter".n + EXCLUDED.n`,
  [key, by],
).catch(() => {});

const num = (v, d) => (Number(v) > 0 ? Number(v) : d);
export const limits = () => ({
  dbMb: num(process.env.DB_LIMIT_MB, 512),
  storageMb: num(process.env.STORAGE_LIMIT_MB, 1024),
  emailDay: num(process.env.EMAIL_DAY_LIMIT, 100),
  emailMonth: num(process.env.EMAIL_MONTH_LIMIT, 3000),
  aiDay: num(process.env.AI_DAY_LIMIT, 1000),
});

const level = (pct) => (pct >= 95 ? 'red' : pct >= 80 ? 'amber' : 'green');
const meter = (label, used, limit, unit, hint) => {
  const pct = limit ? Math.min(999, Math.round((used / limit) * 100)) : 0;
  return { label, used, limit, unit, pct, level: level(pct), hint };
};

let storageCache = { at: 0, bytes: 0, files: 0 };
async function storageUsage() {
  if (!storageConfigured()) return null;
  if (Date.now() - storageCache.at < 15 * 60 * 1000) return storageCache;
  const b = buckets();
  let bytes = 0; let files = 0;
  for (const name of [b.private, b.public]) {
    if (!name) continue;
    for (const size of (await listAll(name)).values()) { bytes += size; files += 1; }
  }
  storageCache = { at: Date.now(), bytes, files };
  return storageCache;
}

export async function computeHealth(pool) {
  const L = limits();
  // La base gratuite s'endort après quelques minutes sans visite : le 1er appel peut être lent (réveil).
  // On ne signale un problème que si le 2e appel, base réveillée, est lui aussi lent.
  const ping = async () => { const t = Date.now(); await pool.query('SELECT 1'); return Date.now() - t; };
  let dbPing = await ping();
  if (dbPing > 2000) dbPing = await ping();
  const dbBytes = Number((await pool.query('SELECT pg_database_size(current_database()) AS s')).rows[0].s);
  const c = (await pool.query(`SELECT
      COALESCE((SELECT n FROM "DailyCounter" WHERE day = (NOW() AT TIME ZONE 'UTC')::date AND key = 'email'), 0)::int AS "emailDay",
      COALESCE((SELECT SUM(n) FROM "DailyCounter" WHERE key = 'email' AND day >= date_trunc('month', NOW() AT TIME ZONE 'UTC')::date), 0)::int AS "emailMonth",
      COALESCE((SELECT n FROM "DailyCounter" WHERE day = (NOW() AT TIME ZONE 'UTC')::date AND key = 'http5xx'), 0)::int AS err1,
      COALESCE((SELECT SUM(n) FROM "DailyCounter" WHERE key = 'http5xx' AND day > (NOW() AT TIME ZONE 'UTC')::date - 7), 0)::int AS err7,
      (SELECT COUNT(*) FROM "AssistantLog" WHERE day = (NOW() AT TIME ZONE 'UTC')::date)::int AS "aiDay"`)).rows[0];
  const fake = (await pool.query(`SELECT COUNT(*)::int AS n FROM "PlayFlag" WHERE "createdAt" > NOW() - INTERVAL '24 hours'`).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n;
  const backup = (await pool.query(`SELECT "finishedAt", failed, remaining, error FROM "BackupRun" WHERE "finishedAt" IS NOT NULL ORDER BY id DESC LIMIT 1`).catch(() => ({ rows: [] }))).rows[0] || null;
  let storage = null;
  try { storage = await storageUsage(); } catch (e) { console.error('Santé stockage:', e.message); }

  const meters = [
    meter('Base de données', Math.round(dbBytes / 1048576), L.dbMb, 'Mo', 'Limite gratuite Neon (modifiable : DB_LIMIT_MB)'),
    storage && meter('Stockage fichiers', Math.round(storage.bytes / 1048576), L.storageMb, 'Mo', `${storage.files} fichiers (musiques, pochettes, photos)`),
    meter('E-mails aujourd’hui', c.emailDay, L.emailDay, '', 'Limite gratuite Resend : 100 par jour'),
    meter('E-mails ce mois', c.emailMonth, L.emailMonth, '', 'Limite gratuite Resend : 3 000 par mois'),
    meter('Assistant IA aujourd’hui', c.aiDay, L.aiDay, 'questions', 'Estimation du quota gratuit Gemini/Groq'),
  ].filter(Boolean);

  const alerts = [];
  for (const m of meters) {
    if (m.level !== 'green') alerts.push({ level: m.level, key: `quota:${m.label}`, text: `${m.label} : ${m.pct} % de la limite gratuite (${m.used}/${m.limit}${m.unit ? ` ${m.unit}` : ''}).` });
  }
  if (c.err1 >= 10) alerts.push({ level: c.err1 >= 50 ? 'red' : 'amber', key: 'errors', text: `${c.err1} erreurs serveur aujourd’hui.` });
  if (fake >= 20) alerts.push({ level: 'amber', key: 'fakeplays', text: `${fake} écoutes suspectes refusées ces dernières 24 h. Voir « Écoutes suspectes » sur le tableau de bord.` });
  const dbBackup = (await pool.query(`SELECT "finishedAt" FROM "DbBackupRun" WHERE "finishedAt" IS NOT NULL AND "failed" = 0 AND "error" IS NULL ORDER BY id DESC LIMIT 1`).catch(() => ({ rows: [] }))).rows[0] || null;
  if (dbBackup && Date.now() - new Date(dbBackup.finishedAt).getTime() > 36 * 3600 * 1000) alerts.push({ level: 'red', key: 'dbbackup', text: 'La dernière sauvegarde de la base de données date de plus de 36 heures.' });
  else if (!dbBackup) alerts.push({ level: 'amber', key: 'dbbackup', text: 'Aucune sauvegarde de la base de données terminée pour l’instant.' });
  if (!backup) alerts.push({ level: 'amber', key: 'backup', text: 'Aucune sauvegarde terminée pour l’instant.' });
  else if (Date.now() - new Date(backup.finishedAt).getTime() > 36 * 3600 * 1000) alerts.push({ level: 'red', key: 'backup', text: 'La dernière sauvegarde date de plus de 36 heures.' });
  else if (backup.failed > 0) alerts.push({ level: 'amber', key: 'backup', text: `${backup.failed} fichier(s) n’ont pas pu être sauvegardés.` });
  if (dbPing > 2000) alerts.push({ level: 'amber', key: 'ping', text: `La base répond lentement (${dbPing} ms).` });

  return { ok: !alerts.some((a) => a.level === 'red'), dbPing, meters, alerts, errors: { today: c.err1, week: c.err7 }, fakePlays24: fake, backup, uptimeH: Math.round(process.uptime() / 3600) };
}

const TOOL_EVENTS = ['tools_page', 'wa_channel', 'cal_google', 'cal_ics'];

export function registerHealthRoutes(app, { pool, authenticateToken, requireAdmin, disableJobs, rateLimit, sendEmail, frontendUrl = 'https://sonimusic.online' }) {
  // Mesure d'usage des outils (sans donnée personnelle) : combien de personnes les utilisent vraiment.
  if (rateLimit) {
    app.post('/api/track/tool', rateLimit({ name: 'track-tool', windowMs: 15 * 60 * 1000, max: 30 }), async (req, res) => {
      const name = String(req.body?.name || '');
      if (TOOL_EVENTS.includes(name)) await bump(pool, `tool:${name}`);
      res.json({ ok: true });
    });
  }
  app.get('/api/admin/tools-usage', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT key, SUM(n)::int AS total, COALESCE(SUM(n) FILTER (WHERE day > (NOW() AT TIME ZONE 'UTC')::date - 7), 0)::int AS week
           FROM "DailyCounter" WHERE key LIKE 'tool:%' AND day > (NOW() AT TIME ZONE 'UTC')::date - 30 GROUP BY key`,
      );
      const by = Object.fromEntries(rows.map((r) => [r.key.slice(5), r]));
      res.json({ items: TOOL_EVENTS.map((k) => ({ key: k, total: by[k]?.total || 0, week: by[k]?.week || 0 })) });
    } catch (e) { console.error('Usage outils:', e.message); res.status(500).json({ error: 'Erreur serveur' }); }
  });

  app.get('/api/admin/health', authenticateToken, requireAdmin, async (req, res) => {
    try { res.json(await computeHealth(pool)); } catch (e) {
      console.error('Santé:', e.message);
      res.status(500).json({ error: 'Erreur serveur' });
    }
  });
  // Écoutes refusées (suspectes) des 7 derniers jours : par morceau et par auditeur anonymisé.
  app.get('/api/admin/fake-plays', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const total = (await pool.query(`SELECT COUNT(*)::int AS n FROM "PlayFlag" WHERE "createdAt" > NOW() - INTERVAL '7 days'`)).rows[0].n;
      const songs = (await pool.query(`SELECT s.id, s.title, COALESCE(u."artistName", u.name) AS artist, COUNT(*)::int AS n, COUNT(DISTINCT f."listenerKey")::int AS listeners,
          MODE() WITHIN GROUP (ORDER BY f.reason) AS reason
        FROM "PlayFlag" f JOIN "Song" s ON s.id = f."songId" LEFT JOIN "User" u ON u.id = s."artistId"
        WHERE f."createdAt" > NOW() - INTERVAL '7 days' GROUP BY s.id, s.title, u."artistName", u.name ORDER BY n DESC LIMIT 10`)).rows;
      res.json({ total, songs });
    } catch (e) { console.error('Fausses écoutes:', e.message); res.status(500).json({ error: 'Erreur serveur' }); }
  });
  // Public et sans donnée sensible : sert aux sondes de surveillance externes.
  app.get('/api/health', async (req, res) => {
    try { await pool.query('SELECT 1'); res.json({ ok: true }); } catch { res.status(503).json({ ok: false }); }
  });
  if (!disableJobs) {
    everyAligned(async () => {
      try {
        const h = await computeHealth(pool);
        const day = new Date().toISOString().slice(0, 10);
        for (const a of h.alerts) {
          await notifyAdmins(pool, { type: 'health', title: a.level === 'red' ? '🔴 Alerte site' : '🟠 À surveiller', message: a.text, link: '/admin', dedupeKey: `health:${a.key}:${day}` });
        }
      } catch (e) { console.error('Alertes santé:', e.message); }
    });
    // E-mail d'avance : une seule fois quand le stockage ou la base franchit 70, 85 puis 95 % (relancé si ça redescend sous 60 %).
    if (sendEmail) {
      everyAligned(async () => {
        try {
          const h = await computeHealth(pool);
          for (const label of ['Stockage fichiers', 'Base de données']) {
            const m = h.meters.find((x) => x.label === label);
            if (!m) continue;
            const key = `spaceAlert:${label}`;
            const last = Number((await pool.query(`SELECT value FROM "Setting" WHERE key = $1`, [key])).rows[0]?.value) || 0;
            const step = m.pct >= 95 ? 95 : m.pct >= 85 ? 85 : m.pct >= 70 ? 70 : 0;
            const save = (v) => pool.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ($1, $2, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`, [key, JSON.stringify(v)]);
            if (m.pct < 60 && last) { await save(0); continue; }
            if (step <= last) continue;
            const admins = (await pool.query(`SELECT email FROM "User" WHERE role = 'ADMIN' AND "accountStatus" = 'ACTIVE' AND "emailVerified" = true`)).rows;
            const what = label === 'Stockage fichiers' ? 'Le stockage des fichiers (musiques, pochettes, photos)' : 'La base de données';
            const tpl = (to) => simpleTpl({
              subject: `DANBE MUSIC : ${label.toLowerCase()} à ${m.pct} %`,
              title: `${label} : ${m.pct} % utilisé`,
              badge: 'Alerte site', accent: step >= 95 ? 'red' : 'gold', to,
              bodyHtml: para(`${what} utilise <b>${m.used} ${m.unit}</b> sur <b>${m.limit} ${m.unit}</b> de la limite gratuite.`)
                + (label === 'Stockage fichiers'
                  ? box('Quand c’est plein, les musiques déjà en ligne continuent de jouer, mais les nouveaux envois échouent. Solutions gratuites : passer à un stockage plus grand (Cloudflare R2 ou Backblaze B2), ou limiter le poids des envois (convertir les WAV en MP3).', 'blue')
                  : box('Quand c’est plein, le site ne peut plus enregistrer de nouvelles données. Pense à supprimer les données inutiles ou à passer à une offre plus grande.', 'blue')),
              cta: { label: 'Ouvrir la santé du site', url: `${String(frontendUrl).replace(/\/+$/, '')}/admin` },
            });
            let sent = 0;
            for (const a of admins) { if (await sendEmail({ to: a.email, ...tpl(a.email) }).catch(() => false)) sent += 1; }
            if (sent) await save(step);
          }
        } catch (e) { console.error('Alerte espace:', e.message); }
      });
    }
  }
}
