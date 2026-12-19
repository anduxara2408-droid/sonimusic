// Sauvegarde quotidienne de la base de données (en plus de celle des fichiers).
// Chaque table est exportée en lignes JSON compressées (gzip) dans l'espace privé « sonimusic-backup », dossier db/AAAA-MM-JJ/.
// On garde les 14 derniers jours. Rien n'est jamais écrit dans la base : lecture seule.
// Attention : ces fichiers contiennent des données privées (e-mails, téléphones, mots de passe chiffrés). L'espace est privé, réservé à l'admin.
import zlib from 'zlib';
import { Readable } from 'stream';
import { everyAligned } from './jobs.js';
import { buckets, storageConfigured, presign, putStream, deleteObject } from './s3.js';
import { listAll } from './backup.js';

export const DBBACKUP_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "DbBackupRun" (
  "id" SERIAL PRIMARY KEY,
  "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "finishedAt" TIMESTAMPTZ,
  "day" TEXT,
  "tables" INTEGER NOT NULL DEFAULT 0,
  "rows" INTEGER NOT NULL DEFAULT 0,
  "bytes" BIGINT NOT NULL DEFAULT 0,
  "failed" INTEGER NOT NULL DEFAULT 0,
  "error" TEXT
);
`;

const backupBucket = () => process.env.S3_BACKUP_BUCKET || 'sonimusic-backup';
const PAGE = 2000;
const MAX_ROWS_PER_TABLE = 1000000;
const KEEP_DAYS = 14;
const quoteId = (s) => `"${String(s).replace(/"/g, '""')}"`;

// Transforme des lignes en fichier .ndjson.gz. Plusieurs blocs gzip collés ensemble forment un seul fichier gzip valide.
export const gzipLines = (rows) => zlib.gzipSync(Buffer.from(`${rows.map((r) => JSON.stringify(r)).join('\n')}\n`, 'utf8'));
export const gunzipLines = (buf) => zlib.gunzipSync(buf).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

const upload = (bucket, key, buf, contentType) => putStream(bucket, key, Readable.from([buf]), { contentType, contentLength: buf.length });

let running = false;

