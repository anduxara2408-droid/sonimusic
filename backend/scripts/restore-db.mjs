// Restauration de la base à partir d'une sauvegarde téléchargée (fichiers .ndjson.gz).
// Usage : DATABASE_URL=postgres://... node scripts/restore-db.mjs ./dossier-de-la-sauvegarde
// 1. Démarre d'abord le serveur une fois sur la base vide : il crée toutes les tables vides.
// 2. Lance ce script : il insère les lignes. Les lignes déjà présentes sont ignorées (rien n'est écrasé ni supprimé).
import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { gunzipLines } from '../dbbackup.js';

const dir = process.argv[2];
if (!dir || !process.env.DATABASE_URL) { console.error('Usage : DATABASE_URL=... node scripts/restore-db.mjs ./dossier'); process.exit(1); }
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === 'off' ? false : { rejectUnauthorized: true } });
const q = (s) => `"${s.replace(/"/g, '""')}"`;
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ndjson.gz'));
let pending = files.map((f) => f.replace(/\.ndjson\.gz$/, ''));
const BATCH = 500;

// Les tables qui dépendent d'autres tables échouent tant que celles-ci sont vides : on repasse jusqu'à ce que plus rien n'avance.
for (let pass = 1; pass <= 6 && pending.length; pass++) {
  const failed = [];
  for (const t of pending) {
    try {
      const rows = gunzipLines(fs.readFileSync(path.join(dir, `${t}.ndjson.gz`)));
      for (let i = 0; i < rows.length; i += BATCH) {
        await pool.query(`INSERT INTO ${q(t)} SELECT * FROM jsonb_populate_recordset(null::${q(t)}, $1::jsonb) ON CONFLICT DO NOTHING`, [JSON.stringify(rows.slice(i, i + BATCH))]);
      }
      console.log(`passage ${pass} : ${t} (${rows.length} lignes)`);
    } catch (e) { failed.push(t); if (pass === 6) console.error(`ÉCHEC ${t} : ${e.message}`); }
  }
  if (failed.length === pending.length && pass > 1) break;
  pending = failed;
}
// Remet les compteurs d'identifiants après les derniers numéros restaurés.
const seqs = (await pool.query(`SELECT s.relname AS seq, t.relname AS tbl, a.attname AS col FROM pg_class s JOIN pg_depend d ON d.objid = s.oid JOIN pg_class t ON d.refobjid = t.oid JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid WHERE s.relkind = 'S'`)).rows;
for (const x of seqs) await pool.query(`SELECT setval('${q(x.seq)}', GREATEST(COALESCE((SELECT MAX(${q(x.col)}) FROM ${q(x.tbl)}), 0), 1))`).catch(() => {});
console.log(pending.length ? `Tables non restaurées : ${pending.join(', ')}` : 'Restauration terminée.');
await pool.end();
