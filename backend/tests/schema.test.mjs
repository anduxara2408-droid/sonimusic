// Vérifie que TOUTES les tables du site se créent sur une base vide, et que le démarrage peut être rejoué sans erreur.
// Les noms et l'ordre des schémas sont lus dans server-pg.js : rien à tenir à jour à la main.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ensureSchema } from '../db-init.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(dir, 'server-pg.js'), 'utf8');

const imports = new Map();
for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'\.\/([\w-]+\.js)'/g)) {
  for (const part of m[1].split(',')) {
    const name = part.trim().split(/\s+as\s+/)[0];
    if (name.endsWith('_SCHEMA_SQL')) imports.set(name, m[2]);
  }
}
const line = /pool\.query\(((?:\w+_SCHEMA_SQL(?:\s*\+\s*)?)+)\)/.exec(src);
const order = line ? line[1].split('+').map((s) => s.trim()) : [];

test('server-pg.js liste bien les schémas', () => {
  assert.ok(order.length >= 20, `schémas trouvés : ${order.length}`);
  for (const n of order) assert.ok(imports.has(n), `import manquant pour ${n}`);
});

const url = process.env.DATABASE_URL;
test('création des tables sur base vide, deux fois de suite', { skip: !url && 'DATABASE_URL absente' }, async () => {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  try {
    const sql = [];
    for (const n of order) sql.push((await import(pathToFileURL(path.join(dir, imports.get(n))).href))[n]);
    for (let round = 1; round <= 2; round++) {
      await ensureSchema(pool);
      await pool.query(sql.join('\n'));
    }
    const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'`);
    assert.ok(rows[0].n >= 50, `tables créées : ${rows[0].n}`);
  } finally { await pool.end(); }
});
