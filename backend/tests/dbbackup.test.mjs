import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'zlib';
import { gzipLines, gunzipLines, DBBACKUP_SCHEMA_SQL } from '../dbbackup.js';

test('sauvegarde de la base : lignes JSON compressées, relues à l\'identique', () => {
  const rows = [{ id: 1, name: 'Aïssata « Déjà »', n: null, d: '2026-12-19T08:00:00.000Z' }, { id: 2, name: 'ligne\nsur deux lignes' }];
  assert.deepEqual(gunzipLines(gzipLines(rows)), rows);
});

test('plusieurs blocs gzip collés forment un fichier valide (pages de 2000 lignes)', () => {
  const a = Array.from({ length: 3 }, (_, i) => ({ id: i }));
  const b = Array.from({ length: 2 }, (_, i) => ({ id: 10 + i }));
  const joined = Buffer.concat([gzipLines(a), gzipLines(b)]);
  assert.deepEqual(gunzipLines(joined), [...a, ...b]);
  assert.equal(zlib.gunzipSync(joined).toString().split('\n').filter(Boolean).length, 5);
});

test('table vide : fichier valide, zéro ligne', () => {
  assert.deepEqual(gunzipLines(gzipLines([])), []);
});

test('le schéma crée la table sans rien supprimer', () => {
  assert.match(DBBACKUP_SCHEMA_SQL, /CREATE TABLE IF NOT EXISTS "DbBackupRun"/);
  assert.doesNotMatch(DBBACKUP_SCHEMA_SQL, /DROP|DELETE|TRUNCATE/i);
});