export async function runDbBackup(pool) {
  if (running) return { skipped: true, reason: 'déjà en cours' };
  if (!storageConfigured()) return { skipped: true, reason: 'stockage non configuré' };
  running = true;
  const day = new Date().toISOString().slice(0, 10);
  const stat = { tables: 0, rows: 0, bytes: 0, failed: 0 };
  let error = null;
  const { rows: ins } = await pool.query('INSERT INTO "DbBackupRun" ("day") VALUES ($1) RETURNING "id"', [day]);
  const id = ins[0].id;
  try {
    const dest = backupBucket();
    const names = (await pool.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`)).rows.map((r) => r.tablename);
    const cols = (await pool.query(`SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`)).rows;
    const manifest = { createdAt: new Date().toISOString(), day, tables: {} };
    for (const name of names) {
      try {
        const parts = [];
        let n = 0;
        for (let off = 0; off < MAX_ROWS_PER_TABLE; off += PAGE) {
          const { rows } = await pool.query(`SELECT to_jsonb(t) AS j FROM ${quoteId(name)} t ORDER BY ctid LIMIT ${PAGE} OFFSET ${off}`);
          if (!rows.length) break;
          parts.push(gzipLines(rows.map((r) => r.j)));
          n += rows.length;
          if (rows.length < PAGE) break;
        }
        const buf = parts.length ? Buffer.concat(parts) : gzipLines([]);
        await upload(dest, `db/${day}/${name}.ndjson.gz`, buf, 'application/gzip');
        manifest.tables[name] = { rows: n, bytes: buf.length, columns: cols.filter((c) => c.table_name === name).map((c) => ({ name: c.column_name, type: c.data_type })) };
        stat.tables++; stat.rows += n; stat.bytes += buf.length;
      } catch (e) {
        stat.failed++; error = `${name}: ${String(e.message || e)}`.slice(0, 300);
      }
    }
    // Le manifeste est écrit en dernier : sa présence prouve que la sauvegarde du jour est complète.
    if (!stat.failed) await upload(dest, `db/${day}/manifest.json`, Buffer.from(JSON.stringify(manifest)), 'application/json');
    // Ménage : on ne garde que les derniers jours.
    try {
      const all = await listAll(dest, 'db/');
      const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
      for (const key of all.keys()) {
        const d = /^db\/(\d{4}-\d{2}-\d{2})\//.exec(key)?.[1];
        if (d && d < cutoff) await deleteObject(dest, key);
      }
    } catch { /* le ménage n'est pas vital */ }
  } catch (e) {
    error = String(e.message || e).slice(0, 300);
  } finally {
    running = false;
    await pool.query(
      'UPDATE "DbBackupRun" SET "finishedAt"=NOW(),"tables"=$2,"rows"=$3,"bytes"=$4,"failed"=$5,"error"=$6 WHERE "id"=$1',
      [id, stat.tables, stat.rows, stat.bytes, stat.failed, error],
    ).catch(() => {});
    pool.query(`DELETE FROM "DbBackupRun" WHERE "startedAt" < NOW() - INTERVAL '90 days'`).catch(() => {});
  }
  return { ...stat, error };
}

// Appelée toutes les heures : une sauvegarde réussie par jour (relancée si la dernière date de plus de 23 h ou a échoué).
export async function dbBackupTick(pool) {
  try {
    const { rows } = await pool.query(
      `SELECT ("startedAt" > NOW() - INTERVAL '23 hours') AS recent, "failed" FROM "DbBackupRun" WHERE "finishedAt" IS NOT NULL AND "failed" = 0 AND "error" IS NULL ORDER BY "id" DESC LIMIT 1`);
    if (rows[0]?.recent) return;
    await runDbBackup(pool);
  } catch (e) { console.warn('[dbbackup]', e.message); }
}

export function registerDbBackupRoutes(app, { pool, authenticateToken, requireAdmin, disableJobs }) {
  const A = [authenticateToken, requireAdmin];
  const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => { console.error('[dbbackup]', e.message); res.status(500).json({ error: 'Erreur serveur' }); });
  if (!disableJobs) everyAligned(() => dbBackupTick(pool));
  app.get('/api/admin/db-backup', ...A, wrap(async (req, res) => {
    const runs = (await pool.query('SELECT * FROM "DbBackupRun" ORDER BY "id" DESC LIMIT 10')).rows;
    let files = [];
    const last = runs.find((r) => r.finishedAt && !r.failed && !r.error);
    if (last && storageConfigured()) {
      try { files = [...(await listAll(backupBucket(), `db/${last.day}/`)).entries()].map(([key, size]) => ({ key, size })); } catch { /* liste indisponible */ }
    }
    res.json({ configured: storageConfigured(), runs, running, latestDay: last?.day || null, files });
  }));
  app.post('/api/admin/db-backup/run', ...A, wrap(async (req, res) => {
    if (running) return res.json({ started: false, reason: 'déjà en cours' });
    runDbBackup(pool).catch(() => {});
    res.json({ started: true });
  }));
  // Lien de téléchargement valable 5 minutes : permet de garder une copie hors du serveur.
  app.get('/api/admin/db-backup/link', ...A, wrap(async (req, res) => {
    const key = String(req.query.key || '');
    if (!/^db\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_.-]+$/.test(key)) return res.status(400).json({ error: 'Fichier invalide' });
    await pool.query(
      `INSERT INTO "AuditLog" ("adminId", action, "targetType", "targetId", details, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
      [req.user?.id || null, 'dbbackup.download', 'Backup', key, null, req.ip || null],
    ).catch(() => {});
    res.json({ url: presign({ method: 'GET', bucket: backupBucket(), key, expires: 300 }) });
  }));
}
