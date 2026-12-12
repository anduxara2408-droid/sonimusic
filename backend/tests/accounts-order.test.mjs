import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Garde-fou : « publicLinks » doit être déclarée avant d'être utilisée (sinon l'enregistrement du profil plante).
test('accounts.js : publicLinks est déclarée avant son premier usage', () => {
  const src = readFileSync(new URL('../accounts.js', import.meta.url), 'utf8');
  const decl = src.indexOf('const publicLinks');
  const first = src.indexOf('publicLinks');
  assert.ok(decl >= 0, 'déclaration introuvable');
  assert.equal(first, decl + 'const '.length, 'publicLinks est utilisée avant sa déclaration');
});
