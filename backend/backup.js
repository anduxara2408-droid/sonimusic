// Sauvegarde automatique des fichiers (musiques, pochettes, photos, pièces jointes).
// Copie chaque fichier des deux espaces de stockage vers un espace « sonimusic-backup ».
// Règle d'or : on n'efface JAMAIS dans la sauvegarde. Si un fichier est supprimé par erreur sur le site, la copie reste.
import { everyAligned } from './jobs.js';
import { presign, buckets, storageConfigured, copyObject } from './s3.js';

export const BACKUP_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "BackupRun" (
  "id" SERIAL PRIMARY KEY,
  "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "finishedAt" TIMESTAMPTZ,
  "copied" INTEGER NOT NULL DEFAULT 0,
  "skipped" INTEGER NOT NULL DEFAULT 0,
  "failed" INTEGER NOT NULL DEFAULT 0,
  "remaining" INTEGER NOT NULL DEFAULT 0,
  "bytes" BIGINT NOT NULL DEFAULT 0,
  "error" TEXT
);
`;

const backupBucket = () => process.env.S3_BACKUP_BUCKET || 'sonimusic-backup';
const MAX_FILES_PER_RUN = 150;
const MAX_MS_PER_RUN = 4 * 60 * 1000;
const decodeXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// Liste tous les fichiers d'un espace (Map clé → taille).
export async function listAll(bucket, prefix = '') {
  const out = new Map();
  let token = '';
  for (let page = 0; page < 200; page++) {
    const query = { 'list-type': '2', 'max-keys': '1000' };
    if (prefix) query.prefix = prefix;
    if (token) query['continuation-token'] = token;
    const res = await fetch(presign({ method: 'GET', bucket, key: '', expires: 60, query }));
    if (!res.ok) throw new Error(`LIST ${bucket} ${res.status}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const key = /<Key>([\s\S]*?)<\/Key>/.exec(m[1]);
      const size = /<Size>(\d+)<\/Size>/.exec(m[1]);
      if (key) out.set(decodeXml(key[1]), size ? Number(size[1]) : 0);
    }
    const next = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml);
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml) || !next) break;
    token = decodeXml(next[1]);
  }
  return out;
}

let running = false;

export async function runBackup(pool) {
  if (running) return { skipped: true, reason: 'déjà en cours' };
  if (!storageConfigured()) return { skipped: true, reason: 'stockage non configuré' };
  running = true;
  const t0 = Date.now();
  const stat = { copied: 0, skipped: 0, failed: 0, remaining: 0, bytes: 0 };
  let error = null;
  const { rows } = await pool.query('INSERT INTO "BackupRun" DEFAULT VALUES RETURNING "id"');
  const id = rows[0].id;
  try {
    const b = buckets();
    const dest = backupBucket();
    const have = await listAll(dest);
    const todo = [];
    for (const [label, bucket] of [['public', b.public], ['private', b.private]]) {
      const src = await listAll(bucket);
      for (const [key, size] of src) {
        const to = `${label}/${key}`;
        if (have.get(to) === size) stat.skipped++;
        else todo.push({ bucket, key, to, size });
      }
    }
    let n = 0;
    for (const f of todo) {
      if (n >= MAX_FILES_PER_RUN || Date.now() - t0 > MAX_MS_PER_RUN) { stat.remaining = todo.length - n; break; }
      n++;
      try { await copyObject(f.bucket, f.key, dest, f.to); stat.copied++; stat.bytes += f.size; }
      catch (e) { stat.failed++; error = String(e.message || e).slice(0, 300); }
    }
  } catch (e) {
    error = String(e.message || e).slice(0, 300);
  } finally {
    running = false;
    await pool.query(
      'UPDATE "BackupRun" SET "finishedAt"=NOW(),"copied"=$2,"skipped"=$3,"failed"=$4,"remaining"=$5,"bytes"=$6,"error"=$7 WHERE "id"=$1',
      [id, stat.copied, stat.skipped, stat.failed, stat.remaining, stat.bytes, error],
    ).catch(() => {});
    pool.query(`DELETE FROM "BackupRun" WHERE "startedAt" < NOW() - INTERVAL '60 days'`).catch(() => {});
  }
  return { ...stat, error };
}

// Appelée toutes les heures : lance une sauvegarde si la dernière date de plus de 23 h
// (ou s'il reste des fichiers à copier d'une sauvegarde précédente).
export async function backupTick(pool) {
  try {
    const { rows } = await pool.query(
      `SELECT "startedAt", "remaining", ("startedAt" > NOW() - INTERVAL '23 hours') AS recent
       FROM "BackupRun" WHERE "finishedAt" IS NOT NULL ORDER BY "id" DESC LIMIT 1`);
    const last = rows[0];
    if (last && last.recent && !(last.remaining > 0)) return;
    await runBackup(pool);
  } catch (e) { console.warn('[backup]', e.message); }
}

export function registerBackupRoutes(app, { pool, authenticateToken, requireAdmin, disableJobs }) {
  const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => { console.error('[backup]', e.message); res.status(500).json({ error: 'Erreur serveur' }); });
  if (!disableJobs) everyAligned(() => backupTick(pool));
  app.get('/api/admin/backup', authenticateToken, requireAdmin, wrap(async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM "BackupRun" ORDER BY "id" DESC LIMIT 10');
    res.json({ configured: storageConfigured(), bucket: backupBucket(), runs: rows, running });
  }));
  app.post('/api/admin/backup/run', authenticateToken, requireAdmin, wrap(async (req, res) => {
    if (running) return res.json({ started: false, reason: 'déjà en cours' });
    runBackup(pool).catch(() => {});
    res.json({ started: true });
  }));
}
